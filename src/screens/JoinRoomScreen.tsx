import { useState } from "react";
import { ArrowLeft, ArrowRight, Hash, Sparkles } from "lucide-react";
import { APP_NAME } from "../../shared/defaults";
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
      setLocalError("Lütfen 6 haneli oda kodunu eksiksiz gir.");
      return;
    }
    await onJoin(code);
  };

  const displayError = localError || error;

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-4 py-8">
      <div className="w-full max-w-md space-y-5 animate-slide-up">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-white hover:text-[#0B4CF5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Ana Sayfaya Dön
        </button>

        <div className="space-y-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold text-[#0B4CF5] shadow-2xs ring-1 ring-blue-100">
            <Sparkles className="h-3.5 w-3.5" />
            {APP_NAME}
          </span>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B1F4B]">
            Odaya Katıl
          </h1>
          <p className="text-sm text-slate-600">
            Community Builder&apos;ının paylaştığı 6 haneli oda kodunu yaz.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5 sm:p-7"
        >
          <div className="space-y-2">
            <label
              htmlFor="room-code-input"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F4B]"
            >
              <Hash className="h-3.5 w-3.5 text-[#0B4CF5]" />
              6 Haneli Oda Kodu
            </label>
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
              className="w-full rounded-2xl border-2 border-blue-200 bg-[#F8FBFF] px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.3em] text-[#0B1F4B] placeholder:text-slate-300 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0B4CF5]/15"
            />
            <p className="text-center text-xs text-slate-500">
              Katıldığında sana otomatik, eğlenceli ve geçici bir takma ad verilecek.
            </p>
          </div>

          {/* Required Privacy Reminder BEFORE Participation */}
          <PrivacyBanner />

          {displayError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{busy ? "Bağlanılıyor..." : "Odaya Gir"}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
