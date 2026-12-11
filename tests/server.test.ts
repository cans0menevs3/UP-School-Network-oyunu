import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { io as createClient, type Socket } from "socket.io-client";
import { createAppServer, type AppServerHandle } from "../server/index.ts";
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

function waitForEvent<T>(socket: Socket, event: string, predicate?: (data: T) => boolean, timeoutMs = 4000): Promise<T> {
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

test("Full real-time multiplayer flow, room isolation, security, reconnection, and cleanup", async (t) => {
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

  // 1. Create two independent rooms
  const createA = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modA, "moderator:createRoom", { isDemo: false });
  assert.equal(createA.ok, true);
  assert.match(createA.data!.roomCode, /^\d{6}$/);
  assert.equal(createA.data!.snapshot.totalQuestions, 5); // Default 5 questions

  const createB = await emitAsync<{
    roomCode: string;
    moderatorToken: string;
    snapshot: ModeratorRoomSnapshot;
  }>(modB, "moderator:createRoom", { isDemo: false });
  assert.equal(createB.ok, true);
  assert.notEqual(createA.data!.roomCode, createB.data!.roomCode);

  const roomA = createA.data!.roomCode;
  const tokenA = createA.data!.moderatorToken;
  const roomB = createB.data!.roomCode;
  const tokenB = createB.data!.moderatorToken;

  // 2. Multiple participants join Room A; another joins Room B
  const join1 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p1, "participant:joinRoom", { roomCode: roomA });
  assert.equal(join1.ok, true);
  assert.equal(join1.data!.snapshot.phase, "lobby");
  assert.ok(join1.data!.snapshot.me.nickname.length > 3);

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

  // 3. Moderator authorization check: participant CANNOT start game or control room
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

  // 4. Start Room A -> both p1 and p2 receive synchronized Question 1 and timer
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

  const startRes = await emitAsync(modA, "moderator:startGame", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  assert.equal(startRes.ok, true);

  const [p1Live, p2Live] = await Promise.all([p1StartPromise, p2StartPromise]);
  assert.equal(p1Live.currentQuestion?.text, p2Live.currentQuestion?.text);
  assert.ok(p1Live.timer.endsAt && p2Live.timer.endsAt);
  assert.equal(p1Live.timer.endsAt, p2Live.timer.endsAt);

  // 5. Privacy & validation: reject links/phone/over-150 chars
  const linkReject = await emitAsync(p1, "participant:submitAnswer", {
    text: "Bana https://insta.me/test adresinden yazın",
  });
  assert.equal(linkReject.ok, false);

  const longReject = await emitAsync(p1, "participant:submitAnswer", {
    text: "a".repeat(151),
  });
  assert.equal(longReject.ok, false);

  // 6. p1 submits valid answer -> MUST remain hidden from p2 during answering phase!
  const p2AfterSubmitPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.submittedCount === 1
  );
  const ans1 = await emitAsync(p1, "participant:submitAnswer", {
    text: "Zamanı durdurup bolca kitap okumak isterdim!",
  });
  assert.equal(ans1.ok, true);

  // Duplicate submission prevented
  const dupAns = await emitAsync(p1, "participant:submitAnswer", {
    text: "İkinci cevap denemesi",
  });
  assert.equal(dupAns.ok, false);

  const p2DuringAnswering = await p2AfterSubmitPromise;
  assert.equal(p2DuringAnswering.revealedQuestions.length, 0);

  // 7. Reconnection resilience: p1 disconnects and reconnects with reconnectToken
  const savedNick = join1.data!.snapshot.me.nickname;
  const savedSessionId = join1.data!.sessionId;
  const savedReconnectToken = join1.data!.reconnectToken;
  p1.disconnect();

  const p1Reconnected = await connectClient(baseUrl);
  sockets.push(p1Reconnected);
  const rejoin1 = await emitAsync<{
    sessionId: string;
    reconnectToken: string;
    snapshot: ParticipantRoomSnapshot;
  }>(p1Reconnected, "participant:joinRoom", {
    roomCode: roomA,
    reconnectToken: savedReconnectToken,
  });
  assert.equal(rejoin1.ok, true);
  assert.equal(rejoin1.data!.sessionId, savedSessionId);
  assert.equal(rejoin1.data!.snapshot.me.nickname, savedNick);
  assert.equal(rejoin1.data!.snapshot.hasSubmittedCurrent, true);
  assert.equal(rejoin1.data!.snapshot.connectedCount, 2); // No duplicate participant!

  // 8. Moderator reveals answers (Phase 2: discover)
  const p2DiscoverPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.phase === "discover"
  );
  const revealRes = await emitAsync(modA, "moderator:setPhase", {
    roomCode: roomA,
    moderatorToken: tokenA,
    phase: "discover",
  });
  assert.equal(revealRes.ok, true);

  const p2Discover = await p2DiscoverPromise;
  assert.equal(p2Discover.revealedQuestions.length, 1);
  assert.equal(p2Discover.revealedQuestions[0].answers.length, 1);
  const revealedAnswerId = p2Discover.revealedQuestions[0].answers[0].id;

  // Verify Room B isolation: Room B is still in lobby and sees zero Room A data
  const roomBSnap = srv.store.getParticipantSnapshot(roomB, joinB.data!.sessionId);
  assert.equal(roomBSnap?.phase, "lobby");
  assert.equal(roomBSnap?.revealedQuestions.length, 0);

  // 9. Reactions & threaded comments appear in real time
  const p1CommentPromise = waitForEvent<ParticipantRoomSnapshot>(
    p1Reconnected,
    "participant:state",
    (s) => (s.revealedQuestions[0]?.answers[0]?.comments.length ?? 0) === 1
  );

  const reactRes = await emitAsync(p2, "participant:toggleReaction", {
    answerId: revealedAnswerId,
    reaction: "heart",
  });
  assert.equal(reactRes.ok, true);

  const commentRes = await emitAsync(p2, "participant:addComment", {
    answerId: revealedAnswerId,
    text: "Kesinlikle benim de hayalim bu!",
  });
  assert.equal(commentRes.ok, true);

  const p1WithComment = await p1CommentPromise;
  assert.equal(p1WithComment.revealedQuestions[0].answers[0].reactions.heart, 1);
  assert.equal(
    p1WithComment.revealedQuestions[0].answers[0].comments[0].text,
    "Kesinlikle benim de hayalim bu!"
  );

  // 10. Highlight & Next question -> Previous question remains accessible!
  const hlRes = await emitAsync(modA, "moderator:highlightAnswer", {
    roomCode: roomA,
    moderatorToken: tokenA,
    answerId: revealedAnswerId,
    highlighted: true,
  });
  assert.equal(hlRes.ok, true);

  const p2NextQPromise = waitForEvent<ParticipantRoomSnapshot>(
    p2,
    "participant:state",
    (s) => s.currentQuestionIndex === 1 && s.phase === "answering"
  );
  const nextQRes = await emitAsync(modA, "moderator:nextQuestion", {
    roomCode: roomA,
    moderatorToken: tokenA,
  });
  assert.equal(nextQRes.ok, true);
  const p2OnQ2 = await p2NextQPromise;
  // Question 1 is still accessible in revealedQuestions while Q2 is answering
  assert.equal(p2OnQ2.revealedQuestions.length, 1);
  assert.equal(p2OnQ2.revealedQuestions[0].index, 0);
  assert.equal(p2OnQ2.revealedQuestions[0].answers[0].highlighted, true);

  // 11. End session -> celebration state broadcast, comments closed, data wiped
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

  // Comments MUST be rejected after session ends
  const lateComment = await emitAsync(p2, "participant:addComment", {
    answerId: revealedAnswerId,
    text: "Oyun bittikten sonra yorum denemesi",
  });
  assert.equal(lateComment.ok, false);

  // Moderator snapshot confirms temporary content is wiped
  const modEndedSnap = srv.store.getModeratorSnapshot(roomA, tokenA);
  assert.equal(modEndedSnap?.allQuestionsData.length, 0);
  assert.equal(modEndedSnap?.participants.length, 0);

  // 12. Room expiration sweep cleans ended tombstones and abandoned rooms
  const swept = srv.store.sweepExpiredRooms(Date.now() + 5000);
  assert.equal(swept, 2);
  assert.equal(srv.store.getActiveRoomCount(), 0);
});

test("Demo mode seeds clearly labeled fictional answers without affecting normal rooms", async (t) => {
  const srv = createAppServer({ serveStatic: false });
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
  }>(mod, "moderator:createRoom", { isDemo: true });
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
