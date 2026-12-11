import crypto from "node:crypto";
import {
  DEFAULT_PHASE_DURATIONS,
  DEFAULT_QUESTIONS,
  MAX_ANSWER_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_QUESTION_LENGTH,
} from "../shared/defaults.ts";
import type {
  AnswerCardItem,
  AvatarId,
  CommentItem,
  LobbyPeer,
  ModAnswerPreviewDelta,
  ModeratorQuestionView,
  ModeratorRoomSnapshot,
  ParticipantRoomSnapshot,
  ParticipantSummary,
  PhaseDurations,
  QuestionItem,
  ReactionType,
  ReportAlert,
  RevealedQuestionView,
  RoomAnswerHighlightedDelta,
  RoomAnswerRemovedDelta,
  RoomCommentAddedDelta,
  RoomCommentRemovedDelta,
  RoomCountsDelta,
  RoomPhase,
  RoomReactionDelta,
  RoomTimerDelta,
  RoomTimerState,
  TimerControlAction,
} from "../shared/types.ts";
import {
  DEMO_ANSWERS_BY_QUESTION_ID,
  DEMO_FALLBACK_ANSWERS,
  DEMO_PERSONAS,
} from "./demoSeed.ts";
import {
  generateNicknameAndAvatar,
  safeTokenEqual,
  sanitizeText,
  validateContentPrivacy,
} from "./moderation.ts";

const VALID_REACTIONS = new Set<ReactionType>([
  "heart",
  "sparkle",
  "clap",
  "bulb",
  "smile",
]);

const MAX_LOBBY_PEERS_IN_SNAPSHOT = 36;

interface InternalComment {
  id: string;
  answerId: string;
  authorSessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  text: string;
  createdAt: number;
  removed: boolean;
  reportedBy: Set<string>;
}

interface InternalAnswer {
  id: string;
  questionIndex: number;
  authorSessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  text: string;
  createdAt: number;
  highlighted: boolean;
  removed: boolean;
  reactions: Record<ReactionType, Set<string>>;
  comments: InternalComment[];
  reportedBy: Set<string>;
}

interface InternalParticipant {
  sessionId: string;
  reconnectToken: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  socketIds: Set<string>;
  restricted: boolean;
  kicked: boolean;
  isDemoBot?: boolean;
  joinedAt: number;
}

interface InternalQuestionState {
  id: string;
  text: string;
  revealed: boolean;
  answers: InternalAnswer[];
  submittedSessionIds: Set<string>;
}

interface InternalRoom {
  roomCode: string;
  moderatorToken: string;
  isDemo: boolean;
  phase: RoomPhase;
  createdAt: number;
  lastActivityAt: number;
  endedAt: number | null;
  durations: PhaseDurations;
  draftQuestions: QuestionItem[];
  activeQuestions: InternalQuestionState[];
  currentQuestionIndex: number;
  participants: Map<string, InternalParticipant>;
  reconnectIndex: Map<string, string>;
  dismissedReportIds: Set<string>;
  timerEndsAt: number | null;
  timerTotalMs: number;
  timerPaused: boolean;
  timerRemainingPausedMs: number;
  timerHandle: ReturnType<typeof setTimeout> | null;
}

export interface RoomStoreCallbacks {
  onFullRoomSync: (roomCode: string) => void;
  onCountsChanged: (roomCode: string) => void;
  onTimerChanged: (roomCode: string, delta: RoomTimerDelta) => void;
  onReactionChanged: (roomCode: string, delta: RoomReactionDelta) => void;
  onCommentAdded: (roomCode: string, delta: RoomCommentAddedDelta) => void;
  onAnswerHighlighted: (roomCode: string, delta: RoomAnswerHighlightedDelta) => void;
  onAnswerRemoved: (roomCode: string, delta: RoomAnswerRemovedDelta) => void;
  onCommentRemoved: (roomCode: string, delta: RoomCommentRemovedDelta) => void;
  onModAnswerPreview: (roomCode: string, delta: ModAnswerPreviewDelta) => void;
  onModReportsChanged: (roomCode: string, reports: ReportAlert[]) => void;
  onModParticipantsChanged: (roomCode: string, participants: ParticipantSummary[]) => void;
  onParticipantRestricted: (roomCode: string, sessionId: string, restricted: boolean) => void;
  onParticipantKicked?: (roomCode: string, socketIds: string[]) => void;
}

export interface RoomStoreConfig {
  roomInactivityTtlMs?: number;
  roomMaxLifetimeMs?: number;
  endedTombstoneTtlMs?: number;
}

const DEFAULT_INACTIVITY_TTL_MS = 45 * 60 * 1000;
const DEFAULT_MAX_LIFETIME_MS = 3 * 60 * 60 * 1000;
const DEFAULT_ENDED_TOMBSTONE_TTL_MS = 15 * 60 * 1000;

export class RoomStore {
  private rooms = new Map<string, InternalRoom>();
  private callbacks: RoomStoreCallbacks;
  private inactivityTtlMs: number;
  private maxLifetimeMs: number;
  private endedTombstoneTtlMs: number;

  constructor(callbacks: RoomStoreCallbacks, config: RoomStoreConfig = {}) {
    this.callbacks = callbacks;
    this.inactivityTtlMs = config.roomInactivityTtlMs ?? DEFAULT_INACTIVITY_TTL_MS;
    this.maxLifetimeMs = config.roomMaxLifetimeMs ?? DEFAULT_MAX_LIFETIME_MS;
    this.endedTombstoneTtlMs =
      config.endedTombstoneTtlMs ?? DEFAULT_ENDED_TOMBSTONE_TTL_MS;
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  hasRoom(roomCode: string): boolean {
    return this.rooms.has(roomCode);
  }

  private generateUniqueRoomCode(): string {
    for (let i = 0; i < 200; i++) {
      const code = String(crypto.randomInt(100000, 1000000));
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Benzersiz oda kodu üretilemedi.");
  }

  createRoom(options: { isDemo?: boolean } = {}): {
    roomCode: string;
    moderatorToken: string;
  } {
    const roomCode = this.generateUniqueRoomCode();
    const moderatorToken = crypto.randomBytes(32).toString("hex");
    const now = Date.now();

    const room: InternalRoom = {
      roomCode,
      moderatorToken,
      isDemo: Boolean(options.isDemo),
      phase: "lobby",
      createdAt: now,
      lastActivityAt: now,
      endedAt: null,
      durations: { ...DEFAULT_PHASE_DURATIONS },
      draftQuestions: DEFAULT_QUESTIONS.map((q) => ({ ...q })),
      activeQuestions: [],
      currentQuestionIndex: -1,
      participants: new Map(),
      reconnectIndex: new Map(),
      dismissedReportIds: new Set(),
      timerEndsAt: null,
      timerTotalMs: 0,
      timerPaused: false,
      timerRemainingPausedMs: 0,
      timerHandle: null,
    };

    if (room.isDemo) {
      this.ensureDemoPersonas(room);
    }

    this.rooms.set(roomCode, room);
    return { roomCode, moderatorToken };
  }

  verifyModerator(roomCode: string, moderatorToken: string | undefined): InternalRoom | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    if (!safeTokenEqual(room.moderatorToken, moderatorToken)) return null;
    return room;
  }

  private touch(room: InternalRoom): void {
    room.lastActivityAt = Date.now();
  }

  private clearTimer(room: InternalRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
    room.timerTotalMs = 0;
    room.timerPaused = false;
    room.timerRemainingPausedMs = 0;
  }

  private startPhaseTimer(room: InternalRoom, durationSec: number): void {
    this.clearTimer(room);
    const totalMs = Math.max(5, durationSec) * 1000;
    room.timerTotalMs = totalMs;
    room.timerEndsAt = Date.now() + totalMs;
    room.timerPaused = false;
    room.timerRemainingPausedMs = totalMs;

    room.timerHandle = setTimeout(() => {
      this.handleTimerExpired(room.roomCode);
    }, totalMs);
  }

  private handleTimerExpired(roomCode: string): void {
    const room = this.rooms.get(roomCode);
    if (!room || room.timerPaused) return;
    room.timerHandle = null;

    if (room.phase === "answering") {
      this.transitionToDiscover(room);
      this.callbacks.onFullRoomSync(roomCode);
    } else if (room.phase === "discover") {
      this.transitionToShare(room);
      this.callbacks.onFullRoomSync(roomCode);
    } else if (room.phase === "share") {
      room.timerEndsAt = Date.now();
      room.timerRemainingPausedMs = 0;
      this.callbacks.onTimerChanged(roomCode, { timer: this.getTimerState(room) });
    }
  }

  private getTimerState(room: InternalRoom): RoomTimerState {
    const now = Date.now();
    if (room.phase === "lobby" || room.phase === "ended") {
      return {
        endsAt: null,
        remainingMs: 0,
        totalMs: 0,
        paused: false,
        serverNow: now,
      };
    }

    if (room.timerPaused) {
      return {
        endsAt: null,
        remainingMs: Math.max(0, room.timerRemainingPausedMs),
        totalMs: room.timerTotalMs,
        paused: true,
        serverNow: now,
      };
    }

    const remainingMs = room.timerEndsAt
      ? Math.max(0, room.timerEndsAt - now)
      : 0;
    return {
      endsAt: room.timerEndsAt,
      remainingMs,
      totalMs: room.timerTotalMs,
      paused: false,
      serverNow: now,
    };
  }

  getCountsDelta(roomCode: string): RoomCountsDelta | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const currentQ =
      room.currentQuestionIndex >= 0
        ? room.activeQuestions[room.currentQuestionIndex] ?? null
        : null;

    return {
      connectedCount: this.getConnectedCount(room),
      submittedCount: currentQ
        ? currentQ.answers.filter((a) => !a.removed).length
        : 0,
      lobbyPeers: room.phase === "lobby" ? this.getLobbyPeers(room) : undefined,
    };
  }

  getParticipantsForModerator(roomCode: string): ParticipantSummary[] {
    const room = this.rooms.get(roomCode);
    if (!room) return [];
    return this.buildParticipantSummaries(room);
  }

  // ---------------------------------------------------------------------------
  // Demo Mode Seeding (optional, strictly isolated to demo rooms)
  // ---------------------------------------------------------------------------
  private ensureDemoPersonas(room: InternalRoom): void {
    for (let i = 0; i < DEMO_PERSONAS.length; i++) {
      const botId = `demo-bot-${i}`;
      if (!room.participants.has(botId)) {
        const p = DEMO_PERSONAS[i];
        room.participants.set(botId, {
          sessionId: botId,
          reconnectToken: `demo-token-${i}`,
          nickname: p.nickname,
          avatarId: p.avatarId,
          avatarColor: p.avatarColor,
          socketIds: new Set(),
          restricted: false,
          kicked: false,
          isDemoBot: true,
          joinedAt: Date.now(),
        });
      }
    }
  }

  private seedDemoForQuestion(room: InternalRoom, qIndex: number): void {
    const qState = room.activeQuestions[qIndex];
    if (!qState) return;
    const samples =
      DEMO_ANSWERS_BY_QUESTION_ID[qState.id] ?? DEMO_FALLBACK_ANSWERS;
    const now = Date.now();

    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      const botId = `demo-bot-${sample.personaIndex}`;
      if (qState.submittedSessionIds.has(botId)) continue;
      const persona = DEMO_PERSONAS[sample.personaIndex];
      if (!persona) continue;

      const answerId = `demo-ans-${qIndex}-${i}`;
      const reactions: Record<ReactionType, Set<string>> = {
        heart: new Set(),
        sparkle: new Set(),
        clap: new Set(),
        bulb: new Set(),
        smile: new Set(),
      };

      for (const [rKey, count] of Object.entries(sample.reactions)) {
        const type = rKey as ReactionType;
        if (!VALID_REACTIONS.has(type) || !count) continue;
        for (let k = 0; k < count; k++) {
          reactions[type].add(`demo-reactor-${k}`);
        }
      }

      const comments: InternalComment[] = sample.comments.map((c, idx) => {
        const cPersona = DEMO_PERSONAS[c.personaIndex] ?? DEMO_PERSONAS[0];
        return {
          id: `demo-cmt-${qIndex}-${i}-${idx}`,
          answerId,
          authorSessionId: `demo-bot-${c.personaIndex}`,
          nickname: cPersona.nickname,
          avatarId: cPersona.avatarId,
          avatarColor: cPersona.avatarColor,
          text: c.text,
          createdAt: now - (sample.comments.length - idx) * 4000,
          removed: false,
          reportedBy: new Set(),
        };
      });

      qState.answers.push({
        id: answerId,
        questionIndex: qIndex,
        authorSessionId: botId,
        nickname: persona.nickname,
        avatarId: persona.avatarId,
        avatarColor: persona.avatarColor,
        text: sample.text,
        createdAt: now - (samples.length - i) * 5000,
        highlighted: false,
        removed: false,
        reactions,
        comments,
        reportedBy: new Set(),
      });
      qState.submittedSessionIds.add(botId);
    }
  }

  // ---------------------------------------------------------------------------
  // Participant Lifecycle & Reconnection
  // ---------------------------------------------------------------------------
  joinParticipant(
    roomCode: string,
    socketId: string,
    reconnectToken?: string
  ):
    | {
        ok: true;
        sessionId: string;
        reconnectToken: string;
        snapshot: ParticipantRoomSnapshot;
      }
    | { ok: false; error: string; code?: string } {
    const cleanCode = sanitizeText(roomCode).replace(/\D/g, "");
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return {
        ok: false,
        code: "ROOM_NOT_FOUND",
        error: "Bu kodla aktif bir oda bulunamadı. 6 haneli kodu kontrol et.",
      };
    }

    if (room.phase === "ended") {
      return {
        ok: true,
        sessionId: "ended-viewer",
        reconnectToken: reconnectToken || "",
        snapshot: this.buildEndedParticipantSnapshot(room),
      };
    }

    // Reconnection path
    if (reconnectToken) {
      const existingSessionId = room.reconnectIndex.get(reconnectToken);
      if (existingSessionId) {
        const existing = room.participants.get(existingSessionId);
        if (existing) {
          if (existing.kicked) {
            return {
              ok: false,
              code: "KICKED",
              error: "Bu odadan moderatör tarafından çıkarıldın.",
            };
          }
          existing.socketIds.add(socketId);
          this.touch(room);
          this.callbacks.onCountsChanged(room.roomCode);
          return {
            ok: true,
            sessionId: existing.sessionId,
            reconnectToken: existing.reconnectToken,
            snapshot: this.getParticipantSnapshot(room.roomCode, existing.sessionId)!,
          };
        }
      }
    }

    // New temporary anonymous participant
    const existingNicknames = new Set<string>();
    for (const p of room.participants.values()) {
      existingNicknames.add(p.nickname);
    }

    const { nickname, avatarId, avatarColor } =
      generateNicknameAndAvatar(existingNicknames);
    const sessionId = crypto.randomBytes(16).toString("hex");
    const newReconnectToken = crypto.randomBytes(24).toString("hex");

    const participant: InternalParticipant = {
      sessionId,
      reconnectToken: newReconnectToken,
      nickname,
      avatarId,
      avatarColor,
      socketIds: new Set([socketId]),
      restricted: false,
      kicked: false,
      joinedAt: Date.now(),
    };

    room.participants.set(sessionId, participant);
    room.reconnectIndex.set(newReconnectToken, sessionId);
    this.touch(room);
    this.callbacks.onCountsChanged(room.roomCode);

    return {
      ok: true,
      sessionId,
      reconnectToken: newReconnectToken,
      snapshot: this.getParticipantSnapshot(room.roomCode, sessionId)!,
    };
  }

  disconnectSocket(roomCode: string, sessionId: string, socketId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const participant = room.participants.get(sessionId);
    if (!participant) return;
    participant.socketIds.delete(socketId);
    this.callbacks.onCountsChanged(roomCode);
  }

  // ---------------------------------------------------------------------------
  // Moderator Configuration & Game Flow Controls
  // ---------------------------------------------------------------------------
  updateConfig(
    roomCode: string,
    moderatorToken: string,
    payload: { questions?: QuestionItem[]; durations?: Partial<PhaseDurations> }
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    if (room.phase === "ended") return { ok: false, error: "Oturum sona erdi." };

    if (payload.durations) {
      const clamp = (val: unknown, fallback: number) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(600, Math.max(10, Math.round(n)));
      };
      room.durations = {
        answeringSec: clamp(
          payload.durations.answeringSec,
          room.durations.answeringSec
        ),
        discoverSec: clamp(
          payload.durations.discoverSec,
          room.durations.discoverSec
        ),
        shareSec: clamp(payload.durations.shareSec, room.durations.shareSec),
      };
    }

    if (payload.questions && room.phase === "lobby") {
      if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
        return { ok: false, error: "En az bir soru bulunmalıdır." };
      }
      if (payload.questions.length > 25) {
        return { ok: false, error: "En fazla 25 soru eklenebilir." };
      }

      const sanitizedQuestions: QuestionItem[] = [];
      for (let i = 0; i < payload.questions.length; i++) {
        const rawQ = payload.questions[i];
        const text = sanitizeText(rawQ.text).slice(0, MAX_QUESTION_LENGTH);
        if (!text) continue;
        sanitizedQuestions.push({
          id: sanitizeText(rawQ.id) || `custom-q-${i + 1}`,
          text,
          enabled: Boolean(rawQ.enabled),
        });
      }

      if (sanitizedQuestions.length === 0) {
        return { ok: false, error: "Geçerli en az bir soru olmalıdır." };
      }

      room.draftQuestions = sanitizedQuestions;
    }

    this.touch(room);
    this.callbacks.onFullRoomSync(roomCode);
    return { ok: true };
  }

  startGame(roomCode: string, moderatorToken: string): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    if (room.phase !== "lobby") {
      return { ok: false, error: "Oyun zaten başlatıldı." };
    }

    const enabled = room.draftQuestions.filter((q) => q.enabled && q.text.trim());
    if (enabled.length === 0) {
      return { ok: false, error: "Başlamak için en az bir soru seçmelisin." };
    }

    room.activeQuestions = enabled.map((q) => ({
      id: q.id,
      text: q.text,
      revealed: false,
      answers: [],
      submittedSessionIds: new Set(),
    }));
    room.currentQuestionIndex = 0;
    room.phase = "answering";

    if (room.isDemo) {
      this.seedDemoForQuestion(room, 0);
    }

    this.startPhaseTimer(room, room.durations.answeringSec);
    this.touch(room);
    this.callbacks.onFullRoomSync(roomCode);
    return { ok: true };
  }

  private transitionToDiscover(room: InternalRoom): void {
    const qState = room.activeQuestions[room.currentQuestionIndex];
    if (qState) qState.revealed = true;
    room.phase = "discover";
    this.startPhaseTimer(room, room.durations.discoverSec);
    this.touch(room);
  }

  private transitionToShare(room: InternalRoom): void {
    const qState = room.activeQuestions[room.currentQuestionIndex];
    if (qState) qState.revealed = true;
    room.phase = "share";
    this.startPhaseTimer(room, room.durations.shareSec);
    this.touch(room);
  }

  setPhase(
    roomCode: string,
    moderatorToken: string,
    targetPhase: "discover" | "share"
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    if (room.phase === "lobby" || room.phase === "ended") {
      return { ok: false, error: "Bu aşamada faz değiştirilemez." };
    }

    if (targetPhase === "discover") {
      this.transitionToDiscover(room);
    } else if (targetPhase === "share") {
      this.transitionToShare(room);
    }

    this.callbacks.onFullRoomSync(roomCode);
    return { ok: true };
  }

  nextQuestion(roomCode: string, moderatorToken: string): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    if (room.phase === "lobby" || room.phase === "ended") {
      return { ok: false, error: "Aktif bir oturum yok." };
    }

    const nextIdx = room.currentQuestionIndex + 1;
    if (nextIdx >= room.activeQuestions.length) {
      return this.endRoom(roomCode, moderatorToken);
    }

    room.currentQuestionIndex = nextIdx;
    room.phase = "answering";

    if (room.isDemo) {
      this.seedDemoForQuestion(room, nextIdx);
    }

    this.startPhaseTimer(room, room.durations.answeringSec);
    this.touch(room);
    this.callbacks.onFullRoomSync(roomCode);
    return { ok: true };
  }

  controlTimer(
    roomCode: string,
    moderatorToken: string,
    action: TimerControlAction
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    if (room.phase === "lobby" || room.phase === "ended") {
      return { ok: false, error: "Aktif zamanlayıcı bulunmuyor." };
    }

    const now = Date.now();
    if (action === "pause" && !room.timerPaused) {
      const rem = room.timerEndsAt ? Math.max(0, room.timerEndsAt - now) : 0;
      if (room.timerHandle) {
        clearTimeout(room.timerHandle);
        room.timerHandle = null;
      }
      room.timerPaused = true;
      room.timerRemainingPausedMs = rem;
      room.timerEndsAt = null;
    } else if (action === "resume" && room.timerPaused) {
      const rem = Math.max(1000, room.timerRemainingPausedMs);
      room.timerPaused = false;
      room.timerEndsAt = now + rem;
      room.timerHandle = setTimeout(() => {
        this.handleTimerExpired(room.roomCode);
      }, rem);
    } else if (action === "add15" || action === "add30" || action === "sub15") {
      const deltaMs =
        action === "add15" ? 15_000 : action === "add30" ? 30_000 : -15_000;

      if (room.timerPaused) {
        room.timerRemainingPausedMs = Math.max(
          5_000,
          room.timerRemainingPausedMs + deltaMs
        );
        room.timerTotalMs = Math.max(room.timerTotalMs, room.timerRemainingPausedMs);
      } else {
        const currentRem = room.timerEndsAt ? Math.max(0, room.timerEndsAt - now) : 0;
        const nextRem = Math.max(5_000, currentRem + deltaMs);
        if (room.timerHandle) {
          clearTimeout(room.timerHandle);
        }
        room.timerEndsAt = now + nextRem;
        room.timerTotalMs = Math.max(room.timerTotalMs, nextRem);
        room.timerHandle = setTimeout(() => {
          this.handleTimerExpired(room.roomCode);
        }, nextRem);
      }
    }

    this.touch(room);
    // Lightweight single delta broadcast to the entire room!
    this.callbacks.onTimerChanged(roomCode, { timer: this.getTimerState(room) });
    return { ok: true };
  }

  endRoom(roomCode: string, moderatorToken: string): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };

    this.clearTimer(room);
    room.phase = "ended";
    room.endedAt = Date.now();

    // Immediately purge temporary game content for privacy/data minimization
    room.activeQuestions = [];
    room.draftQuestions = [];
    room.participants.clear();
    room.reconnectIndex.clear();
    room.dismissedReportIds.clear();
    room.currentQuestionIndex = -1;

    this.touch(room);
    this.callbacks.onFullRoomSync(roomCode);
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Participant Interactions (Delta-broadcasted for 100-1000 user scalability!)
  // ---------------------------------------------------------------------------
  submitAnswer(
    roomCode: string,
    sessionId: string,
    rawText: string
  ): { ok: boolean; error?: string; answerText?: string } {
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, error: "Oda bulunamadı." };
    if (room.phase !== "answering") {
      return { ok: false, error: "Şu anda cevap gönderme aşamasında değiliz." };
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.kicked) {
      return { ok: false, error: "Oturumun geçerli değil." };
    }
    if (participant.restricted) {
      return {
        ok: false,
        error: "Moderatör tarafından geçici olarak kısıtlandığın için cevap gönderemezsin.",
      };
    }

    const qState = room.activeQuestions[room.currentQuestionIndex];
    if (!qState) return { ok: false, error: "Aktif soru bulunamadı." };

    if (qState.submittedSessionIds.has(sessionId)) {
      return { ok: false, error: "Bu soru için cevabını zaten gönderdin." };
    }

    const cleaned = sanitizeText(rawText);
    if (cleaned.length < 1) {
      return { ok: false, error: "Lütfen cevabını yaz." };
    }
    if (cleaned.length > MAX_ANSWER_LENGTH) {
      return {
        ok: false,
        error: `Cevabın en fazla ${MAX_ANSWER_LENGTH} karakter olabilir.`,
      };
    }

    const privacyCheck = validateContentPrivacy(cleaned);
    if (!privacyCheck.ok) {
      return { ok: false, error: privacyCheck.reason };
    }

    const answer: InternalAnswer = {
      id: crypto.randomBytes(8).toString("hex"),
      questionIndex: room.currentQuestionIndex,
      authorSessionId: participant.sessionId,
      nickname: participant.nickname,
      avatarId: participant.avatarId,
      avatarColor: participant.avatarColor,
      text: cleaned,
      createdAt: Date.now(),
      highlighted: false,
      removed: false,
      reactions: {
        heart: new Set(),
        sparkle: new Set(),
        clap: new Set(),
        bulb: new Set(),
        smile: new Set(),
      },
      comments: [],
      reportedBy: new Set(),
    };

    qState.answers.push(answer);
    qState.submittedSessionIds.add(sessionId);
    this.touch(room);

    // O(1) delta updates: count only for participants (answer text stays strictly hidden!),
    // preview card only for the room moderator.
    const submittedCount = qState.answers.filter((a) => !a.removed).length;
    this.callbacks.onCountsChanged(roomCode);
    this.callbacks.onModAnswerPreview(roomCode, {
      questionIndex: room.currentQuestionIndex,
      answer: this.serializeAnswer(answer, null),
      submittedCount,
    });

    return { ok: true, answerText: cleaned };
  }

  toggleReaction(
    roomCode: string,
    sessionId: string,
    answerId: string,
    reaction: ReactionType
  ): { ok: boolean; error?: string } {
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, error: "Oda bulunamadı." };
    if (room.phase === "ended" || room.phase === "lobby") {
      return { ok: false, error: "Oturum kapalı olduğu için tepki eklenemez." };
    }
    if (!VALID_REACTIONS.has(reaction)) {
      return { ok: false, error: "Geçersiz tepki türü." };
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.kicked) {
      return { ok: false, error: "Oturum geçerli değil." };
    }
    if (participant.restricted) {
      return { ok: false, error: "Kısıtlı modda tepki verilemez." };
    }

    const found = this.findRevealedAnswer(room, answerId);
    if (!found) return { ok: false, error: "Cevap bulunamadı veya henüz açılmadı." };

    const bucket = found.answer.reactions[reaction];
    let active: boolean;
    if (bucket.has(sessionId)) {
      bucket.delete(sessionId);
      active = false;
    } else {
      bucket.add(sessionId);
      active = true;
    }

    this.touch(room);
    this.callbacks.onReactionChanged(roomCode, {
      answerId: found.answer.id,
      reactions: {
        heart: found.answer.reactions.heart.size,
        sparkle: found.answer.reactions.sparkle.size,
        clap: found.answer.reactions.clap.size,
        bulb: found.answer.reactions.bulb.size,
        smile: found.answer.reactions.smile.size,
      },
      actorSessionId: sessionId,
      reaction,
      active,
    });
    return { ok: true };
  }

  addComment(
    roomCode: string,
    sessionId: string,
    answerId: string,
    rawText: string
  ): { ok: boolean; error?: string } {
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: false, error: "Oda bulunamadı." };
    if (room.phase === "ended" || room.phase === "lobby") {
      return { ok: false, error: "Oturum sona erdiği için yorum yapılamaz." };
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.kicked) {
      return { ok: false, error: "Oturum geçerli değil." };
    }
    if (participant.restricted) {
      return {
        ok: false,
        error: "Moderatör tarafından geçici olarak kısıtlandığın için yorum yapamazsın.",
      };
    }

    const found = this.findRevealedAnswer(room, answerId);
    if (!found) {
      return { ok: false, error: "Cevap bulunamadı veya henüz keşfe açılmadı." };
    }

    const cleaned = sanitizeText(rawText);
    if (!cleaned) return { ok: false, error: "Lütfen bir yorum yaz." };
    if (cleaned.length > MAX_COMMENT_LENGTH) {
      return {
        ok: false,
        error: `Yorumun en fazla ${MAX_COMMENT_LENGTH} karakter olabilir.`,
      };
    }

    const privacyCheck = validateContentPrivacy(cleaned);
    if (!privacyCheck.ok) {
      return { ok: false, error: privacyCheck.reason };
    }

    const internalComment: InternalComment = {
      id: crypto.randomBytes(8).toString("hex"),
      answerId: found.answer.id,
      authorSessionId: participant.sessionId,
      nickname: participant.nickname,
      avatarId: participant.avatarId,
      avatarColor: participant.avatarColor,
      text: cleaned,
      createdAt: Date.now(),
      removed: false,
      reportedBy: new Set(),
    };

    found.answer.comments.push(internalComment);
    this.touch(room);

    const publicComment: CommentItem = {
      id: internalComment.id,
      answerId: internalComment.answerId,
      authorSessionId: internalComment.authorSessionId,
      nickname: internalComment.nickname,
      avatarId: internalComment.avatarId,
      avatarColor: internalComment.avatarColor,
      text: internalComment.text,
      createdAt: internalComment.createdAt,
      reportCount: 0,
      reportedByMe: false,
    };

    this.callbacks.onCommentAdded(roomCode, {
      answerId: found.answer.id,
      comment: publicComment,
    });
    return { ok: true };
  }

  reportContent(
    roomCode: string,
    sessionId: string,
    targetType: "answer" | "comment",
    answerId: string,
    commentId?: string
  ): { ok: boolean; error?: string } {
    const room = this.rooms.get(roomCode);
    if (!room || room.phase === "ended") {
      return { ok: false, error: "Oturum aktif değil." };
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.kicked || participant.restricted) {
      return { ok: false, error: "Bu işlem şu an yapılamıyor." };
    }

    const found = this.findRevealedAnswer(room, answerId);
    if (!found) return { ok: false, error: "İçerik bulunamadı." };

    if (targetType === "answer") {
      found.answer.reportedBy.add(sessionId);
      room.dismissedReportIds.delete(`answer:${found.answer.id}`);
    } else if (targetType === "comment" && commentId) {
      const cmt = found.answer.comments.find((c) => c.id === commentId && !c.removed);
      if (!cmt) return { ok: false, error: "Yorum bulunamadı." };
      cmt.reportedBy.add(sessionId);
      room.dismissedReportIds.delete(`comment:${cmt.id}`);
    } else {
      return { ok: false, error: "Geçersiz bildirim hedefi." };
    }

    this.touch(room);
    this.callbacks.onModReportsChanged(roomCode, this.buildReports(room));
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Moderator Moderation Controls (Delta-broadcasted)
  // ---------------------------------------------------------------------------
  highlightAnswer(
    roomCode: string,
    moderatorToken: string,
    answerId: string,
    highlighted: boolean
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    const found = this.findAnyAnswer(room, answerId);
    if (!found) return { ok: false, error: "Cevap bulunamadı." };

    found.answer.highlighted = Boolean(highlighted);
    this.touch(room);
    this.callbacks.onAnswerHighlighted(roomCode, {
      answerId: found.answer.id,
      highlighted: found.answer.highlighted,
    });
    return { ok: true };
  }

  removeAnswer(
    roomCode: string,
    moderatorToken: string,
    answerId: string
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    const found = this.findAnyAnswer(room, answerId);
    if (!found) return { ok: false, error: "Cevap bulunamadı." };

    found.answer.removed = true;
    found.answer.highlighted = false;
    found.answer.text = "";
    found.answer.comments = [];
    found.answer.reportedBy.clear();

    this.touch(room);
    this.callbacks.onAnswerRemoved(roomCode, { answerId: found.answer.id });
    this.callbacks.onModReportsChanged(roomCode, this.buildReports(room));
    this.callbacks.onCountsChanged(roomCode);
    return { ok: true };
  }

  removeComment(
    roomCode: string,
    moderatorToken: string,
    answerId: string,
    commentId: string
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    const found = this.findAnyAnswer(room, answerId);
    if (!found) return { ok: false, error: "Cevap bulunamadı." };

    const cmt = found.answer.comments.find((c) => c.id === commentId);
    if (!cmt) return { ok: false, error: "Yorum bulunamadı." };
    cmt.removed = true;
    cmt.text = "";
    cmt.reportedBy.clear();

    this.touch(room);
    this.callbacks.onCommentRemoved(roomCode, {
      answerId: found.answer.id,
      commentId: cmt.id,
    });
    this.callbacks.onModReportsChanged(roomCode, this.buildReports(room));
    return { ok: true };
  }

  dismissReport(
    roomCode: string,
    moderatorToken: string,
    reportId: string
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };
    room.dismissedReportIds.add(reportId);
    this.touch(room);
    this.callbacks.onModReportsChanged(roomCode, this.buildReports(room));
    return { ok: true };
  }

  restrictParticipant(
    roomCode: string,
    moderatorToken: string,
    targetSessionId: string,
    restricted: boolean,
    kick = false
  ): { ok: boolean; error?: string } {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return { ok: false, error: "Yetkisiz işlem." };

    const participant = room.participants.get(targetSessionId);
    if (!participant) return { ok: false, error: "Katılımcı bulunamadı." };

    participant.restricted = Boolean(restricted || kick);
    if (kick) {
      participant.kicked = true;
      const socketsToDisconnect = Array.from(participant.socketIds);
      participant.socketIds.clear();
      this.callbacks.onParticipantKicked?.(roomCode, socketsToDisconnect);
      this.callbacks.onCountsChanged(roomCode);
    } else {
      this.callbacks.onParticipantRestricted(
        roomCode,
        targetSessionId,
        participant.restricted
      );
      this.callbacks.onModParticipantsChanged(
        roomCode,
        this.buildParticipantSummaries(room)
      );
    }

    this.touch(room);
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Snapshot Builders (Strict Phase & Role Isolation)
  // ---------------------------------------------------------------------------
  private findRevealedAnswer(
    room: InternalRoom,
    answerId: string
  ): { question: InternalQuestionState; answer: InternalAnswer } | null {
    for (const q of room.activeQuestions) {
      if (!q.revealed) continue;
      const ans = q.answers.find((a) => a.id === answerId && !a.removed);
      if (ans) return { question: q, answer: ans };
    }
    return null;
  }

  private findAnyAnswer(
    room: InternalRoom,
    answerId: string
  ): { question: InternalQuestionState; answer: InternalAnswer } | null {
    for (const q of room.activeQuestions) {
      const ans = q.answers.find((a) => a.id === answerId && !a.removed);
      if (ans) return { question: q, answer: ans };
    }
    return null;
  }

  private serializeAnswer(
    ans: InternalAnswer,
    viewerSessionId: string | null
  ): AnswerCardItem {
    const reactions: Record<ReactionType, number> = {
      heart: ans.reactions.heart.size,
      sparkle: ans.reactions.sparkle.size,
      clap: ans.reactions.clap.size,
      bulb: ans.reactions.bulb.size,
      smile: ans.reactions.smile.size,
    };

    const myReactions: ReactionType[] = [];
    if (viewerSessionId) {
      for (const r of VALID_REACTIONS) {
        if (ans.reactions[r].has(viewerSessionId)) {
          myReactions.push(r);
        }
      }
    }

    const comments: CommentItem[] = ans.comments
      .filter((c) => !c.removed)
      .map((c) => ({
        id: c.id,
        answerId: c.answerId,
        authorSessionId: c.authorSessionId,
        nickname: c.nickname,
        avatarId: c.avatarId,
        avatarColor: c.avatarColor,
        text: c.text,
        createdAt: c.createdAt,
        reportCount: c.reportedBy.size,
        reportedByMe: viewerSessionId ? c.reportedBy.has(viewerSessionId) : false,
      }));

    return {
      id: ans.id,
      questionIndex: ans.questionIndex,
      authorSessionId: ans.authorSessionId,
      nickname: ans.nickname,
      avatarId: ans.avatarId,
      avatarColor: ans.avatarColor,
      text: ans.text,
      createdAt: ans.createdAt,
      highlighted: ans.highlighted,
      reactions,
      myReactions,
      comments,
      reportCount: ans.reportedBy.size,
      reportedByMe: viewerSessionId ? ans.reportedBy.has(viewerSessionId) : false,
    };
  }

  private getConnectedCount(room: InternalRoom): number {
    let count = 0;
    for (const p of room.participants.values()) {
      if (!p.kicked && (p.socketIds.size > 0 || p.isDemoBot)) {
        count++;
      }
    }
    return count;
  }

  private getLobbyPeers(room: InternalRoom): LobbyPeer[] {
    const peers: LobbyPeer[] = [];
    for (const p of room.participants.values()) {
      if (p.kicked || (p.socketIds.size === 0 && !p.isDemoBot)) continue;
      peers.push({
        sessionId: p.sessionId,
        nickname: p.nickname,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
      });
      if (peers.length >= MAX_LOBBY_PEERS_IN_SNAPSHOT) break;
    }
    return peers;
  }

  private buildReports(room: InternalRoom): ReportAlert[] {
    const reports: ReportAlert[] = [];
    for (let qIdx = 0; qIdx < room.activeQuestions.length; qIdx++) {
      const q = room.activeQuestions[qIdx];
      for (const ans of q.answers) {
        if (ans.removed) continue;
        const ansRepId = `answer:${ans.id}`;
        if (ans.reportedBy.size > 0 && !room.dismissedReportIds.has(ansRepId)) {
          reports.push({
            id: ansRepId,
            targetType: "answer",
            targetId: ans.id,
            answerId: ans.id,
            questionIndex: qIdx,
            authorSessionId: ans.authorSessionId,
            authorNickname: ans.nickname,
            contentPreview: ans.text,
            reportCount: ans.reportedBy.size,
            createdAt: ans.createdAt,
          });
        }

        for (const cmt of ans.comments) {
          if (cmt.removed) continue;
          const cmtRepId = `comment:${cmt.id}`;
          if (cmt.reportedBy.size > 0 && !room.dismissedReportIds.has(cmtRepId)) {
            reports.push({
              id: cmtRepId,
              targetType: "comment",
              targetId: cmt.id,
              answerId: ans.id,
              questionIndex: qIdx,
              authorSessionId: cmt.authorSessionId,
              authorNickname: cmt.nickname,
              contentPreview: cmt.text,
              reportCount: cmt.reportedBy.size,
              createdAt: cmt.createdAt,
            });
          }
        }
      }
    }
    return reports;
  }

  private buildParticipantSummaries(room: InternalRoom): ParticipantSummary[] {
    const currentQ =
      room.currentQuestionIndex >= 0
        ? room.activeQuestions[room.currentQuestionIndex] ?? null
        : null;

    return Array.from(room.participants.values())
      .filter((p) => !p.kicked)
      .map((p) => ({
        sessionId: p.sessionId,
        nickname: p.nickname,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
        connected: p.socketIds.size > 0 || Boolean(p.isDemoBot),
        restricted: p.restricted,
        hasAnsweredCurrent: currentQ
          ? currentQ.submittedSessionIds.has(p.sessionId)
          : false,
      }));
  }

  private buildEndedParticipantSnapshot(room: InternalRoom): ParticipantRoomSnapshot {
    return {
      roomCode: room.roomCode,
      isDemo: room.isDemo,
      phase: "ended",
      connectedCount: 0,
      submittedCount: 0,
      lobbyPeers: [],
      currentQuestionIndex: -1,
      totalQuestions: 0,
      currentQuestion: null,
      revealedQuestions: [],
      hasSubmittedCurrent: false,
      myCurrentAnswerText: null,
      timer: this.getTimerState(room),
      me: {
        sessionId: "ended",
        nickname: "",
        avatarId: "panda",
        avatarColor: "#0B4CF5",
        restricted: false,
      },
      endedAt: room.endedAt,
    };
  }

  getParticipantSnapshot(
    roomCode: string,
    sessionId: string
  ): ParticipantRoomSnapshot | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;

    if (room.phase === "ended") {
      return this.buildEndedParticipantSnapshot(room);
    }

    const me = room.participants.get(sessionId);
    if (!me) return null;

    const currentQ =
      room.currentQuestionIndex >= 0
        ? room.activeQuestions[room.currentQuestionIndex] ?? null
        : null;

    const revealedQuestions: RevealedQuestionView[] = [];
    for (let i = 0; i < room.activeQuestions.length; i++) {
      const q = room.activeQuestions[i];
      if (!q.revealed) continue;
      revealedQuestions.push({
        index: i,
        id: q.id,
        text: q.text,
        answers: q.answers
          .filter((a) => !a.removed)
          .map((a) => this.serializeAnswer(a, sessionId)),
      });
    }

    const myCurrentAnswer = currentQ
      ? currentQ.answers.find(
          (a) => a.authorSessionId === sessionId && !a.removed
        )
      : undefined;

    return {
      roomCode: room.roomCode,
      isDemo: room.isDemo,
      phase: room.phase,
      connectedCount: this.getConnectedCount(room),
      submittedCount: currentQ
        ? currentQ.answers.filter((a) => !a.removed).length
        : 0,
      lobbyPeers: room.phase === "lobby" ? this.getLobbyPeers(room) : [],
      currentQuestionIndex: room.currentQuestionIndex,
      totalQuestions:
        room.phase === "lobby"
          ? room.draftQuestions.filter((q) => q.enabled).length
          : room.activeQuestions.length,
      currentQuestion: currentQ
        ? {
            index: room.currentQuestionIndex,
            id: currentQ.id,
            text: currentQ.text,
          }
        : null,
      revealedQuestions,
      hasSubmittedCurrent: currentQ
        ? currentQ.submittedSessionIds.has(sessionId)
        : false,
      myCurrentAnswerText: myCurrentAnswer?.text ?? null,
      timer: this.getTimerState(room),
      me: {
        sessionId: me.sessionId,
        nickname: me.nickname,
        avatarId: me.avatarId,
        avatarColor: me.avatarColor,
        restricted: me.restricted,
      },
      endedAt: room.endedAt,
    };
  }

  getModeratorSnapshot(
    roomCode: string,
    moderatorToken: string
  ): ModeratorRoomSnapshot | null {
    const room = this.verifyModerator(roomCode, moderatorToken);
    if (!room) return null;

    const currentQ =
      room.currentQuestionIndex >= 0
        ? room.activeQuestions[room.currentQuestionIndex] ?? null
        : null;

    const allQuestionsData: ModeratorQuestionView[] = room.activeQuestions.map(
      (q, index) => ({
        index,
        id: q.id,
        text: q.text,
        revealed: q.revealed,
        answers: q.answers
          .filter((a) => !a.removed)
          .map((a) => this.serializeAnswer(a, null)),
      })
    );

    return {
      roomCode: room.roomCode,
      isDemo: room.isDemo,
      phase: room.phase,
      connectedCount: this.getConnectedCount(room),
      submittedCount: currentQ
        ? currentQ.answers.filter((a) => !a.removed).length
        : 0,
      currentQuestionIndex: room.currentQuestionIndex,
      totalQuestions:
        room.phase === "lobby"
          ? room.draftQuestions.filter((q) => q.enabled).length
          : room.activeQuestions.length,
      currentQuestion: currentQ
        ? {
            index: room.currentQuestionIndex,
            id: currentQ.id,
            text: currentQ.text,
          }
        : null,
      questions: room.draftQuestions.map((q) => ({ ...q })),
      durations: { ...room.durations },
      allQuestionsData,
      participants: this.buildParticipantSummaries(room),
      reports: this.buildReports(room),
      timer: this.getTimerState(room),
      endedAt: room.endedAt,
    };
  }

  getSocketIdsForParticipant(roomCode: string, sessionId: string): string[] {
    const room = this.rooms.get(roomCode);
    if (!room) return [];
    const p = room.participants.get(sessionId);
    return p ? Array.from(p.socketIds) : [];
  }

  sweepExpiredRooms(now = Date.now()): number {
    let removed = 0;
    for (const [roomCode, room] of this.rooms.entries()) {
      const isEndedExpired =
        room.phase === "ended" &&
        room.endedAt !== null &&
        now - room.endedAt >= this.endedTombstoneTtlMs;

      const isInactive = now - room.lastActivityAt >= this.inactivityTtlMs;
      const isTooOld = now - room.createdAt >= this.maxLifetimeMs;

      if (isEndedExpired || isInactive || isTooOld) {
        this.clearTimer(room);
        room.activeQuestions = [];
        room.draftQuestions = [];
        room.participants.clear();
        room.reconnectIndex.clear();
        this.rooms.delete(roomCode);
        removed++;
      }
    }
    return removed;
  }

  destroyAll(): void {
    for (const room of this.rooms.values()) {
      this.clearTimer(room);
    }
    this.rooms.clear();
  }
}
