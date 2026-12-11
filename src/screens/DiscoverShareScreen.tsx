import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Compass,
  MessageSquareHeart,
  Mic,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  AckResult,
  ParticipantRoomSnapshot,
  ReactionType,
} from "../../shared/types";
import AnswerCard from "../components/AnswerCard";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import CountdownTimer from "../components/CountdownTimer";
import PrivacyBanner from "../components/PrivacyBanner";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface DiscoverShareScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  clockOffsetMs: number;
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

  // Auto-follow when a new question gets revealed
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
    <div className="min-h-screen w-full bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white pb-14">
      <BrandHeader
        roomCode={state.roomCode}
        connectedCount={state.connectedCount}
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        onLeave={onLeave}
      />

      <main className="mx-auto mt-4 w-full max-w-4xl space-y-4 px-3 sm:mt-6 sm:px-5 animate-fade-in">
        {browsingHistoryDuringAnswering && onReturnToCurrentQuestion && (
          <button
            type="button"
            onClick={onReturnToCurrentQuestion}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0B4CF5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#093CC2]"
          >
            <ArrowLeft className="h-4 w-4" />
            Aktif Soruya Dön (Soru {state.currentQuestionIndex + 1})
          </button>
        )}

        {/* Top Phase Banner Card */}
        <section
          className={`rounded-3xl border p-4 shadow-md sm:p-6 ${
            isSharePhase
              ? "border-[#0B4CF5]/30 bg-gradient-to-br from-[#0B1F4B] via-[#0F3388] to-[#0B4CF5] text-white shadow-blue-900/15"
              : "border-blue-100 bg-white text-[#0B1F4B] shadow-blue-900/5"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                  isSharePhase
                    ? "bg-white/15 text-white"
                    : "bg-[#EBF3FF] text-[#0B4CF5]"
                }`}
              >
                {isSharePhase ? (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Aşama 3 • Paylaş
                  </>
                ) : (
                  <>
                    <Compass className="h-3.5 w-3.5" />
                    Aşama 2 • Keşfet &amp; Bağlan
                  </>
                )}
              </span>

              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isSharePhase
                    ? "bg-white/10 text-blue-100"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                <AvatarBadge
                  avatarId={state.me.avatarId}
                  color={state.me.avatarColor}
                  size="sm"
                />
                <span>{state.me.nickname}</span>
              </div>
            </div>

            {!browsingHistoryDuringAnswering && (
              <CountdownTimer
                timer={state.timer}
                clockOffsetMs={clockOffsetMs}
                compact
              />
            )}
          </div>

          <h1 className="mt-3.5 font-display text-lg font-extrabold leading-snug sm:text-2xl">
            {viewedQuestion?.text || state.currentQuestion?.text}
          </h1>

          <p
            className={`mt-2 text-xs leading-relaxed sm:text-sm ${
              isSharePhase ? "text-blue-100" : "text-slate-600"
            }`}
          >
            {isSharePhase
              ? "Community Builder öne çıkan cevapları paylaşıyor! İstersen Zoom üzerinden gönüllü olarak söz alıp hikâyeni paylaşabilirsin."
              : "Arkadaşlarının cevaplarını keşfet, ortak noktalarına emoji bırak ve kısa bir yanıtla sohbeti başlat!"}
          </p>
        </section>

        {/* Previous Questions Switcher (Revisit earlier questions during active session) */}
        {state.revealedQuestions.length > 1 && (
          <nav
            aria-label="Önceki sorular"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {state.revealedQuestions.map((rq) => {
              const active = viewedQuestion?.index === rq.index;
              const isLatest = rq.index === latestRevealedIndex;
              return (
                <button
                  key={rq.id}
                  type="button"
                  onClick={() => setSelectedQuestionIndex(rq.index)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-[#0B4CF5] bg-[#0B4CF5] text-white shadow-xs"
                      : "border-blue-100 bg-white text-slate-600 hover:border-blue-300 hover:text-[#0B4CF5]"
                  }`}
                >
                  Soru {rq.index + 1}
                  {isLatest && !browsingHistoryDuringAnswering ? " (Güncel)" : ""}
                  <span className="ml-1.5 opacity-75">({rq.answers.length})</span>
                </button>
              );
            })}
          </nav>
        )}

        {state.me.restricted && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Moderatör tarafından kısıtlandığın için şu an tepki veya yorum
              ekleyemezsin.
            </span>
          </div>
        )}

        {/* Highlighted Answers Spotlight */}
        {highlightedCards.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0B4CF5]" />
              <h2 className="font-display text-sm font-extrabold tracking-wide text-[#0B1F4B] uppercase">
                Öne Çıkan Cevaplar ({highlightedCards.length})
              </h2>
            </div>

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

        {/* All Revealed Answers Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-extrabold tracking-wide text-slate-600 uppercase">
              <MessageSquareHeart className="h-4 w-4 text-[#0B4CF5]" />
              <span>
                {highlightedCards.length > 0 ? "Diğer Cevaplar" : "Tüm Cevaplar"} (
                {regularCards.length})
              </span>
            </h2>
          </div>

          {viewedQuestion && viewedQuestion.answers.length === 0 ? (
            <div className="rounded-3xl border border-blue-100 bg-white p-8 text-center shadow-2xs">
              <p className="text-sm font-bold text-[#0B1F4B]">
                Bu soru için henüz paylaşılan bir cevap yok.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Bir sonraki soruda buluşalım!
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
        </section>

        <div className="pt-2">
          <PrivacyBanner compact />
        </div>
      </main>
    </div>
  );
}
