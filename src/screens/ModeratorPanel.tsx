import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Eye,
  Link2,
  Minus,
  Pause,
  Play,
  Plus,
  Settings,
  Shield,
  ShieldBan,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  UserX,
  Users,
  X,
} from "lucide-react";
import { MAX_QUESTION_LENGTH } from "../../shared/defaults";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  PhaseDurations,
  QuestionItem,
  TimerControlAction,
} from "../../shared/types";
import AnswerCard from "../components/AnswerCard";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import SnowCap from "../components/SnowCap";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface ModeratorPanelProps {
  state: ModeratorRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  onUpdateConfig: (payload: {
    questions?: QuestionItem[];
    durations?: Partial<PhaseDurations>;
  }) => Promise<AckResult>;
  onStartGame: () => Promise<AckResult>;
  onSetPhase: (phase: "discover" | "share") => Promise<AckResult>;
  onNextQuestion: () => Promise<AckResult>;
  onControlTimer: (action: TimerControlAction) => Promise<AckResult>;
  onHighlightAnswer: (answerId: string, highlighted: boolean) => Promise<AckResult>;
  onRemoveAnswer: (answerId: string) => Promise<AckResult>;
  onRemoveComment: (answerId: string, commentId: string) => Promise<AckResult>;
  onDismissReport: (reportId: string) => Promise<AckResult>;
  onRestrictParticipant: (
    targetSessionId: string,
    restricted: boolean,
    kick?: boolean
  ) => Promise<AckResult>;
  onEndRoom: () => Promise<AckResult>;
  onLeave: () => void;
}

export default function ModeratorPanel({
  state,
  connectionStatus,
  clockOffsetMs,
  snowEnabled,
  onToggleSnow,
  onUpdateConfig,
  onStartGame,
  onSetPhase,
  onNextQuestion,
  onControlTimer,
  onHighlightAnswer,
  onRemoveAnswer,
  onRemoveComment,
  onDismissReport,
  onRestrictParticipant,
  onEndRoom,
  onLeave,
}: ModeratorPanelProps) {
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [questionSettingsOpen, setQuestionSettingsOpen] = useState(false);
  const [controlsMenuOpen, setControlsMenuOpen] = useState(false);
  const [moderationModalOpen, setModerationModalOpen] = useState(false);
  const [moderationTab, setModerationTab] = useState<"reports" | "participants">(
    "reports"
  );
  const [confirmEnd, setConfirmEnd] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");

  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setControlsMenuOpen(false);
        setConfirmEnd(false);
      }
    };
    if (controlsMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [controlsMenuOpen]);

  const enabledQuestionsCount = useMemo(
    () => state.questions.filter((q) => q.enabled).length,
    [state.questions]
  );

  const formattedCode = `${state.roomCode.slice(0, 3)} ${state.roomCode.slice(3)}`;

  const currentQData =
    state.currentQuestionIndex >= 0
      ? state.allQuestionsData[state.currentQuestionIndex] ?? null
      : null;

  const highlightedCards = useMemo(
    () => (currentQData?.answers ?? []).filter((a) => a.highlighted),
    [currentQData]
  );

  const otherCards = useMemo(
    () => (currentQData?.answers ?? []).filter((a) => !a.highlighted),
    [currentQData]
  );

  const isLastQuestion =
    state.currentQuestionIndex >= 0 &&
    state.currentQuestionIndex >= state.totalQuestions - 1;

  const connectedParticipants = useMemo(
    () => state.participants.filter((p) => p.connected),
    [state.participants]
  );

  const runAction = async (fn: () => Promise<AckResult>) => {
    setActionError(null);
    const res = await fn();
    if (!res.ok && res.error) {
      setActionError(res.error);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      setCopiedType("code");
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}/?room=${state.roomCode}`;
      await navigator.clipboard.writeText(url);
      setCopiedType("link");
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  // Question Settings handlers
  const toggleQuestion = (id: string) => {
    const next = state.questions.map((q) =>
      q.id === id ? { ...q, enabled: !q.enabled } : q
    );
    void runAction(() => onUpdateConfig({ questions: next }));
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= state.questions.length) return;
    const next = [...state.questions];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    void runAction(() => onUpdateConfig({ questions: next }));
  };

  const saveEditedQuestion = (id: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const next = state.questions.map((q) =>
      q.id === id ? { ...q, text: trimmed } : q
    );
    setEditingId(null);
    setEditingText("");
    void runAction(() => onUpdateConfig({ questions: next }));
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    const next: QuestionItem[] = [
      ...state.questions,
      {
        id: `custom-${Date.now()}`,
        text: trimmed.slice(0, MAX_QUESTION_LENGTH),
        enabled: true,
      },
    ];
    setNewQuestionText("");
    void runAction(() => onUpdateConfig({ questions: next }));
  };

  const handleDurationChange = (key: keyof PhaseDurations, rawValue: string) => {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    const clamped = Math.min(600, Math.max(10, Math.round(num)));
    void runAction(() => onUpdateConfig({ durations: { [key]: clamped } }));
  };

  // Compact Header Right Controls
  const headerRight = (
    <div className="flex items-center gap-1.5">
      {state.phase !== "lobby" && (
        <span className="hidden rounded-xl bg-[#EEF6FF] px-2.5 py-1 font-mono text-xs font-extrabold tracking-wider text-[#0B1F4B] sm:inline-block">
          {state.roomCode}
        </span>
      )}

      {state.phase !== "lobby" && (
        <button
          type="button"
          onClick={() => {
            setModerationTab(state.reports.length > 0 ? "reports" : "participants");
            setModerationModalOpen(true);
          }}
          className={`relative inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-xs font-bold transition ${
            state.reports.length > 0
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:text-[#0B4CF5]"
          }`}
          title="Bildirimler ve moderasyon"
        >
          <Shield className="h-4 w-4" />
          {state.reports.length > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
              {state.reports.length}
            </span>
          )}
        </button>
      )}

      {state.phase !== "lobby" && (
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setControlsMenuOpen((prev) => !prev);
              setConfirmEnd(false);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-sky-200 hover:text-[#0B4CF5]"
            title="Süre ve oturum ayarları"
            aria-label="Süre ve oturum ayarları"
          >
            <Settings className="h-4 w-4" />
          </button>

          {controlsMenuOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-sky-100 bg-white p-2 shadow-xl shadow-blue-900/10 animate-fade-in">
              <button
                type="button"
                onClick={() => {
                  void runAction(() =>
                    onControlTimer(state.timer.paused ? "resume" : "pause")
                  );
                  setControlsMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[#0B1F4B] hover:bg-[#F4F9FF]"
              >
                {state.timer.paused ? (
                  <>
                    <Play className="h-4 w-4 text-emerald-600" />
                    Süreyi Devam Ettir
                  </>
                ) : (
                  <>
                    <Pause className="h-4 w-4 text-amber-600" />
                    Süreyi Duraklat
                  </>
                )}
              </button>

              <div className="grid grid-cols-3 gap-1 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => void runAction(() => onControlTimer("sub15"))}
                  className="inline-flex items-center justify-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:border-sky-200 hover:bg-[#EEF6FF] hover:text-[#0B4CF5]"
                  title="Süreyi 15 saniye azalt"
                >
                  <Minus className="h-3 w-3" />
                  15 sn
                </button>
                <button
                  type="button"
                  onClick={() => void runAction(() => onControlTimer("add15"))}
                  className="inline-flex items-center justify-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:border-sky-200 hover:bg-[#EEF6FF] hover:text-[#0B4CF5]"
                  title="Süreye 15 saniye ekle"
                >
                  <Plus className="h-3 w-3" />
                  15 sn
                </button>
                <button
                  type="button"
                  onClick={() => void runAction(() => onControlTimer("add30"))}
                  className="inline-flex items-center justify-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:border-sky-200 hover:bg-[#EEF6FF] hover:text-[#0B4CF5]"
                  title="Süreye 30 saniye ekle"
                >
                  <Plus className="h-3 w-3" />
                  30 sn
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setControlsMenuOpen(false);
                  void runAction(onNextQuestion);
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[#0B4CF5] hover:bg-[#EEF6FF]"
              >
                <SkipForward className="h-4 w-4" />
                {isLastQuestion ? "Oyunu Tamamla" : "Sonraki Soruya Geç"}
              </button>

              <div className="my-1.5 border-t border-slate-100" />

              {!confirmEnd ? (
                <button
                  type="button"
                  onClick={() => setConfirmEnd(true)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-rose-600 hover:bg-rose-50"
                >
                  <Square className="h-3.5 w-3.5" />
                  Oturumu Sonlandır
                </button>
              ) : (
                <div className="space-y-2 rounded-xl bg-rose-50 p-2.5">
                  <p className="text-[11px] font-bold text-rose-800">
                    Oturumu bitirip verileri temizle?
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmEnd(false);
                        setControlsMenuOpen(false);
                        void runAction(onEndRoom);
                      }}
                      className="flex-1 rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white"
                    >
                      Bitir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(false)}
                      className="flex-1 rounded-lg bg-white py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200"
                    >
                      İptal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-[#E8F3FF] via-[#F5FAFF] to-white pb-12">
      <BrandHeader
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        snowEnabled={snowEnabled}
        onToggleSnow={onToggleSnow}
        rightSlot={headerRight}
        onLeave={state.phase === "lobby" ? onLeave : undefined}
      />

      <main className="relative z-20 mx-auto w-full max-w-4xl px-4 pt-6 animate-fade-in">
        {actionError && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {actionError}
          </div>
        )}

        {/* =================================================================== */}
        {/* 1. PRE-GAME LOBBY — KAHOOT-STYLE COZY VIEW                          */}
        {/* =================================================================== */}
        {state.phase === "lobby" && (
          <div className="mx-auto max-w-md space-y-5 pt-3 animate-slide-up">
            <section className="rounded-3xl border border-sky-100 bg-white/95 p-7 text-center shadow-sm sm:p-9">
              <p className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Oda Kodu
              </p>

              <p className="mt-2 font-mono text-5xl font-extrabold tracking-[0.16em] text-[#0B1F4B] sm:text-6xl">
                {formattedCode}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-sky-200 bg-[#F4F9FF] px-4 py-2 text-xs font-bold text-[#0B4CF5] transition hover:bg-[#E6F2FF]"
                >
                  {copiedType === "code" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Kod Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Kodu Kopyala
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-sky-200 bg-[#F4F9FF] px-4 py-2 text-xs font-bold text-[#0B4CF5] transition hover:bg-[#E6F2FF]"
                >
                  {copiedType === "link" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Link Kopyalandı
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      Linki Kopyala
                    </>
                  )}
                </button>
              </div>

              <div className="mt-7 flex items-center justify-center gap-2 text-[#0B1F4B]">
                <Users className="h-5 w-5 text-[#0B4CF5]" />
                <span className="font-display text-2xl font-extrabold tabular-nums">
                  {state.connectedCount}
                </span>
                <span className="text-sm font-semibold text-slate-500">
                  Katılımcı
                </span>
              </div>

              {/* Cute live participant avatars strip */}
              {connectedParticipants.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                  {connectedParticipants.slice(0, 14).map((p) => (
                    <span
                      key={p.sessionId}
                      title={p.nickname}
                      className="animate-pop-in"
                    >
                      <AvatarBadge
                        avatarId={p.avatarId}
                        color={p.avatarColor}
                        size="sm"
                      />
                    </span>
                  ))}
                  {connectedParticipants.length > 14 && (
                    <span className="rounded-full bg-[#EEF6FF] px-2.5 py-1 text-xs font-bold text-[#0B4CF5]">
                      +{connectedParticipants.length - 14}
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={enabledQuestionsCount === 0}
                onClick={() => runAction(onStartGame)}
                className="relative mt-7 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-6 py-3.5 text-lg font-extrabold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:opacity-50"
              >
                <SnowCap visible={snowEnabled} variant="primary" />
                <Play className="h-5 w-5 fill-current" />
                <span>Oyunu Başlat</span>
              </button>
            </section>

            <div className="text-center">
              <button
                type="button"
                onClick={() => setQuestionSettingsOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/90 px-4 py-2 text-xs font-bold text-slate-600 shadow-2xs transition hover:border-[#0B4CF5] hover:text-[#0B4CF5]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#0B4CF5]" />
                <span>Soru &amp; Süre Ayarları ({enabledQuestionsCount} soru)</span>
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* 2. PHASE 1 — ANSWERING                                              */}
        {/* =================================================================== */}
        {state.phase === "answering" && (
          <div className="mx-auto max-w-xl space-y-5 pt-2 animate-fade-in">
            <section className="space-y-6 rounded-3xl border border-sky-100 bg-white/95 p-6 text-center shadow-sm sm:p-9">
              <span className="inline-block rounded-full bg-[#EEF6FF] px-3.5 py-1 text-xs font-extrabold text-[#0B4CF5]">
                Soru {state.currentQuestionIndex + 1} / {state.totalQuestions}
              </span>

              <h1 className="font-display text-2xl font-extrabold leading-snug text-[#0B1F4B] sm:text-3xl">
                {state.currentQuestion?.text}
              </h1>

              <CountdownTimer
                timer={state.timer}
                clockOffsetMs={clockOffsetMs}
                large
              />

              <div className="inline-flex items-center gap-2 rounded-2xl bg-[#F4F9FF] px-5 py-3 text-sm font-bold text-[#0B1F4B]">
                <span className="font-display text-xl font-extrabold text-[#0B4CF5] tabular-nums">
                  {state.submittedCount}
                </span>
                <span className="text-slate-500">
                  / {state.connectedCount} cevap geldi
                </span>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => runAction(() => onSetPhase("discover"))}
                  className="relative inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-6 py-3.5 text-base font-extrabold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2]"
                >
                  <SnowCap visible={snowEnabled} variant="primary" />
                  <Eye className="h-5 w-5" />
                  <span>Cevapları Göster</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* =================================================================== */}
        {/* 3. PHASE 2 — DISCOVER & CONNECT                                     */}
        {/* =================================================================== */}
        {state.phase === "discover" && (
          <div className="space-y-5 animate-fade-in">
            <section className="flex flex-col justify-between gap-4 rounded-3xl border border-sky-100 bg-white/95 p-5 shadow-xs sm:flex-row sm:items-center sm:p-6">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#EEF6FF] px-3 py-0.5 text-xs font-extrabold text-[#0B4CF5]">
                    Keşfet &amp; Bağlan • Soru {state.currentQuestionIndex + 1}/
                    {state.totalQuestions}
                  </span>
                  <CountdownTimer
                    timer={state.timer}
                    clockOffsetMs={clockOffsetMs}
                    compact
                  />
                </div>
                <h1 className="font-display text-lg font-extrabold text-[#0B1F4B] sm:text-xl">
                  {state.currentQuestion?.text}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => runAction(() => onSetPhase("share"))}
                className="relative inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#093CC2]"
              >
                <SnowCap visible={snowEnabled} variant="primary" />
                <span>Paylaşım Aşamasına Geç</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>

            {currentQData && currentQData.answers.length === 0 ? (
              <div className="rounded-3xl border border-sky-100 bg-white/95 p-10 text-center text-sm font-semibold text-slate-500">
                Bu soru için henüz cevap gönderilmedi.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {(currentQData?.answers ?? []).map((card) => (
                  <AnswerCard
                    key={card.id}
                    card={card}
                    isModerator
                    onHighlight={onHighlightAnswer}
                    onRemoveAnswer={onRemoveAnswer}
                    onRemoveComment={onRemoveComment}
                    onRestrictAuthor={(sid) =>
                      onRestrictParticipant(sid, true, false)
                    }
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* 4. PHASE 3 — SHARE                                                  */}
        {/* =================================================================== */}
        {state.phase === "share" && (
          <div className="space-y-5 animate-fade-in">
            <section className="flex flex-col justify-between gap-4 rounded-3xl border border-[#0B4CF5]/30 bg-white/95 p-5 shadow-xs sm:flex-row sm:items-center sm:p-6">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#0B4CF5] px-3 py-0.5 text-xs font-extrabold text-white">
                    Paylaş • Soru {state.currentQuestionIndex + 1}/
                    {state.totalQuestions}
                  </span>
                  <CountdownTimer
                    timer={state.timer}
                    clockOffsetMs={clockOffsetMs}
                    compact
                  />
                </div>
                <h1 className="font-display text-lg font-extrabold text-[#0B1F4B] sm:text-xl">
                  {state.currentQuestion?.text}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => runAction(onNextQuestion)}
                className="relative inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#093CC2]"
              >
                <SnowCap visible={snowEnabled} variant="primary" />
                <span>{isLastQuestion ? "Oyunu Bitir" : "Sonraki Soru"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>

            {highlightedCards.length > 0 && (
              <section className="space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B4CF5]">
                  <Sparkles className="h-4 w-4" />
                  Öne Çıkan Cevaplar ({highlightedCards.length})
                </p>
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {highlightedCards.map((card) => (
                    <AnswerCard
                      key={card.id}
                      card={card}
                      isModerator
                      onHighlight={onHighlightAnswer}
                      onRemoveAnswer={onRemoveAnswer}
                      onRemoveComment={onRemoveComment}
                      onRestrictAuthor={(sid) =>
                        onRestrictParticipant(sid, true, false)
                      }
                    />
                  ))}
                </div>
              </section>
            )}

            {otherCards.length > 0 && (
              <section className="space-y-3">
                {highlightedCards.length > 0 && (
                  <p className="text-xs font-bold text-slate-500">
                    Diğer Cevaplar ({otherCards.length})
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {otherCards.map((card) => (
                    <AnswerCard
                      key={card.id}
                      card={card}
                      isModerator
                      onHighlight={onHighlightAnswer}
                      onRemoveAnswer={onRemoveAnswer}
                      onRemoveComment={onRemoveComment}
                      onRestrictAuthor={(sid) =>
                        onRestrictParticipant(sid, true, false)
                      }
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* ===================================================================== */}
      {/* OPTIONAL MODAL: Question & Duration Settings (Lobby)                  */}
      {/* ===================================================================== */}
      {questionSettingsOpen && state.phase === "lobby" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F4B]/40 p-4 backdrop-blur-xs animate-fade-in"
          onClick={() => setQuestionSettingsOpen(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#0B1F4B]">
                  Soru &amp; Süre Ayarları
                </h2>
                <p className="text-xs text-slate-500">
                  {enabledQuestionsCount} soru seçili
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuestionSettingsOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Kapat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-[#F4F9FF] p-3.5">
                <label className="space-y-1 text-center">
                  <span className="block text-[11px] font-bold text-slate-500">
                    Cevapla (sn)
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    step={5}
                    value={state.durations.answeringSec}
                    onChange={(e) =>
                      handleDurationChange("answeringSec", e.target.value)
                    }
                    className="w-full rounded-xl border border-sky-200 bg-white py-1.5 text-center font-mono text-sm font-bold text-[#0B1F4B]"
                  />
                </label>
                <label className="space-y-1 text-center">
                  <span className="block text-[11px] font-bold text-slate-500">
                    Keşfet (sn)
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    step={5}
                    value={state.durations.discoverSec}
                    onChange={(e) =>
                      handleDurationChange("discoverSec", e.target.value)
                    }
                    className="w-full rounded-xl border border-sky-200 bg-white py-1.5 text-center font-mono text-sm font-bold text-[#0B1F4B]"
                  />
                </label>
                <label className="space-y-1 text-center">
                  <span className="block text-[11px] font-bold text-slate-500">
                    Paylaş (sn)
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    step={5}
                    value={state.durations.shareSec}
                    onChange={(e) =>
                      handleDurationChange("shareSec", e.target.value)
                    }
                    className="w-full rounded-xl border border-sky-200 bg-white py-1.5 text-center font-mono text-sm font-bold text-[#0B1F4B]"
                  />
                </label>
              </div>

              <div className="space-y-2">
                {state.questions.map((q, index) => (
                  <div
                    key={q.id}
                    className={`flex items-start gap-2.5 rounded-2xl border p-3 ${
                      q.enabled
                        ? "border-sky-200 bg-[#F7FBFF]"
                        : "border-slate-200/80 bg-white opacity-65"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={q.enabled}
                      onChange={() => toggleQuestion(q.id)}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#0B4CF5]"
                    />

                    <div className="min-w-0 flex-1">
                      {editingId === q.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={MAX_QUESTION_LENGTH}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="min-w-0 flex-1 rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-sm text-[#0B1F4B]"
                          />
                          <button
                            type="button"
                            onClick={() => saveEditedQuestion(q.id)}
                            className="rounded-xl bg-[#0B4CF5] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Kaydet
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm font-semibold text-[#0B1F4B]">
                          {q.text}
                        </p>
                      )}
                    </div>

                    {editingId !== q.id && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveQuestion(index, -1)}
                          disabled={index === 0}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-100 hover:text-[#0B4CF5] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(index, 1)}
                          disabled={index === state.questions.length - 1}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-100 hover:text-[#0B4CF5] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(q.id);
                            setEditingText(q.text);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-100 hover:text-[#0B4CF5]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddQuestion} className="flex gap-2">
                <input
                  type="text"
                  maxLength={MAX_QUESTION_LENGTH}
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="Yeni soru ekle..."
                  className="min-w-0 flex-1 rounded-2xl border border-sky-200 bg-[#F7FBFF] px-4 py-2.5 text-sm text-[#0B1F4B] focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newQuestionText.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-2xl bg-[#0B4CF5] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Ekle
                </button>
              </form>
            </div>

            <div className="border-t border-slate-100 p-4 text-right">
              <button
                type="button"
                onClick={() => setQuestionSettingsOpen(false)}
                className="rounded-xl bg-[#0B4CF5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#093CC2]"
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* COMPACT MODERATION MODAL (Reports + Participants)                     */}
      {/* ===================================================================== */}
      {moderationModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F4B]/40 p-4 backdrop-blur-xs animate-fade-in"
          onClick={() => setModerationModalOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModerationTab("reports")}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                    moderationTab === "reports"
                      ? "bg-[#0B4CF5] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Bildirimler ({state.reports.length})
                </button>
                <button
                  type="button"
                  onClick={() => setModerationTab("participants")}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                    moderationTab === "participants"
                      ? "bg-[#0B4CF5] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Katılımcılar ({state.participants.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setModerationModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Kapat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {moderationTab === "reports" ? (
                state.reports.length === 0 ? (
                  <div className="py-10 text-center">
                    <ShieldCheck className="mx-auto h-8 w-8 text-emerald-500" />
                    <p className="mt-2 text-sm font-bold text-[#0B1F4B]">
                      Bekleyen bildirim yok
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {state.reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="space-y-2.5 rounded-2xl border border-rose-200 bg-rose-50/60 p-4"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>
                            {rep.targetType === "answer" ? "Cevap" : "Yorum"} •{" "}
                            {rep.authorNickname} ({rep.reportCount})
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#0B1F4B]">
                          &ldquo;{rep.contentPreview}&rdquo;
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                rep.targetType === "answer"
                                  ? onRemoveAnswer(rep.answerId)
                                  : onRemoveComment(rep.answerId, rep.targetId)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Kaldır
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                onRestrictParticipant(rep.authorSessionId, true, false)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900"
                          >
                            <ShieldBan className="h-3.5 w-3.5" />
                            Kısıtla
                          </button>
                          <button
                            type="button"
                            onClick={() => runAction(() => onDismissReport(rep.id))}
                            className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200"
                          >
                            Yoksay
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : state.participants.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Aktif katılımcı yok.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {state.participants.map((p) => (
                    <div
                      key={p.sessionId}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <AvatarBadge
                          avatarId={p.avatarId}
                          color={p.avatarColor}
                          size="sm"
                        />
                        <span className="text-sm font-bold text-[#0B1F4B]">
                          {p.nickname}
                        </span>
                        {p.restricted && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Kısıtlı
                          </span>
                        )}
                      </div>

                      {!p.sessionId.startsWith("demo-bot-") && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                onRestrictParticipant(
                                  p.sessionId,
                                  !p.restricted,
                                  false
                                )
                              )
                            }
                            className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                          >
                            {p.restricted ? "Aç" : "Kısıtla"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                onRestrictParticipant(p.sessionId, true, true)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            title="Odadan çıkar"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Çıkar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
