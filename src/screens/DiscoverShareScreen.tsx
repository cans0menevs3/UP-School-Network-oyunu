import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ShieldAlert, Sparkles } from "lucide-react";
import type {
  AckResult,
  ParticipantRoomSnapshot,
  ReactionType,
} from "../../shared/types";
import AnswerCard from "../components/AnswerCard";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface DiscoverShareScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  browsingHistoryDuringAnswering?: boolean;
  onReturnToCurrentQuestion?: () => void;
  onToggleReaction: (answerId: string, reaction: ReactionType) => Promise<AckResult>;
  onAddComment: (answerId: string, text: string) => Promise<AckResult>;
  onReport: (
    targetType: "answer" | "comment",
    answerId: string,
    commentId?: string
  ) => Promise<AckResult>;
  onLeave: () => void;
}

export default function DiscoverShareScreen({
  state,
  connectionStatus,
  clockOffsetMs,
  snowEnabled,
  onToggleSnow,
  browsingHistoryDuringAnswering = false,
  onReturnToCurrentQuestion,
  onToggleReaction,
  onAddComment,
  onReport,
  onLeave,
}: DiscoverShareScreenProps) {
  const latestRevealedIndex =
    state.revealedQuestions.length > 0
      ? state.revealedQuestions[state.revealedQuestions.length - 1].index
      : -1;

  const [selectedQuestionIndex, setSelectedQuestionIndex] =
    useState<number>(latestRevealedIndex);

  useEffect(() => {
    if (latestRevealedIndex >= 0) {
      setSelectedQuestionIndex(latestRevealedIndex);
    }
  }, [latestRevealedIndex]);

  const viewedQuestion = useMemo(() => {
    return (
      state.revealedQuestions.find((q) => q.index === selectedQuestionIndex) ??
      state.revealedQuestions[state.revealedQuestions.length - 1] ??
      null
    );
  }, [state.revealedQuestions, selectedQuestionIndex]);

  const highlightedCards = useMemo(
    () => (viewedQuestion?.answers ?? []).filter((a) => a.highlighted),
    [viewedQuestion]
  );

  const regularCards = useMemo(
    () => (viewedQuestion?.answers ?? []).filter((a) => !a.highlighted),
    [viewedQuestion]
  );

  const isSharePhase = state.phase === "share" && !browsingHistoryDuringAnswering;

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-[#E8F3FF] via-[#F5FAFF] to-white pb-12">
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
            <span className="max-w-[100px] truncate">{state.me.nickname}</span>
          </span>
        }
        onLeave={onLeave}
      />

      <main className="relative z-20 mx-auto mt-4 w-full max-w-4xl space-y-4 px-4 animate-fade-in">
        {browsingHistoryDuringAnswering && onReturnToCurrentQuestion && (
          <button
            type="button"
            onClick={onReturnToCurrentQuestion}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4CF5] px-4 py-2 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Aktif Soruya Dön
          </button>
        )}

        <section
          className={`rounded-3xl border bg-white/95 p-5 shadow-xs ${
            isSharePhase ? "border-[#0B4CF5]/40" : "border-sky-100"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-[#EEF6FF] px-3 py-1 text-xs font-extrabold text-[#0B4CF5]">
              {isSharePhase ? "Paylaş" : "Keşfet & Bağlan"}
            </span>
            {!browsingHistoryDuringAnswering && (
              <CountdownTimer
                timer={state.timer}
                clockOffsetMs={clockOffsetMs}
                compact
              />
            )}
          </div>

          <h1 className="mt-3 font-display text-lg font-extrabold leading-snug text-[#0B1F4B] sm:text-xl">
            {viewedQuestion?.text || state.currentQuestion?.text}
          </h1>
        </section>

        {state.revealedQuestions.length > 1 && (
          <nav
            aria-label="Önceki sorular"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {state.revealedQuestions.map((rq) => {
              const active = viewedQuestion?.index === rq.index;
              return (
                <button
                  key={rq.id}
                  type="button"
                  onClick={() => setSelectedQuestionIndex(rq.index)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-[#0B4CF5] bg-[#0B4CF5] text-white"
                      : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
                  }`}
                >
                  Soru {rq.index + 1}
                </button>
              );
            })}
          </nav>
        )}

        {state.me.restricted && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Etkileşimin moderatör tarafından geçici olarak kısıtlandı.</span>
          </div>
        )}

        {highlightedCards.length > 0 && (
          <section className="space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B4CF5]">
              <Sparkles className="h-3.5 w-3.5" />
              Öne Çıkan Cevaplar
            </p>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {highlightedCards.map((card) => (
                <AnswerCard
                  key={card.id}
                  card={card}
                  mySessionId={state.me.sessionId}
                  restricted={state.me.restricted}
                  onToggleReaction={onToggleReaction}
                  onAddComment={onAddComment}
                  onReport={onReport}
                />
              ))}
            </div>
          </section>
        )}

        {viewedQuestion && viewedQuestion.answers.length === 0 ? (
          <div className="rounded-3xl border border-sky-100 bg-white/95 p-8 text-center">
            <p className="text-sm font-semibold text-slate-500">
              Bu soru için henüz cevap yok.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {regularCards.map((card) => (
              <AnswerCard
                key={card.id}
                card={card}
                mySessionId={state.me.sessionId}
                restricted={state.me.restricted}
                onToggleReaction={onToggleReaction}
                onAddComment={onAddComment}
                onReport={onReport}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
