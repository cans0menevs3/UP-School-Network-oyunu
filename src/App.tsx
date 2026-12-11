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

function getUrlParams(): { roomCode: string; hostSecret: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      roomCode: (params.get("room") || "").replace(/\D/g, "").slice(0, 6),
      hostSecret: (params.get("host") || "").trim(),
    };
  } catch {
    return { roomCode: "", hostSecret: "" };
  }
}

export default function App() {
  const socket = useConnectSocket();
  const initialParams = getUrlParams();

  const [view, setView] = useState<"landing" | "join">(
    initialParams.roomCode ? "join" : "landing"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browsingHistory, setBrowsingHistory] = useState(false);

  useEffect(() => {
    if (socket.participantState?.phase !== "answering") {
      setBrowsingHistory(false);
    }
  }, [socket.participantState?.phase]);

  const handleCreateRoom = async () => {
    setBusy(true);
    setError(null);
    const res = await socket.createRoom({
      hostSecret: initialParams.hostSecret || undefined,
    });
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
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F6F9FF] px-4">
        <Loader2 className="h-7 w-7 animate-spin text-[#0B4CF5]" />
      </div>
    );
  }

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
        onEndRoom={socket.endRoom}
        onLeave={handleLeave}
      />
    );
  }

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

  if (view === "join") {
    return (
      <JoinRoomScreen
        initialRoomCode={initialParams.roomCode}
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
      onCreateRoom={() => void handleCreateRoom()}
      busy={busy}
      error={error}
      kickedMessage={socket.kickedMessage}
      onDismissKicked={socket.clearKickedMessage}
    />
  );
}
