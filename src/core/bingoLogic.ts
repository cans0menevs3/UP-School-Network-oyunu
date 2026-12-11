import { BINGO_GOAL_COUNT, BINGO_TASKS } from "../data/constants.ts";
import type { BingoEntry, BingoTask, PlayerSession } from "../types/index.ts";

export function normalizePlayerCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeText(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

/**
 * Returns the optional nickname if provided; otherwise displays only the player code (anonymous mode).
 */
export function getPlayerDisplayLabel(player: PlayerSession): string {
  const nick = player.nickname ? normalizeText(player.nickname) : "";
  return nick || player.playerCode;
}

export function isAnonymousPlayer(player: PlayerSession): boolean {
  return !player.nickname || normalizeText(player.nickname).length === 0;
}

export function getCompletedCount(entries: Record<string, BingoEntry>): number {
  return BINGO_TASKS.filter((task) => Boolean(entries[task.id]?.partnerLabel)).length;
}

export function hasReachedFiveGoal(entries: Record<string, BingoEntry>): boolean {
  return getCompletedCount(entries) >= BINGO_GOAL_COUNT;
}

export function getBingoLines3x3(): number[][] {
  return [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
}

export function findCompletedBingoLines(
  tasks: BingoTask[],
  entries: Record<string, BingoEntry>
): number[][] {
  const filled = tasks.map((t) => Boolean(entries[t.id]?.partnerLabel));
  return getBingoLines3x3().filter((line) => line.every((idx) => filled[idx]));
}

export function saveTaskEntry(
  entries: Record<string, BingoEntry>,
  taskId: string,
  rawPartnerLabel: string
): Record<string, BingoEntry> {
  const partnerLabel = normalizeText(rawPartnerLabel);
  if (!partnerLabel) return entries;

  return {
    ...entries,
    [taskId]: {
      taskId,
      partnerLabel,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function clearTaskEntry(
  entries: Record<string, BingoEntry>,
  taskId: string
): Record<string, BingoEntry> {
  if (!entries[taskId]) return entries;
  const next = { ...entries };
  delete next[taskId];
  return next;
}
