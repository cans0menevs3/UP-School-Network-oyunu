import assert from "node:assert/strict";
import { BINGO_TASKS } from "../src/data/constants.ts";
import {
  clearTaskEntry,
  findCompletedBingoLines,
  getCompletedCount,
  getPlayerDisplayLabel,
  hasReachedFiveGoal,
  isAnonymousPlayer,
  normalizePlayerCode,
  saveTaskEntry,
} from "../src/core/bingoLogic.ts";

// 1. 9 Bingo tasks preserved
assert.equal(BINGO_TASKS.length, 9);

// 2. Player code normalization & anonymous vs nickname display
assert.equal(normalizePlayerCode(" bgk 104 "), "BGK104");

const anonPlayer = { playerCode: "BGK-104" };
assert.equal(isAnonymousPlayer(anonPlayer), true);
assert.equal(getPlayerDisplayLabel(anonPlayer), "BGK-104");

const namedPlayer = { playerCode: "BGK-104", nickname: "  Zeynep  " };
assert.equal(isAnonymousPlayer(namedPlayer), false);
assert.equal(getPlayerDisplayLabel(namedPlayer), "Zeynep");

// 3. Save, edit, and clear tasks
let entries = saveTaskEntry({}, "task-1", "  Selin  ");
assert.equal(getCompletedCount(entries), 1);
assert.equal(entries["task-1"].partnerLabel, "Selin");

// Editing existing completed task
entries = saveTaskEntry(entries, "task-1", "BGK-205");
assert.equal(getCompletedCount(entries), 1);
assert.equal(entries["task-1"].partnerLabel, "BGK-205");

// Clearing a task
entries = clearTaskEntry(entries, "task-1");
assert.equal(getCompletedCount(entries), 0);

// 4. 5-task goal detection & 3x3 bingo lines
entries = saveTaskEntry(entries, "task-1", "Selin");
entries = saveTaskEntry(entries, "task-2", "Merve");
entries = saveTaskEntry(entries, "task-3", "Elif");
entries = saveTaskEntry(entries, "task-4", "BGK-301");
assert.equal(hasReachedFiveGoal(entries), false);
assert.equal(findCompletedBingoLines(BINGO_TASKS, entries).length, 1); // Top row [0,1,2]

entries = saveTaskEntry(entries, "task-5", "Damla");
assert.equal(getCompletedCount(entries), 5);
assert.equal(hasReachedFiveGoal(entries), true);

console.log("✅ Sade UP School Networking Bingo mantık testleri başarıyla geçti!");
