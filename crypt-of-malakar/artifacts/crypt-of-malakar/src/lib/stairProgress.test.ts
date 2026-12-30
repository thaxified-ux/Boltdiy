import assert from "node:assert/strict";
import { test } from "node:test";
import { recordStairKill, stairEliteHitPoints, stairKillGoalForDepth } from "./stairProgress";

test("stair kill goals scale gently from three to seven monsters", () => {
  assert.deepEqual(
    Array.from({ length: 10 }, (_, index) => stairKillGoalForDepth(index + 1)),
    [3, 3, 4, 4, 5, 5, 6, 6, 7, 7],
  );
  assert.equal(stairKillGoalForDepth(0), 0);
});

test("stair progress reveals the exit exactly at the goal and never overcounts", () => {
  const initial = {
    stairsKillGoal: 3,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: true,
  };
  const first = recordStairKill(initial);
  assert.deepEqual(first, {
    stairsKillGoal: 3, stairsKillCount: 1, stairsUnlocked: false,
    stairsTargetKilled: true, unlockedNow: false, remaining: 2,
  });
  const second = recordStairKill(first);
  assert.equal(second.remaining, 1);
  const third = recordStairKill(second);
  assert.equal(third.unlockedNow, true);
  assert.equal(third.remaining, 0);
  const afterUnlock = recordStairKill(third);
  assert.equal(afterUnlock.stairsKillCount, 3);
  assert.equal(afterUnlock.unlockedNow, false);
});

test("ordinary kills stop at two and the final elite kill completes the three-kill goal", () => {
  const quotaState = {
    stairsKillGoal: 3,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
    stairsEliteRequired: true,
  };
  const first = recordStairKill(quotaState);
  const second = recordStairKill(first);
  assert.equal(second.stairsKillCount, 2);
  assert.equal(second.stairsUnlocked, false);
  assert.equal(second.remaining, 1);

  const extraOrdinaryKill = recordStairKill(second);
  assert.equal(extraOrdinaryKill.stairsKillCount, 2);
  assert.equal(extraOrdinaryKill.stairsUnlocked, false);

  const eliteKill = recordStairKill(second, true);
  assert.equal(eliteKill.stairsKillCount, 3);
  assert.equal(eliteKill.stairsTargetKilled, true);
  assert.equal(eliteKill.stairsUnlocked, true);
  assert.equal(eliteKill.unlockedNow, true);
});

test("the elite cannot count before the ordinary kills, and has only a modest health increase", () => {
  const earlyElite = recordStairKill({
    stairsKillGoal: 3,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
    stairsEliteRequired: true,
  }, true);
  assert.equal(earlyElite.stairsKillCount, 0);
  assert.equal(earlyElite.stairsTargetKilled, false);
  assert.equal(stairEliteHitPoints(40), 50);
  assert.equal(stairEliteHitPoints(1), 2);
});
