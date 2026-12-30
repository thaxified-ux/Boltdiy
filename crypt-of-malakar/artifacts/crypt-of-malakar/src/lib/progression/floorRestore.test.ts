import assert from "node:assert/strict";
import { test } from "node:test";
import { restoreRunFloorState } from "./floorRestore";
import { normalizeFirstCryptEncounter } from "./firstCryptEncounter";

function makeOptions() {
  const events: string[] = [];
  return {
    events,
    options: {
      skipDungeonRestore: false,
      hasFloorRecord: false,
      floorRecord: undefined,
      tileSize: 16,
      stairsUp: 11,
      gateClosed: 13,
      resetFloorForDepth: (state: any) => {
        state.level = {
          w: 10, h: 10, spawn: { x: 2, y: 3 }, stairs: { x: 8, y: 8 },
          tiles: new Uint8Array(100), stairsUnlocked: true, stairsTargetKilled: true,
        };
        state.enemies = [{ hp: 0 }];
        events.push("fallback");
      },
      restoreFloorOrFallback: (_state: any, record: unknown, fallback: () => void) => {
        if (record) return true;
        fallback();
        return false;
      },
      isSaveRecord: (value: unknown): value is Record<string, unknown> =>
        typeof value === "object" && value !== null && !Array.isArray(value),
      refreshEquippedAffixTotals: () => events.push("affixes"),
      grandfatherLegacyStairs: () => events.push("grandfather"),
      preserveLegacyStairs: () => events.push("preserve"),
      restorePuzzleEncounters: () => events.push("puzzles"),
      keepPuzzleChambersClear: () => events.push("clear-chambers"),
      ensurePuzzleTrapElites: () => events.push("trap-elites"),
      syncBossRoomGate: () => events.push("gate"),
      monsterName: () => "MONSTER",
      isSolid: () => false,
      ensureTomasSpawn: () => events.push("tomas"),
      getBossForDepth: () => null,
    },
  };
}

test("old first-crypt champions become weak normals without losing kills or reviving dead enemies", () => {
  const state = {
    depth: 1,
    level: { stairsKillCount: 2, stairsKillGoal: 3 },
    enemies: [
      { id: 7, kind: "skeleton", elite: "SAVAGE", hp: 40, maxHp: 80, dmg: 20, spd: 40, atkCd: 0 },
      { id: 8, kind: "slime", elite: null, hp: 0, maxHp: 20 },
    ],
  };
  normalizeFirstCryptEncounter(state);
  assert.equal(state.enemies[0].elite, null);
  assert.ok(state.enemies[0].maxHp < 20);
  assert.ok(state.enemies[0].dmg < 5);
  assert.ok(state.enemies[0].atkCd! >= 2.4);
  assert.equal(state.enemies[1].hp, 0);
  assert.equal(state.level.stairsKillCount, 2);
  assert.equal(state.enemies[0].id, 7);
  const deeper = { ...state, depth: 2, enemies: [{ ...state.enemies[0], elite: "SAVAGE" }] };
  normalizeFirstCryptEncounter(deeper);
  assert.equal(deeper.enemies[0].elite, "SAVAGE");
});

test("retry restore ignores the dead position and places the hero at the floor entrance", () => {
  const fixture = makeOptions();
  fixture.options.hasFloorRecord = false;
  const state: any = {
    depth: 2,
    bossStage: "normal",
    level: { w: 1, h: 1, spawn: { x: 0, y: 0 }, tiles: new Uint8Array(1) },
    hero: { x: 80, y: 80 },
    enemies: [],
  };
  restoreRunFloorState(state, { hp: 0, heroPosition: { x: 80, y: 80 } } as any, fixture.options);
  assert.deepEqual(state.hero, { x: 40, y: 56 });
  assert.equal(state.travelArrivalIndex, -1);
  assert.ok(fixture.events.includes("fallback"));
  assert.ok(fixture.events.includes("puzzles"));
});

test("Continue keeps a valid saved location and safe arrival-tile latch", () => {
  const fixture = makeOptions();
  fixture.options.hasFloorRecord = true;
  fixture.options.floorRecord = { valid: true };
  const state: any = {
    depth: 3,
    bossStage: "normal",
    level: {
      w: 10, h: 10, spawn: { x: 2, y: 3 }, stairs: { x: 8, y: 8 },
      tiles: new Uint8Array(100).fill(0), stairsUnlocked: true, stairsTargetKilled: true,
    },
    hero: { x: 0, y: 0 },
    enemies: [],
  };
  state.level.tiles[3 * 10 + 2] = 2;
  restoreRunFloorState(
    state,
    { hp: 10, heroPosition: { x: 40, y: 56 } } as any,
    fixture.options,
  );
  assert.deepEqual(state.hero, { x: 40, y: 56 });
  assert.equal(state.travelArrivalIndex, 32);
  assert.ok(fixture.events.includes("preserve"));
});

test("arena restoration drops non-bosses, while village restore skips dungeon mutation", () => {
  const fixture = makeOptions();
  const arena: any = {
    depth: 4,
    bossStage: "arena",
    level: {
      w: 10, h: 10, spawn: { x: 2, y: 3 }, stairs: { x: 8, y: 8 },
      tiles: new Uint8Array(100), stairsUnlocked: false,
    },
    hero: { x: 0, y: 0 },
    enemies: [{ boss: true }, { boss: false }],
    bossAlive: true,
  };
  fixture.options.hasFloorRecord = true;
  fixture.options.floorRecord = { valid: true };
  restoreRunFloorState(arena, null, fixture.options);
  assert.equal(arena.enemies.length, 1);
  assert.equal(arena.level.stairsUnlocked, true);

  const villageFixture = makeOptions();
  villageFixture.options.skipDungeonRestore = true;
  const village: any = {
    depth: 1,
    bossStage: "normal",
    level: { w: 4, h: 4, spawn: { x: 1, y: 1 }, stairs: { x: 3, y: 3 }, tiles: new Uint8Array(16) },
    hero: { x: 0, y: 0 },
    enemies: [],
  };
  restoreRunFloorState(village, null, villageFixture.options);
  assert.ok(!villageFixture.events.some((event) => event === "fallback" || event === "puzzles"));
});

test("missing old-save snapshots for floors already passed stay empty and keep the exit unlocked", () => {
  const fixture = makeOptions();
  const state: any = {
    depth: 1,
    deepestDepth: 3,
    mapCatalogVersion: 7,
    bossStage: "normal",
    level: { w: 1, h: 1, spawn: { x: 0, y: 0 }, stairs: { x: 0, y: 0 }, tiles: new Uint8Array(1) },
    hero: { x: 0, y: 0 },
    enemies: [],
  };
  fixture.options.resetFloorForDepth = (current: any) => {
    current.level = {
      w: 10, h: 10, spawn: { x: 2, y: 3 }, stairs: { x: 8, y: 8 },
      tiles: new Uint8Array(100), stairsKillGoal: 4, stairsKillCount: 0,
      stairsUnlocked: false, stairsTargetKilled: false,
      stairsTargetEnemyId: 10,
      stairsTargetKind: "skeleton",
      stairTargetSpawn: { x: 3, y: 3 },
    };
    current.enemies = [{ hp: 10 }];
  };
  fixture.options.grandfatherLegacyStairs = (level: any) => {
    level.stairsKillGoal = 0;
    level.stairsKillCount = 0;
    level.stairsUnlocked = true;
    fixture.events.push("grandfather");
  };

  restoreRunFloorState(state, { hp: 10 } as any, fixture.options);

  assert.deepEqual(state.enemies, []);
  assert.equal(state.level.stairsKillGoal, 4);
  assert.equal(state.level.stairsKillCount, 4);
  assert.equal(state.level.stairsUnlocked, true);
  assert.equal(state.level.stairsTargetKilled, true);
  assert.equal("stairsTargetEnemyId" in state.level, false);
  assert.equal("stairsTargetKind" in state.level, false);
  assert.equal("stairTargetSpawn" in state.level, false);
  assert.equal(fixture.events.includes("grandfather"), false);
});
