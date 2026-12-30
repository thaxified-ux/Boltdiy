import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findGateRewardPosition,
  findWalkableLootPosition,
  isLootWithinPickupRadius,
  LOOT_PICKUP_RADIUS,
} from "./worldLoot";

describe("world loot", () => {
  it("centers a gate reward on its assigned chamber tile", () => {
    const tiles = new Uint8Array(25).fill(1);
    tiles[3 * 5 + 3] = 0;

    assert.deepEqual(
      findGateRewardPosition({ w: 5, h: 5, tiles }, 3 * 5 + 3),
      { x: 56, y: 56 },
    );
  });

  it("rejects a gate reward outside the walkable chamber", () => {
    const tiles = new Uint8Array(25).fill(1);

    assert.equal(findGateRewardPosition({ w: 5, h: 5, tiles }, 2 * 5 + 2), null);
    assert.equal(findGateRewardPosition({ w: 5, h: 5, tiles }, 25), null);
  });

  it("centers loot on its walkable tile", () => {
    const tiles = new Uint8Array(25).fill(1);
    tiles[2 * 5 + 2] = 0;

    assert.deepEqual(
      findWalkableLootPosition({ w: 5, h: 5, tiles }, 43, 39),
      { x: 40, y: 40 },
    );
  });

  it("moves loot out of a wall to the nearest walkable tile", () => {
    const tiles = new Uint8Array(25).fill(1);
    tiles[2 * 5 + 2] = 0;

    assert.deepEqual(
      findWalkableLootPosition({ w: 5, h: 5, tiles }, 3 * 16 + 4, 2 * 16 + 8),
      { x: 40, y: 40 },
    );
  });

  it("can keep a puzzle relic off the chest tile beside it", () => {
    const tiles = new Uint8Array(25).fill(1);
    const chestIndex = 2 * 5 + 2;
    tiles[chestIndex] = 8;
    tiles[2 * 5 + 1] = 0;
    tiles[2 * 5 + 3] = 0;

    const position = findWalkableLootPosition(
      { w: 5, h: 5, tiles },
      40,
      40,
      16,
      [chestIndex],
    );
    assert.notDeepEqual(position, { x: 40, y: 40 });
    assert.equal(tiles[Math.floor(position.y / 16) * 5 + Math.floor(position.x / 16)], 0);
  });

  it("picks up drops within one tile and rejects farther drops", () => {
    assert.equal(isLootWithinPickupRadius(0, 0, 12, 16), true);
    assert.equal(isLootWithinPickupRadius(0, 0, LOOT_PICKUP_RADIUS + 1, 0), false);
  });
});
