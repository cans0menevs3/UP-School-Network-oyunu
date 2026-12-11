export type RoomPhase = "lobby" | "answering" | "discover" | "share" | "ended";

export type ReactionType = "heart" | "sparkle" | "clap" | "bulb" | "smile";

export type AvatarId =
  | "panda"
  | "fox"
  | "owl"
  | "otter"
  | "koala"
  | "cat"
  | "dolphin"
  | "butterfly"
  | "hedgehog"
  | "swan"
  | "rabbit"
  | "bee";

export interface PhaseDurations {
  answeringSec: number;
  discoverSec: number;
  shareSec: number;
}

export interface QuestionItem {
  id: string;
  text: string;
  enabled: boolean;
}

export interface RoomTimerState {
  endsAt: number | null;
  remainingMs: number;
  totalMs: number;
  paused: boolean;
  serverNow: number;
}

export interface CommentItem {
  id: string;
  answerId: string;
  authorSessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  text: string;
  createdAt: number;
  reportCount: number;
  reportedByMe: boolean;
}

export interface AnswerCardItem {
  id: string;
  questionIndex: number;
  authorSessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  text: string;
  createdAt: number;
  highlighted: boolean;
  reactions: Record<ReactionType, number>;
  myReactions: ReactionType[];
  comments: CommentItem[];
  reportCount: number;
  reportedByMe: boolean;
}

export interface RevealedQuestionView {
  index: number;
  id: string;
  text: string;
  answers: AnswerCardItem[];
}

export interface ModeratorQuestionView extends RevealedQuestionView {
  revealed: boolean;
}

export interface ReportAlert {
  id: string;
  targetType: "answer" | "comment";
  targetId: string;
  answerId: string;
  questionIndex: number;
  authorSessionId: string;
  authorNickname: string;
  contentPreview: string;
  reportCount: number;
  createdAt: number;
}

export interface ParticipantSummary {
  sessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  connected: boolean;
  restricted: boolean;
  hasAnsweredCurrent: boolean;
}

export interface ParticipantSelf {
  sessionId: string;
  nickname: string;
  avatarId: AvatarId;
  avatarColor: string;
  restricted: boolean;
}

export interface ParticipantRoomSnapshot {
  roomCode: string;
  isDemo: boolean;
  phase: RoomPhase;
  connectedCount: number;
  submittedCount: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  currentQuestion: { index: number; id: string; text: string } | null;
  revealedQuestions: RevealedQuestionView[];
  hasSubmittedCurrent: boolean;
  myCurrentAnswerText: string | null;
  timer: RoomTimerState;
  me: ParticipantSelf;
  endedAt: number | null;
}

export interface ModeratorRoomSnapshot {
  roomCode: string;
  isDemo: boolean;
  phase: RoomPhase;
  connectedCount: number;
  submittedCount: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  currentQuestion: { index: number; id: string; text: string } | null;
  questions: QuestionItem[];
  durations: PhaseDurations;
  allQuestionsData: ModeratorQuestionView[];
  participants: ParticipantSummary[];
  reports: ReportAlert[];
  timer: RoomTimerState;
  endedAt: number | null;
}

export interface AckResult<T = Record<string, never>> {
  ok: boolean;
  error?: string;
  code?: string;
  data?: T;
}
