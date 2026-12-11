import { Loader2, Sparkles, Users } from "lucide-react";
import type { ParticipantRoomSnapshot } from "../../shared/types";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import PrivacyBanner from "../components/PrivacyBanner";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface WaitingLobbyScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  onLeave: () => void;
}

export default function WaitingLobbyScreen({
  state,
  connectionStatus,
  onLeave,
}: WaitingLobbyScreenProps) {
  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white pb-10">
      <BrandHeader
        roomCode={state.roomCode}
        connectedCount={state.connectedCount}
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        onLeave={onLeave}
      />

      <main className="mx-auto mt-6 w-full max-w-lg space-y-5 px-4 animate-slide-up">
        {/* Identity Welcome Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F4B] via-[#0F3388] to-[#0B4CF5] p-6 text-center text-white shadow-xl shadow-blue-900/15">
          <div className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-sky-300/20 blur-2xl" />
          <div className="relative flex flex-col items-center space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-sky-100 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Hoş geldin! Geçici kimliğin hazır
            </span>

            <div className="animate-float-slow">
              <AvatarBadge
                avatarId={state.me.avatarId}
                color={state.me.avatarColor}
                size="xl"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-blue-200">Takma Adın</p>
              <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                {state.me.nickname}
              </h1>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold">
                <Users className="h-3.5 w-3.5 text-sky-200" />
                Odada {state.connectedCount} kişi bağlı
              </span>
              {state.totalQuestions > 0 && (
                <span className="inline-flex items-center rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold">
                  {state.totalQuestions} soru hazır
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Waiting Status */}
        <section className="rounded-3xl border border-blue-100 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF3FF] text-[#0B4CF5] animate-pulse-ring">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <h2 className="font-display text-lg font-extrabold text-[#0B1F4B]">
            Oturum başlamak üzere
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Community Builder&apos;ın ilk soruyu başlattığında ekranın otomatik
            olarak güncellenecek. Zoom&apos;a geçip geri dönsen bile bağlantın korunur!
          </p>
        </section>

        <PrivacyBanner />
      </main>
    </div>
  );
}
