import type { ReactNode } from "react";
import { LogOut, Snowflake, WifiOff } from "lucide-react";
import { APP_NAME } from "../../shared/defaults";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface BrandHeaderProps {
  isDemo?: boolean;
  connectionStatus: ConnectionStatus;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  rightSlot?: ReactNode;
  onLeave?: () => void;
}

export default function BrandHeader({
  isDemo,
  connectionStatus,
  snowEnabled,
  onToggleSnow,
  rightSlot,
  onLeave,
}: BrandHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-sky-100/90 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#0B4CF5] font-display text-[11px] font-extrabold text-white shadow-2xs">
            UP
          </span>
          <span className="truncate font-display text-sm font-extrabold tracking-tight text-[#0B1F4B] sm:text-base">
            {APP_NAME}
          </span>
          {isDemo && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
              DEMO
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {connectionStatus !== "connected" && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700"
              title="Bağlantı yenileniyor"
            >
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bağlanıyor...</span>
            </span>
          )}

          {rightSlot}

          <button
            type="button"
            onClick={onToggleSnow}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
              snowEnabled
                ? "border-sky-200 bg-sky-50 text-[#0B4CF5]"
                : "border-slate-200 bg-white text-slate-400 hover:text-slate-600"
            }`}
            title={snowEnabled ? "Kar efektini kapat" : "Kar efektini aç"}
            aria-label={snowEnabled ? "Kar efektini kapat" : "Kar efektini aç"}
            aria-pressed={snowEnabled}
          >
            <Snowflake className="h-4 w-4" />
          </button>

          {onLeave && (
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              title="Odadan ayrıl"
              aria-label="Odadan ayrıl"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
