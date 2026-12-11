import { useState } from "react";
import { CheckCircle2, History, Send, ShieldAlert } from "lucide-react";
import {
  ANSWER_SUBMITTED_MESSAGE,
  MAX_ANSWER_LENGTH,
  PRIVACY_REMINDER_TEXT,
} from "../../shared/defaults";
import type { AckResult, ParticipantRoomSnapshot } from "../../shared/types";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import SnowCap from "../components/SnowCap";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface LiveQuestionScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  onSubmitAnswer: (text: string) => Promise<AckResult<unknown>>;
  onLeave: () => void;
  onOpenPreviousQuestions?: () => void;
}

export default function LiveQuestionScreen({
  state,
  connectionStatus,
  clockOffsetMs,
  snowEnabled,
  onToggleSnow,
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
      setError("Lütfen cevabını yaz.");
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await onSubmitAnswer(trimmed);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Cevabın gönderilemedi.");
    } else {
      setText("");
    }
  };

  const qNumber = state.currentQuestionIndex + 1;
  const remainingChars = MAX_ANSWER_LENGTH - text.length;

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-[#E8F3FF] via-[#F5FAFF] to-white pb-10">
      <BrandHeader
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        snowEnabled={snowEnabled}
        onToggleSnow={onToggleSnow}
        rightSlot={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF6FF] px-2.5 py-1 text-xs font-bold text-[#0B1F4B]">
            <AvatarBadge
              avatarId={state.me.avatarId}
              color={state.me.avatarColor}
              size="sm"
            />
            <span className="max-w-[110px] truncate">{state.me.nickname}</span>
          </span>
        }
        onLeave={onLeave}
      />

      <main className="relative z-20 mx-auto mt-5 w-full max-w-lg space-y-4 px-4 animate-fade-in">
        {/* Question & Countdown Card */}
        <section className="rounded-3xl border border-sky-100 bg-white/95 p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#EEF6FF] px-3 py-1 text-xs font-extrabold text-[#0B4CF5]">
              Soru {qNumber} / {state.totalQuestions}
            </span>
            <CountdownTimer
              timer={state.timer}
              clockOffsetMs={clockOffsetMs}
              compact
            />
          </div>

          <h1 className="mt-4 font-display text-xl font-extrabold leading-snug text-[#0B1F4B] sm:text-2xl">
            {state.currentQuestion?.text}
          </h1>
        </section>

        {/* Submitted Confirmation OR Clean Answer Input */}
        {state.hasSubmittedCurrent ? (
          <section className="rounded-3xl border border-emerald-200 bg-white/95 p-6 text-center shadow-xs animate-pop-in">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>

            <h2 className="font-display text-lg font-extrabold text-[#0B1F4B]">
              {ANSWER_SUBMITTED_MESSAGE}
            </h2>

            {state.myCurrentAnswerText && (
              <p className="mt-3 rounded-2xl bg-[#F4F9FF] p-3.5 text-sm font-medium text-slate-700">
                &ldquo;{state.myCurrentAnswerText}&rdquo;
              </p>
            )}

            {state.revealedQuestions.length > 0 && onOpenPreviousQuestions && (
              <button
                type="button"
                onClick={onOpenPreviousQuestions}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-4 py-2 text-xs font-bold text-[#0B4CF5] hover:bg-[#F4F9FF]"
              >
                <History className="h-3.5 w-3.5" />
                Önceki Sorular
              </button>
            )}
          </section>
        ) : state.me.restricted ? (
          <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-6 w-6 text-amber-600" />
            <p className="mt-2 text-sm font-bold text-amber-900">
              Etkileşimin geçici olarak kısıtlandı.
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-3.5 rounded-3xl border border-sky-100 bg-white/95 p-5 shadow-xs sm:p-6"
          >
            <div>
              <textarea
                id="answer-textarea"
                rows={4}
                maxLength={MAX_ANSWER_LENGTH}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
                placeholder="Cevabını buraya yaz..."
                aria-label="Cevabın"
                className="w-full resize-none rounded-2xl border-2 border-sky-100 bg-[#F7FBFF] p-4 text-base text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex items-start justify-between gap-3 text-xs">
                <p className="text-slate-500">{PRIVACY_REMINDER_TEXT}</p>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    remainingChars <= 15 ? "text-amber-600" : "text-slate-400"
                  }`}
                >
                  {text.length} / {MAX_ANSWER_LENGTH}
                </span>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="relative flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#093CC2] disabled:opacity-50"
            >
              <SnowCap visible={snowEnabled} variant="primary" />
              <Send className="h-4 w-4" />
              <span>{submitting ? "Gönderiliyor..." : "Gönder"}</span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
