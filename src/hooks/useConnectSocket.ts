import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
  PhaseDurations,
  QuestionItem,
  ReactionType,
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
    // Ignore private browsing storage quota errors
  }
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
      const modSaved = modAuthRef.current ?? readStored<StoredModeratorSession>(MODERATOR_STORAGE_KEY);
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
    const socket = io({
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

    socket.on("participant:kicked", (payload: { message?: string }) => {
      writeStored(PARTICIPANT_STORAGE_KEY, null);
      partAuthRef.current = null;
      setParticipantState(null);
      setRole("none");
      setKickedMessage(
        payload?.message || "Moderatör tarafından odadan çıkarıldın."
      );
    });

    // When students switch back from Zoom on iOS/Android, immediately re-sync if needed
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
    async (accessCode: string, options: { isDemo?: boolean } = {}) => {
      setKickedMessage(null);
      const res = await emitAck<{
        roomCode: string;
        moderatorToken: string;
        snapshot: ModeratorRoomSnapshot;
      }>("moderator:createRoom", {
        accessCode,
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
    (text: string) => emitAck("participant:submitAnswer", { text }),
    [emitAck]
  );

  const toggleReaction = useCallback(
    (answerId: string, reaction: ReactionType) =>
      emitAck("participant:toggleReaction", { answerId, reaction }),
    [emitAck]
  );

  const addComment = useCallback(
    (answerId: string, text: string) =>
      emitAck("participant:addComment", { answerId, text }),
    [emitAck]
  );

  const reportContent = useCallback(
    (targetType: "answer" | "comment", answerId: string, commentId?: string) =>
      emitAck("participant:report", { targetType, answerId, commentId }),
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
    (action: "pause" | "resume" | "add15" | "add30") =>
      modEmit("moderator:controlTimer", { action }),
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

  const seedDemo = useCallback(() => modEmit("moderator:seedDemo"), [modEmit]);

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
    // Participant
    submitAnswer,
    toggleReaction,
    addComment,
    reportContent,
    // Moderator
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
    seedDemo,
    endRoom,
  };
}
