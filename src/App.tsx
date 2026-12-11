import { useEffect, useState } from "react";
import { CheckCircle2, LogOut, RotateCcw, Sparkles, User } from "lucide-react";
import { BINGO_GOAL_COUNT, BINGO_TASKS } from "./data/constants";
import {
  clearTaskEntry,
  getCompletedCount,
  getPlayerDisplayLabel,
  hasReachedFiveGoal,
  isAnonymousPlayer,
  saveTaskEntry,
} from "./core/bingoLogic";
import {
  clearBingoStorage,
  createEmptyState,
  loadBingoState,
  saveBingoState,
} from "./services/storageRepository";
import type { BingoAppState, BingoTask, PlayerSession } from "./types";

import EntryScreen from "./components/EntryScreen";
import BingoCardGrid from "./components/BingoCardGrid";
import BingoTaskModal from "./components/BingoTaskModal";
import CelebrationModal from "./components/CelebrationModal";
import Confetti from "./components/Confetti";

export default function App() {
  const [state, setState] = useState<BingoAppState>(() => loadBingoState());
  const [activeTask, setActiveTask] = useState<BingoTask | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Persist exclusively in browser localStorage
  useEffect(() => {
    saveBingoState(state);
  }, [state]);

  const handleStart = (player: PlayerSession) => {
    setState((prev) => ({
      ...prev,
      player,
    }));
  };

  const handleSaveTask = (taskId: string, partnerLabel: string) => {
    const prevCount = getCompletedCount(state.entries);
    const nextEntries = saveTaskEntry(state.entries, taskId, partnerLabel);
    const nextCount = getCompletedCount(nextEntries);
    const reachedFiveNow =
      !state.celebratedFiveGoal && hasReachedFiveGoal(nextEntries);
    const completedAllNineNow = prevCount < 9 && nextCount === 9;

    setState((prev) => ({
      ...prev,
      entries: nextEntries,
      celebratedFiveGoal: prev.celebratedFiveGoal || reachedFiveNow,
    }));

    setActiveTask(null);

    if (reachedFiveNow || completedAllNineNow) {
      setConfettiTrigger((c) => c + 1);
      setShowCelebration(true);
    }
  };

  const handleClearTask = (taskId: string) => {
    const nextEntries = clearTaskEntry(state.entries, taskId);
    setState((prev) => ({
      ...prev,
      entries: nextEntries,
      celebratedFiveGoal:
        getCompletedCount(nextEntries) >= BINGO_GOAL_COUNT
          ? prev.celebratedFiveGoal
          : false,
    }));
    setActiveTask(null);
  };

  const handleResetGame = () => {
    setState((prev) => ({
      player: prev.player,
      entries: {},
      celebratedFiveGoal: false,
    }));
    setActiveTask(null);
    setShowCelebration(false);
    setConfirmReset(false);
  };

  const handleSwitchPlayer = () => {
    clearBingoStorage();
    setState(createEmptyState());
    setActiveTask(null);
    setShowCelebration(false);
    setConfirmReset(false);
  };

  if (!state.player) {
    return <EntryScreen onStart={handleStart} />;
  }

  const playerLabel = getPlayerDisplayLabel(state.player);
  const anonymous = isAnonymousPlayer(state.player);
  const completedCount = getCompletedCount(state.entries);
  const goalReached = hasReachedFiveGoal(state.entries);
  const progressPct = Math.round((completedCount / BINGO_TASKS.length) * 100);
  const goalPct = Math.min(100, Math.round((completedCount / BINGO_GOAL_COUNT) * 100));

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-3 py-4 text-[#0B1F4B] sm:px-5 sm:py-7">
      <Confetti trigger={confettiTrigger} />

      <main className="mx-auto w-full max-w-xl space-y-4 sm:space-y-5 animate-fade-in">
        {/* Header Card: UP School + Networking Bingo + Player Badge + Short Description */}
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F4B] via-[#0F3388] to-[#0B4CF5] p-4 text-white shadow-lg shadow-blue-900/15 sm:p-6">
          <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-sky-400/20 blur-2xl" />

          <div className="relative space-y-3">
            {/* Top Row: UP School Brand + Player Name / Code */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 backdrop-blur-xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white font-display text-[10px] font-extrabold text-[#0B4CF5]">
                  UP
                </span>
                <span className="font-display text-xs font-bold tracking-wide text-white">
                  UP School
                </span>
              </div>

              <div
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-xs"
                title={anonymous ? "Anonim oyuncu kodu" : `Oyuncu kodu: ${state.player.playerCode}`}
              >
                <User className="h-3.5 w-3.5 shrink-0 text-sky-200" />
                <span className={`truncate ${anonymous ? "font-mono tracking-wider" : ""}`}>
                  {playerLabel}
                </span>
              </div>
            </div>

            {/* Title & Short Game Description */}
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                Networking Bingo
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-blue-100 sm:text-sm">
                Breakout room'larda tanıştığın arkadaşlarının takma adını veya oyuncu kodunu ilgili kutuya yaz. En az <strong>5 görevi</strong> tamamla, istersen tüm kartı doldur!
              </p>
            </div>
          </div>
        </header>

        {/* Progress Card: Completed Task Count + Progress Bar */}
        <section className="rounded-3xl border border-blue-100 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                  goalReached
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-[#EBF3FF] text-[#0B4CF5]"
                }`}
              >
                {goalReached ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <Sparkles className="h-5 w-5" />
                )}
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Tamamlanan Görev
                </p>
                <p className="font-display text-lg font-extrabold text-[#0B1F4B] sm:text-xl">
                  {completedCount}{" "}
                  <span className="text-sm font-semibold text-slate-400">
                    / {BINGO_TASKS.length}
                  </span>
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                completedCount === BINGO_TASKS.length
                  ? "bg-emerald-100 text-emerald-700"
                  : goalReached
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-[#EBF3FF] text-[#0B4CF5]"
              }`}
            >
              {completedCount === BINGO_TASKS.length
                ? "🎉 Tam Kart!"
                : goalReached
                ? "✓ 5 Hedefi Tamam"
                : `Hedefe ${BINGO_GOAL_COUNT - completedCount} kaldı`}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-slate-100 p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                goalReached
                  ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                  : "bg-gradient-to-r from-[#0B4CF5] to-sky-400"
              }`}
              style={{
                width: `${completedCount === 0 ? 0 : Math.max(8, goalReached ? progressPct : goalPct)}%`,
              }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Başlangıç</span>
            <span className="font-bold text-[#0B4CF5]">Hedef: 5 Görev</span>
            <span>Tam Kart: 9</span>
          </div>
        </section>

        {/* Interactive 3x3 Bingo Card */}
        <section aria-label="Bingo Kartı">
          <BingoCardGrid entries={state.entries} onSelectTask={setActiveTask} />
        </section>

        {/* Minimal Footer Actions: Reset Game & Switch Code */}
        <footer className="flex flex-col items-center justify-between gap-2.5 pt-1 pb-4 sm:flex-row">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:text-[#0B4CF5]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Oyunu Sıfırla
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-1.5">
              <span className="text-xs font-semibold text-rose-800">
                Kart sıfırlansın mı?
              </span>
              <button
                type="button"
                onClick={handleResetGame}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700"
              >
                Evet
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                Vazgeç
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleSwitchPlayer}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-blue-50 hover:text-[#0B4CF5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Oyuncu Kodunu Değiştir
          </button>
        </footer>
      </main>

      {/* Small Task Input / Edit Modal */}
      {activeTask && (
        <BingoTaskModal
          key={activeTask.id}
          task={activeTask}
          existingEntry={state.entries[activeTask.id]}
          onClose={() => setActiveTask(null)}
          onSave={handleSaveTask}
          onClear={handleClearTask}
        />
      )}

      {/* 5-Task Celebration Modal */}
      {showCelebration && (
        <CelebrationModal
          playerLabel={playerLabel}
          completedCount={completedCount}
          onClose={() => setShowCelebration(false)}
        />
      )}
    </div>
  );
}
