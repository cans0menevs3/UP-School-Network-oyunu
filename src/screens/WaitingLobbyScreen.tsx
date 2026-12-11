import { Loader2 } from "lucide-react";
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
    <div className="min-h-screen w-full bg-[#F6F9FF] pb-10">
      <BrandHeader
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        onLeave={onLeave}
      />

      <main className="mx-auto mt-8 w-full max-w-md space-y-5 px-4 animate-slide-up">
        <section className="rounded-3xl border border-blue-100 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex justify-center animate-float-slow">
            <AvatarBadge
              avatarId={state.me.avatarId}
              color={state.me.avatarColor}
              size="xl"
            />
          </div>

          <p className="mt-4 text-xs font-semibold text-slate-400">
            Anonim Oyuncu Adın
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold text-[#0B1F4B]">
            {state.me.nickname}
          </h1>

          <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-[#F4F8FF] px-4 py-3 text-sm font-bold text-[#0B4CF5]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Oyun başlamak üzere...</span>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            Oda {state.roomCode} • {state.connectedCount} kişi bağlı
          </p>
        </section>

        <PrivacyBanner compact />
      </main>
    </div>
  );
}
