import {
  ArrowRight,
  FlaskConical,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { APP_NAME, APP_TAGLINE, EVENT_TITLE } from "../../shared/defaults";

interface LandingScreenProps {
  onSelectJoin: () => void;
  onSelectCreate: () => void;
  onStartDemo: () => void;
  busy: boolean;
  error: string | null;
  kickedMessage: string | null;
  onDismissKicked: () => void;
}

export default function LandingScreen({
  onSelectJoin,
  onSelectCreate,
  onStartDemo,
  busy,
  error,
  kickedMessage,
  onDismissKicked,
}: LandingScreenProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-4 py-8 sm:py-12">
      {/* Subtle decorative glows */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#0B4CF5]/10 blur-3xl" />

      <div className="relative w-full max-w-lg space-y-6 animate-slide-up">
        {/* UP School Identity Header */}
        <div className="space-y-3 text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-1.5 shadow-xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#0B1F4B] to-[#0B4CF5] font-display text-[11px] font-extrabold text-white">
              UP
            </span>
            <span className="text-xs font-bold tracking-wide text-[#0B1F4B]">
              {EVENT_TITLE}
            </span>
          </div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#0B1F4B] sm:text-5xl">
            Let&apos;s <span className="text-[#0B4CF5]">Connect!</span>
          </h1>

          <p className="inline-flex items-center gap-1.5 text-sm font-bold tracking-wide text-[#0B4CF5] sm:text-base">
            <Sparkles className="h-4 w-4" />
            {APP_TAGLINE}
          </p>

          <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
            Ortak ilgi alanlarını keşfet, arkadaşlarının cevaplarına tepki ver ve
            topluluğumuzla sıcacık bir başlangıç yap.
          </p>
        </div>

        {/* Kicked / Error Alerts */}
        {kickedMessage && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            <span>{kickedMessage}</span>
            <button
              type="button"
              onClick={onDismissKicked}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200"
            >
              Tamam
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Primary Action Cards */}
        <div className="space-y-3 rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/5 sm:p-6">
          <button
            type="button"
            disabled={busy}
            onClick={onSelectJoin}
            className="group flex min-h-[68px] w-full items-center justify-between gap-4 rounded-2xl bg-[#0B4CF5] px-5 py-4 text-left text-white shadow-md shadow-blue-600/20 transition hover:bg-[#093CC2] active:scale-[0.99] disabled:opacity-60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                <Users className="h-6 w-6" />
              </span>
              <div>
                <p className="font-display text-lg font-extrabold leading-tight">
                  Odaya Katıl
                </p>
                <p className="mt-0.5 text-xs text-blue-100">
                  Öğrenci olarak 6 haneli oda koduyla hemen katıl
                </p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSelectCreate}
            className="group flex min-h-[68px] w-full items-center justify-between gap-4 rounded-2xl border-2 border-blue-100 bg-[#F8FBFF] px-5 py-4 text-left text-[#0B1F4B] transition hover:border-[#0B4CF5]/40 hover:bg-[#EBF3FF]/70 active:scale-[0.99] disabled:opacity-60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0B4CF5] shadow-2xs ring-1 ring-blue-100">
                <HeartHandshake className="h-6 w-6" />
              </span>
              <div>
                <p className="font-display text-lg font-extrabold leading-tight">
                  Oda Oluştur
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Community Builder olarak yeni bir etkileşim odası aç
                </p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#0B4CF5] transition-transform group-hover:translate-x-1" />
          </button>

          {/* Optional Clearly-Labeled Demo Mode */}
          <div className="pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onStartDemo}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 px-4 py-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100/70 disabled:opacity-60"
            >
              <FlaskConical className="h-4 w-4 text-amber-600" />
              <span>Demo Modunu Dene (Kurgusal Örnek Cevaplarla)</span>
            </button>
          </div>
        </div>

        {/* Privacy & Non-Competitive Reassurance */}
        <div className="flex flex-col items-center gap-1.5 text-center text-xs text-slate-500">
          <p className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0B4CF5]" />
            <span>
              Hesap oluşturma veya kişisel bilgi yok — geçici anonim takma adla katılırsın.
            </span>
          </p>
          <p className="text-[11px] text-slate-400">
            {APP_NAME} bir yarışma değildir; doğru cevap, puan veya sıralama bulunmaz.
          </p>
        </div>
      </div>
    </div>
  );
}
