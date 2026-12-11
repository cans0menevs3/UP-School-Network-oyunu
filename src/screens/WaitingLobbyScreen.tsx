import { Loader2, Users } from "lucide-react";
import type { ParticipantRoomSnapshot } from "../../shared/types";
import AvatarBadge from "../components/AvatarBadge";
import BrandHeader from "../components/BrandHeader";
import type { ConnectionStatus } from "../hooks/useConnectSocket";

interface WaitingLobbyScreenProps {
  state: ParticipantRoomSnapshot;
  connectionStatus: ConnectionStatus;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  onLeave: () => void;
}

export default function WaitingLobbyScreen({
  state,
  connectionStatus,
  snowEnabled,
  onToggleSnow,
  onLeave,
}: WaitingLobbyScreenProps) {
  const otherPeers = state.lobbyPeers.filter(
    (p) => p.sessionId !== state.me.sessionId
  );
  const extraCount = Math.max(
    0,
    state.connectedCount - (otherPeers.length + 1)
  );

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-b from-[#E8F3FF] via-[#F5FAFF] to-white pb-10">
      <BrandHeader
        isDemo={state.isDemo}
        connectionStatus={connectionStatus}
        snowEnabled={snowEnabled}
        onToggleSnow={onToggleSnow}
        onLeave={onLeave}
      />

      <main className="relative z-20 mx-auto mt-7 w-full max-w-md space-y-4 px-4 animate-slide-up">
        <section className="rounded-3xl border border-sky-100 bg-white/95 p-7 text-center shadow-sm">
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

          <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-[#EEF6FF] px-4 py-3 text-sm font-bold text-[#0B4CF5]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Oyun başlamak üzere...</span>
          </div>

          <p className="mt-3 text-xs font-medium text-slate-400">
            Oda {state.roomCode}
          </p>
        </section>

        {/* Connected Players Avatars */}
        <section className="rounded-3xl border border-sky-100 bg-white/90 p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between text-xs font-bold text-slate-500">
            <span className="inline-flex items-center gap-1.5 text-[#0B1F4B]">
              <Users className="h-4 w-4 text-[#0B4CF5]" />
              Odadaki Oyuncular
            </span>
            <span className="rounded-full bg-[#EEF6FF] px-2.5 py-0.5 font-extrabold text-[#0B4CF5]">
              {state.connectedCount}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Self pill first */}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0B4CF5]/30 bg-[#EEF6FF] px-2.5 py-1 text-xs font-bold text-[#0B4CF5] animate-pop-in">
              <AvatarBadge
                avatarId={state.me.avatarId}
                color={state.me.avatarColor}
                size="sm"
              />
              <span>{state.me.nickname}</span>
            </span>

            {otherPeers.map((peer) => (
              <span
                key={peer.sessionId}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1F4B] animate-pop-in"
              >
                <AvatarBadge
                  avatarId={peer.avatarId}
                  color={peer.avatarColor}
                  size="sm"
                />
                <span>{peer.nickname}</span>
              </span>
            ))}

            {extraCount > 0 && (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
                +{extraCount} kişi daha
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
