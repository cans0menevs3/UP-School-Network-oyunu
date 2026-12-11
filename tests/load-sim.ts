import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import { createAppServer } from "../server/index.ts";
import { ModeratorAuthService, createHashedRecord } from "../server/moderatorAuth.ts";
import type { AckResult, ModeratorRoomSnapshot } from "../shared/types.ts";

/**
 * Local multi-room load simulation script.
 * Usage: npx tsx tests/load-sim.ts [rooms=3] [participantsPerRoom=25]
 */
const ROOMS = Number(process.argv[2] || 3);
const PER_ROOM = Number(process.argv[3] || 25);

function emitAsync<T = Record<string, never>>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<AckResult<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: AckResult<T>) => resolve(res));
  });
}

async function connect(url: string): Promise<Socket> {
  const s = createClient(url, { transports: ["websocket"], reconnection: false });
  await new Promise<void>((resolve, reject) => {
    s.once("connect", () => resolve());
    s.once("connect_error", reject);
  });
  return s;
}

async function main() {
  const modRec = createHashedRecord("Load Test Mod", "UPS-LOAD-TEST");
  const srv = createAppServer({
    serveStatic: false,
    moderatorAuth: new ModeratorAuthService({ initialRecords: [modRec.record] }),
  });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;

  const allSockets: Socket[] = [];
  const tStart = performance.now();

  try {
    const rooms: Array<{ mod: Socket; code: string; token: string; users: Socket[] }> = [];

    for (let r = 0; r < ROOMS; r++) {
      const mod = await connect(url);
      allSockets.push(mod);
      const created = await emitAsync<{
        roomCode: string;
        moderatorToken: string;
        snapshot: ModeratorRoomSnapshot;
      }>(mod, "moderator:createRoom", {
        accessCode: modRec.plainCode,
        isDemo: false,
      });
      if (!created.ok || !created.data) throw new Error("Failed to create room");
      rooms.push({
        mod,
        code: created.data.roomCode,
        token: created.data.moderatorToken,
        users: [],
      });
    }

    // Connect all participants concurrently across rooms
    const tJoinStart = performance.now();
    await Promise.all(
      rooms.map(async (room) => {
        const users = await Promise.all(
          Array.from({ length: PER_ROOM }, async () => {
            const s = await connect(url);
            allSockets.push(s);
            const j = await emitAsync(s, "participant:joinRoom", { roomCode: room.code });
            if (!j.ok) throw new Error(`Join failed: ${j.error}`);
            return s;
          })
        );
        room.users = users;
      })
    );
    const joinMs = Math.round(performance.now() - tJoinStart);

    // Start all rooms
    await Promise.all(
      rooms.map((r) =>
        emitAsync(r.mod, "moderator:startGame", {
          roomCode: r.code,
          moderatorToken: r.token,
        })
      )
    );

    // Every participant submits an answer simultaneously
    const tAnsStart = performance.now();
    let answerOk = 0;
    await Promise.all(
      rooms.flatMap((r, rIdx) =>
        r.users.map(async (u, uIdx) => {
          const res = await emitAsync(u, "participant:submitAnswer", {
            text: `Oda ${rIdx + 1} katılımcı ${uIdx + 1} örnek cevabı: birlikte öğrenmek harika!`,
          });
          if (res.ok) answerOk++;
        })
      )
    );
    const ansMs = Math.round(performance.now() - tAnsStart);

    // Reveal answers in all rooms
    await Promise.all(
      rooms.map((r) =>
        emitAsync(r.mod, "moderator:setPhase", {
          roomCode: r.code,
          moderatorToken: r.token,
          phase: "discover",
        })
      )
    );

    // Reactions & comments burst
    const tReactStart = performance.now();
    let reactOk = 0;
    await Promise.all(
      rooms.flatMap((r) => {
        const snap = srv.store.getModeratorSnapshot(r.code, r.token);
        const firstAnswerId = snap?.allQuestionsData[0]?.answers[0]?.id;
        if (!firstAnswerId) return [];
        return r.users.map(async (u) => {
          const res = await emitAsync(u, "participant:toggleReaction", {
            answerId: firstAnswerId,
            reaction: "heart",
          });
          if (res.ok) reactOk++;
        });
      })
    );
    const reactMs = Math.round(performance.now() - tReactStart);

    const mem = process.memoryUsage();
    const totalMs = Math.round(performance.now() - tStart);

    console.log(
      JSON.stringify(
        {
          rooms: ROOMS,
          participantsPerRoom: PER_ROOM,
          totalParticipants: ROOMS * PER_ROOM,
          joinDurationMs: joinMs,
          answersSubmitted: answerOk,
          answerBurstMs: ansMs,
          reactionsProcessed: reactOk,
          reactionBurstMs: reactMs,
          rssMemoryMB: Number((mem.rss / 1024 / 1024).toFixed(1)),
          heapUsedMB: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
          totalElapsedMs: totalMs,
        },
        null,
        2
      )
    );
  } finally {
    for (const s of allSockets) s.disconnect();
    await srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
