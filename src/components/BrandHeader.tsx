import { LogOut, Users, Wifi, WifiOff } from "lucide-react";
import { APP_NAME } from "../../shared/defaults";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface BrandHeaderProps {
  roomCode?: string;
  connectedCount?: number;
  isDemo?: boolean;
  roleBadge?: string;
  connectionStatus: ConnectionStatus;
  onLeave?: () => void;
}

export default function BrandHeader({
  roomCode,
  connectedCount,
  isDemo,
  roleBadge,
  connectionStatus,
  onLeave,
}: BrandHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-blue-100/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B1F4B] to-[#0B4CF5] font-display text-xs font-extrabold text-white shadow-xs">
            UP
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-sm font-extrabold tracking-tight text-[#0B1F4B] sm:text-base">
                {APP_NAME}
              </span>
              {roleBadge && (
                <span className="hidden rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-bold text-[#0B4CF5] sm:inline-block">
                  {roleBadge}
                </span>
              )}
              {isDemo && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                  DEMO MODU
                </span>
              )}
            </div>
            <p className="truncate text-[11px] font-medium text-slate-500">
              UP School • BGK&apos;27
            </p>
          </div>
        </div>

        {/* Right live indicators */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {roomCode && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-[#F4F8FF] px-2.5 py-1 font-mono text-xs font-extrabold tracking-wider text-[#0B1F4B]">
              <span className="hidden text-[10px] font-sans font-semibold text-slate-500 sm:inline">
                ODA
              </span>
              {roomCode}
            </span>
          )}

          {typeof connectedCount === "number" && (
            <span
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-[#0B1F4B]"
              title="Bağlı katılımcı sayısı"
            >
              <Users className="h-3.5 w-3.5 text-[#0B4CF5]" />
              <span>{connectedCount}</span>
            </span>
          )}

          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-xl border ${
              connectionStatus === "connected"
                ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                : "border-amber-200 bg-amber-50 text-amber-600 animate-pulse"
            }`}
            title={
              connectionStatus === "connected"
                ? "Canlı bağlantı aktif"
                : "Yeniden bağlanılıyor..."
            }
          >
            {connectionStatus === "connected" ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
          </span>

          {onLeave && (
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              title="Odadan ayrıl"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Çık</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
