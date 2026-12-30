import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captureFloor,
  CURRENT_MAP_CATALOG_VERSION,
  isValidFloorSnapshot,
  restoreFloor,
  restoreFloorOrFallback,
  STATIC_WORLD_SEED,
  STAIRS_UP,
  type FloorSnapshot,
} from "./floorHistory";

function validSnapshot(): FloorSnapshot<any, any, any> {
  const w = 28;
  const h = 22;
  const size = w * h;
  const tiles = new Uint8Array(size).fill(1);
  tiles[0] = STAIRS_UP;
  tiles[2] = 2;
  tiles[4] = 6;
  tiles[5] = 9;
  tiles[29] = 0;
  const state = {
    level: {
      w,
      h,
      tiles,
      scenery: new Uint8Array(size),
      gates: [{
        gateIndex: 40,
        switchIndex: 41,
        runeIndices: [42, 43, 44],
        runeOrder: ["sun", "eye", "moon"] as const,
        runeClueIndices: [49, 50, 51],
        runeClueTexts: [
          "FIRST: SEEK THE SUN MARK.",
          "THEN: SEEK THE EYE MARK.",
          "LAST: SEEK THE MOON MARK.",
        ],
        runeClueRead: [true, false, false],
        progress: 3,
        rewardIndex: 45,
        guardianChamber: { spawnIndex: 46, tileIndices: [46, 47, 48] },
        orientation: "horizontal" as const,
        floorTile: 0 as const,
        open: true,
        chestTrapStarted: true,
        chestTrapElitesDefeated: 1,
        chestTrapCleared: false,
      }],
      spawn: { x: 0, y: 0 },
      stairs: { x: 2, y: 0 },
      stairsKillGoal: 3,
      stairsKillCount: 1,
      stairsUnlocked: false,
      stairTargetSpawn: { x: 1, y: 1 },
      stairsTargetEnemyId: 50,
      stairsTargetKind: "boneArcher" as const,
      stairsTargetKilled: false,
    },
    enemies: [
      {
        id: 1,
        kind: "skeleton",
        x: 100,
        y: 80,
        hp: 5,
        maxHp: 12,
        dmg: 4,
        spd: 22,
        atkCd: 0,
        hurtT: 0,
        dir: "down" as const,
        xp: 6,
        gold: 3,
      },
      {
        id: 2,
        kind: "bat",
        x: 120,
        y: 80,
        hp: 0,
        maxHp: 6,
        dmg: 3,
        spd: 34,
        atkCd: 0,
        hurtT: 0,
        dir: "left" as const,
        xp: 4,
        gold: 2,
      },
    ],
    loot: [{
      id: 3,
      x: 80,
      y: 64,
      kind: "item" as const,
      amount: 0,
      bob: 0,
      item: {
        uid: 100,
        slot: "weapon" as const,
        name: "Forgotten sword",
        rarity: "common" as const,
        atk: 2,
        def: 0,
        hp: 0,
      },
    }],
    explored: new Uint8Array(size),
    bossAlive: false,
    merchantStocks: {
      "4": [{
        uid: 101,
        slot: "helmet" as const,
        name: "Leather cap",
        rarity: "common" as const,
        atk: 0,
        def: 1,
        hp: 0,
      }],
    },
  };
  return captureFloor(state);
}

function cloneSnapshot(): any {
  return JSON.parse(JSON.stringify(validSnapshot()));
}

function targetState() {
  const snapshot = validSnapshot();
  return {
    level: {
      ...snapshot.level,
      tiles: Uint8Array.from(snapshot.level.tiles),
      scenery: Uint8Array.from(snapshot.level.scenery),
    },
    enemies: [],
    loot: [],
    explored: new Uint8Array(snapshot.explored.length),
    bossAlive: false,
    merchantStocks: {},
  };
}

test("valid floor snapshots round-trip exactly and do not respawn defeated enemies", () => {
  const snapshot = validSnapshot();
  const original = JSON.parse(JSON.stringify(snapshot)) as any;
  const state = targetState();
  assert.equal(isValidFloorSnapshot(original), true);
  snapshot.loot[0].item!.name = "Changed";
  snapshot.level.tiles[4] = 5;
  snapshot.level.stairTargetSpawn!.x = 0;
  snapshot.level.gates[0].chestTrapElitesDefeated = 2;
  snapshot.enemies[0].hp = 1;

  assert.equal(restoreFloor(state, original), true);
  assert.equal(state.loot[0].item!.name, "Forgotten sword");
  assert.equal(state.level.tiles[4], 6, "used shrines stay used");
  assert.equal(state.level.tiles[5], 9, "opened chests stay open");
  assert.deepEqual(state.level.stairTargetSpawn, { x: 1, y: 1 });
  assert.equal(state.level.stairsTargetEnemyId, 50);
  assert.equal(state.level.stairsTargetKind, "boneArcher");
  assert.equal(state.level.stairsTargetKilled, false);
  assert.equal(state.level.gates[0].chestTrapElitesDefeated, 1);
  assert.equal(state.level.gates[0].chestTrapCleared, false);
  assert.deepEqual(state.level.gates[0].runeClueRead, [true, false, false],
    "read Wilds fragments persist when restoring a floor");
  assert.equal(state.enemies.length, 1);
  assert.equal(state.enemies[0].id, 1);
  state.loot.splice(0, 1);
  assert.equal(original.loot.length, 1, "restored floors must not mutate saved snapshots");
  assert.equal(STATIC_WORLD_SEED, 0x4d414c41);
});

test("a record missing its stairs is rejected without mutating the current floor", () => {
  const broken = cloneSnapshot();
  delete broken.level.stairs;
  const state = targetState();
  const originalLevel = state.level;
  assert.equal(restoreFloor(state, broken), false);
  assert.equal(state.level, originalLevel);
});

test("invalid snapshots use the fallback while leaving player data untouched", () => {
  const broken = cloneSnapshot();
  delete broken.level.stairs;
  const state = targetState() as any;
  state.hero = {
    classId: "ranger",
    level: 9,
    gold: 321,
    bag: [{ uid: 55, name: "Saved item" }],
  };
  const savedHero = JSON.parse(JSON.stringify(state.hero));
  let fallbackCalls = 0;
  const restored = restoreFloorOrFallback(state, broken, () => {
    fallbackCalls++;
    state.level = { regenerated: true };
    state.enemies = [];
    state.loot = [];
  });
  assert.equal(restored, false);
  assert.equal(fallbackCalls, 1);
  assert.deepEqual(state.hero, savedHero);
  assert.equal(state.level.regenerated, true);
});

test("a record missing its enemy list is rejected", () => {
  const broken = cloneSnapshot();
  delete broken.enemies;
  assert.equal(isValidFloorSnapshot(broken), false);
  assert.equal(restoreFloor(targetState(), broken), false);
});

test("wrong types and out-of-range map fields are rejected", () => {
  const wrongTiles = cloneSnapshot();
  wrongTiles.level.tiles = "not a tile array";
  assert.equal(isValidFloorSnapshot(wrongTiles), false);

  const wrongEnemy = cloneSnapshot();
  wrongEnemy.enemies[0].hp = "alive";
  assert.equal(isValidFloorSnapshot(wrongEnemy), false);

  const badGate = cloneSnapshot();
  badGate.level.gates[0].rewardIndex = badGate.level.w * badGate.level.h;
  assert.equal(isValidFloorSnapshot(badGate), false);
});

test("null, empty, and malformed floor records are rejected safely", () => {
  const state = targetState();
  assert.equal(restoreFloor(state, null), false);
  assert.equal(restoreFloor(state, {}), false);
  assert.equal(restoreFloor(state, { level: { w: 0, h: 0 } }), false);
});

test("Continue rejects a missing or out-of-range saved player position", () => {
  const snapshot = cloneSnapshot();
  assert.equal(restoreFloor(targetState(), snapshot, {
    validatePlayerPosition: true,
    playerPosition: { x: 40, y: 40 },
  }), true);
  assert.equal(restoreFloor(targetState(), snapshot, {
    validatePlayerPosition: true,
    playerPosition: { x: -1, y: 40 },
  }), false);
  assert.equal(restoreFloor(targetState(), snapshot, {
    validatePlayerPosition: true,
  }), false);
});

test("missing or malformed floor records safely fall back to first-visit generation", () => {
  assert.equal(restoreFloor(targetState(), undefined), false);
  assert.equal(restoreFloor(targetState(), { level: { w: 0, h: 0 } }), false);
});

test("boss-room metadata and the widest generated wild map remain restorable", () => {
  assert.equal(CURRENT_MAP_CATALOG_VERSION, 8);
  const snapshot = validSnapshot();
  const room = { x: 5, y: 4, w: 8, h: 8 };
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const border = x === room.x || x === room.x + room.w - 1 ||
        y === room.y || y === room.y + room.h - 1;
      snapshot.level.tiles[y * snapshot.level.w + x] = border ? 1 : 0;
    }
  }
  const gateIndex = 8 * snapshot.level.w + room.x;
  snapshot.level.tiles[gateIndex] = 13;
  snapshot.level.tiles[snapshot.level.stairs.y * snapshot.level.w + snapshot.level.stairs.x] = 0;
  snapshot.level.stairs = { x: 10, y: 8 };
  snapshot.level.bossRoom = {
    ...room,
    gateIndex,
    bossSpawn: { x: 9, y: 8 },
    stairs: { x: 10, y: 8 },
  };
  assert.equal(isValidFloorSnapshot(snapshot), true);

  const invalidGate = cloneSnapshot();
  invalidGate.level.bossRoom = {
    ...room,
    gateIndex: 0,
    bossSpawn: { x: 9, y: 8 },
    stairs: { x: 10, y: 8 },
  };
  assert.equal(isValidFloorSnapshot(invalidGate), false);

  const wide = cloneSnapshot();
  wide.level.w = 46;
  wide.level.h = 32;
  wide.level.tiles = new Array(46 * 32).fill(0);
  wide.level.scenery = new Array(46 * 32).fill(0);
  wide.explored = new Array(46 * 32).fill(0);
  wide.level.gates = [];
  wide.level.spawn = { x: 1, y: 1 };
  wide.level.stairs = { x: 2, y: 2 };
  delete wide.level.bossRoom;
  assert.equal(isValidFloorSnapshot(wide), true);
});
