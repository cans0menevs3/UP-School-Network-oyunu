import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import { createAppServer, type AppServerHandle } from "../server/index.ts";
import {
  ModeratorAuthService,
  createHashedRecord,
} from "../server/moderatorAuth.ts";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
} from "../shared/types.ts";

function emitAsync<T = Record<string, never>>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<AckResult<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: AckResult<T>) => resolve(res));
  });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate?: (data: T) => boolean,
  timeoutMs = 4000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Timed out waiting for event "${event}"`));
    }, timeoutMs);

    const listener = (data: T) => {
      if (!predicate || predicate(data)) {
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(data);
      }
    };
    socket.on(event, listener);
  });
}

async function connectClient(url: string): Promise<Socket> {
  const client = createClient(url, {
    transports: ["websocket"],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    client.once("connect", () => resolve());
    client.once("connect_error", reject);
  });
  return client;
}

test("Moderator access code auth, revocation, multi-moderator isolation, and full multiplayer flow", async (t) => {
  const modARec = createHashedRecord("Ekip Üyesi A", "UPS-TEST-AAAA");
  const modBRec = createHashedRecord("Moderatör B", "UPS-TEST-BBBB");
  const revokedRec = createHashedRecord("İptal Edilen", "UPS-TEST-CCCC");
  revokedRec.record.active = false;

  const auth = new ModeratorAuthService({
    initialRecords: [modARec.record, modBRec.record, revokedRec.record],
  });

  const srv: AppServerHandle = createAppServer({
    serveStatic: false,
    moderatorAuth: auth,
    storeConfig: {
      roomInactivityTtlMs: 2000,
      roomMaxLifetimeMs: 60_000,
      endedTombstoneTtlMs: 500,
    },
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const sockets: Socket[] = [];
  t.after(async () => {
    for (const s of sockets) s.disconnect();
    await srv.close();
  });

  const modA = await connectClient(baseUrl);
  const modB = await connectClient(baseUrl);
  const intruder = await connectClient(baseUrl);
  const p1 = await connectClient(baseUrl);
  const p2 = await connectClient(baseUrl);
  const pB = await connectClient(baseUrl);
  sockets.push(modA, modB, intruder, p1, p2, pB);

  // 0. Unauthorized / missing / revoked moderator access codes MUST be rejected
  const noCodeRes = await emitAsync(intruder, "moderator:createRoom", {});
  assert.equal(noCodeRes.ok, false);
  assert.equal(noCodeRes.code, "INVALID_ACCESS_CODE");

  const wrongCodeRes = await emitAsync(intruder, "moderator:createRoom", {
    accessCode: "UPS-FAKE-9999",
  });
  assert.equal(wrongCodeRes.ok, false);
  assert.equal(wrongCodeRes.code, "INVALID_ACCESS_CODE");

  const revokedCodeRes = await emitAsync(intruder, "moderator:createRoom", {
    accessCode: revokedRec.plainCode,
  });
  assert.equal(revokedCodeRes.ok, false);
  assert.equal(revokedCodeRes.code, "INVALID_ACCESS_CODE");

  // 1. Two distinct authorized moderators create independent rooms with separate 6-digit room codes
  const createA = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modA, "moderator:createRoom", {
    accessCode: modARec.plainCode,
    isDemo: false,
  });
  assert.equal(createA.ok, true);
  assert.match(createA.data!.roomCode, /^\d{6}$/);
  assert.notEqual(createA.data!.roomCode, modARec.plainCode);
  assert.equal(createA.data!.snapshot.totalQuestions, 5);

  const createB = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modB, "moderator:createRoom", {
    accessCode: modBRec.plainCode,
    isDemo: false,
  });
  assert.equal(createB.ok, true);
  assert.notEqual(createA.data!.roomCode, createB.data!.roomCode);

  const roomA = createA.data!.roomCode;
  const tokenA = createA.data!.moderatorToken;
  const roomB = createB.data!.roomCode;
  const tokenB = createB.data!.moderatorToken;

  // Normal room MUST reject demo seeding
  const seedOnNormal = await emitAsync(modA, "moderator:seedDemo", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  assert.equal(seedOnNormal.ok, false);

  // 2. Multiple students join Room A; another joins Room B using ONLY 6-digit room codes
  const join1 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p1, "participant:joinRoom", { roomCode: roomA });
  assert.equal(join1.ok, true);
  assert.equal(join1.data!.snapshot.phase, "lobby");

  const join2 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p2, "participant:joinRoom", { roomCode: roomA });
  assert.equal(join2.ok, true);
  assert.notEqual(join1.data!.snapshot.me.nickname, join2.data!.snapshot.me.nickname);
  assert.equal(join2.data!.snapshot.connectedCount, 2);

  const joinB = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(pB, "participant:joinRoom", { roomCode: roomB });
  assert.equal(joinB.ok, true);
  assert.equal(joinB.data!.snapshot.connectedCount, 1);

  // 3. Cross-room & participant moderator command rejection
  const unauthStart = await emitAsync(p1, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: "fake-token",
  });
  assert.equal(unauthStart.ok, false);
  assert.equal(unauthStart.code, "UNAUTHORIZED");

  const crossModAttempt = await emitAsync(modB, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: tokenB,
  });
  assert.equal(crossModAttempt.ok, false);
  assert.equal(crossModAttempt.code, "UNAUTHORIZED");

  // 4. Start both Room A and Room B independently
  const p1StartPromise = waitForEvent<ParticipantRoomSnapshot>(
    p1,
    "participant:state",
    (s) => s.phase === "answering"
  );
  const p2StartPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "answering"
  );

  const startA = await emitAsync(modA, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  assert.equal(startA.ok, true);

  const startB = await emitAsync(modB, "moderator:startGame", {
    roomCode: roomB,
    moderatorToken: tokenB,
  });
  assert.equal(startB.ok, true);

  const [p1Live, p2Live] = await Promise.all([p1StartPromise, p2StartPromise]);
  assert.equal(p1Live.currentQuestion?.text, p2Live.currentQuestion?.text);
  assert.equal(p1Live.timer.endsAt, p2Live.timer.endsAt);

  // 5. Submit answers in Room A and Room B simultaneously -> strict room isolation + Phase 1 secrecy
  const ansA = await emitAsync(p1, "participant:submitAnswer", {
    text: "Oda A gizli cevabı: zamanı durdurmak isterdim!",
  });
  assert.equal(ansA.ok, true);

  const ansB = await emitAsync(pB, "participant:submitAnswer", {
    text: "Oda B gizli cevabı: ışınlanmak isterdim!",
  });
  assert.equal(ansB.ok, true);

  // Reveal Room A -> p2 sees ONLY Room A's answer, NEVER Room B's
  const p2DiscoverPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "discover"
  );
  await emitAsync(modA, "moderator:setPhase", {
    roomCode: roomA,
    moderatorToken: tokenA,
    phase: "discover",
  });
  const p2Discover = await p2DiscoverPromise;
  assert.equal(p2Discover.revealedQuestions[0].answers.length, 1);
  assert.match(p2Discover.revealedQuestions[0].answers[0].text, /Oda A/);

  // Room B is still in answering phase and has zero revealed answers
  const roomBSnap = srv.store.getParticipantSnapshot(roomB, joinB.data!.sessionId);
  assert.equal(roomBSnap?.phase, "answering");
  assert.equal(roomBSnap?.revealedQuestions.length, 0);

  // 6. Reactions & comments in Room A
  const answerIdA = p2Discover.revealedQuestions[0].answers[0].id;
  const p1CommentPromise = waitForEvent<ParticipantRoomSnapshot>(
    p1,
    "participant:state",
    (s) => (s.revealedQuestions[0]?.answers[0]?.comments.length ?? 0) === 1
  );
  await emitAsync(p2, "participant:toggleReaction", {
    answerId: answerIdA,
    reaction: "heart",
  });
  await emitAsync(p2, "participant:addComment", {
    answerId: answerIdA,
    text: "Benim de favorim bu!",
  });
  const p1WithComment = await p1CommentPromise;
  assert.equal(p1WithComment.revealedQuestions[0].answers[0].reactions.heart, 1);

  // 7. Reconnection resilience
  const savedReconnect = join1.data!.reconnectToken;
  const savedNick = join1.data!.snapshot.me.nickname;
  p1.disconnect();
  const p1Back = await connectClient(baseUrl);
  sockets.push(p1Back);
  const rejoin = await emitAsync<{ snapshot: ParticipantRoomSnapshot }>(
    p1Back,
    "participant:joinRoom",
    { roomCode: roomA, reconnectToken: savedReconnect }
  );
  assert.equal(rejoin.ok, true);
  assert.equal(rejoin.data!.snapshot.me.nickname, savedNick);

  // 8. Live revocation of Mod B's access code immediately blocks Mod B's controls & reconnect
  assert.equal(auth.revokeById(modBRec.record.id), true);
  const blockedControl = await emitAsync(modB, "moderator:setPhase", {
    roomCode: roomB,
    moderatorToken: tokenB,
    phase: "discover",
  });
  assert.equal(blockedControl.ok, false);
  assert.equal(blockedControl.code, "UNAUTHORIZED");

  const blockedReconnect = await emitAsync(modB, "moderator:reconnect", {
    roomCode: roomB,
    moderatorToken: tokenB,
  });
  assert.equal(blockedReconnect.ok, false);
  assert.equal(blockedReconnect.code, "UNAUTHORIZED");

  // 9. End Room A -> celebration screen, comments locked, temporary data wiped
  const p2EndedPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "ended"
  );
  const endRes = await emitAsync(modA, "moderator:endRoom", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  assert.equal(endRes.ok, true);

  const p2Ended = await p2EndedPromise;
  assert.equal(p2Ended.phase, "ended");
  assert.equal(p2Ended.revealedQuestions.length, 0);

  const lateComment = await emitAsync(p2, "participant:addComment", {
    answerId: answerIdA,
    text: "Geç yorum",
  });
  assert.equal(lateComment.ok, false);

  // 10. Sweep expired rooms
  const swept = srv.store.sweepExpiredRooms(Date.now() + 5000);
  assert.equal(swept, 2);
  assert.equal(srv.store.getActiveRoomCount(), 0);
});

test("Demo mode works ONLY when explicitly enabled by an authorized moderator", async (t) => {
  const modRec = createHashedRecord("Demo Mod", "UPS-DEMO-1234");
  const auth = new ModeratorAuthService({ initialRecords: [modRec.record] });
  const srv = createAppServer({ serveStatic: false, moderatorAuth: auth });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const mod = await connectClient(baseUrl);
  t.after(async () => {
    mod.disconnect();
    await srv.close();
  });

  const created = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(mod, "moderator:createRoom", {
    accessCode: modRec.plainCode,
    isDemo: true,
  });
  assert.equal(created.ok, true);
  assert.equal(created.data!.snapshot.isDemo, true);

  const started = await emitAsync(mod, "moderator:startGame", {
    roomCode: created.data!.roomCode,
    moderatorToken: created.data!.moderatorToken,
  });
  assert.equal(started.ok, true);

  const snap = srv.store.getModeratorSnapshot(
    created.data!.roomCode,
    created.data!.moderatorToken
  );
  assert.ok((snap?.allQuestionsData[0]?.answers.length ?? 0) >= 3);
});
