import { useMemo } from "react";

interface SnowfallProps {
  enabled: boolean;
}

interface FlakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  opacity: number;
  driftPx: number;
  desktopOnly: boolean;
}

/**
 * Ultra-lightweight GPU-only CSS snowfall (0 JS animation loops).
 * Renders 16 gentle flakes on mobile and 28 on desktop for smooth battery-friendly performance.
 */
export default function Snowfall({ enabled }: SnowfallProps) {
  const flakes = useMemo<FlakeSpec[]>(() => {
    return Array.from({ length: 28 }, (_, i) => {
      // Deterministic pseudo-random spread so flakes never flicker on re-render
      const seed = (i * 37 + 13) % 100;
      const leftPct = (i * 3.7 + (seed % 7)) % 98 + 1;
      const sizePx = 5 + (i % 4) * 2;
      const durationSec = 10 + (i % 7) * 2.2;
      const delaySec = -((i * 1.9) % durationSec);
      const opacity = 0.45 + (i % 4) * 0.13;
      const driftPx = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 5);
      return {
        id: i,
        leftPct,
        sizePx,
        durationSec,
        delaySec,
        opacity,
        driftPx,
        desktopOnly: i >= 16,
      };
    });
  }, []);

  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className={`snowflake-dot ${f.desktopOnly ? "hidden sm:block" : ""}`}
          style={{
            left: `${f.leftPct}%`,
            width: `${f.sizePx}px`,
            height: `${f.sizePx}px`,
            opacity: f.opacity,
            animationDuration: `${f.durationSec}s`,
            animationDelay: `${f.delaySec}s`,
            ["--drift" as string]: `${f.driftPx}px`,
          }}
        />
      ))}
    </div>
  );
}
