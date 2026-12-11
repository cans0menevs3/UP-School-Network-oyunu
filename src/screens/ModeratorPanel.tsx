import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  Flag,
  FlaskConical,
  Link2,
  Mic,
  Pause,
  Play,
  Plus,
  ShieldBan,
  ShieldCheck,
  SkipForward,
  Square,
  Trash2,
  UserX,
  Users,
} from "lucide-react";
import { MAX_QUESTION_LENGTH } from "../../shared/defaults";
import type {
  AckResult,
  ModeratorRoomSnapshot,
  PhaseDurations,
  QuestionItem,
} from "../../shared/types";
import AnswerCard from "../components/AnswerCard";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface ModeratorPanelProps {
  state: ModeratorRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
  onUpdateConfig: (payload: {
    questions?: QuestionItem[];
    durations?: Partial<PhaseDurations>;
  }) => Promise<AckResult>;
  onStartGame: () => Promise<AckResult>;
  onSetPhase: (phase: "discover" | "share") => Promise<AckResult>;
  onNextQuestion: () => Promise<AckResult>;
  onControlTimer: (action: "pause" | "resume" | "add15" | "add30") => Promise<AckResult>;
  onHighlightAnswer: (answerId: string, highlighted: boolean) => Promise<AckResult>;
  onRemoveAnswer: (answerId: string) => Promise<AckResult>;
  onRemoveComment: (answerId: string, commentId: string) => Promise<AckResult>;
  onDismissReport: (reportId: string) => Promise<AckResult>;
  onRestrictParticipant: (
    targetSessionId: string,
    restricted: boolean,
    kick?: boolean
  ) => Promise<AckResult>;
  onSeedDemo: () => Promise<AckResult>;
  onEndRoom: () => Promise<AckResult>;
  onLeave: () => void;
}

export default function ModeratorPanel({
  state,
  connectionStatus,
  clockOffsetMs,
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
  onSeedDemo,
  onEndRoom,
  onLeave,
}: ModeratorPanelProps) {
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  // Lobby question editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");

  // Live session view tabs
  const [liveTab, setLiveTab] = useState<"answers" | "reports" | "participants">(
    "answers"
  );
  const [viewedQIndex, setViewedQIndex] = useState<number>(
    Math.max(0, state.currentQuestionIndex)
  );

  useEffect(() => {
    if (state.currentQuestionIndex >= 0) {
      setViewedQIndex(state.currentQuestionIndex);
    }
  }, [state.currentQuestionIndex]);

  const enabledQuestionsCount = useMemo(
    () => state.questions.filter((q) => q.enabled).length,
    [state.questions]
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      setCopiedType("code");
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}/?room=${state.roomCode}`;
      await navigator.clipboard.writeText(url);
      setCopiedType("link");
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const runAction = async (fn: () => Promise<AckResult>) => {
    setActionError(null);
    const res = await fn();
    if (!res.ok && res.error) {
      setActionError(res.error);
    }
  };

  // Question list helpers (lobby)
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

  const handleDurationChange = (
    key: keyof PhaseDurations,
    rawValue: string
  ) => {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    const clamped = Math.min(600, Math.max(10, Math.round(num)));
    void runAction(() => onUpdateConfig({ durations: { [key]: clamped } }));
  };

  const formattedCode = `${state.roomCode.slice(0, 3)} ${state.roomCode.slice(3)}`;
  const viewedQData =
    state.allQuestionsData[viewedQIndex] ??
    state.allQuestionsData[state.currentQuestionIndex] ??
    null;

  const isLastQuestion =
    state.currentQuestionIndex >= 0 &&
    state.currentQuestionIndex >= state.totalQuestions - 1;

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white pb-14">
      <BrandHeader
        roomCode={state.roomCode}
        connectedCount={state.connectedCount}
        isDemo={state.isDemo}
        roleBadge="Moderatör"
        connectionStatus={connectionStatus}
        onLeave={onLeave}
      />

      <main className="mx-auto mt-4 w-full max-w-5xl space-y-5 px-3 sm:mt-6 sm:px-5 animate-fade-in">
        {/* Top Room Code + Live Stats Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F4B] via-[#0F3388] to-[#0B4CF5] p-5 text-white shadow-xl shadow-blue-900/15 sm:p-6">
          <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-sky-100">
                  Community Builder Kontrol Paneli
                </span>
                {state.isDemo && (
                  <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-extrabold text-[#0B1F4B]">
                    DEMO MODU AKTİF
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3 pt-1">
                <span className="text-xs font-semibold tracking-wide text-blue-200 uppercase">
                  Oda Kodu:
                </span>
                <span className="font-mono text-3xl font-extrabold tracking-[0.18em] sm:text-4xl">
                  {formattedCode}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                >
                  {copiedType === "code" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                >
                  {copiedType === "link" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      Link Kopyalandı
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      Zoom İçin Link Kopyala
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => runAction(onSeedDemo)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/30"
                  title="Demo veya prova için kurgusal örnek cevaplar ekler"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Örnek Demo Cevapları Ekle
                </button>
              </div>
            </div>

            {/* Real-time Counters */}
            <div className="flex shrink-0 items-center gap-3">
              <div className="rounded-2xl bg-white/12 px-4 py-3 text-center ring-1 ring-white/15 backdrop-blur-xs">
                <p className="text-[11px] font-semibold text-blue-200">
                  Bağlı Katılımcı
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">
                  {state.connectedCount}
                </p>
              </div>

              {state.phase !== "lobby" && (
                <div className="rounded-2xl bg-white/12 px-4 py-3 text-center ring-1 ring-white/15 backdrop-blur-xs">
                  <p className="text-[11px] font-semibold text-blue-200">
                    Gelen Cevap
                  </p>
                  <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">
                    {state.submittedCount}
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {actionError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {actionError}
          </div>
        )}

        {/* ================================================================= */}
        {/* LOBBY MODE: Question Bank & Phase Duration Setup                  */}
        {/* ================================================================= */}
        {state.phase === "lobby" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Left 2 cols: Question Bank */}
            <section className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0B1F4B]">
                    Soru Bankası
                  </h2>
                  <p className="text-xs text-slate-500">
                    Oturum başlamadan soruları seç, sırala, düzenle veya kendi
                    sorunu ekle. (Varsayılan: 5 soru)
                  </p>
                </div>
                <span className="rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-extrabold text-[#0B4CF5]">
                  {enabledQuestionsCount} soru seçili
                </span>
              </div>

              <div className="space-y-2">
                {state.questions.map((q, index) => (
                  <div
                    key={q.id}
                    className={`flex items-start gap-2.5 rounded-2xl border p-3 transition ${
                      q.enabled
                        ? "border-blue-200 bg-[#F8FBFF]"
                        : "border-slate-200/80 bg-white opacity-70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={q.enabled}
                      onChange={() => toggleQuestion(q.id)}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#0B4CF5]"
                      aria-label={`Soruyu seç: ${q.text}`}
                    />

                    <div className="min-w-0 flex-1">
                      {editingId === q.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={MAX_QUESTION_LENGTH}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="min-w-0 flex-1 rounded-xl border border-blue-300 bg-white px-3 py-1.5 text-sm text-[#0B1F4B] focus:border-[#0B4CF5] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveEditedQuestion(q.id)}
                            className="rounded-xl bg-[#0B4CF5] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            Kaydet
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                          >
                            İptal
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm font-semibold text-[#0B1F4B]">
                          <span className="mr-1.5 text-xs font-bold text-slate-400">
                            {index + 1}.
                          </span>
                          {q.text}
                        </p>
                      )}
                    </div>

                    {editingId !== q.id && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveQuestion(index, -1)}
                          disabled={index === 0}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-100 hover:text-[#0B4CF5] disabled:opacity-30"
                          title="Yukarı taşı"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestion(index, 1)}
                          disabled={index === state.questions.length - 1}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-100 hover:text-[#0B4CF5] disabled:opacity-30"
                          title="Aşağı taşı"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(q.id);
                            setEditingText(q.text);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-100 hover:text-[#0B4CF5]"
                          title="Soruyu düzenle"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add custom question */}
              <form onSubmit={handleAddQuestion} className="flex gap-2 pt-2">
                <input
                  type="text"
                  maxLength={MAX_QUESTION_LENGTH}
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="Yeni bir tanışma sorusu ekle..."
                  className="min-w-0 flex-1 rounded-2xl border border-blue-200 bg-[#F8FBFF] px-4 py-2.5 text-sm text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newQuestionText.trim()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-[#0B1F4B] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0B4CF5] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Ekle
                </button>
              </form>
            </section>

            {/* Right col: Phase Durations + Start CTA + Waiting Roster */}
            <aside className="space-y-4">
              <section className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#0B4CF5]" />
                  <h2 className="font-display text-base font-extrabold text-[#0B1F4B]">
                    Aşama Süreleri (sn)
                  </h2>
                </div>

                <div className="space-y-3">
                  <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
                    <span>1. Cevapla</span>
                    <input
                      type="number"
                      min={10}
                      max={600}
                      step={5}
                      value={state.durations.answeringSec}
                      onChange={(e) =>
                        handleDurationChange("answeringSec", e.target.value)
                      }
                      className="w-20 rounded-xl border border-blue-200 bg-[#F8FBFF] px-3 py-1.5 text-right font-mono text-sm font-bold text-[#0B1F4B]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
                    <span>2. Keşfet &amp; Bağlan</span>
                    <input
                      type="number"
                      min={10}
                      max={600}
                      step={5}
                      value={state.durations.discoverSec}
                      onChange={(e) =>
                        handleDurationChange("discoverSec", e.target.value)
                      }
                      className="w-20 rounded-xl border border-blue-200 bg-[#F8FBFF] px-3 py-1.5 text-right font-mono text-sm font-bold text-[#0B1F4B]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
                    <span>3. Paylaş</span>
                    <input
                      type="number"
                      min={10}
                      max={600}
                      step={5}
                      value={state.durations.shareSec}
                      onChange={(e) =>
                        handleDurationChange("shareSec", e.target.value)
                      }
                      className="w-20 rounded-xl border border-blue-200 bg-[#F8FBFF] px-3 py-1.5 text-right font-mono text-sm font-bold text-[#0B1F4B]"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={enabledQuestionsCount === 0}
                  onClick={() => runAction(onStartGame)}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-extrabold text-white shadow-md shadow-blue-600/25 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:opacity-50"
                >
                  <Play className="h-5 w-5" />
                  <span>Oturumu Başlat ({enabledQuestionsCount} Soru)</span>
                </button>
              </section>

              {/* Lobby Connected Participants */}
              <section className="rounded-3xl border border-blue-100 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[#0B1F4B]">
                    <Users className="h-4 w-4 text-[#0B4CF5]" />
                    Bekleme Odası ({state.connectedCount})
                  </h3>
                </div>

                {state.participants.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Henüz katılımcı bağlanmadı. 6 haneli oda kodunu Zoom sohbetinden
                    paylaşabilirsin.
                  </p>
                ) : (
                  <div className="mt-3 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                    {state.participants.map((p) => (
                      <span
                        key={p.sessionId}
                        className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-[#F8FBFF] px-2.5 py-1 text-xs font-semibold text-[#0B1F4B]"
                      >
                        <AvatarBadge
                          avatarId={p.avatarId}
                          color={p.avatarColor}
                          size="sm"
                        />
                        <span>{p.nickname}</span>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </aside>
          </div>
        ) : (
          /* ================================================================= */
          /* LIVE SESSION CONTROLS & MODERATION WORKSPACE                      */
          /* ================================================================= */
          <div className="space-y-5">
            {/* Live Phase & Timer Control Deck */}
            <section className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-md shadow-blue-900/5 sm:p-6">
              {/* Phase Stepper + Question Number */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: "answering", label: "1. Cevapla" },
                    { key: "discover", label: "2. Keşfet & Bağlan" },
                    { key: "share", label: "3. Paylaş" },
                  ].map((step) => {
                    const active = state.phase === step.key;
                    return (
                      <span
                        key={step.key}
                        className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                          active
                            ? "bg-[#0B4CF5] text-white shadow-xs"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {step.label}
                      </span>
                    );
                  })}
                </div>

                <span className="rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-extrabold text-[#0B4CF5]">
                  Soru {state.currentQuestionIndex + 1} / {state.totalQuestions}
                </span>
              </div>

              {/* Current Question */}
              <h2 className="font-display text-xl font-extrabold text-[#0B1F4B] sm:text-2xl">
                {state.currentQuestion?.text}
              </h2>

              <CountdownTimer
                timer={state.timer}
                clockOffsetMs={clockOffsetMs}
                phaseLabel={
                  state.phase === "answering"
                    ? "Cevaplama Süresi"
                    : state.phase === "discover"
                    ? "Keşfet & Bağlan Süresi"
                    : "Paylaşım Süresi (Zoom)"
                }
              />

              {/* Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                {/* Timer Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runAction(() =>
                        onControlTimer(state.timer.paused ? "resume" : "pause")
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1F4B] transition hover:border-blue-300 hover:bg-[#F4F8FF]"
                  >
                    {state.timer.paused ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald-600" />
                        Devam Et
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 text-amber-600" />
                        Duraklat
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => runAction(() => onControlTimer("add15"))}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1F4B] transition hover:border-blue-300 hover:bg-[#F4F8FF]"
                  >
                    +15 sn
                  </button>

                  <button
                    type="button"
                    onClick={() => runAction(() => onControlTimer("add30"))}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1F4B] transition hover:border-blue-300 hover:bg-[#F4F8FF]"
                  >
                    +30 sn
                  </button>
                </div>

                {/* Phase & Session Flow Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {state.phase === "answering" && (
                    <button
                      type="button"
                      onClick={() => runAction(() => onSetPhase("discover"))}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#0B4CF5] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#093CC2]"
                    >
                      <Eye className="h-4 w-4" />
                      Cevapları Şimdi Aç
                    </button>
                  )}

                  {state.phase === "discover" && (
                    <button
                      type="button"
                      onClick={() => runAction(() => onSetPhase("share"))}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#0B4CF5] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#093CC2]"
                    >
                      <Mic className="h-4 w-4" />
                      Paylaş Aşamasına Geç
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => runAction(onNextQuestion)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold transition ${
                      state.phase === "share"
                        ? "bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
                        : "border border-blue-200 bg-[#EBF3FF] text-[#0B4CF5] hover:bg-blue-100"
                    }`}
                  >
                    {isLastQuestion ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Son Soru — Oturumu Tamamla
                      </>
                    ) : (
                      <>
                        <SkipForward className="h-4 w-4" />
                        Sonraki Soruya Geç
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>

                  {!confirmEnd ? (
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(true)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Oturumu Sonlandır
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 rounded-2xl border border-rose-300 bg-rose-50 px-3 py-1.5">
                      <span className="text-xs font-bold text-rose-800">
                        Bitirip verileri sil?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmEnd(false);
                          void runAction(onEndRoom);
                        }}
                        className="rounded-xl bg-rose-600 px-3 py-1 text-xs font-extrabold text-white hover:bg-rose-700"
                      >
                        Evet, Bitir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmEnd(false)}
                        className="rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-200"
                      >
                        Vazgeç
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Workspace Tabs: Answers / Reports / Participants */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-2xl border border-blue-100 bg-white p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setLiveTab("answers")}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    liveTab === "answers"
                      ? "bg-[#0B4CF5] text-white"
                      : "text-slate-600 hover:text-[#0B4CF5]"
                  }`}
                >
                  Cevaplar ({viewedQData?.answers.length ?? 0})
                </button>

                <button
                  type="button"
                  onClick={() => setLiveTab("reports")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    liveTab === "reports"
                      ? "bg-[#0B4CF5] text-white"
                      : "text-slate-600 hover:text-[#0B4CF5]"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  Bildirimler
                  {state.reports.length > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {state.reports.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setLiveTab("participants")}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    liveTab === "participants"
                      ? "bg-[#0B4CF5] text-white"
                      : "text-slate-600 hover:text-[#0B4CF5]"
                  }`}
                >
                  Katılımcılar ({state.participants.length})
                </button>
              </div>

              {liveTab === "answers" && state.allQuestionsData.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {state.allQuestionsData.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setViewedQIndex(q.index)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                        viewedQIndex === q.index
                          ? "border-[#0B4CF5] bg-[#EBF3FF] text-[#0B4CF5]"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      Soru {q.index + 1} ({q.answers.length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tab 1: Live Answers & Moderation */}
            {liveTab === "answers" && viewedQData && (
              <section className="space-y-3">
                {!viewedQData.revealed && (
                  <div className="flex items-center gap-2 rounded-2xl border border-blue-200 bg-[#EBF3FF]/80 px-4 py-3 text-xs font-semibold text-[#0B1F4B]">
                    <Eye className="h-4 w-4 shrink-0 text-[#0B4CF5]" />
                    <span>
                      Moderatör önizlemesi: Bu cevaplar katılımcılara henüz gizlidir.
                      Uygunsuz bir cevap varsa açılmadan önce buradan kaldırabilirsin.
                    </span>
                  </div>
                )}

                {viewedQData.answers.length === 0 ? (
                  <div className="rounded-3xl border border-blue-100 bg-white p-10 text-center shadow-2xs">
                    <p className="text-sm font-bold text-[#0B1F4B]">
                      Henüz bu soruya gelen cevap yok.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Katılımcılar cevap gönderdikçe kartlar gerçek zamanlı olarak
                      burada belirecek.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {[...viewedQData.answers]
                      .sort((a, b) => Number(b.highlighted) - Number(a.highlighted))
                      .map((card) => (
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
              </section>
            )}

            {/* Tab 2: Reports Queue */}
            {liveTab === "reports" && (
              <section className="space-y-3 rounded-3xl border border-blue-100 bg-white p-5 shadow-xs">
                {state.reports.length === 0 ? (
                  <div className="py-8 text-center">
                    <ShieldCheck className="mx-auto h-8 w-8 text-emerald-500" />
                    <p className="mt-2 text-sm font-bold text-[#0B1F4B]">
                      Bekleyen bildirim yok
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Katılımcılar uygunsuz bir cevap veya yorum bildirdiğinde
                      anında burada görünür.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {state.reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-white">
                              <AlertTriangle className="h-3 w-3" />
                              {rep.reportCount} Bildirim
                            </span>
                            <span className="text-rose-900">
                              {rep.targetType === "answer" ? "Cevap" : "Yorum"} •{" "}
                              {rep.authorNickname}
                            </span>
                            <span className="text-slate-500">
                              (Soru {rep.questionIndex + 1})
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[#0B1F4B]">
                            &ldquo;{rep.contentPreview}&rdquo;
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                rep.targetType === "answer"
                                  ? onRemoveAnswer(rep.answerId)
                                  : onRemoveComment(rep.answerId, rep.targetId)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            İçeriği Kaldır
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                onRestrictParticipant(rep.authorSessionId, true, false)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
                          >
                            <ShieldBan className="h-3.5 w-3.5" />
                            Kısıtla
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => onDismissReport(rep.id))
                            }
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Yoksay
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Tab 3: Participants & Restriction Management */}
            {liveTab === "participants" && (
              <section className="rounded-3xl border border-blue-100 bg-white p-5 shadow-xs">
                {state.participants.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Odada aktif katılımcı bulunmuyor.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {state.participants.map((p) => (
                      <div
                        key={p.sessionId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge
                            avatarId={p.avatarId}
                            color={p.avatarColor}
                            size="sm"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[#0B1F4B]">
                                {p.nickname}
                              </span>
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  p.connected ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                                title={p.connected ? "Bağlı" : "Bağlantı koptu"}
                              />
                              {p.hasAnsweredCurrent && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  Cevapladı
                                </span>
                              )}
                              {p.restricted && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                  Kısıtlı
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {!p.sessionId.startsWith("demo-bot-") && (
                          <div className="flex items-center gap-2">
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
                              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                                p.restricted
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                              }`}
                            >
                              <ShieldBan className="h-3.5 w-3.5" />
                              {p.restricted ? "Kısıtlamayı Kaldır" : "Kısıtla"}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                runAction(() =>
                                  onRestrictParticipant(p.sessionId, true, true)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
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
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
