import { useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  History,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  ANSWER_SUBMITTED_MESSAGE,
  MAX_ANSWER_LENGTH,
} from "../../shared/defaults";
import type { AckResult, ParticipantRoomSnapshot } from "../../shared/types";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import PrivacyBanner from "../components/PrivacyBanner";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface LiveQuestionScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
  onSubmitAnswer: (text: string) => Promise<AckResult>;
  onLeave: () => void;
  onOpenPreviousQuestions?: () => void;
}

export default function LiveQuestionScreen({
  state,
  connectionStatus,
  clockOffsetMs,
  onSubmitAnswer,
  onLeave,
  onOpenPreviousQuestions,
}: LiveQuestionScreenProps) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || state.hasSubmittedCurrent) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setError("Lütfen kısa bir cevap yaz.");
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await onSubmitAnswer(trimmed);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Cevabın gönderilemedi. Lütfen tekrar dene.");
    } else {
      setText("");
    }
  };

  const qNumber = state.currentQuestionIndex + 1;
  const remainingChars = MAX_ANSWER_LENGTH - text.length;

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white pb-12">
      <BrandHeader
        roomCode={state.roomCode}
        connectedCount={state.connectedCount}
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        onLeave={onLeave}
      />

      <main className="mx-auto mt-4 w-full max-w-xl space-y-4 px-4 sm:mt-6 animate-fade-in">
        {/* Identity + Question Progress Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1 shadow-2xs">
            <AvatarBadge
              avatarId={state.me.avatarId}
              color={state.me.avatarColor}
              size="sm"
            />
            <span className="text-xs font-bold text-[#0B1F4B]">
              {state.me.nickname}
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B4CF5] px-3 py-1 text-xs font-extrabold text-white shadow-2xs">
            <span>Aşama 1 • Cevapla</span>
            <span className="opacity-70">|</span>
            <span>
              Soru {qNumber} / {state.totalQuestions}
            </span>
          </span>
        </div>

        {/* Question & Synchronized Countdown Card */}
        <section className="rounded-3xl border border-blue-100 bg-white p-5 shadow-md shadow-blue-900/5 sm:p-6">
          <CountdownTimer
            timer={state.timer}
            clockOffsetMs={clockOffsetMs}
            phaseLabel="Cevaplama Süresi"
          />

          <h1 className="mt-5 font-display text-xl font-extrabold leading-snug text-[#0B1F4B] sm:text-2xl">
            {state.currentQuestion?.text}
          </h1>

          <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <EyeOff className="h-3.5 w-3.5 text-[#0B4CF5]" />
            <span>
              Diğer katılımcıların cevapları süre bitene kadar gizli kalır.
            </span>
          </p>
        </section>

        {/* Screen 5: Confirmation View OR Screen 4: Answer Input */}
        {state.hasSubmittedCurrent ? (
          <section className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-lg shadow-emerald-900/5 animate-pop-in">
            <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <h2 className="font-display text-xl font-extrabold text-[#0B1F4B]">
              {ANSWER_SUBMITTED_MESSAGE}
            </h2>

            {state.myCurrentAnswerText && (
              <div className="mt-4 rounded-2xl border border-blue-100 bg-[#F8FBFF] p-4 text-left">
                <p className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                  Senin Cevabın
                </p>
                <p className="mt-1 text-sm font-medium text-[#0B1F4B]">
                  {state.myCurrentAnswerText}
                </p>
              </div>
            )}

            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#EBF3FF] px-4 py-1.5 text-xs font-bold text-[#0B4CF5]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                Şu ana kadar {state.submittedCount} kişi cevabını gönderdi
              </span>
            </div>

            {state.revealedQuestions.length > 0 && onOpenPreviousQuestions && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={onOpenPreviousQuestions}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-[#0B4CF5] transition hover:bg-[#F4F8FF]"
                >
                  <History className="h-3.5 w-3.5" />
                  Önceki Soruların Cevaplarına Göz At
                </button>
              </div>
            )}
          </section>
        ) : state.me.restricted ? (
          <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-7 w-7 text-amber-600" />
            <p className="mt-2 text-sm font-bold text-amber-900">
              Geçici olarak kısıtlı moddasın
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Moderatör etkileşimini geçici olarak sınırlandırdı. Oturumu izlemeye
              devam edebilirsin.
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-lg shadow-blue-900/5 sm:p-6"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="answer-textarea"
                  className="text-xs font-bold text-[#0B1F4B]"
                >
                  Cevabın
                </label>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    remainingChars <= 15 ? "text-amber-600" : "text-slate-400"
                  }`}
                >
                  {text.length} / {MAX_ANSWER_LENGTH}
                </span>
              </div>

              <textarea
                id="answer-textarea"
                rows={4}
                maxLength={MAX_ANSWER_LENGTH}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
                placeholder="Aklına ilk geleni samimiyetle yaz..."
                className="w-full resize-none rounded-2xl border-2 border-blue-100 bg-[#F8FBFF] p-4 text-base text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0B4CF5]/10"
              />
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "Gönderiliyor..." : "Cevabımı Gönder"}</span>
            </button>

            <PrivacyBanner compact />
          </form>
        )}
      </main>
    </div>
  );
}
