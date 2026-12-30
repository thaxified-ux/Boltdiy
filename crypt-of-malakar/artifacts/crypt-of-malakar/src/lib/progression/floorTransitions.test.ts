import assert from "node:assert/strict";
import { test } from "node:test";
import {
  enterBossArenaState,
  resetFloorForDepthState,
  travelToFloorState,
  type FloorTransitionDependencies,
} from "./floorTransitions";

function createDependencies() {
  const calls: string[] = [];
  const dependencies: FloorTransitionDependencies = {
    tileSize: 16,
    gateClosed: 13,
    gateOpen: 14,
    getBossForDepth: (depth) => depth === 4 ? "malakar" : null,
    createBossAntechamber: (depth, bossKind) => ({
      w: 8, h: 8, spawn: { x: 2, y: 2 }, stairs: { x: 6, y: 6 },
      tiles: new Uint8Array(64), gates: [], bossDoor: { x: 5, y: 5, bossKind, open: false },
    }),
    genLevel: () => ({
      w: 8, h: 8, spawn: { x: 1, y: 1 }, stairs: { x: 6, y: 6 },
      tiles: new Uint8Array(64), gates: [],
    }),
    shouldGenerateDungeonMerchant: () => true,
    restoreSavedCryptPuzzles: () => calls.push("restore-puzzles"),
    populate: (state) => { state.enemies = []; calls.push("populate"); },
    ensureTomasSpawn: () => calls.push("tomas"),
    storeFloorSnapshot: (_state, stage) => calls.push(`snapshot:${stage}`),
    stageForFloorDepth: (depth) => depth === 4 ? "antechamber" : "normal",
    restoreFloorOrFallback: (_state, record, fallback) => {
      if (record) return true;
      fallback();
      return false;
    },
    resetFloorForDepth: (state, depth) =>
      resetFloorForDepthState(state, depth, dependencies),
    preserveLegacyStairs: () => calls.push("preserve-stairs"),
    restorePuzzleEncounters: () => calls.push("restore-encounters"),
    keepPuzzleChambersClear: () => calls.push("clear-puzzle-chambers"),
    ensurePuzzleTrapElites: () => calls.push("trap-elites"),
    syncBossRoomGate: () => calls.push("sync-gate"),
    getAreaNameForDepth: () => "CRYPT",
    recordVillageQuestEvent: () => calls.push("wilds-quest"),
    monsterName: (kind) => kind ?? "MONSTER",
    stairKillGoalForDepth: () => 2,
    audioSfx: (event) => calls.push(`sound:${event}`),
    writeSave: () => calls.push("save"),
  };
  return { dependencies, calls };
}

test("floor reset generates the correct level and restores puzzle and village state", () => {
  const { dependencies, calls } = createDependencies();
  const state: any = {
    depth: 3,
    bossStage: "antechamber",
    mapCatalogVersion: 6,
    villageHubVersion: 1,
    seed: 44,
    solvedPuzzles: [],
    puzzleProgress: {},
  };
  resetFloorForDepthState(state, 4, dependencies);
  assert.equal(state.depth, 4);
  assert.equal(state.level.bossDoor.bossKind, "malakar");
  assert.deepEqual(calls, ["restore-puzzles", "populate", "tomas"]);
});

test("travel snapshots the previous floor, selects the boss antechamber, and saves the arrival", () => {
  const { dependencies, calls } = createDependencies();
  const state: any = {
    depth: 3,
    bossStage: "normal",
    mapCatalogVersion: 6,
    villageOpen: false,
    walkableVillage: false,
    floors: {},
    deepestDepth: 3,
    hero: { bless: "x", floorBlessingDepth: 3, floorBlessingType: "swift", dashT: 1, spinT: 1, novaT: 1 },
  };
  travelToFloorState(state, 4, dependencies);
  assert.equal(state.bossStage, "antechamber");
  assert.equal(state.depth, 4);
  assert.deepEqual(state.hero, {
    bless: null, floorBlessingDepth: null, floorBlessingType: null,
    dashT: 0, spinT: 0, novaT: 0, x: 40, y: 40,
    warriorChargeT: 0, warriorSpinFrame: -1,
    warriorChargeHit: false, warriorNovaHit: false,
  });
  assert.equal(state.msg, "CRYPT D4 — DOWNSTAIRS");
  assert.ok(calls.includes("snapshot:normal"));
  assert.ok(calls.includes("sound:portalEnter"));
  assert.ok(calls.includes("save"));
});

test("boss arena entry persists the closed antechamber and restores only its boss", () => {
  const { dependencies, calls } = createDependencies();
  const state: any = {
    depth: 4,
    bossStage: "antechamber",
    mapCatalogVersion: 6,
    floors: { "4:arena": {} },
    level: {
      w: 8,
      spawn: { x: 2, y: 2 },
      tiles: new Uint8Array(64),
      bossDoor: { x: 5, y: 5, bossKind: "malakar", open: false },
      stairs: { x: 6, y: 6 },
    },
    enemies: [{ boss: true }, { boss: false }],
    hero: { x: 0, y: 0 },
  };
  assert.equal(enterBossArenaState(state, dependencies), true);
  assert.equal(state.bossStage, "arena");
  assert.equal(state.level.bossDoor.open, true);
  assert.equal(state.level.tiles[45], 0);
  assert.equal(state.enemies.length, 1);
  assert.equal(state.level.stairsKillGoal, 0);
  assert.ok(calls.includes("snapshot:antechamber"));
  assert.ok(calls.includes("save"));
});

test("an absent snapshot for a previously passed floor cannot respawn its enemies or reset its kill goal", () => {
  const { dependencies } = createDependencies();
  dependencies.populate = (state) => {
    state.enemies = [{ hp: 10, boss: false }];
  };
  dependencies.restoreFloorOrFallback = (_state, _record, fallback) => {
    fallback();
    return false;
  };
  dependencies.genLevel = () => ({
    w: 8,
    h: 8,
    spawn: { x: 1, y: 1 },
    stairs: { x: 6, y: 6 },
    tiles: new Uint8Array(64),
    gates: [],
    stairsKillGoal: 3,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
  });
  const state: any = {
    depth: 2,
    deepestDepth: 2,
    bossStage: "normal",
    mapCatalogVersion: 7,
    villageOpen: false,
    walkableVillage: false,
    floors: {},
    hero: {},
    enemies: [],
    ashfenQuests: {},
  };

  travelToFloorState(state, 1, dependencies);

  assert.deepEqual(state.enemies, []);
  assert.equal(state.level.stairsKillGoal, 3);
  assert.equal(state.level.stairsKillCount, 3);
  assert.equal(state.level.stairsUnlocked, true);
  assert.equal(state.level.stairsTargetKilled, true);
  assert.equal(state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x], 2);
});

test("a missing snapshot for a defeated boss arena restores its open exit without reviving the boss", () => {
  const { dependencies } = createDependencies();
  dependencies.populate = (state) => {
    state.enemies = [{ hp: 50, boss: true }];
    state.bossAlive = true;
  };
  dependencies.restoreFloorOrFallback = (_state, _record, fallback) => {
    fallback();
    return false;
  };
  dependencies.genLevel = () => ({
    w: 8,
    h: 8,
    spawn: { x: 1, y: 1 },
    stairs: { x: 6, y: 6 },
    tiles: new Uint8Array(64),
    gates: [],
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsUnlocked: true,
    stairsTargetKilled: true,
  });
  const state: any = {
    depth: 4,
    bossStage: "antechamber",
    mapCatalogVersion: 7,
    deepestDepth: 4,
    floors: {},
    ashfenQuests: { malakarDefeated: true },
    level: {
      w: 8,
      h: 8,
      tiles: new Uint8Array(64),
      stairs: { x: 6, y: 6 },
      bossDoor: { x: 5, y: 5, bossKind: "malakar", open: false },
    },
    enemies: [],
    hero: {},
  };

  assert.equal(enterBossArenaState(state, dependencies), true);
  assert.deepEqual(state.enemies, []);
  assert.equal(state.bossAlive, false);
  assert.equal(state.level.tiles[6 * 8 + 6], 4);
});
