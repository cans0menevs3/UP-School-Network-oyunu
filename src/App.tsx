import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useConnectSocket } from "./hooks/useConnectSocket";
import LandingScreen from "./screens/LandingScreen";
import JoinRoomScreen from "./screens/JoinRoomScreen";
import WaitingLobbyScreen from "./screens/WaitingLobbyScreen";
import LiveQuestionScreen from "./screens/LiveQuestionScreen";
import DiscoverShareScreen from "./screens/DiscoverShareScreen";
import CelebrationScreen from "./screens/CelebrationScreen";
import ModeratorPanel from "./screens/ModeratorPanel";

function getInitialRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get("room") || "").replace(/\D/g, "").slice(0, 6);
    return code;
  } catch {
    return "";
  }
}

export default function App() {
  const socket = useConnectSocket();
  const initialRoomParam = getInitialRoomCodeFromUrl();

  const [view, setView] = useState<"landing" | "join">(
    initialRoomParam ? "join" : "landing"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browsingHistory, setBrowsingHistory] = useState(false);

  // Reset history browsing whenever phase moves out of answering
  useEffect(() => {
    if (socket.participantState?.phase !== "answering") {
      setBrowsingHistory(false);
    }
  }, [socket.participantState?.phase]);

  const handleCreateRoom = async (isDemo = false) => {
    setBusy(true);
    setError(null);
    const res = await socket.createRoom({ isDemo });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Oda oluşturulamadı. Lütfen tekrar dene.");
    }
  };

  const handleJoinRoom = async (roomCode: string) => {
    setBusy(true);
    setError(null);
    const res = await socket.joinRoom(roomCode);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Odaya katılınamadı.");
    } else if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  };

  const handleLeave = () => {
    setError(null);
    setBrowsingHistory(false);
    setView("landing");
    socket.leaveSession();
  };

  if (socket.isRestoring) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-b from-[#EBF3FF] via-[#F4F8FF] to-white px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B4CF5] text-white shadow-md">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <p className="font-display text-sm font-bold text-[#0B1F4B]">
            Bağlantı kontrol ediliyor...
          </p>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Moderator Experience
  // -------------------------------------------------------------------------
  if (socket.role === "moderator" && socket.moderatorState) {
    if (socket.moderatorState.phase === "ended") {
      return (
        <CelebrationScreen
          isDemo={socket.moderatorState.isDemo}
          onReturnHome={handleLeave}
        />
      );
    }

    return (
      <ModeratorPanel
        state={socket.moderatorState}
        connectionStatus={socket.connectionStatus}
        clockOffsetMs={socket.clockOffsetMs}
        onUpdateConfig={socket.updateConfig}
        onStartGame={socket.startGame}
        onSetPhase={socket.setPhase}
        onNextQuestion={socket.nextQuestion}
        onControlTimer={socket.controlTimer}
        onHighlightAnswer={socket.highlightAnswer}
        onRemoveAnswer={socket.removeAnswer}
        onRemoveComment={socket.removeComment}
        onDismissReport={socket.dismissReport}
        onRestrictParticipant={socket.restrictParticipant}
        onSeedDemo={socket.seedDemo}
        onEndRoom={socket.endRoom}
        onLeave={handleLeave}
      />
    );
  }

  // -------------------------------------------------------------------------
  // Participant Experience
  // -------------------------------------------------------------------------
  if (socket.role === "participant" && socket.participantState) {
    const pState = socket.participantState;

    if (pState.phase === "ended") {
      return (
        <CelebrationScreen
          isDemo={pState.isDemo}
          onReturnHome={handleLeave}
        />
      );
    }

    if (pState.phase === "lobby") {
      return (
        <WaitingLobbyScreen
          state={pState}
          connectionStatus={socket.connectionStatus}
          onLeave={handleLeave}
        />
      );
    }

    if (pState.phase === "answering") {
      if (browsingHistory && pState.revealedQuestions.length > 0) {
        return (
          <DiscoverShareScreen
            state={pState}
            connectionStatus={socket.connectionStatus}
            clockOffsetMs={socket.clockOffsetMs}
            browsingHistoryDuringAnswering
            onReturnToCurrentQuestion={() => setBrowsingHistory(false)}
            onToggleReaction={socket.toggleReaction}
            onAddComment={socket.addComment}
            onReport={socket.reportContent}
            onLeave={handleLeave}
          />
        );
      }

      return (
        <LiveQuestionScreen
          state={pState}
          connectionStatus={socket.connectionStatus}
          clockOffsetMs={socket.clockOffsetMs}
          onSubmitAnswer={socket.submitAnswer}
          onLeave={handleLeave}
          onOpenPreviousQuestions={
            pState.revealedQuestions.length > 0
              ? () => setBrowsingHistory(true)
              : undefined
          }
        />
      );
    }

    // Phase 2 (discover) or Phase 3 (share)
    return (
      <DiscoverShareScreen
        state={pState}
        connectionStatus={socket.connectionStatus}
        clockOffsetMs={socket.clockOffsetMs}
        onToggleReaction={socket.toggleReaction}
        onAddComment={socket.addComment}
        onReport={socket.reportContent}
        onLeave={handleLeave}
      />
    );
  }

  // -------------------------------------------------------------------------
  // Pre-Room Screens (Landing / Join)
  // -------------------------------------------------------------------------
  if (view === "join") {
    return (
      <JoinRoomScreen
        initialRoomCode={initialRoomParam}
        onBack={() => {
          setError(null);
          setView("landing");
        }}
        onJoin={handleJoinRoom}
        busy={busy}
        error={error}
      />
    );
  }

  return (
    <LandingScreen
      onSelectJoin={() => {
        setError(null);
        setView("join");
      }}
      onSelectCreate={() => void handleCreateRoom(false)}
      onStartDemo={() => void handleCreateRoom(true)}
      busy={busy}
      error={error}
      kickedMessage={socket.kickedMessage}
      onDismissKicked={socket.clearKickedMessage}
    />
  );
}
