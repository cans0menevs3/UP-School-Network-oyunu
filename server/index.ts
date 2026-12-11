import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { Server as SocketIOServer, type Socket } from "socket.io";
import type { AckResult, PhaseDurations, QuestionItem, ReactionType } from "../shared/types.ts";
import { ModeratorAuthService } from "./moderatorAuth.ts";
import { RateLimiter, safeTokenEqual, sanitizeText } from "./moderation.ts";
import { RoomStore, type RoomStoreConfig } from "./roomStore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SocketSessionMeta {
  role?: "moderator" | "participant";
  roomCode?: string;
  sessionId?: string;
  moderatorToken?: string;
}

export interface AppServerHandle {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  store: RoomStore;
  moderatorAuth: ModeratorAuthService;
  close: () => Promise<void>;
}

export function createAppServer(options: {
  storeConfig?: RoomStoreConfig;
  serveStatic?: boolean;
  moderatorAuth?: ModeratorAuthService;
} = {}): AppServerHandle {
  const app = express();
  const httpServer = http.createServer(app);
  const limiter = new RateLimiter();
  const moderatorAuth = options.moderatorAuth ?? new ModeratorAuthService();

  // Security headers (privacy-first, no referrer leakage, no mic/camera)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  // Optional invite-only HTTP Basic Auth for remote HTTPS pilot testing
  const pilotPass = process.env.PILOT_BASIC_AUTH_PASS;
  const pilotUser = process.env.PILOT_BASIC_AUTH_USER || "upschool";
  if (pilotPass) {
    app.use((req, res, next) => {
      if (req.path === "/api/health") return next();
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Basic ")) {
        const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
        const sep = decoded.indexOf(":");
        if (sep !== -1) {
          const user = decoded.slice(0, sep);
          const pass = decoded.slice(sep + 1);
          if (safeTokenEqual(user, pilotUser) && safeTokenEqual(pass, pilotPass)) {
            return next();
          }
        }
      }
      res.setHeader("WWW-Authenticate", 'Basic realm="UP School Let\'s Connect Pilot"');
      res.status(401).send("Pilot erişimi için kullanıcı adı ve parola gereklidir.");
    });
  }

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    pingInterval: 20_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 32 * 1024, // 32 KB max payload
  });

  const socketMeta = new Map<string, SocketSessionMeta>();
  const broadcastThrottle = new Map<
    string,
    { lastSent: number; pendingTimer: ReturnType<typeof setTimeout> | null }
  >();
  const BROADCAST_COALESCE_MS = 50;

  const flushBroadcastRoomState = (roomCode: string) => {
    // 1. Update moderator sockets (strictly verified)
    const modRoom = io.sockets.adapter.rooms.get(`mod:${roomCode}`);
    if (modRoom) {
      for (const sid of modRoom) {
        const meta = socketMeta.get(sid);
        if (meta?.role === "moderator" && meta.moderatorToken) {
          const modSnap = store.getModeratorSnapshot(roomCode, meta.moderatorToken);
          if (modSnap) {
            io.to(sid).emit("moderator:state", modSnap);
          }
        }
      }
    }

    // 2. Update participant sockets (individually personalized for myReactions / hasSubmitted)
    const partRoom = io.sockets.adapter.rooms.get(`room:${roomCode}`);
    if (partRoom) {
      for (const sid of partRoom) {
        const meta = socketMeta.get(sid);
        if (meta?.role === "participant" && meta.sessionId) {
          const snap = store.getParticipantSnapshot(roomCode, meta.sessionId);
          if (snap) {
            io.to(sid).emit("participant:state", snap);
          }
        }
      }
    }
  };

  // Leading + trailing 50ms throttle per room: 0ms latency on single events,
  // automatic burst coalescing when 70-100 participants submit or react simultaneously.
  const broadcastRoomState = (roomCode: string) => {
    const now = Date.now();
    const entry = broadcastThrottle.get(roomCode) ?? {
      lastSent: 0,
      pendingTimer: null,
    };
    const elapsed = now - entry.lastSent;

    if (elapsed >= BROADCAST_COALESCE_MS) {
      if (entry.pendingTimer) {
        clearTimeout(entry.pendingTimer);
        entry.pendingTimer = null;
      }
      entry.lastSent = now;
      broadcastThrottle.set(roomCode, entry);
      flushBroadcastRoomState(roomCode);
    } else if (!entry.pendingTimer) {
      entry.pendingTimer = setTimeout(() => {
        entry.pendingTimer = null;
        entry.lastSent = Date.now();
        flushBroadcastRoomState(roomCode);
      }, BROADCAST_COALESCE_MS - elapsed);
      broadcastThrottle.set(roomCode, entry);
    }
  };

  const store = new RoomStore(
    {
      onRoomUpdated: (roomCode) => {
        broadcastRoomState(roomCode);
      },
      onParticipantKicked: (_roomCode, socketIds) => {
        for (const sid of socketIds) {
          io.to(sid).emit("participant:kicked", {
            message: "Moderatör tarafından odadan çıkarıldın.",
          });
          const s = io.sockets.sockets.get(sid);
          if (s) {
            const meta = socketMeta.get(sid);
            if (meta?.roomCode) {
              s.leave(`room:${meta.roomCode}`);
            }
            socketMeta.delete(sid);
          }
        }
      },
    },
    options.storeConfig
  );

  const sweepInterval = setInterval(() => {
    store.sweepExpiredRooms();
    limiter.sweep();
  }, 2 * 60 * 1000);
  sweepInterval.unref();

  const reply = <T,>(
    ack: ((res: AckResult<T>) => void) | undefined,
    payload: AckResult<T>
  ) => {
    if (typeof ack === "function") ack(payload);
  };

  const leavePreviousSocketRoom = (socket: Socket) => {
    const prev = socketMeta.get(socket.id);
    if (!prev) return;
    if (prev.role === "moderator" && prev.roomCode) {
      socket.leave(`mod:${prev.roomCode}`);
    } else if (prev.role === "participant" && prev.roomCode && prev.sessionId) {
      socket.leave(`room:${prev.roomCode}`);
      store.disconnectSocket(prev.roomCode, prev.sessionId, socket.id);
    }
    socketMeta.delete(socket.id);
  };

  io.on("connection", (socket) => {
    // -----------------------------------------------------------------------
    // Moderator Events (Access Code + Secret Room moderatorToken)
    // -----------------------------------------------------------------------
    socket.on(
      "moderator:createRoom",
      (
        payload: { accessCode?: string; isDemo?: boolean } | undefined,
        ack?: (res: AckResult<{ roomCode: string; moderatorToken: string; snapshot: unknown }>) => void
      ) => {
        if (!limiter.check(`create:${socket.id}`, 8, 60_000)) {
          return reply(ack, {
            ok: false,
            error: "Çok fazla deneme yapıldı. Lütfen biraz bekle.",
          });
        }

        const authResult = moderatorAuth.verify(payload?.accessCode);
        if (!authResult.ok || !authResult.codeId) {
          return reply(ack, {
            ok: false,
            code: "INVALID_ACCESS_CODE",
            error:
              authResult.error ||
              "Geçersiz moderatör erişim kodu. Program ekibinden aldığın kodu kontrol et.",
          });
        }

        leavePreviousSocketRoom(socket);
        const { roomCode, moderatorToken } = store.createRoom({
          isDemo: Boolean(payload?.isDemo),
          moderatorCodeId: authResult.codeId,
        });

        socket.join(`mod:${roomCode}`);
        socketMeta.set(socket.id, {
          role: "moderator",
          roomCode,
          moderatorToken,
        });

        const snapshot = store.getModeratorSnapshot(roomCode, moderatorToken);
        return reply(ack, {
          ok: true,
          data: { roomCode, moderatorToken, snapshot },
        });
      }
    );

    socket.on(
      "moderator:reconnect",
      (
        payload: { roomCode?: string; moderatorToken?: string } | undefined,
        ack?: (res: AckResult<{ snapshot: unknown }>) => void
      ) => {
        const roomCode = sanitizeText(payload?.roomCode).replace(/\D/g, "");
        const token = payload?.moderatorToken;
        if (!roomCode || !token) {
          return reply(ack, { ok: false, error: "Moderatör oturum bilgisi eksik." });
        }

        const snap = store.getModeratorSnapshot(roomCode, token);
        const codeId = store.getRoomModeratorCodeId(roomCode);
        if (!snap || !codeId || !moderatorAuth.isCodeStillActive(codeId)) {
          return reply(ack, {
            ok: false,
            code: "UNAUTHORIZED",
            error: "Moderatör oturumu doğrulanamadı veya erişim kodu iptal edildi.",
          });
        }

        leavePreviousSocketRoom(socket);
        socket.join(`mod:${roomCode}`);
        socketMeta.set(socket.id, {
          role: "moderator",
          roomCode,
          moderatorToken: token,
        });

        return reply(ack, { ok: true, data: { snapshot: snap } });
      }
    );

    const withModeratorAuth = (
      payload: { roomCode?: string; moderatorToken?: string } | undefined,
      ack: ((res: AckResult) => void) | undefined,
      handler: (roomCode: string, moderatorToken: string) => { ok: boolean; error?: string }
    ) => {
      const roomCode = sanitizeText(payload?.roomCode).replace(/\D/g, "");
      const token = payload?.moderatorToken;
      const codeId = store.getRoomModeratorCodeId(roomCode);
      if (
        !roomCode ||
        !token ||
        !store.verifyModerator(roomCode, token) ||
        !codeId ||
        !moderatorAuth.isCodeStillActive(codeId)
      ) {
        return reply(ack, {
          ok: false,
          code: "UNAUTHORIZED",
          error: "Bu işlem için aktif moderatör yetkisi gereklidir.",
        });
      }
      const res = handler(roomCode, token);
      return reply(ack, res);
    };

    socket.on(
      "moderator:updateConfig",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          questions?: QuestionItem[];
          durations?: Partial<PhaseDurations>;
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.updateConfig(roomCode, token, {
            questions: payload.questions,
            durations: payload.durations,
          })
        );
      }
    );

    socket.on(
      "moderator:startGame",
      (
        payload: { roomCode?: string; moderatorToken?: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.startGame(roomCode, token)
        );
      }
    );

    socket.on(
      "moderator:setPhase",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          phase: "discover" | "share";
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.setPhase(roomCode, token, payload.phase)
        );
      }
    );

    socket.on(
      "moderator:nextQuestion",
      (
        payload: { roomCode?: string; moderatorToken?: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.nextQuestion(roomCode, token)
        );
      }
    );

    socket.on(
      "moderator:controlTimer",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          action: "pause" | "resume" | "add15" | "add30";
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.controlTimer(roomCode, token, payload.action)
        );
      }
    );

    socket.on(
      "moderator:highlightAnswer",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          answerId: string;
          highlighted: boolean;
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.highlightAnswer(roomCode, token, payload.answerId, payload.highlighted)
        );
      }
    );

    socket.on(
      "moderator:removeAnswer",
      (
        payload: { roomCode?: string; moderatorToken?: string; answerId: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.removeAnswer(roomCode, token, payload.answerId)
        );
      }
    );

    socket.on(
      "moderator:removeComment",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          answerId: string;
          commentId: string;
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.removeComment(roomCode, token, payload.answerId, payload.commentId)
        );
      }
    );

    socket.on(
      "moderator:dismissReport",
      (
        payload: { roomCode?: string; moderatorToken?: string; reportId: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.dismissReport(roomCode, token, payload.reportId)
        );
      }
    );

    socket.on(
      "moderator:restrictParticipant",
      (
        payload: {
          roomCode?: string;
          moderatorToken?: string;
          targetSessionId: string;
          restricted: boolean;
          kick?: boolean;
        },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.restrictParticipant(
            roomCode,
            token,
            payload.targetSessionId,
            payload.restricted,
            Boolean(payload.kick)
          )
        );
      }
    );

    socket.on(
      "moderator:seedDemo",
      (
        payload: { roomCode?: string; moderatorToken?: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.seedDemoAnswersForCurrentQuestion(roomCode, token)
        );
      }
    );

    socket.on(
      "moderator:endRoom",
      (
        payload: { roomCode?: string; moderatorToken?: string },
        ack?: (res: AckResult) => void
      ) => {
        withModeratorAuth(payload, ack, (roomCode, token) =>
          store.endRoom(roomCode, token)
        );
      }
    );

    // -----------------------------------------------------------------------
    // Participant Events
    // -----------------------------------------------------------------------
    socket.on(
      "participant:joinRoom",
      (
        payload: { roomCode?: string; reconnectToken?: string } | undefined,
        ack?: (
          res: AckResult<{
            roomCode: string;
            sessionId: string;
            reconnectToken: string;
            snapshot: unknown;
          }>
        ) => void
      ) => {
        if (!limiter.check(`join:${socket.id}`, 15, 60_000)) {
          return reply(ack, {
            ok: false,
            error: "Çok fazla katılım denemesi. Lütfen birkaç saniye bekle.",
          });
        }

        const roomCode = sanitizeText(payload?.roomCode).replace(/\D/g, "");
        if (roomCode.length !== 6) {
          return reply(ack, {
            ok: false,
            error: "Oda kodu 6 haneli sayısal bir kod olmalıdır.",
          });
        }

        leavePreviousSocketRoom(socket);
        const result = store.joinParticipant(
          roomCode,
          socket.id,
          payload?.reconnectToken
        );

        if (!result.ok) {
          return reply(ack, { ok: false, error: result.error, code: result.code });
        }

        socket.join(`room:${roomCode}`);
        socketMeta.set(socket.id, {
          role: "participant",
          roomCode,
          sessionId: result.sessionId,
        });

        return reply(ack, {
          ok: true,
          data: {
            roomCode,
            sessionId: result.sessionId,
            reconnectToken: result.reconnectToken,
            snapshot: result.snapshot,
          },
        });
      }
    );

    socket.on(
      "participant:submitAnswer",
      (payload: { text?: string } | undefined, ack?: (res: AckResult) => void) => {
        const meta = socketMeta.get(socket.id);
        if (!meta || meta.role !== "participant" || !meta.roomCode || !meta.sessionId) {
          return reply(ack, { ok: false, error: "Önce bir odaya katılmalısın." });
        }

        if (!limiter.check(`answer:${meta.sessionId}`, 5, 30_000)) {
          return reply(ack, { ok: false, error: "Çok hızlı istek gönderiyorsun." });
        }

        const res = store.submitAnswer(meta.roomCode, meta.sessionId, payload?.text ?? "");
        return reply(ack, res);
      }
    );

    socket.on(
      "participant:toggleReaction",
      (
        payload: { answerId?: string; reaction?: ReactionType } | undefined,
        ack?: (res: AckResult) => void
      ) => {
        const meta = socketMeta.get(socket.id);
        if (!meta || meta.role !== "participant" || !meta.roomCode || !meta.sessionId) {
          return reply(ack, { ok: false, error: "Önce bir odaya katılmalısın." });
        }

        if (!limiter.check(`react:${meta.sessionId}`, 25, 10_000)) {
          return reply(ack, { ok: false, error: "Lütfen biraz yavaşla." });
        }

        const res = store.toggleReaction(
          meta.roomCode,
          meta.sessionId,
          payload?.answerId ?? "",
          payload?.reaction as ReactionType
        );
        return reply(ack, res);
      }
    );

    socket.on(
      "participant:addComment",
      (
        payload: { answerId?: string; text?: string } | undefined,
        ack?: (res: AckResult) => void
      ) => {
        const meta = socketMeta.get(socket.id);
        if (!meta || meta.role !== "participant" || !meta.roomCode || !meta.sessionId) {
          return reply(ack, { ok: false, error: "Önce bir odaya katılmalısın." });
        }

        if (!limiter.check(`comment:${meta.sessionId}`, 6, 30_000)) {
          return reply(ack, {
            ok: false,
            error: "Kısa sürede çok fazla yorum gönderdin. Birkaç saniye bekle.",
          });
        }

        const res = store.addComment(
          meta.roomCode,
          meta.sessionId,
          payload?.answerId ?? "",
          payload?.text ?? ""
        );
        return reply(ack, res);
      }
    );

    socket.on(
      "participant:report",
      (
        payload:
          | { targetType?: "answer" | "comment"; answerId?: string; commentId?: string }
          | undefined,
        ack?: (res: AckResult) => void
      ) => {
        const meta = socketMeta.get(socket.id);
        if (!meta || meta.role !== "participant" || !meta.roomCode || !meta.sessionId) {
          return reply(ack, { ok: false, error: "Önce bir odaya katılmalısın." });
        }

        if (!limiter.check(`report:${meta.sessionId}`, 8, 60_000)) {
          return reply(ack, { ok: false, error: "Çok fazla bildirim gönderdin." });
        }

        const res = store.reportContent(
          meta.roomCode,
          meta.sessionId,
          payload?.targetType === "comment" ? "comment" : "answer",
          payload?.answerId ?? "",
          payload?.commentId
        );
        return reply(ack, res);
      }
    );

    socket.on("participant:leave", () => {
      leavePreviousSocketRoom(socket);
    });

    socket.on("disconnect", () => {
      leavePreviousSocketRoom(socket);
    });
  });

  // Minimal health check (no PII, no room codes exposed)
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      app: "Let's Connect!",
      activeRooms: store.getActiveRoomCount(),
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Serve built frontend in production
  const distDir = path.resolve(__dirname, "..", "dist");
  if (options.serveStatic !== false && fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: "1h", index: "index.html" }));
    app.get("/{*splat}", (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/socket.io/")) {
        return next();
      }
      res.sendFile("index.html", { root: distDir });
    });
  }

  const close = async () => {
    clearInterval(sweepInterval);
    for (const entry of broadcastThrottle.values()) {
      if (entry.pendingTimer) clearTimeout(entry.pendingTimer);
    }
    broadcastThrottle.clear();
    store.destroyAll();
    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return { app, httpServer, io, store, moderatorAuth, close };
}

// Run standalone when executed directly
const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const PORT = Number(process.env.PORT || 3001);
  const HOST = process.env.HOST || "0.0.0.0";
  const server = createAppServer();

  server.httpServer.listen(PORT, HOST, () => {
    console.log(
      `[Let's Connect!] Server listening on http://${HOST}:${PORT} (local: http://localhost:${PORT})`
    );
    const bootstrapped = server.moderatorAuth.getBootstrappedPlainCodes();
    if (bootstrapped.length > 0) {
      console.log(
        `\n[Let's Connect!] Pilot test için sunucu tarafında ${bootstrapped.length} benzersiz moderatör erişim kodu üretildi (server/moderator-codes.json):`
      );
      for (const item of bootstrapped) {
        console.log(`  ${item.label} (${item.id}) -> ${item.code}`);
      }
      console.log(
        "  Kodları yönetmek için: npm run mod:list | npm run mod:add \"Etiket\" | npm run mod:revoke <id>\n"
      );
    }
  });

  const graceful = () => {
    server.close().finally(() => process.exit(0));
  };
  process.on("SIGINT", graceful);
  process.on("SIGTERM", graceful);
}
