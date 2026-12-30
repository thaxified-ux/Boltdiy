import assert from "node:assert/strict";
import { test } from "node:test";
import { captureFloor, restoreFloor, type FloorLevel } from "./floorHistory";
import { drawFloorLandmark } from "../components/floorLandmarkArt";
import { GATE_CLOSED, RUNE_SUN } from "./dungeonGates";
import {
  decorateFloorLandmarks, FLOOR_IDENTITIES, LANDMARK_PATH,
  LANDMARK_ENTRANCE, LANDMARK_SHRINE, nearbyFloorLandmark,
} from "./floorLandmarks";

function fixture(): FloorLevel {
  const w = 28, h = 22;
  const level: FloorLevel = {
    w, h, tiles: new Uint8Array(w * h).fill(1),
    scenery: new Uint8Array(w * h), gates: [],
    spawn: { x: 2, y: 7 }, stairs: { x: 21, y: 7 },
    stairsKillGoal: 0, stairsKillCount: 0, stairsUnlocked: true,
    stairsTargetKilled: true,
  };
  for (let y = 2; y < h - 2; y++) for (let x = 1; x < w - 1; x++)
    level.tiles[y * w + x] = 0;
  level.tiles[7 * w + 2] = 20;
  level.tiles[7 * w + 21] = 2;
  level.tiles[4 * w + 9] = 5;
  level.tiles[11 * w + 15] = 7;
  level.tiles[7 * w + 12] = RUNE_SUN;
  // Sealed optional room must not acquire a "safe route" through its gate.
  for (let y = 2; y < h - 2; y++) level.tiles[y * w + 19] = 1;
  level.tiles[7 * w + 19] = GATE_CLOSED;
  level.scenery[3 * w + 19] = 1; // pond on an existing wall
  return level;
}

test("ten distinct floor identities paint only walkable ground and leave puzzles untouched", () => {
  assert.equal(new Set(FLOOR_IDENTITIES.map(floor => floor.motif)).size, 10);
  assert.equal(new Set(FLOOR_IDENTITIES.flatMap(floor => [...floor.names])).size, 40);
  for (let depth = 1; depth <= 10; depth++) {
    const level = fixture();
    const tiles = level.tiles.slice();
    decorateFloorLandmarks(level, depth);
    assert.deepEqual(level.tiles, tiles, "no geometry, traps, controls, or rewards changed");
    assert.equal(level.landmarks?.length, 3);
    assert.ok(level.scenery.includes(LANDMARK_PATH));
    assert.ok(level.scenery.includes(LANDMARK_SHRINE));
    assert.ok(
      level.scenery.filter(kind => kind === LANDMARK_ENTRANCE).length <= 8,
      "the spawn landmark should be a small candle-step cluster, not a large repeated grid",
    );
    assert.equal(level.scenery[3 * level.w + 19], 1, "blocked pond remains blocked");
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] !== 0 && tiles[i] !== 3) {
        assert.ok(level.scenery[i] < LANDMARK_PATH, "never cover an interactive tile");
      }
      if (i % level.w > 19) assert.equal(level.scenery[i], 0, "don't paint beyond a closed gate");
    }
    const shrine = level.landmarks!.find(anchor => anchor.kind === LANDMARK_SHRINE)!;
    assert.equal(nearbyFloorLandmark(level, shrine.x, shrine.y)?.name, shrine.name);
    assert.equal(nearbyFloorLandmark(level, 100, 100), undefined);
    const repeat = fixture();
    decorateFloorLandmarks(repeat, depth);
    assert.deepEqual(level, repeat);
  }
});

test("the entrance landmark renders as a small candle-step marker instead of a framed grid", () => {
  const level = fixture();
  decorateFloorLandmarks(level, 1);
  const entrance = level.landmarks!.find(anchor => anchor.kind === LANDMARK_ENTRANCE)!;
  // Recreate the former 5-by-5 scenery stamp from a saved floor. The renderer
  // should trim its appearance without needing to rewrite that saved geometry.
  for (let y = entrance.y - 2; y <= entrance.y + 2; y++) {
    for (let x = entrance.x - 2; x <= entrance.x + 2; x++) {
      const i = y * level.w + x;
      if (level.tiles[i] === 0 || level.tiles[i] === 3) level.scenery[i] = LANDMARK_ENTRANCE;
    }
  }
  level.landmarks = undefined;
  const fillRects: Array<[number, number, number, number]> = [];
  const ctx = {
    fillStyle: "",
    fillRect: (x: number, y: number, w: number, h: number) => fillRects.push([x, y, w, h]),
  } as unknown as CanvasRenderingContext2D;

  for (let y = entrance.y - 2; y <= entrance.y + 2; y++) {
    for (let x = entrance.x - 2; x <= entrance.x + 2; x++) {
      const before = fillRects.length;
      drawFloorLandmark(ctx, level, 1, x, y, x * 16, y * 16);
      if (Math.abs(x - entrance.x) > 1 || Math.abs(y - entrance.y) > 1) {
        assert.equal(fillRects.length, before, "tiles beyond the 3-by-3 entrance should stay clear");
      }
    }
  }

  assert.ok(fillRects.length > 0, "the entrance still has visible candle artwork");
  assert.ok(fillRects.length < 40, "the entrance artwork should no longer fill a 5-by-5 grid");
});

test("landmarks and paving survive JSON saves; old snapshots need no landmark fields", () => {
  const level = fixture();
  decorateFloorLandmarks(level, 4);
  const state = {
    level,
    enemies: [{
      id: 1, kind: "skeleton", x: 100, y: 80, hp: 2, maxHp: 12,
      dmg: 4, spd: 22, atkCd: 0, hurtT: 0, dir: "down", xp: 6, gold: 3,
    }],
    loot: [], explored: new Uint8Array(level.tiles.length),
    bossAlive: false,
  };
  const snapshot = JSON.parse(JSON.stringify(captureFloor(state)));
  state.level = fixture();
  assert.equal(restoreFloor(state, snapshot), true);
  assert.deepEqual(state.level.landmarks, level.landmarks);
  assert.deepEqual(state.level.scenery, level.scenery);
  state.level.landmarks![0].name = "CHANGED";
  assert.notEqual(snapshot.level.landmarks[0].name, "CHANGED");
  delete snapshot.level.landmarks;
  assert.equal(restoreFloor(state, snapshot), true);
  assert.equal(state.level.landmarks, undefined);
});
