import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { Server as SocketIOServer, type Socket } from "socket.io";
import type {
  AckResult,
  PhaseDurations,
  QuestionItem,
  ReactionType,
  TimerControlAction,
} from "../shared/types.ts";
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
  close: () => Promise<void>;
}

export function createAppServer(options: {
  storeConfig?: RoomStoreConfig;
  serveStatic?: boolean;
  /** Optional shared secret for event-day secret host link (/?host=SECRET). Unset in pilot mode = direct Oda Oluştur. */
  moderatorJoinSecret?: string;
  /** Disable socket rate limits only inside controlled synthetic load tests */
  disableRateLimits?: boolean;
} = {}): AppServerHandle {
  const app = express();
  const httpServer = http.createServer(app);
  const limiter = new RateLimiter();
  const hostSecret = options.moderatorJoinSecret ?? process.env.MODERATOR_JOIN_SECRET ?? "";
  const rateLimitsEnabled = !options.disableRateLimits;

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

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

  // Tuned for 700-1000 concurrent WebSocket users:
  // perMessageDeflate disabled to eliminate per-packet zlib CPU overhead on small JSON deltas.
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    perMessageDeflate: false,
    pingInterval: 25_000,
    pingTimeout: 30_000,
    maxHttpBufferSize: 32 * 1024,
  });

  const socketMeta = new Map<string, SocketSessionMeta>();

  // Leading + trailing 80ms coalescer for high-churn count/lobby-peer updates
  const countsCoalescer = new Map<
    string,
    { lastSent: number; timer: ReturnType<typeof setTimeout> | null }
  >();
  const COUNTS_COALESCE_MS = 80;

  // 60ms batch coalescer for reaction bursts (turns 1,000 simultaneous clicks into ~10 room frames)
  const reactionBatcher = new Map<
    string,
    {
      updates: Map<string, Record<ReactionType, number>>;
      timer: ReturnType<typeof setTimeout> | null;
    }
  >();
  const REACTION_BATCH_MS = 60;

  const scheduleReactionBatch = (
    roomCode: string,
    answerId: string,
    reactions: Record<ReactionType, number>
  ) => {
    let entry = reactionBatcher.get(roomCode);
    if (!entry) {
      entry = { updates: new Map(), timer: null };
      reactionBatcher.set(roomCode, entry);
    }
    entry.updates.set(answerId, reactions);

    if (!entry.timer) {
      entry.timer = setTimeout(() => {
        entry!.timer = null;
        const batch = Array.from(entry!.updates.entries()).map(
          ([id, counts]) => ({ answerId: id, reactions: counts })
        );
        entry!.updates.clear();
        if (batch.length > 0) {
          io.to(`room:${roomCode}`).emit("room:reactionsBatch", batch);
          io.to(`mod:${roomCode}`).emit("room:reactionsBatch", batch);
        }
      }, REACTION_BATCH_MS);
    }
  };

  const flushCounts = (roomCode: string) => {
    const delta = store.getCountsDelta(roomCode);
    if (!delta) return;
    io.to(`room:${roomCode}`).emit("room:counts", delta);
    io.to(`mod:${roomCode}`).emit("room:counts", delta);
    io.to(`mod:${roomCode}`).emit(
      "mod:participants",
      store.getParticipantsForModerator(roomCode)
    );
  };

  const scheduleCountsBroadcast = (roomCode: string) => {
    const now = Date.now();
    const entry = countsCoalescer.get(roomCode) ?? { lastSent: 0, timer: null };
    const elapsed = now - entry.lastSent;

    if (elapsed >= COUNTS_COALESCE_MS) {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.lastSent = now;
      countsCoalescer.set(roomCode, entry);
      flushCounts(roomCode);
    } else if (!entry.timer) {
      entry.timer = setTimeout(() => {
        entry.timer = null;
        entry.lastSent = Date.now();
        flushCounts(roomCode);
      }, COUNTS_COALESCE_MS - elapsed);
      countsCoalescer.set(roomCode, entry);
    }
  };

  // Full snapshot sync — used ONLY on phase transitions, new questions, config changes, and endRoom
  const broadcastFullRoomSync = (roomCode: string) => {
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

  const store = new RoomStore(
    {
      onFullRoomSync: (roomCode) => {
        broadcastFullRoomSync(roomCode);
      },
      onCountsChanged: (roomCode) => {
        scheduleCountsBroadcast(roomCode);
      },
      onTimerChanged: (roomCode, delta) => {
        io.to(`room:${roomCode}`).emit("room:timer", delta);
        io.to(`mod:${roomCode}`).emit("room:timer", delta);
      },
      onReactionChanged: (roomCode, delta) => {
        scheduleReactionBatch(roomCode, delta.answerId, delta.reactions);
      },
      onCommentAdded: (roomCode, delta) => {
        io.to(`room:${roomCode}`).emit("room:commentAdded", delta);
        io.to(`mod:${roomCode}`).emit("room:commentAdded", delta);
      },
      onAnswerHighlighted: (roomCode, delta) => {
        io.to(`room:${roomCode}`).emit("room:answerHighlighted", delta);
        io.to(`mod:${roomCode}`).emit("room:answerHighlighted", delta);
      },
      onAnswerRemoved: (roomCode, delta) => {
        io.to(`room:${roomCode}`).emit("room:answerRemoved", delta);
        io.to(`mod:${roomCode}`).emit("room:answerRemoved", delta);
      },
      onCommentRemoved: (roomCode, delta) => {
        io.to(`room:${roomCode}`).emit("room:commentRemoved", delta);
        io.to(`mod:${roomCode}`).emit("room:commentRemoved", delta);
      },
      onModAnswerPreview: (roomCode, delta) => {
        io.to(`mod:${roomCode}`).emit("mod:answerPreview", delta);
      },
      onModReportsChanged: (roomCode, reports) => {
        io.to(`mod:${roomCode}`).emit("mod:reports", reports);
      },
      onModParticipantsChanged: (roomCode, participants) => {
        io.to(`mod:${roomCode}`).emit("mod:participants", participants);
      },
      onParticipantRestricted: (roomCode, sessionId, restricted) => {
        const sids = store.getSocketIdsForParticipant(roomCode, sessionId);
        for (const sid of sids) {
          io.to(sid).emit("participant:restricted", { restricted });
        }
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
    for (const [code, entry] of countsCoalescer.entries()) {
      if (!store.hasRoom(code)) {
        if (entry.timer) clearTimeout(entry.timer);
        countsCoalescer.delete(code);
      }
    }
    for (const [code, entry] of reactionBatcher.entries()) {
      if (!store.hasRoom(code)) {
        if (entry.timer) clearTimeout(entry.timer);
        reactionBatcher.delete(code);
      }
    }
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

  const checkLimit = (key: string, max: number, windowMs: number) =>
    !rateLimitsEnabled || limiter.check(key, max, windowMs);

  io.on("connection", (socket) => {
    // -----------------------------------------------------------------------
    // Moderator Events (Direct in pilot; optional single secret host link for main event)
    // -----------------------------------------------------------------------
    socket.on(
      "moderator:createRoom",
      (
        payload: { hostSecret?: string; isDemo?: boolean } | undefined,
        ack?: (res: AckResult<{ roomCode: string; moderatorToken: string; snapshot: unknown }>) => void
      ) => {
        if (!checkLimit(`create:${socket.id}`, 10, 60_000)) {
          return reply(ack, {
            ok: false,
            error: "Çok fazla oda oluşturma denemesi. Lütfen biraz bekle.",
          });
        }

        // If MODERATOR_JOIN_SECRET is configured for main event, verify secret link token
        if (hostSecret && !safeTokenEqual(payload?.hostSecret, hostSecret)) {
          return reply(ack, {
            ok: false,
            code: "HOST_LINK_REQUIRED",
            error:
              "Oda oluşturmak için program ekibinin paylaştığı moderatör bağlantısını kullanmalısın.",
          });
        }

        leavePreviousSocketRoom(socket);
        const { roomCode, moderatorToken } = store.createRoom({
          isDemo: Boolean(payload?.isDemo),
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
        if (!snap) {
          return reply(ack, {
            ok: false,
            code: "UNAUTHORIZED",
            error: "Moderatör oturumu doğrulanamadı veya oda süresi doldu.",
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
      if (!roomCode || !token || !store.verifyModerator(roomCode, token)) {
        return reply(ack, {
          ok: false,
          code: "UNAUTHORIZED",
          error: "Bu işlem için bu odanın moderatörü olmalısın.",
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
          action: TimerControlAction;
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
        if (!checkLimit(`join:${socket.id}`, 15, 60_000)) {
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
      (
        payload: { text?: string } | undefined,
        ack?: (res: AckResult<{ answerText?: string }>) => void
      ) => {
        const meta = socketMeta.get(socket.id);
        if (!meta || meta.role !== "participant" || !meta.roomCode || !meta.sessionId) {
          return reply(ack, { ok: false, error: "Önce bir odaya katılmalısın." });
        }

        if (!checkLimit(`answer:${meta.sessionId}`, 5, 30_000)) {
          return reply(ack, { ok: false, error: "Çok hızlı istek gönderiyorsun." });
        }

        const res = store.submitAnswer(meta.roomCode, meta.sessionId, payload?.text ?? "");
        if (!res.ok) return reply(ack, { ok: false, error: res.error });
        return reply(ack, { ok: true, data: { answerText: res.answerText } });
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

        if (!checkLimit(`react:${meta.sessionId}`, 30, 10_000)) {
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

        if (!checkLimit(`comment:${meta.sessionId}`, 6, 30_000)) {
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

        if (!checkLimit(`report:${meta.sessionId}`, 8, 60_000)) {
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

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      app: "Let's Connect!",
      activeRooms: store.getActiveRoomCount(),
      uptimeSec: Math.round(process.uptime()),
      hostLinkRequired: Boolean(hostSecret),
    });
  });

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
    for (const entry of countsCoalescer.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    countsCoalescer.clear();
    for (const entry of reactionBatcher.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    reactionBatcher.clear();
    store.destroyAll();
    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return { app, httpServer, io, store, close };
}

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
  });

  const graceful = () => {
    server.close().finally(() => process.exit(0));
  };
  process.on("SIGINT", graceful);
  process.on("SIGTERM", graceful);
}
