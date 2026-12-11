import { useState } from "react";
import { ArrowRight, KeyRound, ShieldCheck, Sparkles, User } from "lucide-react";
import { normalizePlayerCode, normalizeText } from "../core/bingoLogic";
import type { PlayerSession } from "../types";

interface EntryScreenProps {
  initialPlayer?: PlayerSession | null;
  onStart: (player: PlayerSession) => void;
}

export default function EntryScreen({ initialPlayer, onStart }: EntryScreenProps) {
  const [playerCode, setPlayerCode] = useState(initialPlayer?.playerCode ?? "");
  const [nickname, setNickname] = useState(initialPlayer?.nickname ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizePlayerCode(playerCode);
    if (cleanedCode.length < 2) {
      setError("Lütfen program ekibi tarafından verilen oyuncu kodunu gir.");
      return;
    }

    const cleanedNick = normalizeText(nickname);
    onStart({
      playerCode: cleanedCode,
      nickname: cleanedNick || undefined,
    });
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-4 py-8">
      <div className="w-full max-w-md space-y-6 animate-slide-up">
        {/* UP School Header */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-1.5 shadow-xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#0B1F4B] to-[#0B4CF5] font-display text-[11px] font-extrabold text-white">
              UP
            </span>
            <span className="font-display text-xs font-extrabold tracking-wide text-[#0B1F4B]">
              UP School
            </span>
          </div>

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B1F4B] sm:text-4xl">
            Networking <span className="text-[#0B4CF5]">Bingo</span>
          </h1>
          <p className="mx-auto max-w-xs text-sm leading-relaxed text-slate-600">
            Breakout room'larda yeni arkadaşlarla tanış, 3×3 kartındaki görevleri tamamla!
          </p>
        </div>

        {/* Minimal Entry Card */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5 sm:p-7"
        >
          {/* Player Code (Required) */}
          <div className="space-y-1.5">
            <label
              htmlFor="player-code"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F4B]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#0B4CF5]" />
              Oyuncu Kodu <span className="text-[#0B4CF5]">*</span>
            </label>
            <input
              id="player-code"
              type="text"
              autoFocus
              autoComplete="off"
              maxLength={20}
              value={playerCode}
              onChange={(e) => {
                setPlayerCode(e.target.value.toUpperCase());
                setError(null);
              }}
              placeholder="Örn: BGK-104"
              className="w-full rounded-2xl border border-blue-200 bg-[#F8FBFF] px-4 py-3 font-mono text-base font-bold tracking-wider text-[#0B1F4B] uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4CF5]/20"
            />
            <p className="text-[11.5px] text-slate-500">
              Program ekibi tarafından sana verilen kodu yaz.
            </p>
          </div>

          {/* Optional Nickname */}
          <div className="space-y-1.5">
            <label
              htmlFor="player-nickname"
              className="flex items-center justify-between text-xs font-bold text-[#0B1F4B]"
            >
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#0B4CF5]" />
                Oyuncu Adı
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">
                İsteğe bağlı
              </span>
            </label>
            <input
              id="player-nickname"
              type="text"
              autoComplete="off"
              maxLength={28}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Takma adın (boş bırakabilirsin)"
              className="w-full rounded-2xl border border-slate-200 bg-[#F8FBFF] px-4 py-3 text-sm font-medium text-[#0B1F4B] placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4CF5]/20"
            />
            <p className="text-[11.5px] text-slate-500">
              Adını yazmak istemezsen boş bırakıp anonim devam edebilirsin; ekranda yalnızca oyuncu kodun görünür.
            </p>
          </div>

          {error && (
            <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4CF5] px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4" />
            Bingo Kartına Başla
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Privacy Reassurance */}
        <p className="flex items-center justify-center gap-1.5 text-center text-[11.5px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0B4CF5]" />
          <span>İlerlemen yalnızca kendi tarayıcında saklanır, sunucuya gönderilmez.</span>
        </p>
      </div>
    </div>
  );
}
