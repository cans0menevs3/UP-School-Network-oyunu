import type { BingoAppState } from "../types/index.ts";

const STORAGE_KEY = "upschool_bgk27_simple_bingo_v2";

export function createEmptyState(): BingoAppState {
  return {
    player: null,
    entries: {},
    celebratedFiveGoal: false,
  };
}

/**
 * Browser-only localStorage persistence.
 * No backend, no database, no network requests, no analytics.
 */
export function loadBingoState(): BingoAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<BingoAppState>;
    return {
      player: parsed.player && parsed.player.playerCode ? parsed.player : null,
      entries: parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {},
      celebratedFiveGoal: Boolean(parsed.celebratedFiveGoal),
    };
  } catch {
    return createEmptyState();
  }
}

export function saveBingoState(state: BingoAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in restricted private browsing modes
  }
}

export function clearBingoStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
