import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import { createAppServer } from "../server/index.ts";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
  ReactionType,
  RoomTimerDelta,
} from "../shared/types.ts";

/**
 * Automated virtual-user load testing suite for Let's Connect!
 *
 * Scenarios covered:
 *   1) Single room: 100 concurrent virtual users (join burst, 100 simultaneous answers,
 *      timer adjustments, full reveal delivery, intensive reactions & comments, reconnect)
 *   2) Multi-room target: 700 concurrent users across 7 rooms (7 x 100) + isolation check
 *   3) Capacity boundary: 1,000 concurrent users across 10 rooms (10 x 100)
 *   4) Continuous soak test: --soak-minutes=20 (default 1 min for quick verification)
 *
 * Usage:
 *   npx tsx tests/load-suite.ts
 *   npx tsx tests/load-suite.ts --soak-minutes=20
 */

const REACTIONS: ReactionType[] = ["heart", "sparkle", "clap", "bulb", "smile"];

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(1));
}

function summarizeLatencies(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    count: sorted.length,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(1)) : 0,
  };
}

function emitTimed<T = Record<string, never>>(
  socket: Socket,
  event: string,
  payload?: unknown,
  timeoutMs = 15_000
): Promise<{ res: AckResult<T>; latencyMs: number }> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve({
        res: { ok: false, error: "ACK_TIMEOUT" },
        latencyMs: performance.now() - t0,
      });
    }, timeoutMs);

    socket.emit(event, payload, (res: AckResult<T>) => {
      clearTimeout(timer);
      resolve({ res, latencyMs: performance.now() - t0 });
    });
  });
}

function connectSocket(url: string, timeoutMs = 15_000): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = createClient(url, {
      transports: ["websocket"],
      reconnection: false,
      timeout: timeoutMs,
    });
    const timer = setTimeout(() => {
      s.disconnect();
      reject(new Error("CONNECT_TIMEOUT"));
    }, timeoutMs);
    s.once("connect", () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.once("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function runScenario(opts: {
  name: string;
  rooms: number;
  usersPerRoom: number;
  reactionsPerUser: number;
  commentsRatio: number;
  testReconnectAndTimer: boolean;
}) {
  const srv = createAppServer({
    serveStatic: false,
    disableRateLimits: true,
  });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;

  const cpuBefore = process.cpuUsage();
  const wallStart = performance.now();

  const allSockets: Socket[] = [];
  const joinLatencies: number[] = [];
  const answerLatencies: number[] = [];
  const reactionLatencies: number[] = [];
  const commentLatencies: number[] = [];

  let connectErrors = 0;
  let joinOk = 0;
  let joinFail = 0;
  let answerOk = 0;
  let answerFail = 0;
  let dupRejected = 0;
  let reactionOk = 0;
  let reactionFail = 0;
  let commentOk = 0;
  let commentFail = 0;
  let revealDelivered = 0;
  let revealTotalExpected = 0;
  let timerDelivered = 0;
  let timerExpected = 0;
  let reconnectOk = 0;
  let reconnectExpected = 0;
  let isolationLeaks = 0;

  interface VirtualUser {
    socket: Socket;
    reconnectToken: string;
    roomCode: string;
    latestRevealedCount: number;
    receivedTimerUpdate: boolean;
    sawForeignRoomAnswer: boolean;
  }

  interface VirtualRoom {
    index: number;
    mod: Socket;
    code: string;
    token: string;
    users: VirtualUser[];
  }

  try {
    const rooms: VirtualRoom[] = [];

    // 1. Create rooms
    for (let r = 0; r < opts.rooms; r++) {
      const mod = await connectSocket(url);
      allSockets.push(mod);
      const { res } = await emitTimed<{
        roomCode: string;
        moderatorToken: string;
        snapshot: ModeratorRoomSnapshot;
      }>(mod, "moderator:createRoom", {});
      if (!res.ok || !res.data) throw new Error(`Room ${r} creation failed`);
      rooms.push({
        index: r,
        mod,
        code: res.data.roomCode,
        token: res.data.moderatorToken,
        users: [],
      });
    }

    // 2. Concurrent virtual user joins (batched in waves of 100 sockets to mimic realistic burst)
    for (const room of rooms) {
      const joined = await Promise.all(
        Array.from({ length: opts.usersPerRoom }, async () => {
          try {
            const s = await connectSocket(url);
            allSockets.push(s);
            const vu: VirtualUser = {
              socket: s,
              reconnectToken: "",
              roomCode: room.code,
              latestRevealedCount: 0,
              receivedTimerUpdate: false,
              sawForeignRoomAnswer: false,
            };

            s.on("participant:state", (snap: ParticipantRoomSnapshot) => {
              if (snap.phase === "discover") {
                const answers = snap.revealedQuestions[0]?.answers ?? [];
                vu.latestRevealedCount = answers.length;
                for (const a of answers) {
                  if (!a.text.startsWith(`R${room.index}-`)) {
                    vu.sawForeignRoomAnswer = true;
                  }
                }
              }
            });

            s.on("room:timer", (_delta: RoomTimerDelta) => {
              vu.receivedTimerUpdate = true;
            });

            const { res, latencyMs } = await emitTimed<{
              reconnectToken: string;
            }>(s, "participant:joinRoom", { roomCode: room.code });
            joinLatencies.push(latencyMs);

            if (res.ok && res.data) {
              joinOk++;
              vu.reconnectToken = res.data.reconnectToken;
              return vu;
            } else {
              joinFail++;
              return null;
            }
          } catch {
            connectErrors++;
            return null;
          }
        })
      );
      room.users = joined.filter((u): u is VirtualUser => u !== null);
    }

    // 3. Start all rooms simultaneously
    await Promise.all(
      rooms.map((r) =>
        emitTimed(r.mod, "moderator:startGame", {
          roomCode: r.code,
          moderatorToken: r.token,
        })
      )
    );

    // 4. Simultaneous answer submission across all users
    await Promise.all(
      rooms.flatMap((r) =>
        r.users.map(async (u, uIdx) => {
          const { res, latencyMs } = await emitTimed(
            u.socket,
            "participant:submitAnswer",
            { text: `R${r.index}-U${uIdx} ortak ilgi alanimiz teknoloji ve ogrenmek!` }
          );
          answerLatencies.push(latencyMs);
          if (res.ok) answerOk++;
          else answerFail++;
        })
      )
    );

    // Verify duplicate answer prevention on sample users
    const dupSample = rooms[0]?.users.slice(0, 10) ?? [];
    await Promise.all(
      dupSample.map(async (u) => {
        const { res } = await emitTimed(u.socket, "participant:submitAnswer", {
          text: "Mükerrer deneme",
        });
        if (!res.ok) dupRejected++;
      })
    );

    // 5. Optional timer control check (+15s & -15s)
    if (opts.testReconnectAndTimer && rooms[0]) {
      timerExpected = rooms[0].users.length;
      await emitTimed(rooms[0].mod, "moderator:controlTimer", {
        roomCode: rooms[0].code,
        moderatorToken: rooms[0].token,
        action: "add15",
      });
      await emitTimed(rooms[0].mod, "moderator:controlTimer", {
        roomCode: rooms[0].code,
        moderatorToken: rooms[0].token,
        action: "sub15",
      });
      await new Promise((r) => setTimeout(r, 150));
      timerDelivered = rooms[0].users.filter((u) => u.receivedTimerUpdate).length;
    }

    // 6. Reveal answers to all rooms
    await Promise.all(
      rooms.map((r) =>
        emitTimed(r.mod, "moderator:setPhase", {
          roomCode: r.code,
          moderatorToken: r.token,
          phase: "discover",
        })
      )
    );
    // Allow broadcast flush
    await new Promise((r) => setTimeout(r, 350));

    for (const r of rooms) {
      const expectedAnswers = r.users.length;
      for (const u of r.users) {
        revealTotalExpected++;
        if (u.latestRevealedCount === expectedAnswers) revealDelivered++;
        if (u.sawForeignRoomAnswer) isolationLeaks++;
      }
    }

    // 7. Intensive emoji reactions & threaded comments
    await Promise.all(
      rooms.flatMap((r) => {
        const snap = srv.store.getModeratorSnapshot(r.code, r.token);
        const answerIds = (snap?.allQuestionsData[0]?.answers ?? []).map((a) => a.id);
        if (answerIds.length === 0) return [];

        return r.users.map(async (u, uIdx) => {
          for (let k = 0; k < opts.reactionsPerUser; k++) {
            const targetId = answerIds[(uIdx + k) % answerIds.length];
            const reaction = REACTIONS[(uIdx + k) % REACTIONS.length];
            const { res, latencyMs } = await emitTimed(
              u.socket,
              "participant:toggleReaction",
              { answerId: targetId, reaction }
            );
            reactionLatencies.push(latencyMs);
            if (res.ok) reactionOk++;
            else reactionFail++;
          }

          if (uIdx < Math.round(r.users.length * opts.commentsRatio)) {
            const targetId = answerIds[(uIdx + 1) % answerIds.length];
            const { res, latencyMs } = await emitTimed(
              u.socket,
              "participant:addComment",
              { answerId: targetId, text: `Harika cevap, katiliyorum #${uIdx}!` }
            );
            commentLatencies.push(latencyMs);
            if (res.ok) commentOk++;
            else commentFail++;
          }
        });
      })
    );

    // 8. Disconnect & Reconnect resilience check
    if (opts.testReconnectAndTimer && rooms[0]) {
      const sample = rooms[0].users.slice(0, 20);
      reconnectExpected = sample.length;
      for (const u of sample) u.socket.disconnect();
      await new Promise((r) => setTimeout(r, 120));

      await Promise.all(
        sample.map(async (u) => {
          const fresh = await connectSocket(url);
          allSockets.push(fresh);
          const { res } = await emitTimed<{ snapshot: ParticipantRoomSnapshot }>(
            fresh,
            "participant:joinRoom",
            { roomCode: u.roomCode, reconnectToken: u.reconnectToken }
          );
          if (res.ok && res.data?.snapshot.phase === "discover") {
            reconnectOk++;
          }
        })
      );
    }

    // 9. End all rooms and verify cleanup
    await Promise.all(
      rooms.map((r) =>
        emitTimed(r.mod, "moderator:endRoom", {
          roomCode: r.code,
          moderatorToken: r.token,
        })
      )
    );

    const wallMs = performance.now() - wallStart;
    const cpuDelta = process.cpuUsage(cpuBefore);
    const cpuTotalMs = (cpuDelta.user + cpuDelta.system) / 1000;
    const cpuPct = Number(((cpuTotalMs / wallMs) * 100).toFixed(1));
    const mem = process.memoryUsage();
    const totalTarget = opts.rooms * opts.usersPerRoom;

    return {
      scenario: opts.name,
      rooms: opts.rooms,
      targetUsers: totalTarget,
      connectSuccessPct: Number(((joinOk / totalTarget) * 100).toFixed(2)),
      connectErrors,
      joinFail,
      joinLatency: summarizeLatencies(joinLatencies),
      answers: { ok: answerOk, fail: answerFail, dupRejected, ...summarizeLatencies(answerLatencies) },
      revealDeliveryPct: Number(((revealDelivered / Math.max(1, revealTotalExpected)) * 100).toFixed(2)),
      isolationLeaks,
      reactions: { ok: reactionOk, fail: reactionFail, ...summarizeLatencies(reactionLatencies) },
      comments: { ok: commentOk, fail: commentFail, ...summarizeLatencies(commentLatencies) },
      ...(opts.testReconnectAndTimer
        ? {
            timerDeliveryPct: Number(((timerDelivered / Math.max(1, timerExpected)) * 100).toFixed(2)),
            reconnectSuccessPct: Number(((reconnectOk / Math.max(1, reconnectExpected)) * 100).toFixed(2)),
          }
        : {}),
      cpuUtilizationPct: cpuPct,
      rssMemoryMB: Number((mem.rss / 1024 / 1024).toFixed(1)),
      heapUsedMB: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
      elapsedMs: Math.round(wallMs),
    };
  } finally {
    for (const s of allSockets) s.disconnect();
    await srv.close();
  }
}

async function runSoakTest(durationMinutes: number, usersCount = 60) {
  const srv = createAppServer({ serveStatic: false, disableRateLimits: true });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;
  const sockets: Socket[] = [];

  const startMs = Date.now();
  const endMs = startMs + durationMinutes * 60_000;
  let roundsCompleted = 0;
  let opsOk = 0;
  let opsFail = 0;
  const heapSamplesMB: number[] = [];

  try {
    const mod = await connectSocket(url);
    sockets.push(mod);
    const created = await emitTimed<{ roomCode: string; moderatorToken: string }>(
      mod,
      "moderator:createRoom",
      {}
    );
    let roomCode = created.res.data!.roomCode;
    let modToken = created.res.data!.moderatorToken;

    const users = await Promise.all(
      Array.from({ length: usersCount }, async () => {
        const s = await connectSocket(url);
        sockets.push(s);
        const j = await emitTimed<{ reconnectToken: string }>(
          s,
          "participant:joinRoom",
          { roomCode }
        );
        if (j.res.ok) opsOk++;
        else opsFail++;
        return { socket: s, reconnectToken: j.res.data?.reconnectToken ?? "" };
      })
    );

    await emitTimed(mod, "moderator:startGame", { roomCode, moderatorToken: modToken });

    while (Date.now() < endMs) {
      // Simulate answers
      await Promise.all(
        users.map(async (u, idx) => {
          const r = await emitTimed(u.socket, "participant:submitAnswer", {
            text: `Soak tur ${roundsCompleted + 1} cevap ${idx}`,
          });
          if (r.res.ok) opsOk++;
          else opsFail++;
        })
      );

      // Reveal & interact
      await emitTimed(mod, "moderator:setPhase", {
        roomCode,
        moderatorToken: modToken,
        phase: "discover",
      });

      const snap = srv.store.getModeratorSnapshot(roomCode, modToken);
      const qData = snap?.allQuestionsData[snap.currentQuestionIndex];
      const firstAnsId = qData?.answers[0]?.id;
      if (firstAnsId) {
        await Promise.all(
          users.slice(0, 20).map(async (u, i) => {
            const r1 = await emitTimed(u.socket, "participant:toggleReaction", {
              answerId: firstAnsId,
              reaction: REACTIONS[i % REACTIONS.length],
            });
            if (r1.res.ok) opsOk++;
            else opsFail++;
          })
        );
      }

      // Timer nudge + share + next or restart room after 5 questions
      await emitTimed(mod, "moderator:controlTimer", {
        roomCode,
        moderatorToken: modToken,
        action: "add15",
      });
      await emitTimed(mod, "moderator:setPhase", {
        roomCode,
        moderatorToken: modToken,
        phase: "share",
      });

      roundsCompleted++;
      heapSamplesMB.push(Number((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)));

      if (roundsCompleted % 5 === 0) {
        await emitTimed(mod, "moderator:endRoom", { roomCode, moderatorToken: modToken });
        if (Date.now() >= endMs) break;
        // Start a fresh room for continuous multi-session soak
        const nextCreated = await emitTimed<{ roomCode: string; moderatorToken: string }>(
          mod,
          "moderator:createRoom",
          {}
        );
        roomCode = nextCreated.res.data!.roomCode;
        modToken = nextCreated.res.data!.moderatorToken;
        await Promise.all(
          users.map(async (u) => {
            const j = await emitTimed<{ reconnectToken: string }>(
              u.socket,
              "participant:joinRoom",
              { roomCode }
            );
            if (j.res.ok) opsOk++;
            else opsFail++;
          })
        );
        await emitTimed(mod, "moderator:startGame", { roomCode, moderatorToken: modToken });
      } else {
        await emitTimed(mod, "moderator:nextQuestion", { roomCode, moderatorToken: modToken });
      }

      await new Promise((r) => setTimeout(r, 1500));
    }

    return {
      scenario: `Continuous Soak (${durationMinutes} min target, ${usersCount} users)`,
      elapsedSec: Number(((Date.now() - startMs) / 1000).toFixed(1)),
      roundsCompleted,
      opsOk,
      opsFail,
      heapSamplesMB,
    };
  } finally {
    for (const s of sockets) s.disconnect();
    await srv.close();
  }
}

async function main() {
  const soakArg = process.argv.find((a) => a.startsWith("--soak-minutes="));
  const soakMinutes = soakArg ? Number(soakArg.split("=")[1]) : 0;

  if (soakMinutes > 0) {
    const soakResult = await runSoakTest(soakMinutes, 100);
    console.log(JSON.stringify({ soakResult }, null, 2));
    return;
  }

  const results = [];

  results.push(
    await runScenario({
      name: "1. Single Room — 100 Concurrent Users (Full Flow + Timer + Reconnect)",
      rooms: 1,
      usersPerRoom: 100,
      reactionsPerUser: 3,
      commentsRatio: 0.5,
      testReconnectAndTimer: true,
    })
  );

  results.push(
    await runScenario({
      name: "2. Target Event — 700 Concurrent Users (7 Rooms x 100 Users)",
      rooms: 7,
      usersPerRoom: 100,
      reactionsPerUser: 2,
      commentsRatio: 0.25,
      testReconnectAndTimer: false,
    })
  );

  results.push(
    await runScenario({
      name: "3. Capacity Margin — 1,000 Concurrent Users (10 Rooms x 100 Users)",
      rooms: 10,
      usersPerRoom: 100,
      reactionsPerUser: 1,
      commentsRatio: 0.15,
      testReconnectAndTimer: false,
    })
  );

  results.push(await runSoakTest(0.5, 60));

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
