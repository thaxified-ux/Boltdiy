import assert from "node:assert/strict";
import { test } from "node:test";
import { spendRelicAtMalakarGate } from "./ancientRelics";
import { isPureBossDepth } from "./bossFloorFlow";
import { isTeleportPitLayout } from "./bossFloorFlow";
import {
  getArenaDeathRetryDepth,
  installTeleportPit,
  interactWithTeleportPit,
  teleportPitReturnPosition,
  updateNearbyTeleportPit,
} from "./teleportPit";

function floor() {
  const w = 18;
  const h = 14;
  const tiles = new Uint8Array(w * h);
  const level: any = {
    w,
    h,
    tiles,
    scenery: new Uint8Array(w * h),
    gates: [],
    spawn: { x: 2, y: 2 },
    stairs: { x: 9, y: 8 },
    stairsKillGoal: 3,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
  };
  tiles[8 * w + 9] = 2;
  tiles[5 * w + 8] = 5;
  return level;
}

test("D3 pit replaces stairs, keeps one shrine beside it, and spends one relic only after confirmation", () => {
  const level = floor();
  const pit = installTeleportPit(level, {
    destinationDepth: 4,
    style: "crypt",
    requiresRelic: true,
  });
  assert.equal(pit.width, 4);
  assert.equal(pit.height, 2);
  for (let y = pit.y; y < pit.y + pit.height; y += 1) {
    for (let x = pit.x; x < pit.x + pit.width; x += 1) {
      assert.equal(level.tiles[y * level.w + x], 0, "no stair tile remains under the pit");
    }
  }
  const shrineIndex = level.tiles.indexOf(5);
  assert.notEqual(shrineIndex, -1);
  const shrineX = shrineIndex % level.w;
  const shrineY = Math.floor(shrineIndex / level.w);
  assert.ok(
    shrineX >= pit.x - 1 && shrineX <= pit.x + pit.width &&
    shrineY >= pit.y - 1 && shrineY <= pit.y + pit.height,
    "the restorative shrine is next to the pit",
  );

  const state: any = {
    level,
    nearbyTeleportPit: true,
    ancientRelics: 1,
    malakarGateOpen: false,
  };
  assert.equal(interactWithTeleportPit(state, { spendRelic: spendRelicAtMalakarGate }), "not-ready");
  assert.equal(state.ancientRelics, 1);
  level.stairsUnlocked = true;
  assert.equal(interactWithTeleportPit(state, { spendRelic: spendRelicAtMalakarGate }), "relic-prompt");
  assert.equal(state.ancientRelics, 1);
  assert.equal(pit.open, false);
  assert.equal(interactWithTeleportPit(state, { spendRelic: spendRelicAtMalakarGate }), "opened");
  assert.equal(state.ancientRelics, 0);
  assert.equal(pit.relicConsumed, true);
  assert.equal(pit.open, true);
  assert.equal(interactWithTeleportPit(state, { spendRelic: spendRelicAtMalakarGate }), "jumping");
  assert.equal(state.pitJumpDepth, 4);
  assert.equal(state.ancientRelics, 0, "re-entering the open pit never consumes a second relic");
});

test("D7 forest pit opens without a relic and leads to D8", () => {
  const level = floor();
  const pit = installTeleportPit(level, {
    destinationDepth: 8,
    style: "wilds",
    requiresRelic: false,
  });
  level.stairsUnlocked = true;
  const state: any = { level, nearbyTeleportPit: true, ancientRelics: 0 };
  assert.equal(interactWithTeleportPit(state, { spendRelic: () => false }), "opened");
  assert.equal(pit.open, true);
  assert.equal(interactWithTeleportPit(state, { spendRelic: () => false }), "jumping");
  assert.equal(state.pitJumpDepth, 8);
});

test("a relic already spent on the legacy D4 seal opens the migrated pit without spending another", () => {
  const level = floor();
  const pit = installTeleportPit(level, {
    destinationDepth: 4,
    style: "crypt",
    requiresRelic: true,
  });
  level.stairsUnlocked = true;
  const state: any = {
    level,
    hero: { x: (pit.x + 2) * 16, y: (pit.y + 1) * 16 },
    ancientRelics: 1,
    malakarGateOpen: true,
    nearbyTeleportPit: false,
  };
  assert.equal(updateNearbyTeleportPit(state, 16), true);
  assert.equal(pit.open, true);
  assert.equal(pit.relicConsumed, true);
  assert.equal(state.ancientRelics, 1);
  assert.equal(interactWithTeleportPit(state, {
    spendRelic: () => { throw new Error("must not spend a second relic"); },
  }), "jumping");
  assert.equal(state.ancientRelics, 1);
});

test("arena death retry returns to the preceding pit floor only for new-layout boss saves", () => {
  assert.equal(getArenaDeathRetryDepth(4, 7, 0, "arena", isTeleportPitLayout, isPureBossDepth), 3);
  assert.equal(getArenaDeathRetryDepth(8, 7, 0, "arena", isTeleportPitLayout, isPureBossDepth), 7);
  assert.equal(getArenaDeathRetryDepth(4, 6, 0, "arena", isTeleportPitLayout, isPureBossDepth), null);
  assert.equal(getArenaDeathRetryDepth(4, 7, 30, "arena", isTeleportPitLayout, isPureBossDepth), null);
});

test("arena retry point is a walkable tile directly beside the open pit", () => {
  const level = floor();
  const pit = installTeleportPit(level, {
    destinationDepth: 4,
    style: "crypt",
    requiresRelic: true,
  });
  pit.open = true;
  const position = teleportPitReturnPosition(level, 16, (map, x, y) =>
    map.tiles[y * map.w + x] === 1
  );
  assert.ok(position);
  const tileX = Math.floor(position!.x / 16);
  const tileY = Math.floor(position!.y / 16);
  assert.ok(
    tileX >= pit.x - 1 && tileX <= pit.x + pit.width &&
    tileY >= pit.y - 1 && tileY <= pit.y + pit.height,
  );
  assert.notEqual(level.tiles[tileY * level.w + tileX], 1);
});
