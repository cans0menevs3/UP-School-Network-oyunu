import { useState } from "react";
import { ArrowLeft, ArrowRight, FlaskConical, KeyRound } from "lucide-react";

interface ModeratorLoginScreenProps {
  onBack: () => void;
  onCreateRoom: (accessCode: string, isDemo: boolean) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export default function ModeratorLoginScreen({
  onBack,
  onCreateRoom,
  busy,
  error,
}: ModeratorLoginScreenProps) {
  const [accessCode, setAccessCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = async (isDemo: boolean) => {
    const cleaned = accessCode.trim().toUpperCase();
    if (cleaned.length < 6) {
      setLocalError("Lütfen program ekibinden aldığın moderatör erişim kodunu gir.");
      return;
    }
    setLocalError(null);
    await onCreateRoom(cleaned, isDemo);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submit(false);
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
            Moderatör Girişi
          </h1>
          <p className="text-sm text-slate-500">
            Oda oluşturmak için erişim kodunu gir.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="mod-access-code"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F4B]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#0B4CF5]" />
              Moderatör Erişim Kodu
            </label>
            <input
              id="mod-access-code"
              type="password"
              autoFocus
              autoComplete="off"
              maxLength={40}
              value={accessCode}
              onChange={(e) => {
                setAccessCode(e.target.value.toUpperCase());
                setLocalError(null);
              }}
              placeholder="UPS-XXXX-XXXX"
              className="w-full rounded-2xl border-2 border-blue-100 bg-[#F8FBFF] px-4 py-3.5 text-center font-mono text-lg font-bold tracking-widest text-[#0B1F4B] uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none"
            />
          </div>

          {displayError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || accessCode.trim().length < 6}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#093CC2] disabled:opacity-50"
          >
            <span>{busy ? "Oda Oluşturuluyor..." : "Oda Oluştur"}</span>
            <ArrowRight className="h-5 w-5" />
          </button>

          <div className="border-t border-slate-100 pt-3 text-center">
            <button
              type="button"
              disabled={busy || accessCode.trim().length < 6}
              onClick={() => void submit(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-50 disabled:opacity-40"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Demo modunda aç (örnek cevaplarla)</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
