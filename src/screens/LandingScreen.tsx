import { ArrowRight, PlusCircle, Users } from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "../../shared/defaults";

interface LandingScreenProps {
  onSelectJoin: () => void;
  onCreateRoom: () => void;
  busy: boolean;
  error: string | null;
  kickedMessage: string | null;
  onDismissKicked: () => void;
}

export default function LandingScreen({
  onSelectJoin,
  onCreateRoom,
  busy,
  error,
  kickedMessage,
  onDismissKicked,
}: LandingScreenProps) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F6F9FF] px-4 py-10">
      <div className="w-full max-w-sm space-y-7 animate-slide-up">
        <div className="space-y-2.5 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3.5 py-1.5 shadow-2xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0B4CF5] font-display text-[11px] font-extrabold text-white">
              UP
            </span>
            <span className="text-xs font-bold text-[#0B1F4B]">UP School</span>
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

        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={onSelectJoin}
            className="group flex min-h-[64px] w-full items-center justify-between rounded-2xl bg-[#0B4CF5] px-5 py-4 text-left text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:opacity-60"
          >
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
            className="group flex min-h-[64px] w-full items-center justify-between rounded-2xl border border-blue-200 bg-white px-5 py-4 text-left text-[#0B1F4B] shadow-2xs transition hover:border-[#0B4CF5] hover:bg-[#F4F8FF] active:scale-[0.99] disabled:opacity-60"
          >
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
