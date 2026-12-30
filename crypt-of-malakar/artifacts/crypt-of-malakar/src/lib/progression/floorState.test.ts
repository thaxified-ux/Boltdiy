import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bossRoomSealed,
  grandfatherLegacyStairs,
  progressStairsFromKill,
  restorePuzzleEncounters,
  restoreSavedCryptPuzzles,
  syncBossRoomGate,
} from "./floorState";

const deps = {
  gateClosed: 13,
  gateOpen: 14,
  tileSize: 16,
  findWalkableLootPosition: (_level: unknown, x: number, y: number) => ({ x, y }),
  monsterName: (kind?: string) => kind?.toUpperCase() ?? "MONSTER",
};

test("floor restore preserves solved rune gates, trap locks and puzzle progress", () => {
  const level = {
    tiles: Array(8).fill(0),
    gates: [
      { gateIndex: 1, rewardIndex: 4, runeOrder: ["sun", "moon"], chestTrapStarted: false },
      { gateIndex: 2, rewardIndex: 5, runeOrder: ["eye"], chestTrapStarted: true, chestTrapCleared: false },
    ],
  };
  restoreSavedCryptPuzzles(level, 2, [2], { "3": 0 }, deps.gateClosed, deps.gateOpen);
  assert.equal(level.gates[0].open, true);
  assert.equal(level.gates[0].progress, 2);
  assert.equal(level.tiles[1], deps.gateOpen);
  assert.equal(level.gates[1].open, true);
  assert.equal(level.tiles[2], deps.gateClosed);
});

test("legacy stairs are grandfathered open and new stair kills preserve the elite target requirement", () => {
  const level = {
    w: 3,
    stairs: { x: 1, y: 1 },
    tiles: Array(9).fill(0),
  };
  grandfatherLegacyStairs(level);
  assert.equal(level.stairsUnlocked, true);
  assert.equal(level.tiles[4], 2);

  const state = {
    level: {
      w: 3,
      stairs: { x: 1, y: 1 },
      tiles: Array(9).fill(0),
      stairsKillGoal: 3,
      stairsKillCount: 0,
      stairsUnlocked: false,
      stairsTargetKilled: false,
      stairsTargetKind: "skeleton",
      stairsEliteRequired: true,
    },
  };
  progressStairsFromKill(state, false, deps);
  assert.equal(state.level.stairsKillCount, 1);
  assert.equal(state.msg, undefined);
  progressStairsFromKill(state, false, deps);
  assert.equal(state.level.stairsKillCount, 2);
  assert.equal(state.level.stairsUnlocked, false);
  progressStairsFromKill(state, true, deps);
  assert.equal(state.level.stairsTargetKilled, true);
  assert.equal(state.level.stairsUnlocked, true);
  assert.equal(state.level.tiles[4], 2);
  assert.equal(state.msg, "THE WAY DOWN IS OPEN");
});

test("an opened puzzle restores its relic exactly once and keeps its reward chest", () => {
  const state = {
    depth: 2,
    lastId: 10,
    loot: [],
    claimedPuzzleRewards: [],
    level: {
      w: 4,
      tiles: Array(16).fill(0),
      gates: [{
        open: true,
        gateIndex: 5,
        rewardIndex: 10,
        runeOrder: ["eye"],
        chestTrapStarted: false,
      }],
    },
  };
  restorePuzzleEncounters(state, deps);
  assert.equal(state.level.tiles[10], 8);
  assert.equal(state.loot.length, 1);
  assert.equal(state.loot[0].puzzleDepth, 2);
  restorePuzzleEncounters(state, deps);
  assert.equal(state.loot.length, 1);
});

test("boss room sealing continues to use stage, boss and stairs state", () => {
  const state = {
    depth: 4,
    mapCatalogVersion: 6,
    bossAlive: true,
    malakarGateOpen: false,
    level: {
      bossRoom: { gateIndex: 4 },
      stairsUnlocked: true,
      tiles: Array(9).fill(0),
    },
  };
  assert.equal(bossRoomSealed(state), true);
  syncBossRoomGate(state, deps.gateClosed);
  assert.equal(state.level.tiles[4], deps.gateClosed);
});

test("pit-layout arenas never reuse the legacy D4 relic gate", () => {
  const state: any = {
    depth: 4,
    mapCatalogVersion: 7,
    bossStage: "arena",
    bossAlive: true,
    malakarGateOpen: false,
    level: {
      bossRoom: { gateIndex: 4 },
      stairsUnlocked: true,
      tiles: Array(9).fill(deps.gateClosed),
    },
  };
  assert.equal(bossRoomSealed(state), false);
  syncBossRoomGate(state, deps.gateClosed);
  assert.equal(state.level.tiles[4], 0);
});
