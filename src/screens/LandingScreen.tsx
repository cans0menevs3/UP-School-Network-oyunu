import { ArrowRight, PlusCircle, Snowflake, Users } from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "../../shared/defaults";
import SnowCap from "../components/SnowCap";

interface LandingScreenProps {
  onSelectJoin: () => void;
  onCreateRoom: () => void;
  busy: boolean;
  error: string | null;
  kickedMessage: string | null;
  onDismissKicked: () => void;
  snowEnabled: boolean;
  onToggleSnow: () => void;
}

export default function LandingScreen({
  onSelectJoin,
  onCreateRoom,
  busy,
  error,
  kickedMessage,
  onDismissKicked,
  snowEnabled,
  onToggleSnow,
}: LandingScreenProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-b from-[#E6F2FF] via-[#F4F9FF] to-white px-4 py-10">
      {/* Top-right Snow Toggle */}
      <button
        type="button"
        onClick={onToggleSnow}
        className={`fixed top-4 right-4 z-30 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold shadow-xs backdrop-blur-xs transition ${
          snowEnabled
            ? "border-sky-200 bg-white/90 text-[#0B4CF5]"
            : "border-slate-200 bg-white/80 text-slate-400"
        }`}
        aria-pressed={snowEnabled}
        title={snowEnabled ? "Kar yağışını kapat" : "Kar yağışını aç"}
      >
        <Snowflake className="h-3.5 w-3.5" />
        <span>{snowEnabled ? "Kar Açık" : "Kar Kapalı"}</span>
      </button>

      <div className="relative z-20 w-full max-w-sm space-y-7 animate-slide-up">
        {/* Cute Cozy Brand Header */}
        <div className="space-y-3 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/95 px-3.5 py-1.5 shadow-2xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0B4CF5] font-display text-[11px] font-extrabold text-white">
              UP
            </span>
            <span className="text-xs font-bold text-[#0B1F4B]">UP School</span>
          </div>

          <div className="flex items-center justify-center gap-2 text-2xl select-none animate-float-slow">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-100 bg-white shadow-2xs">
              🐼
            </span>
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-blue-100 bg-[#EBF4FF] shadow-2xs">
              🦊
            </span>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-100 bg-white shadow-2xs">
              🦉
            </span>
          </div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#0B1F4B]">
            {APP_NAME}
          </h1>
          <p className="text-sm font-semibold text-[#0B4CF5]">{APP_TAGLINE}</p>
        </div>

        {kickedMessage && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            <span>{kickedMessage}</span>
            <button
              type="button"
              onClick={onDismissKicked}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200"
            >
              Tamam
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Strictly Two Options: Oyuna Katıl & Oda Oluştur */}
        <div className="space-y-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onSelectJoin}
            className="group relative flex min-h-[66px] w-full items-center justify-between rounded-2xl bg-[#0B4CF5] px-5 py-4 text-left text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:opacity-60"
          >
            <SnowCap visible={snowEnabled} variant="primary" />
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                <Users className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-extrabold">
                Oyuna Katıl
              </span>
            </span>
            <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onCreateRoom}
            className="group relative flex min-h-[66px] w-full items-center justify-between rounded-2xl border-2 border-sky-200/90 bg-white/95 px-5 py-4 text-left text-[#0B1F4B] shadow-xs transition hover:border-[#0B4CF5] hover:bg-[#F5FAFF] active:scale-[0.99] disabled:opacity-60"
          >
            <SnowCap visible={snowEnabled} variant="light" />
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0B4CF5]">
                <PlusCircle className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-extrabold">
                {busy ? "Oda Oluşturuluyor..." : "Oda Oluştur"}
              </span>
            </span>
            <ArrowRight className="h-5 w-5 text-[#0B4CF5] transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </div>
  );
}
