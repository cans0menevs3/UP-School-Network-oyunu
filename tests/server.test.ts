import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import { createAppServer, type AppServerHandle } from "../server/index.ts";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
  RoomCommentAddedDelta,
  RoomReactionDelta,
  RoomTimerDelta,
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

test("Direct room creation, multi-moderator isolation, delta events, flexible timers, reconnection, and cleanup", async (t) => {
  const srv: AppServerHandle = createAppServer({
    serveStatic: false,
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
  const p1 = await connectClient(baseUrl);
  const p2 = await connectClient(baseUrl);
  const pB = await connectClient(baseUrl);
  sockets.push(modA, modB, p1, p2, pB);

  // 1. Two independent moderators create rooms directly (no manual access code required in pilot)
  const createA = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modA, "moderator:createRoom", {});
  assert.equal(createA.ok, true);
  assert.match(createA.data!.roomCode, /^\d{6}$/);
  assert.equal(createA.data!.snapshot.totalQuestions, 5);

  const createB = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modB, "moderator:createRoom", {});
  assert.equal(createB.ok, true);
  assert.notEqual(createA.data!.roomCode, createB.data!.roomCode);

  const roomA = createA.data!.roomCode;
  const tokenA = createA.data!.moderatorToken;
  const roomB = createB.data!.roomCode;
  const tokenB = createB.data!.moderatorToken;

  // 2. Students join Room A & Room B -> lobbyPeers populated for waiting room avatars
  const join1 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p1, "participant:joinRoom", { roomCode: roomA });
  assert.equal(join1.ok, true);
  assert.equal(join1.data!.snapshot.lobbyPeers.length, 1);

  const join2 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p2, "participant:joinRoom", { roomCode: roomA });
  assert.equal(join2.ok, true);
  assert.equal(join2.data!.snapshot.connectedCount, 2);
  assert.equal(join2.data!.snapshot.lobbyPeers.length, 2);

  const joinB = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(pB, "participant:joinRoom", { roomCode: roomB });
  assert.equal(joinB.ok, true);
  assert.equal(joinB.data!.snapshot.connectedCount, 1);

  // 3. Cross-room moderator isolation
  const crossMod = await emitAsync(modB, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: tokenB,
  });
  assert.equal(crossMod.ok, false);
  assert.equal(crossMod.code, "UNAUTHORIZED");

  // 4. Start Room A -> synchronized question & timer
  const p1Start = waitForEvent<ParticipantRoomSnapshot>(
    p1,
    "participant:state",
    (s) => s.phase === "answering"
  );
  const p2Start = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "answering"
  );
  await emitAsync(modA, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  const [s1, s2] = await Promise.all([p1Start, p2Start]);
  assert.equal(s1.currentQuestion?.text, s2.currentQuestion?.text);
  assert.equal(s1.timer.endsAt, s2.timer.endsAt);

  // 5. Flexible timer controls: +15s, -15s, pause, resume emit lightweight room:timer deltas
  const timerAddPromise = waitForEvent<RoomTimerDelta>(p1, "room:timer");
  const addRes = await emitAsync(modA, "moderator:controlTimer", {
    roomCode: roomA,
    moderatorToken: tokenA,
    action: "add15",
  });
  assert.equal(addRes.ok, true);
  const addedTimer = await timerAddPromise;
  assert.ok((addedTimer.timer.endsAt ?? 0) > (s1.timer.endsAt ?? 0));

  const timerSubPromise = waitForEvent<RoomTimerDelta>(p1, "room:timer");
  const subRes = await emitAsync(modA, "moderator:controlTimer", {
    roomCode: roomA,
    moderatorToken: tokenA,
    action: "sub15",
  });
  assert.equal(subRes.ok, true);
  const subbedTimer = await timerSubPromise;
  assert.ok((subbedTimer.timer.endsAt ?? 0) < (addedTimer.timer.endsAt ?? 0));

  // 6. Submit answer -> stays hidden from p2, duplicate prevented
  const ansRes = await emitAsync(p1, "participant:submitAnswer", {
    text: "Zamanı durdurup kitap okumak isterdim!",
  });
  assert.equal(ansRes.ok, true);

  const dupRes = await emitAsync(p1, "participant:submitAnswer", {
    text: "İkinci deneme",
  });
  assert.equal(dupRes.ok, false);

  const p2SnapBeforeReveal = srv.store.getParticipantSnapshot(
    roomA,
    join2.data!.sessionId
  );
  assert.equal(p2SnapBeforeReveal?.revealedQuestions.length, 0);

  // 7. Reveal answers -> p2 gets revealed card; reactions & comments broadcast via delta events
  const p2Reveal = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "discover"
  );
  await emitAsync(modA, "moderator:setPhase", {
    roomCode: roomA,
    moderatorToken: tokenA,
    phase: "discover",
  });
  const revealed = await p2Reveal;
  const answerId = revealed.revealedQuestions[0].answers[0].id;

  // Room B still has zero data from Room A
  const roomBSnap = srv.store.getParticipantSnapshot(roomB, joinB.data!.sessionId);
  assert.equal(roomBSnap?.phase, "lobby");
  assert.equal(roomBSnap?.revealedQuestions.length, 0);

  const reactDeltaPromise = waitForEvent<
    Array<{ answerId: string; reactions: Record<string, number> }>
  >(p1, "room:reactionsBatch", (batch) =>
    batch.some((item) => item.answerId === answerId)
  );
  await emitAsync(p2, "participant:toggleReaction", {
    answerId,
    reaction: "heart",
  });
  const reactBatch = await reactDeltaPromise;
  const reactItem = reactBatch.find((item) => item.answerId === answerId);
  assert.equal(reactItem?.reactions.heart, 1);

  const commentDeltaPromise = waitForEvent<RoomCommentAddedDelta>(
    p1,
    "room:commentAdded",
    (d) => d.answerId === answerId
  );
  await emitAsync(p2, "participant:addComment", {
    answerId,
    text: "Çok güzel bir fikir!",
  });
  const commentDelta = await commentDeltaPromise;
  assert.equal(commentDelta.comment.text, "Çok güzel bir fikir!");

  // 8. Reconnection preserves identity
  const savedNick = join1.data!.snapshot.me.nickname;
  const savedToken = join1.data!.reconnectToken;
  p1.disconnect();

  const p1Back = await connectClient(baseUrl);
  sockets.push(p1Back);
  const rejoin = await emitAsync<{ snapshot: ParticipantRoomSnapshot }>(
    p1Back,
    "participant:joinRoom",
    { roomCode: roomA, reconnectToken: savedToken }
  );
  assert.equal(rejoin.ok, true);
  assert.equal(rejoin.data!.snapshot.me.nickname, savedNick);
  assert.equal(rejoin.data!.snapshot.revealedQuestions[0].answers[0].comments.length, 1);

  // 9. End session -> celebration state, comments locked, data wiped, expiration sweeps
  const endedPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "ended"
  );
  await emitAsync(modA, "moderator:endRoom", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  const ended = await endedPromise;
  assert.equal(ended.phase, "ended");
  assert.equal(ended.revealedQuestions.length, 0);

  const lateComment = await emitAsync(p2, "participant:addComment", {
    answerId,
    text: "Geç yorum",
  });
  assert.equal(lateComment.ok, false);

  const swept = srv.store.sweepExpiredRooms(Date.now() + 5000);
  assert.equal(swept, 2);
  assert.equal(srv.store.getActiveRoomCount(), 0);
});

test("Optional main-event secret host link mode blocks direct creation without link secret", async (t) => {
  const srv = createAppServer({
    serveStatic: false,
    moderatorJoinSecret: "up-event-secret-2027",
  });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, "127.0.0.1", resolve));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const client = await connectClient(baseUrl);
  t.after(async () => {
    client.disconnect();
    await srv.close();
  });

  const denied = await emitAsync(client, "moderator:createRoom", {});
  assert.equal(denied.ok, false);
  assert.equal(denied.code, "HOST_LINK_REQUIRED");

  const allowed = await emitAsync<{ roomCode: string }>(
    client,
    "moderator:createRoom",
    { hostSecret: "up-event-secret-2027" }
  );
  assert.equal(allowed.ok, true);
  assert.match(allowed.data!.roomCode, /^\d{6}$/);
});
