import { Award, CheckCircle2, Sparkles, X } from "lucide-react";

interface CelebrationModalProps {
  playerLabel: string;
  completedCount: number;
  onClose: () => void;
}

export default function CelebrationModal({
  playerLabel,
  completedCount,
  onClose,
}: CelebrationModalProps) {
  const isFullCard = completedCount >= 9;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F4B]/60 p-4 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white text-center shadow-2xl ring-1 ring-blue-100 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-br from-[#0B1F4B] via-[#0F38A0] to-[#0B4CF5] px-6 pt-7 pb-8 text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/25"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mx-auto mb-3.5 flex h-16 w-16 items-center justify-center rounded-3xl bg-white/15 shadow-lg ring-4 ring-white/20 animate-float-slow">
            <Award className="h-9 w-9 text-amber-300" />
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-200 ring-1 ring-emerald-300/35">
            <Sparkles className="h-3.5 w-3.5" />
            {isFullCard ? "Tam Kart Tamamlandı!" : "5 Görev Hedefi Tamamlandı!"}
          </span>

          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight">
            Tebrikler, {playerLabel}! 🎉
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-blue-100 sm:text-sm">
            {isFullCard
              ? "3×3 Networking Bingo kartındaki tüm 9 görevi başarıyla tamamladın!"
              : "5 Networking Bingo görevini tamamlayarak harika bağlantılar kurdun!"}
          </p>
        </div>

        <div className="space-y-4 p-5">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-extrabold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {completedCount} / 9 Görev Tamamlandı
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            {isFullCard
              ? "Breakout room'lardaki tüm görevleri bitirdin. Harika bir enerji!"
              : "İstersen kalan kutuları da doldurarak tüm 3×3 kartı tamamlayabilirsin."}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] w-full rounded-2xl bg-[#0B4CF5] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#093CC2]"
          >
            {isFullCard ? "Kartıma Dön" : "Kalan Kutulara Devam Et"}
          </button>
        </div>
      </div>
    </div>
  );
}
