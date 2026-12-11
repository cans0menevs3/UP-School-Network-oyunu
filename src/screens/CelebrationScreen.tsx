import { useEffect, useState } from "react";
import { Home, Lock, Sparkles } from "lucide-react";
import {
  APP_NAME,
  APP_TAGLINE,
  CELEBRATION_SUBTITLE,
  CELEBRATION_TITLE,
} from "../../shared/defaults";
import Confetti from "../components/Confetti";

interface CelebrationScreenProps {
  onReturnHome: () => void;
  isDemo?: boolean;
}

export default function CelebrationScreen({
  onReturnHome,
  isDemo,
}: CelebrationScreenProps) {
  const [confettiTrigger, setConfettiTrigger] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setConfettiTrigger(1), 150);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-4 py-10">
      <Confetti trigger={confettiTrigger} />

      <div className="relative w-full max-w-lg animate-slide-up">
        <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white text-center shadow-2xl shadow-blue-900/10">
          {/* Header celebration gradient */}
          <div className="relative bg-gradient-to-br from-[#0B1F4B] via-[#0F38A0] to-[#0B4CF5] px-6 pt-9 pb-10 text-white sm:px-8">
            <div className="pointer-events-none absolute -top-14 -right-14 h-44 w-44 rounded-full bg-sky-300/20 blur-2xl" />

            <div className="relative space-y-4">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold backdrop-blur-xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white font-display text-[10px] font-extrabold text-[#0B4CF5]">
                  UP
                </span>
                <span>{APP_NAME}</span>
                {isDemo && (
                  <span className="rounded-full bg-amber-300/90 px-2 py-0.5 text-[10px] font-extrabold text-[#0B1F4B]">
                    DEMO
                  </span>
                )}
              </div>

              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white/15 shadow-lg ring-4 ring-white/20 animate-float-slow">
                <Sparkles className="h-8 w-8 text-sky-200" />
              </div>

              <h1 className="font-display text-2xl font-extrabold leading-snug tracking-tight sm:text-3xl">
                {CELEBRATION_TITLE}
              </h1>
            </div>
          </div>

          {/* Body */}
          <div className="space-y-5 p-6 sm:p-8">
            <p className="text-sm leading-relaxed font-medium text-slate-700 sm:text-base">
              {CELEBRATION_SUBTITLE}
            </p>

            <div className="inline-flex items-center gap-2 rounded-2xl border border-blue-100 bg-[#F4F8FF] px-4 py-2.5 text-xs font-semibold text-slate-600">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#0B4CF5]" />
              <span>
                Oturum sona erdi; yorumlar kapatıldı ve geçici oda içerikleri silindi.
              </span>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={onReturnHome}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2]"
              >
                <Home className="h-4 w-4" />
                <span>Ana Sayfaya Dön</span>
              </button>
            </div>

            <p className="text-xs font-bold tracking-wide text-[#0B4CF5]/80">
              {APP_TAGLINE}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
