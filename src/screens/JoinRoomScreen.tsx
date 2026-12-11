import { useState } from "react";
import { ArrowLeft, ArrowRight, Snowflake } from "lucide-react";
import SnowCap from "../components/SnowCap";

interface JoinRoomScreenProps {
  initialRoomCode?: string;
  onBack: () => void;
  onJoin: (roomCode: string) => Promise<void>;
  busy: boolean;
  error: string | null;
  snowEnabled: boolean;
  onToggleSnow: () => void;
}

export default function JoinRoomScreen({
  initialRoomCode = "",
  onBack,
  onJoin,
  busy,
  error,
  snowEnabled,
  onToggleSnow,
}: JoinRoomScreenProps) {
  const [code, setCode] = useState(
    initialRoomCode.replace(/\D/g, "").slice(0, 6)
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleChange = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setLocalError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      setLocalError("Lütfen 6 haneli oda kodunu gir.");
      return;
    }
    await onJoin(code);
  };

  const displayError = localError || error;

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-b from-[#E6F2FF] via-[#F4F9FF] to-white px-4 py-8">
      <button
        type="button"
        onClick={onToggleSnow}
        className={`fixed top-4 right-4 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full border shadow-xs transition ${
          snowEnabled
            ? "border-sky-200 bg-white/90 text-[#0B4CF5]"
            : "border-slate-200 bg-white/80 text-slate-400"
        }`}
        aria-label={snowEnabled ? "Kar efektini kapat" : "Kar efektini aç"}
      >
        <Snowflake className="h-4 w-4" />
      </button>

      <div className="relative z-20 w-full max-w-sm space-y-5 animate-slide-up">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-slate-500 transition hover:bg-white hover:text-[#0B4CF5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Geri
        </button>

        <h1 className="text-center font-display text-2xl font-extrabold text-[#0B1F4B]">
          Oyuna Katıl
        </h1>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-sky-100 bg-white/95 p-6 shadow-sm"
        >
          <input
            id="room-code-input"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoFocus
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="Oda Kodu"
            aria-label="6 haneli oda kodu"
            className="w-full rounded-2xl border-2 border-sky-100 bg-[#F7FBFF] px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.28em] text-[#0B1F4B] placeholder:font-sans placeholder:text-base placeholder:font-semibold placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
          />

          {displayError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="relative flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#093CC2] disabled:opacity-50"
          >
            <SnowCap visible={snowEnabled} variant="primary" />
            <span>{busy ? "Bağlanılıyor..." : "Katıl"}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
