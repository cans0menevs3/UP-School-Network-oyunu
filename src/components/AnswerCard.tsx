import { useState } from "react";
import {
  Flag,
  MessageCircle,
  Send,
  ShieldBan,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { MAX_COMMENT_LENGTH, REACTION_META } from "../../shared/defaults";
import type { AckResult, AnswerCardItem, ReactionType } from "../../shared/types";
import AvatarBadge from "./AvatarBadge";

interface AnswerCardProps {
  card: AnswerCardItem;
  mySessionId?: string;
  isModerator?: boolean;
  commentsClosed?: boolean;
  restricted?: boolean;
  onToggleReaction?: (answerId: string, reaction: ReactionType) => Promise<AckResult>;
  onAddComment?: (answerId: string, text: string) => Promise<AckResult>;
  onReport?: (
    targetType: "answer" | "comment",
    answerId: string,
    commentId?: string
  ) => Promise<AckResult>;
  // Moderator controls
  onHighlight?: (answerId: string, highlighted: boolean) => Promise<AckResult>;
  onRemoveAnswer?: (answerId: string) => Promise<AckResult>;
  onRemoveComment?: (answerId: string, commentId: string) => Promise<AckResult>;
  onRestrictAuthor?: (sessionId: string) => Promise<AckResult>;
}

export default function AnswerCard({
  card,
  mySessionId,
  isModerator = false,
  commentsClosed = false,
  restricted = false,
  onToggleReaction,
  onAddComment,
  onReport,
  onHighlight,
  onRemoveAnswer,
  onRemoveComment,
  onRestrictAuthor,
}: AnswerCardProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const isMine = Boolean(mySessionId && card.authorSessionId === mySessionId);

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddComment || submittingReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) {
      setReplyError("Lütfen kısa bir yanıt yaz.");
      return;
    }
    setSubmittingReply(true);
    setReplyError(null);
    const res = await onAddComment(card.id, trimmed);
    setSubmittingReply(false);
    if (!res.ok) {
      setReplyError(res.error || "Yorum gönderilemedi.");
    } else {
      setReplyText("");
      setReplyOpen(false);
    }
  };

  const handleReportAnswer = async () => {
    if (!onReport || card.reportedByMe) return;
    const res = await onReport("answer", card.id);
    if (res.ok) {
      setReportFeedback("Moderatöre bildirildi.");
      setTimeout(() => setReportFeedback(null), 3000);
    }
  };

  const handleReportComment = async (commentId: string) => {
    if (!onReport) return;
    await onReport("comment", card.id, commentId);
  };

  return (
    <article
      className={`group relative flex flex-col rounded-3xl border bg-white p-4 transition-all sm:p-5 animate-pop-in ${
        card.highlighted
          ? "border-[#0B4CF5] ring-2 ring-[#0B4CF5]/20 shadow-lg shadow-blue-600/10"
          : "border-blue-100/90 shadow-xs hover:border-blue-200 hover:shadow-md hover:shadow-blue-900/5"
      }`}
    >
      {/* Highlighted banner */}
      {card.highlighted && (
        <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0B4CF5] to-sky-500 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs">
          <Sparkles className="h-3.5 w-3.5" />
          Öne Çıkan Cevap
        </div>
      )}

      {/* Card Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <AvatarBadge
            avatarId={card.avatarId}
            color={card.avatarColor}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[#0B1F4B]">
                {card.nickname}
              </span>
              {isMine && (
                <span className="rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-extrabold text-[#0B4CF5]">
                  Sen
                </span>
              )}
              {isModerator && card.reportCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                  {card.reportCount} Bildirim
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action icon: Report (participant) or Quick Mod controls */}
        {!isModerator && !isMine && !commentsClosed && onReport && (
          <button
            type="button"
            onClick={handleReportAnswer}
            disabled={card.reportedByMe}
            className={`inline-flex h-8 items-center gap-1 rounded-xl px-2 text-[11px] font-semibold transition ${
              card.reportedByMe
                ? "bg-rose-50 text-rose-600 cursor-default"
                : "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            }`}
            title="Uygunsuz içeriği moderatöre bildir"
          >
            <Flag className="h-3.5 w-3.5" />
            <span>{card.reportedByMe ? "Bildirildi" : "Bildir"}</span>
          </button>
        )}

        {isModerator && (
          <div className="flex items-center gap-1">
            {onHighlight && (
              <button
                type="button"
                onClick={() => onHighlight(card.id, !card.highlighted)}
                className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition ${
                  card.highlighted
                    ? "bg-[#0B4CF5] text-white"
                    : "border border-blue-200 bg-[#F4F8FF] text-[#0B4CF5] hover:bg-[#EBF3FF]"
                }`}
                title={card.highlighted ? "Öne çıkarmayı kaldır" : "Öne çıkar"}
              >
                <Star className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {card.highlighted ? "Öne Çıkarıldı" : "Öne Çıkar"}
                </span>
              </button>
            )}
            {onRemoveAnswer && (
              <button
                type="button"
                onClick={() => onRemoveAnswer(card.id)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                title="Cevabı kaldır"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {onRestrictAuthor && !card.authorSessionId.startsWith("demo-bot-") && (
              <button
                type="button"
                onClick={() => onRestrictAuthor(card.authorSessionId)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700"
                title="Katılımcıyı kısıtla"
              >
                <ShieldBan className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Written Answer */}
      <p className="mt-3.5 text-[15px] leading-relaxed font-medium text-[#0B1F4B] break-words sm:text-base">
        {card.text}
      </p>

      {reportFeedback && (
        <p className="mt-2 text-xs font-semibold text-rose-600">{reportFeedback}</p>
      )}

      {/* Emoji Reactions + Reply Toggle */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {REACTION_META.map((item) => {
            const count = card.reactions[item.type] ?? 0;
            const active = card.myReactions.includes(item.type);
            return (
              <button
                key={item.type}
                type="button"
                disabled={isModerator || commentsClosed || restricted || !onToggleReaction}
                onClick={() => onToggleReaction?.(card.id, item.type)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? "border-[#0B4CF5] bg-[#EBF3FF] text-[#0B4CF5] shadow-2xs"
                    : "border-slate-200/90 bg-slate-50/80 text-slate-600 hover:border-blue-200 hover:bg-[#F4F8FF]"
                } disabled:cursor-default disabled:opacity-80`}
                title={item.label}
                aria-label={`${item.label} tepkisi (${count})`}
              >
                <span className="text-sm leading-none">{item.emoji}</span>
                {count > 0 && <span className="tabular-nums">{count}</span>}
              </button>
            );
          })}
        </div>

        {!isModerator && !commentsClosed && !restricted && onAddComment && (
          <button
            type="button"
            onClick={() => {
              setReplyOpen((prev) => !prev);
              setReplyError(null);
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
              replyOpen
                ? "bg-[#0B4CF5] text-white"
                : "bg-[#EBF3FF] text-[#0B4CF5] hover:bg-blue-100"
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>
              Yanıtla
              {card.comments.length > 0 ? ` (${card.comments.length})` : ""}
            </span>
          </button>
        )}

        {(isModerator || commentsClosed) && card.comments.length > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
            <MessageCircle className="h-3.5 w-3.5" />
            {card.comments.length} yorum
          </span>
        )}
      </div>

      {/* Threaded Comments */}
      {card.comments.length > 0 && (
        <div className="mt-3 space-y-2 rounded-2xl bg-[#F8FBFF] p-3 border border-blue-100/70">
          {card.comments.map((cmt) => (
            <div
              key={cmt.id}
              className="flex items-start justify-between gap-2 text-xs sm:text-[13px]"
            >
              <div className="flex min-w-0 items-start gap-2">
                <AvatarBadge
                  avatarId={cmt.avatarId}
                  color={cmt.avatarColor}
                  size="sm"
                />
                <div className="min-w-0">
                  <span className="font-bold text-[#0B1F4B]">{cmt.nickname}</span>
                  {mySessionId && cmt.authorSessionId === mySessionId && (
                    <span className="ml-1.5 rounded-full bg-blue-100 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0B4CF5]">
                      Sen
                    </span>
                  )}
                  <p className="mt-0.5 leading-snug text-slate-700 break-words">
                    {cmt.text}
                  </p>
                </div>
              </div>

              {!isModerator &&
                mySessionId !== cmt.authorSessionId &&
                !commentsClosed &&
                onReport && (
                  <button
                    type="button"
                    disabled={cmt.reportedByMe}
                    onClick={() => handleReportComment(cmt.id)}
                    className={`shrink-0 rounded-lg p-1 transition ${
                      cmt.reportedByMe
                        ? "text-rose-500"
                        : "text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                    }`}
                    title={cmt.reportedByMe ? "Bildirildi" : "Yorumu bildir"}
                  >
                    <Flag className="h-3 w-3" />
                  </button>
                )}

              {isModerator && onRemoveComment && (
                <button
                  type="button"
                  onClick={() => onRemoveComment(card.id, cmt.id)}
                  className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  title="Yorumu sil"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reply Composer */}
      {replyOpen && !commentsClosed && !restricted && !isModerator && (
        <form onSubmit={handleSubmitReply} className="mt-3 space-y-2 animate-fade-in">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => {
                setReplyText(e.target.value);
                setReplyError(null);
              }}
              maxLength={MAX_COMMENT_LENGTH}
              placeholder="Sıcak bir yanıt yaz... (kişisel bilgi paylaşma)"
              className="min-w-0 flex-1 rounded-2xl border border-blue-200 bg-[#F8FBFF] px-3.5 py-2.5 text-sm text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4CF5]/20"
            />
            <button
              type="submit"
              disabled={submittingReply || !replyText.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-2xl bg-[#0B4CF5] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#093CC2] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Gönder</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {replyError ? (
                <span className="font-semibold text-rose-600">{replyError}</span>
              ) : (
                "Link, telefon veya sosyal medya hesabı ekleme."
              )}
            </span>
            <span className="tabular-nums">
              {replyText.length}/{MAX_COMMENT_LENGTH}
            </span>
          </div>
        </form>
      )}
    </article>
  );
}
