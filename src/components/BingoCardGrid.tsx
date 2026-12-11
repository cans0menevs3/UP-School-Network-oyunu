import { CheckCircle2, Pencil, Plus } from "lucide-react";
import { findCompletedBingoLines } from "../core/bingoLogic";
import { BINGO_TASKS } from "../data/constants";
import type { BingoEntry, BingoTask } from "../types";

interface BingoCardGridProps {
  entries: Record<string, BingoEntry>;
  onSelectTask: (task: BingoTask) => void;
}

export default function BingoCardGrid({
  entries,
  onSelectTask,
}: BingoCardGridProps) {
  const completedLines = findCompletedBingoLines(BINGO_TASKS, entries);
  const lineIndices = new Set(completedLines.flat());

  return (
    <div
      className="grid w-full grid-cols-3 gap-2 sm:gap-3"
      role="grid"
      aria-label="3x3 Networking Bingo Kartı"
    >
      {BINGO_TASKS.map((task, idx) => {
        const entry = entries[task.id];
        const isDone = Boolean(entry?.partnerLabel);
        const isInLine = lineIndices.has(idx);

        return (
          <button
            key={task.id}
            type="button"
            onClick={() => onSelectTask(task)}
            className={`group relative flex min-h-[118px] min-w-0 flex-col justify-between rounded-2xl border p-2.5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#0B4CF5]/40 active:scale-[0.98] sm:min-h-[148px] sm:rounded-2xl sm:p-3.5 ${
              isDone
                ? isInLine
                  ? "animate-pop-success border-emerald-400 bg-gradient-to-br from-emerald-50 via-emerald-50 to-teal-50 shadow-sm ring-1 ring-emerald-300/60 hover:border-emerald-500"
                  : "animate-pop-success border-emerald-300 bg-emerald-50/95 shadow-xs hover:border-emerald-400 hover:shadow-sm"
                : "border-blue-100 bg-white shadow-xs hover:-translate-y-0.5 hover:border-[#0B4CF5]/50 hover:bg-[#F7FAFF] hover:shadow-sm"
            }`}
          >
            {/* Top Row: Number or Checkmark + Edit hint */}
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-lg text-[10.5px] font-extrabold transition-colors sm:h-6 sm:w-6 sm:text-xs ${
                  isDone
                    ? "bg-emerald-500 text-white"
                    : "bg-[#EBF3FF] text-[#0B4CF5] group-hover:bg-[#0B4CF5] group-hover:text-white"
                }`}
              >
                {isDone ? <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : idx + 1}
              </span>

              {isDone ? (
                <Pencil
                  className="h-3 w-3 shrink-0 text-emerald-600/70 transition group-hover:text-emerald-800 sm:h-3.5 sm:w-3.5"
                  aria-hidden="true"
                />
              ) : (
                <Plus
                  className="h-3.5 w-3.5 shrink-0 text-[#0B4CF5]/45 transition group-hover:text-[#0B4CF5] sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
              )}
            </div>

            {/* Middle: Task Text */}
            <p
              className={`my-1.5 break-words text-[11px] font-semibold leading-[1.3] sm:my-2 sm:text-[13px] sm:leading-snug ${
                isDone ? "text-emerald-950" : "text-[#0B1F4B]"
              }`}
            >
              {task.title}
            </p>

            {/* Bottom: Partner Name / Code Pill */}
            <div className="mt-auto w-full pt-1">
              {isDone && entry ? (
                <div className="w-full truncate rounded-lg bg-white/90 px-1.5 py-1 text-center text-[10.5px] font-bold text-emerald-800 ring-1 ring-emerald-200/90 sm:rounded-xl sm:px-2 sm:text-xs">
                  {entry.partnerLabel}
                </div>
              ) : (
                <div className="text-[10px] font-semibold text-[#0B4CF5]/75 group-hover:text-[#0B4CF5] sm:text-[11px]">
                  Dokun & yaz
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
