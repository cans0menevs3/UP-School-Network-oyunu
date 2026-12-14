import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  AckResult,
  AnswerCardItem,
  ModAnswerPreviewDelta,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
  ParticipantSummary,
  PhaseDurations,
  QuestionItem,
  ReactionType,
  ReportAlert,
  RoomAnswerHighlightedDelta,
  RoomAnswerRemovedDelta,
  RoomCommentAddedDelta,
  RoomCommentRemovedDelta,
  RoomCountsDelta,
  RoomReactionDelta,
  RoomTimerDelta,
  TimerControlAction,
} from "../../shared/types";

const PARTICIPANT_STORAGE_KEY = "lets_connect_participant_v1";
const MODERATOR_STORAGE_KEY = "lets_connect_moderator_v1";

interface StoredParticipantSession {
  roomCode: string;
  reconnectToken: string;
}

interface StoredModeratorSession {
  roomCode: string;
  moderatorToken: string;
}

function readStored<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStored<T>(key: string, value: T | null): void {
  try {
    if (!value) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    sessionStorage.setItem(key, serialized);
    localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota errors
  }
}

function updateAnswersInList(
  answers: AnswerCardItem[],
  updater: (a: AnswerCardItem) => AnswerCardItem | null
): AnswerCardItem[] {
  const next: AnswerCardItem[] = [];
  for (const a of answers) {
    const res = updater(a);
    if (res) next.push(res);
  }
  return next;
}

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

export function useConnectSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");
  const [role, setRole] = useState<"none" | "participant" | "moderator">("none");
  const [participantState, setParticipantState] =
    useState<ParticipantRoomSnapshot | null>(null);
  const [moderatorState, setModeratorState] =
    useState<ModeratorRoomSnapshot | null>(null);
  const [kickedMessage, setKickedMessage] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [isRestoring, setIsRestoring] = useState(true);

  const modAuthRef = useRef<StoredModeratorSession | null>(null);
  const partAuthRef = useRef<StoredParticipantSession | null>(null);

  const updateOffset = useCallback((serverNow: number | undefined) => {
    if (typeof serverNow === "number" && Number.isFinite(serverNow)) {
      setClockOffsetMs(serverNow - Date.now());
    }
  }, []);

  const attemptRestore = useCallback(
    (socket: Socket) => {
      const modSaved =
        modAuthRef.current ?? readStored<StoredModeratorSession>(MODERATOR_STORAGE_KEY);
      if (modSaved?.roomCode && modSaved?.moderatorToken) {
        socket.emit(
          "moderator:reconnect",
          { roomCode: modSaved.roomCode, moderatorToken: modSaved.moderatorToken },
          (res: AckResult<{ snapshot: ModeratorRoomSnapshot }>) => {
            if (res.ok && res.data?.snapshot) {
              modAuthRef.current = modSaved;
              setRole("moderator");
              setModeratorState(res.data.snapshot);
              updateOffset(res.data.snapshot.timer.serverNow);
            } else {
              writeStored(MODERATOR_STORAGE_KEY, null);
              modAuthRef.current = null;
            }
            setIsRestoring(false);
          }
        );
        return;
      }

      const partSaved =
        partAuthRef.current ??
        readStored<StoredParticipantSession>(PARTICIPANT_STORAGE_KEY);
      if (partSaved?.roomCode && partSaved?.reconnectToken) {
        socket.emit(
          "participant:joinRoom",
          {
            roomCode: partSaved.roomCode,
            reconnectToken: partSaved.reconnectToken,
          },
          (
            res: AckResult<{
              roomCode: string;
              sessionId: string;
              reconnectToken: string;
              snapshot: ParticipantRoomSnapshot;
            }>
          ) => {
            if (res.ok && res.data?.snapshot) {
              partAuthRef.current = {
                roomCode: res.data.roomCode,
                reconnectToken: res.data.reconnectToken,
              };
              setRole("participant");
              setParticipantState(res.data.snapshot);
              updateOffset(res.data.snapshot.timer.serverNow);
              if (res.data.snapshot.phase === "ended") {
                writeStored(PARTICIPANT_STORAGE_KEY, null);
                partAuthRef.current = null;
              }
            } else {
              writeStored(PARTICIPANT_STORAGE_KEY, null);
              partAuthRef.current = null;
            }
            setIsRestoring(false);
          }
        );
        return;
      }

      setIsRestoring(false);
    },
    [updateOffset]
  );

  useEffect(() => {
    const backendUrl =
      (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() || undefined;
    const socket = io(backendUrl, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnectionStatus("connected");
      attemptRestore(socket);
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("reconnecting");
    });

    socket.on("disconnect", () => {
      setConnectionStatus("reconnecting");
    });

    // Full state snapshots (on phase changes / question switches / endRoom)
    socket.on("participant:state", (snap: ParticipantRoomSnapshot) => {
      setParticipantState(snap);
      updateOffset(snap.timer.serverNow);
      if (snap.phase === "ended") {
        writeStored(PARTICIPANT_STORAGE_KEY, null);
        partAuthRef.current = null;
      }
    });

    socket.on("moderator:state", (snap: ModeratorRoomSnapshot) => {
      setModeratorState(snap);
      updateOffset(snap.timer.serverNow);
      if (snap.phase === "ended") {
        writeStored(MODERATOR_STORAGE_KEY, null);
        modAuthRef.current = null;
      }
    });

    // -------------------------------------------------------------------------
    // Lightweight Incremental Delta Listeners (High-Concurrency Performance!)
    // -------------------------------------------------------------------------
    socket.on("room:counts", (delta: RoomCountsDelta) => {
      setParticipantState((prev) =>
        prev
          ? {
              ...prev,
              connectedCount: delta.connectedCount,
              submittedCount: delta.submittedCount,
              lobbyPeers: delta.lobbyPeers ?? prev.lobbyPeers,
            }
          : prev
      );
      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              connectedCount: delta.connectedCount,
              submittedCount: delta.submittedCount,
            }
          : prev
      );
    });

    socket.on("room:timer", (delta: RoomTimerDelta) => {
      updateOffset(delta.timer.serverNow);
      setParticipantState((prev) => (prev ? { ...prev, timer: delta.timer } : prev));
      setModeratorState((prev) => (prev ? { ...prev, timer: delta.timer } : prev));
    });

    socket.on(
      "room:reactionsBatch",
      (batch: Array<{ answerId: string; reactions: Record<ReactionType, number> }>) => {
        const byId = new Map(batch.map((b) => [b.answerId, b.reactions]));
        setParticipantState((prev) =>
          prev
            ? {
                ...prev,
                revealedQuestions: prev.revealedQuestions.map((rq) => ({
                  ...rq,
                  answers: rq.answers.map((a) => {
                    const updated = byId.get(a.id);
                    return updated ? { ...a, reactions: updated } : a;
                  }),
                })),
              }
            : prev
        );

        setModeratorState((prev) =>
          prev
            ? {
                ...prev,
                allQuestionsData: prev.allQuestionsData.map((q) => ({
                  ...q,
                  answers: q.answers.map((a) => {
                    const updated = byId.get(a.id);
                    return updated ? { ...a, reactions: updated } : a;
                  }),
                })),
              }
            : prev
        );
      }
    );

    socket.on("room:reaction", (delta: RoomReactionDelta) => {
      setParticipantState((prev) => {
        if (!prev) return prev;
        const myId = prev.me.sessionId;
        return {
          ...prev,
          revealedQuestions: prev.revealedQuestions.map((rq) => ({
            ...rq,
            answers: rq.answers.map((a) => {
              if (a.id !== delta.answerId) return a;
              let nextMy = a.myReactions;
              if (delta.actorSessionId === myId) {
                nextMy = delta.active
                  ? Array.from(new Set([...a.myReactions, delta.reaction]))
                  : a.myReactions.filter((r) => r !== delta.reaction);
              }
              return { ...a, reactions: delta.reactions, myReactions: nextMy };
            }),
          })),
        };
      });

      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              allQuestionsData: prev.allQuestionsData.map((q) => ({
                ...q,
                answers: q.answers.map((a) =>
                  a.id === delta.answerId ? { ...a, reactions: delta.reactions } : a
                ),
              })),
            }
          : prev
      );
    });

    socket.on("room:commentAdded", (delta: RoomCommentAddedDelta) => {
      setParticipantState((prev) =>
        prev
          ? {
              ...prev,
              revealedQuestions: prev.revealedQuestions.map((rq) => ({
                ...rq,
                answers: rq.answers.map((a) =>
                  a.id === delta.answerId &&
                  !a.comments.some((c) => c.id === delta.comment.id)
                    ? { ...a, comments: [...a.comments, delta.comment] }
                    : a
                ),
              })),
            }
          : prev
      );

      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              allQuestionsData: prev.allQuestionsData.map((q) => ({
                ...q,
                answers: q.answers.map((a) =>
                  a.id === delta.answerId &&
                  !a.comments.some((c) => c.id === delta.comment.id)
                    ? { ...a, comments: [...a.comments, delta.comment] }
                    : a
                ),
              })),
            }
          : prev
      );
    });

    socket.on("room:answerHighlighted", (delta: RoomAnswerHighlightedDelta) => {
      setParticipantState((prev) =>
        prev
          ? {
              ...prev,
              revealedQuestions: prev.revealedQuestions.map((rq) => ({
                ...rq,
                answers: rq.answers.map((a) =>
                  a.id === delta.answerId
                    ? { ...a, highlighted: delta.highlighted }
                    : a
                ),
              })),
            }
          : prev
      );

      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              allQuestionsData: prev.allQuestionsData.map((q) => ({
                ...q,
                answers: q.answers.map((a) =>
                  a.id === delta.answerId
                    ? { ...a, highlighted: delta.highlighted }
                    : a
                ),
              })),
            }
          : prev
      );
    });

    socket.on("room:answerRemoved", (delta: RoomAnswerRemovedDelta) => {
      setParticipantState((prev) =>
        prev
          ? {
              ...prev,
              revealedQuestions: prev.revealedQuestions.map((rq) => ({
                ...rq,
                answers: updateAnswersInList(rq.answers, (a) =>
                  a.id === delta.answerId ? null : a
                ),
              })),
            }
          : prev
      );

      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              allQuestionsData: prev.allQuestionsData.map((q) => ({
                ...q,
                answers: updateAnswersInList(q.answers, (a) =>
                  a.id === delta.answerId ? null : a
                ),
              })),
            }
          : prev
      );
    });

    socket.on("room:commentRemoved", (delta: RoomCommentRemovedDelta) => {
      setParticipantState((prev) =>
        prev
          ? {
              ...prev,
              revealedQuestions: prev.revealedQuestions.map((rq) => ({
                ...rq,
                answers: rq.answers.map((a) =>
                  a.id === delta.answerId
                    ? {
                        ...a,
                        comments: a.comments.filter((c) => c.id !== delta.commentId),
                      }
                    : a
                ),
              })),
            }
          : prev
      );

      setModeratorState((prev) =>
        prev
          ? {
              ...prev,
              allQuestionsData: prev.allQuestionsData.map((q) => ({
                ...q,
                answers: q.answers.map((a) =>
                  a.id === delta.answerId
                    ? {
                        ...a,
                        comments: a.comments.filter((c) => c.id !== delta.commentId),
                      }
                    : a
                ),
              })),
            }
          : prev
      );
    });

    socket.on("mod:answerPreview", (delta: ModAnswerPreviewDelta) => {
      setModeratorState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          submittedCount: delta.submittedCount,
          allQuestionsData: prev.allQuestionsData.map((q) => {
            if (q.index !== delta.questionIndex) return q;
            if (q.answers.some((a) => a.id === delta.answer.id)) return q;
            return { ...q, answers: [...q.answers, delta.answer] };
          }),
        };
      });
    });

    socket.on("mod:reports", (reports: ReportAlert[]) => {
      setModeratorState((prev) => (prev ? { ...prev, reports } : prev));
    });

    socket.on("mod:participants", (participants: ParticipantSummary[]) => {
      setModeratorState((prev) => (prev ? { ...prev, participants } : prev));
    });

    socket.on("participant:restricted", (payload: { restricted: boolean }) => {
      setParticipantState((prev) =>
        prev ? { ...prev, me: { ...prev.me, restricted: payload.restricted } } : prev
      );
    });

    socket.on("participant:kicked", (payload: { message?: string }) => {
      writeStored(PARTICIPANT_STORAGE_KEY, null);
      partAuthRef.current = null;
      setParticipantState(null);
      setRole("none");
      setKickedMessage(
        payload?.message || "Moderatör tarafından odadan çıkarıldın."
      );
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (!socket.connected) {
          socket.connect();
        } else {
          attemptRestore(socket);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [attemptRestore, updateOffset]);

  const emitAck = useCallback(
    <T = Record<string, never>,>(event: string, payload?: unknown): Promise<AckResult<T>> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({
            ok: false,
            error: "Sunucu bağlantısı kurulamadı. Lütfen tekrar dene.",
          });
          return;
        }
        socket.timeout(10_000).emit(event, payload, (err: Error | null, res?: AckResult<T>) => {
          if (err || !res) {
            resolve({
              ok: false,
              error: "İstek zaman aşımına uğradı. Lütfen tekrar dene.",
            });
          } else {
            resolve(res);
          }
        });
      });
    },
    []
  );

  // ---------------------------------------------------------------------------
  // Public Actions
  // ---------------------------------------------------------------------------
  const createRoom = useCallback(
    async (options: { hostSecret?: string; isDemo?: boolean } = {}) => {
      setKickedMessage(null);
      const res = await emitAck<{
        roomCode: string;
        moderatorToken: string;
        snapshot: ModeratorRoomSnapshot;
      }>("moderator:createRoom", {
        hostSecret: options.hostSecret,
        isDemo: Boolean(options.isDemo),
      });

      if (res.ok && res.data) {
        const creds: StoredModeratorSession = {
          roomCode: res.data.roomCode,
          moderatorToken: res.data.moderatorToken,
        };
        modAuthRef.current = creds;
        writeStored(MODERATOR_STORAGE_KEY, creds);
        writeStored(PARTICIPANT_STORAGE_KEY, null);
        partAuthRef.current = null;
        setRole("moderator");
        setModeratorState(res.data.snapshot);
        setParticipantState(null);
        updateOffset(res.data.snapshot.timer.serverNow);
      }
      return res;
    },
    [emitAck, updateOffset]
  );

  const joinRoom = useCallback(
    async (roomCode: string) => {
      setKickedMessage(null);
      const cleanCode = roomCode.replace(/\D/g, "");
      const saved = readStored<StoredParticipantSession>(PARTICIPANT_STORAGE_KEY);
      const reconnectToken =
        saved && saved.roomCode === cleanCode ? saved.reconnectToken : undefined;

      const res = await emitAck<{
        roomCode: string;
        sessionId: string;
        reconnectToken: string;
        snapshot: ParticipantRoomSnapshot;
      }>("participant:joinRoom", { roomCode: cleanCode, reconnectToken });

      if (res.ok && res.data) {
        if (res.data.snapshot.phase !== "ended") {
          const creds: StoredParticipantSession = {
            roomCode: res.data.roomCode,
            reconnectToken: res.data.reconnectToken,
          };
          partAuthRef.current = creds;
          writeStored(PARTICIPANT_STORAGE_KEY, creds);
        }
        writeStored(MODERATOR_STORAGE_KEY, null);
        modAuthRef.current = null;
        setRole("participant");
        setParticipantState(res.data.snapshot);
        setModeratorState(null);
        updateOffset(res.data.snapshot.timer.serverNow);
      }
      return res;
    },
    [emitAck, updateOffset]
  );

  const leaveSession = useCallback(() => {
    socketRef.current?.emit("participant:leave");
    writeStored(PARTICIPANT_STORAGE_KEY, null);
    writeStored(MODERATOR_STORAGE_KEY, null);
    partAuthRef.current = null;
    modAuthRef.current = null;
    setRole("none");
    setParticipantState(null);
    setModeratorState(null);
    setKickedMessage(null);
  }, []);

  // Participant actions
  const submitAnswer = useCallback(
    async (text: string) => {
      const res = await emitAck<{ answerText?: string }>(
        "participant:submitAnswer",
        { text }
      );
      if (res.ok) {
        setParticipantState((prev) =>
          prev
            ? {
                ...prev,
                hasSubmittedCurrent: true,
                myCurrentAnswerText: res.data?.answerText ?? text.trim(),
              }
            : prev
        );
      }
      return res;
    },
    [emitAck]
  );

  const toggleReaction = useCallback(
    async (answerId: string, reaction: ReactionType) => {
      const res = await emitAck("participant:toggleReaction", {
        answerId,
        reaction,
      });
      if (res.ok) {
        setParticipantState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            revealedQuestions: prev.revealedQuestions.map((rq) => ({
              ...rq,
              answers: rq.answers.map((a) => {
                if (a.id !== answerId) return a;
                const had = a.myReactions.includes(reaction);
                const nextMy = had
                  ? a.myReactions.filter((r) => r !== reaction)
                  : [...a.myReactions, reaction];
                return { ...a, myReactions: nextMy };
              }),
            })),
          };
        });
      }
      return res;
    },
    [emitAck]
  );

  const addComment = useCallback(
    (answerId: string, text: string) =>
      emitAck("participant:addComment", { answerId, text }),
    [emitAck]
  );

  const reportContent = useCallback(
    async (
      targetType: "answer" | "comment",
      answerId: string,
      commentId?: string
    ) => {
      const res = await emitAck("participant:report", {
        targetType,
        answerId,
        commentId,
      });
      if (res.ok) {
        setParticipantState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            revealedQuestions: prev.revealedQuestions.map((rq) => ({
              ...rq,
              answers: rq.answers.map((a) => {
                if (a.id !== answerId) return a;
                if (targetType === "answer") {
                  return { ...a, reportedByMe: true };
                }
                return {
                  ...a,
                  comments: a.comments.map((c) =>
                    c.id === commentId ? { ...c, reportedByMe: true } : c
                  ),
                };
              }),
            })),
          };
        });
      }
      return res;
    },
    [emitAck]
  );

  // Moderator actions
  const modEmit = useCallback(
    (event: string, extra: Record<string, unknown> = {}) => {
      const creds = modAuthRef.current;
      if (!creds) {
        return Promise.resolve<AckResult>({
          ok: false,
          error: "Moderatör oturumu bulunamadı.",
        });
      }
      return emitAck(event, {
        roomCode: creds.roomCode,
        moderatorToken: creds.moderatorToken,
        ...extra,
      });
    },
    [emitAck]
  );

  const updateConfig = useCallback(
    (payload: { questions?: QuestionItem[]; durations?: Partial<PhaseDurations> }) =>
      modEmit("moderator:updateConfig", payload),
    [modEmit]
  );

  const startGame = useCallback(() => modEmit("moderator:startGame"), [modEmit]);

  const setPhase = useCallback(
    (phase: "discover" | "share") => modEmit("moderator:setPhase", { phase }),
    [modEmit]
  );

  const nextQuestion = useCallback(() => modEmit("moderator:nextQuestion"), [modEmit]);

  const controlTimer = useCallback(
    (action: TimerControlAction) => modEmit("moderator:controlTimer", { action }),
    [modEmit]
  );

  const highlightAnswer = useCallback(
    (answerId: string, highlighted: boolean) =>
      modEmit("moderator:highlightAnswer", { answerId, highlighted }),
    [modEmit]
  );

  const removeAnswer = useCallback(
    (answerId: string) => modEmit("moderator:removeAnswer", { answerId }),
    [modEmit]
  );

  const removeComment = useCallback(
    (answerId: string, commentId: string) =>
      modEmit("moderator:removeComment", { answerId, commentId }),
    [modEmit]
  );

  const dismissReport = useCallback(
    (reportId: string) => modEmit("moderator:dismissReport", { reportId }),
    [modEmit]
  );

  const restrictParticipant = useCallback(
    (targetSessionId: string, restricted: boolean, kick = false) =>
      modEmit("moderator:restrictParticipant", { targetSessionId, restricted, kick }),
    [modEmit]
  );

  const endRoom = useCallback(() => modEmit("moderator:endRoom"), [modEmit]);

  return {
    connectionStatus,
    isRestoring,
    role,
    participantState,
    moderatorState,
    kickedMessage,
    clearKickedMessage: () => setKickedMessage(null),
    clockOffsetMs,
    createRoom,
    joinRoom,
    leaveSession,
    submitAnswer,
    toggleReaction,
    addComment,
    reportContent,
    updateConfig,
    startGame,
    setPhase,
    nextQuestion,
    controlTimer,
    highlightAnswer,
    removeAnswer,
    removeComment,
    dismissReport,
    restrictParticipant,
    endRoom,
  };
}
