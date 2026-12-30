import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activateBossDoor,
  activateLegacyMalakarSeal,
  getPendingWarlockSeal,
  openBossExitPortal,
  openWarlockSealExit,
  updateNearbyMalakarSeal,
} from "./relicSeal";

test("Malakar's arena door consumes the relic once, then allows entry", () => {
  const state: any = {
    bossStage: "antechamber",
    malakarGateOpen: false,
    level: {
      w: 8,
      tiles: new Uint8Array(64),
      bossDoor: { x: 4, y: 4, bossKind: "malakar", open: false },
    },
  };
  let spent = 0;
  assert.equal(activateBossDoor(state, () => { spent += 1; return false; }), "needs-relic");
  assert.equal(state.msg, "THE SEAL WAITS. USE 1 RELIC?");
  assert.equal(activateBossDoor(state, () => { spent += 1; return true; }), "opened");
  assert.equal(state.malakarGateOpen, true);
  assert.equal(state.level.tiles[36], 0);
  assert.equal(activateBossDoor(state, () => { spent += 1; return false; }), "enter-arena");
  assert.equal(spent, 2);
});

test("legacy seal keeps its stair target requirement and opens only after a relic is spent", () => {
  const state: any = {
    nearbyMalakarSeal: true,
    depth: 6,
    mapCatalogVersion: 4,
    level: {
      w: 5,
      stairs: { x: 3, y: 2 },
      tiles: new Uint8Array(25),
      stairsUnlocked: false,
      stairsKillGoal: 5,
      stairsKillCount: 2,
    },
  };
  const deps = {
    malakarDepth: 6,
    spendRelic: () => true,
    getRelicSourceHint: () => "EARLIER FLOORS",
  };
  assert.equal(activateLegacyMalakarSeal(state, deps), "needs-kills");
  assert.match(state.msg, /SLAY 3 MORE/);
  state.level.stairsUnlocked = true;
  assert.equal(activateLegacyMalakarSeal(state, deps), "opened");
  assert.equal(state.level.tiles[13], 2);
  assert.equal(state.nearbyMalakarSeal, false);
});

test("boss-door proximity and boss exit portal state are updated by progression helpers", () => {
  const state: any = {
    bossStage: "antechamber",
    hero: { x: 40, y: 40 },
    depth: 4,
    mapCatalogVersion: 6,
    level: {
      w: 8,
      bossDoor: { x: 2, y: 2 },
      stairs: { x: 6, y: 6 },
      tiles: new Uint8Array(64),
    },
  };
  assert.equal(updateNearbyMalakarSeal(state, 16, {
    bossRoomSealed: () => false,
    bossRoomGatePosition: () => ({ x: 6, y: 6 }),
  }), true);
  assert.equal(state.nearbyMalakarSeal, true);
  assert.equal(openBossExitPortal(state, "malakar", { isPureBossDepth: () => true }), true);
  assert.equal(state.level.tiles[54], 4);
  assert.equal(openBossExitPortal(state, "thornlord", { isPureBossDepth: () => false }), false);
});

test("the defeated Thornlord opens a portal back to Ashfen", () => {
  const state: any = {
    level: {
      w: 8,
      stairs: { x: 6, y: 6 },
      tiles: new Uint8Array(64),
    },
  };
  assert.equal(openBossExitPortal(state, "thornlord", { isPureBossDepth: () => true }), true);
  assert.equal(state.level.tiles[54], 4);
});

test("the D10 Warlock seal unlocks the stairs to D11, but not on other floors", () => {
  const state: any = {
    depth: 10,
    level: {
      w: 8,
      tiles: new Uint8Array(64),
      stairs: { x: 6, y: 5 },
      stairsEliteRequired: true,
      stairsTargetKind: "warlock",
      stairsEliteSpawned: true,
      stairsTargetKilled: false,
      stairsKillGoal: 3,
      stairsKillCount: 2,
      stairsUnlocked: false,
    },
  };
  assert.equal(openWarlockSealExit(state), true);
  assert.equal(state.level.stairsUnlocked, true);
  assert.equal(state.level.stairsTargetKilled, true);
  assert.equal(state.level.stairsKillCount, 3);
  assert.equal(state.level.tiles[5 * state.level.w + 6], 2);

  state.depth = 11;
  state.level.stairsUnlocked = false;
  assert.equal(openWarlockSealExit(state), false);
  assert.equal(state.level.stairsUnlocked, false);
});

test("the dropped D10 seal is a target only while its stairs are still locked", () => {
  const seal = { id: 81, x: 240, y: 176, kind: "seal" };
  const state: any = {
    depth: 10,
    loot: [seal],
    level: {
      stairsEliteRequired: true,
      stairsTargetKind: "warlock",
      stairsUnlocked: false,
    },
  };
  assert.equal(getPendingWarlockSeal(state), seal);
  state.level.stairsUnlocked = true;
  assert.equal(getPendingWarlockSeal(state), null);
  state.level.stairsUnlocked = false;
  state.depth = 11;
  assert.equal(getPendingWarlockSeal(state), null);
  state.depth = 10;
  state.loot = [];
  assert.equal(getPendingWarlockSeal(state), null);
});
