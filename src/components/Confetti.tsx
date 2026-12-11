import { useEffect, useRef } from "react";

interface ConfettiProps {
  trigger: number;
}

/**
 * Lightweight zero-dependency canvas confetti adapted from huseyinceykel/icebreaker-bingo,
 * styled in UP School's blue, sky, emerald, and white celebration palette.
 */
export default function Confetti({ trigger }: ConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!trigger) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const colors = ["#0B4CF5", "#38BDF8", "#10B981", "#FFFFFF", "#F59E0B", "#1E40AF"];
    const particles = Array.from({ length: 150 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.45,
      w: 6 + Math.random() * 7,
      h: 8 + Math.random() * 8,
      vx: -2.4 + Math.random() * 4.8,
      vy: 2.2 + Math.random() * 4.2,
      rot: Math.random() * Math.PI * 2,
      vrot: -0.22 + Math.random() * 0.44,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let rafId = 0;
    const start = performance.now();
    const duration = 3600;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.vy += 0.045;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, 1 - elapsed / duration);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < duration) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [trigger]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      aria-hidden="true"
    />
  );
}
