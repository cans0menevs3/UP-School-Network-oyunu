export interface PlayerSession {
  playerCode: string;
  nickname?: string;
}

export interface BingoTask {
  id: string;
  order: number;
  title: string;
}

export interface BingoEntry {
  taskId: string;
  partnerLabel: string;
  updatedAt: string;
}

export interface BingoAppState {
  player: PlayerSession | null;
  entries: Record<string, BingoEntry>;
  celebratedFiveGoal: boolean;
}
