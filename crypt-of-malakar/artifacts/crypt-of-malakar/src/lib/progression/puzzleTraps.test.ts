import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ensurePuzzleTrapElites,
  startPuzzleChestTrap,
  type PuzzleTrapDependencies,
} from "./puzzleTraps";

function makeDependencies() {
  const saved: string[] = [];
  const dependencies: PuzzleTrapDependencies = {
    tileSize: 16,
    staticWorldSeed: 7,
    gateClosed: 13,
    gateOpen: 14,
    randomSeed: () => () => 0.25,
    rollEnemyKind: () => "skeleton",
    rollChampionAffix: () => "savage",
    getEnemyStats: () => ({ hp: 20, dmg: 3 }),
    getEnemyCombatDepth: (depth) => depth,
    getEnemyMoveSpeed: () => 24,
    isInGuardianChamber: (_level, indices, x, y) =>
      indices.includes(Math.floor(y / 16) * 8 + Math.floor(x / 16)),
    isSolid: () => false,
    spawnParticles: () => {},
    writeSave: () => saved.push("save"),
    stairKillGoalForDepth: () => 3,
  };
  return { dependencies, saved };
}

function makeState() {
  const tiles = new Uint8Array(64);
  tiles[5] = 9;
  return {
    depth: 2,
    seed: 7,
    mapCatalogVersion: 6,
    lastId: 1,
    hero: { x: 8, y: 8 },
    enemies: [] as any[],
    level: {
      w: 8,
      h: 8,
      tiles,
      gates: [],
      stairs: { x: 7, y: 7 },
      stairsKillGoal: 3,
      stairsKillCount: 0,
      stairsUnlocked: false,
      stairsTargetKilled: true,
    },
    particles: [],
    floats: [],
  };
}

test("opening the puzzle chest starts the two-elite trap and closes its gate", () => {
  const state = makeState();
  const gate = {
    open: true,
    gateIndex: 4,
    rewardIndex: 5,
    chestTrapStarted: false,
    chestTrapCleared: false,
    guardianChamber: { tileIndices: [0, 1, 2, 3, 4, 5, 6, 7] },
  };
  state.level.gates.push(gate);
  const { dependencies, saved } = makeDependencies();
  assert.equal(startPuzzleChestTrap(state, gate, dependencies), true);
  assert.equal(state.enemies.length, 2);
  assert.equal(state.enemies.every((enemy) => enemy.puzzleElite), true);
  assert.equal(gate.chestTrapStarted, true);
  assert.equal(state.level.tiles[4], dependencies.gateClosed);
  assert.deepEqual(saved, ["save"]);
});

test("restoring a trap respawns missing elites but does not duplicate living ones", () => {
  const state = makeState();
  const gate = {
    open: true,
    gateIndex: 4,
    rewardIndex: 5,
    chestTrapStarted: true,
    chestTrapCleared: false,
    chestTrapElitesDefeated: 0,
    guardianChamber: { tileIndices: [0, 1, 2, 3, 4, 5, 6, 7] },
  };
  state.level.gates.push(gate);
  const { dependencies } = makeDependencies();
  ensurePuzzleTrapElites(state, dependencies);
  assert.equal(state.enemies.length, 2);
  ensurePuzzleTrapElites(state, dependencies);
  assert.equal(state.enemies.length, 2);
});
