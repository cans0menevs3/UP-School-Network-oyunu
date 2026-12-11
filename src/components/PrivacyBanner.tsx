import { ShieldCheck } from "lucide-react";
import { PRIVACY_REMINDER_TEXT } from "../../shared/defaults";

interface PrivacyBannerProps {
  compact?: boolean;
}

export default function PrivacyBanner({ compact = false }: PrivacyBannerProps) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-2xl border border-blue-200/80 bg-[#EBF3FF]/80 text-[#0B1F4B] ${
        compact ? "px-3.5 py-2.5 text-xs" : "px-4 py-3 text-xs sm:text-sm"
      }`}
    >
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0B4CF5]" />
      <p className="leading-relaxed font-medium">{PRIVACY_REMINDER_TEXT}</p>
    </div>
  );
}
