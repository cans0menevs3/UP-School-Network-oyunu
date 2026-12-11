import { useEffect, useState } from "react";
import { Home, Sparkles } from "lucide-react";
import {
  CELEBRATION_SUBTITLE,
  CELEBRATION_TITLE,
} from "../../shared/defaults";
import Confetti from "../components/Confetti";
import SnowCap from "../components/SnowCap";

interface CelebrationScreenProps {
  onReturnHome: () => void;
  snowEnabled: boolean;
  isDemo?: boolean;
}

export default function CelebrationScreen({
  onReturnHome,
  snowEnabled,
  isDemo,
}: CelebrationScreenProps) {
  const [confettiTrigger, setConfettiTrigger] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setConfettiTrigger(1), 150);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-b from-[#E6F2FF] via-[#F4F9FF] to-white px-4 py-10">
      <Confetti trigger={confettiTrigger} />

      <div className="relative z-20 w-full max-w-md rounded-3xl border border-sky-100 bg-white/95 p-7 text-center shadow-sm sm:p-8 animate-slide-up">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF6FF] text-[#0B4CF5] animate-float-slow">
          <Sparkles className="h-7 w-7" />
        </div>

        {isDemo && (
          <span className="mb-3 inline-block rounded-full bg-amber-100 px-3 py-0.5 text-[11px] font-extrabold text-amber-800">
            DEMO MODU
          </span>
        )}

        <h1 className="font-display text-2xl font-extrabold leading-snug text-[#0B1F4B]">
          {CELEBRATION_TITLE}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {CELEBRATION_SUBTITLE}
        </p>

        <button
          type="button"
          onClick={onReturnHome}
          className="relative mt-7 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#093CC2]"
        >
          <SnowCap visible={snowEnabled} variant="primary" />
          <Home className="h-4 w-4" />
          <span>Ana Sayfaya Dön</span>
        </button>
      </div>
    </div>
  );
}
