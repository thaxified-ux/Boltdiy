import assert from "node:assert/strict";
import { test } from "node:test";
import { createPureBossArenaLevel } from "../bossLevels";
import { captureFloor } from "../floorHistory";
import { prepareBossPitSave } from "./bossArenaMigration";

function snapshot(level: any, enemies: any[] = [], bossAlive = false) {
  return captureFloor({
    level,
    enemies,
    loot: [],
    explored: new Uint8Array(level.w * level.h),
    bossAlive,
    merchantStocks: {},
  });
}

function oldD3Floor() {
  const w = 22;
  const h = 16;
  const tiles = new Uint8Array(w * h);
  const scenery = new Uint8Array(w * h);
  const stairs = { x: 17, y: 10 };
  tiles[stairs.y * w + stairs.x] = 2;
  tiles[5 * w + 5] = 5;
  return {
    w,
    h,
    tiles,
    scenery,
    gates: [],
    spawn: { x: 3, y: 3 },
    stairs,
    stairsKillGoal: 4,
    stairsKillCount: 4,
    stairsUnlocked: true,
    stairsTargetKilled: true,
  };
}

function oldD4Arena() {
  const level = createPureBossArenaLevel(4, 6)!;
  const boss = {
    id: 123,
    kind: "malakar",
    x: level.bossRoom!.bossSpawn.x * 16 + 8,
    y: level.bossRoom!.bossSpawn.y * 16 + 8,
    hp: 211,
    maxHp: 380,
    dmg: 12,
    spd: 26,
    atkCd: 0,
    hurtT: 0,
    dir: "down",
    xp: 300,
    gold: 500,
    boss: true,
  };
  return snapshot(level, [boss], true);
}

test("v5/v6 active four-floor saves upgrade to pit arenas and preserve the D4 boss", () => {
  const oldArena = oldD4Arena();
  const oldD3 = snapshot(oldD3Floor());
  const migrated = prepareBossPitSave({
    mapCatalogVersion: 6,
    depth: 4,
    deepestDepth: 4,
    bossStage: "antechamber",
    floors: {
      "3": oldD3,
      "4:antechamber": snapshot(oldD3Floor()),
      "4:arena": oldArena,
    },
  });

  assert.ok(migrated);
  assert.equal(migrated.mapCatalogVersion, 7);
  assert.equal(migrated.bossStage, "arena");
  const d3 = migrated.floors["3"];
  assert.deepEqual(
    [d3.level.teleportPit.destinationDepth, d3.level.teleportPit.requiresRelic],
    [4, true],
  );
  const arena = migrated.floors["4:arena"];
  assert.equal(arena.level.bossRoomStyle, "malakar");
  assert.equal(arena.level.tiles[arena.level.bossRoom.gateIndex], 0);
  assert.equal(arena.bossAlive, true);
  assert.equal(arena.enemies.length, 1);
  assert.equal(arena.enemies[0].hp, 211);
  assert.equal("4:antechamber" in migrated.floors, false);
});

test("already spent relic opens the migrated D3 pit without charging twice", () => {
  const migrated = prepareBossPitSave({
    mapCatalogVersion: 6,
    depth: 3,
    deepestDepth: 3,
    malakarGateOpen: true,
    floors: { "3": snapshot(oldD3Floor()) },
  });
  assert.ok(migrated);
  const pit = migrated.floors["3"].level.teleportPit;
  assert.equal(pit.open, true);
  assert.equal(pit.relicConsumed, true);
});

test("boss-pit preparation preserves newer map catalog versions", () => {
  const migrated = prepareBossPitSave({
    mapCatalogVersion: 8,
    depth: 1,
    deepestDepth: 1,
    floors: {},
  });
  assert.equal(migrated?.mapCatalogVersion, 8);
});

test("stale or incomplete D4 arena snapshots regenerate rather than hiding Malakar", () => {
  const migrated = prepareBossPitSave({
    mapCatalogVersion: 7,
    depth: 4,
    deepestDepth: 4,
    bossStage: "arena",
    floors: {
      "4:arena": {
        ...oldD4Arena(),
        enemies: [],
        bossAlive: false,
      },
    },
  });
  assert.ok(migrated);
  assert.equal("4:arena" in migrated.floors, false);
  assert.equal(migrated.bossStage, "arena");
});

test("old D1-D10 saves and completed Malakar runs keep their catalog", () => {
  assert.equal(prepareBossPitSave({
    mapCatalogVersion: 4, depth: 4, deepestDepth: 4, floors: {},
  }), null);
  assert.equal(prepareBossPitSave({
    mapCatalogVersion: 6,
    depth: 4,
    deepestDepth: 4,
    villageNextDepth: 5,
    floors: {},
  }), null);
});
