import { useEffect, useState } from "react";
import { Clock, PauseCircle } from "lucide-react";
import type { RoomTimerState } from "../../shared/types";

interface CountdownTimerProps {
  timer: RoomTimerState;
  clockOffsetMs: number;
  compact?: boolean;
  phaseLabel?: string;
}

export default function CountdownTimer({
  timer,
  clockOffsetMs,
  compact = false,
  phaseLabel,
}: CountdownTimerProps) {
  const [remainingMs, setRemainingMs] = useState(timer.remainingMs);

  useEffect(() => {
    if (timer.paused || !timer.endsAt) {
      setRemainingMs(Math.max(0, timer.remainingMs));
      return;
    }

    const compute = () => {
      const estimatedServerNow = Date.now() + clockOffsetMs;
      setRemainingMs(Math.max(0, (timer.endsAt ?? 0) - estimatedServerNow));
    };

    compute();
    const id = window.setInterval(compute, 200);
    return () => window.clearInterval(id);
  }, [timer.endsAt, timer.paused, timer.remainingMs, clockOffsetMs]);

  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const formatted = `${mins}:${String(secs).padStart(2, "0")}`;

  const progress =
    timer.totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / timer.totalMs)) : 0;

  const isUrgent = !timer.paused && totalSec > 0 && totalSec <= 10;
  const isWarning = !timer.paused && totalSec > 10 && totalSec <= 20;

  const badgeTone = timer.paused
    ? "border-amber-200 bg-amber-50 text-amber-800"
    : isUrgent
    ? "border-rose-200 bg-rose-50 text-rose-700 animate-pulse"
    : isWarning
    ? "border-amber-200 bg-amber-50 text-amber-800"
    : "border-blue-200 bg-[#EBF3FF] text-[#0B4CF5]";

  const barColor = timer.paused
    ? "bg-amber-400"
    : isUrgent
    ? "bg-rose-500"
    : isWarning
    ? "bg-amber-500"
    : "bg-gradient-to-r from-[#0B4CF5] to-sky-400";

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-extrabold tabular-nums transition-colors ${badgeTone}`}
        aria-live="off"
      >
        {timer.paused ? (
          <PauseCircle className="h-4 w-4 shrink-0" />
        ) : (
          <Clock className="h-4 w-4 shrink-0" />
        )}
        <span>{formatted}</span>
        {timer.paused && (
          <span className="ml-0.5 text-[11px] font-bold">Duraklatıldı</span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
          {phaseLabel || "Kalan Süre"}
        </span>
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-extrabold tabular-nums transition-colors ${badgeTone}`}
        >
          {timer.paused ? (
            <PauseCircle className="h-4 w-4 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 shrink-0" />
          )}
          <span>{formatted}</span>
          {timer.paused && (
            <span className="text-[11px] font-bold">• Duraklatıldı</span>
          )}
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
    </div>
  );
}
