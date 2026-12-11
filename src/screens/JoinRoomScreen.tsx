import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import PrivacyBanner from "../components/PrivacyBanner";

interface JoinRoomScreenProps {
  initialRoomCode?: string;
  onBack: () => void;
  onJoin: (roomCode: string) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export default function JoinRoomScreen({
  initialRoomCode = "",
  onBack,
  onJoin,
  busy,
  error,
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
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F6F9FF] px-4 py-8">
      <div className="w-full max-w-sm space-y-5 animate-slide-up">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-slate-500 transition hover:bg-white hover:text-[#0B4CF5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Geri
        </button>

        <div className="space-y-1 text-center">
          <h1 className="font-display text-2xl font-extrabold text-[#0B1F4B]">
            Oyuna Katıl
          </h1>
          <p className="text-sm text-slate-500">
            6 haneli oda kodunu yaz, anonim adın otomatik oluşsun.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm"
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
            placeholder="000000"
            aria-label="6 haneli oda kodu"
            className="w-full rounded-2xl border-2 border-blue-100 bg-[#F8FBFF] px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.28em] text-[#0B1F4B] placeholder:text-slate-300 focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
          />

          <PrivacyBanner compact />

          {displayError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#093CC2] disabled:opacity-50"
          >
            <span>{busy ? "Bağlanılıyor..." : "Katıl"}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
