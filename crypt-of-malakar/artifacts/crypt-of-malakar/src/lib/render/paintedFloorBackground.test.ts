import assert from "node:assert/strict";
import test from "node:test";
import {
  canUsePaintedFloorAssets,
  getPaintedWallLayer,
  isPaintedWallTile,
  PAINTED_TILE_NAMES,
  pickCathedralWallFaceVariant,
  pickCryptWallFaceVariant,
  pickWildsGroundVariant,
  shouldRedrawPaintedBackground,
} from "./paintedFloorBackground";
import {
  addCathedralFloorScenery,
  CATHEDRAL_SCENERY_RUNNER,
  CATHEDRAL_SCENERY_WATER,
} from "../cathedralFloor";

test("painted wall uses a face only when its south neighbour is not a wall", () => {
  const level = {
    w: 3,
    h: 3,
    tiles: [
      1, 1, 1,
      0, 1, 0,
      1, 1, 1,
    ],
  };

  assert.equal(getPaintedWallLayer(level, 0, 0, false), "face");
  assert.equal(getPaintedWallLayer(level, 1, 0, false), "top");
  assert.equal(getPaintedWallLayer(level, 0, 2, false), "top");
  assert.equal(getPaintedWallLayer(level, 1, 1, true), "top");
  assert.equal(getPaintedWallLayer(level, 1, 2, true), "top");
  assert.equal(getPaintedWallLayer(level, 2, 1, false), null);
  assert.equal(getPaintedWallLayer(level, -1, 0, false), null);
});

test("Wilds fences and signs over solid tree tiles render as floor, not canopy walls", () => {
  const level = {
    w: 3,
    h: 2,
    tiles: [1, 1, 1, 0, 1, 0],
    scenery: [0, 0, 0, 0, 2, 3],
  };

  assert.equal(isPaintedWallTile(level, 1, 0, true), true);
  assert.equal(isPaintedWallTile(level, 1, 1, true), false);
  assert.equal(isPaintedWallTile(level, 2, 1, true), false);
  assert.equal(getPaintedWallLayer(level, 1, 1, true), null);
  assert.equal(getPaintedWallLayer(level, 2, 1, true), null);
  assert.equal(getPaintedWallLayer(level, 1, 0, true), "face");
  assert.equal(isPaintedWallTile(level, 1, 1, false), true);
});

test("painted floor variants are deterministic and near the authored ratios", () => {
  let flowers = 0;
  let crackedFaces = 0;
  let mossyFaces = 0;
  const sampleSize = 10_000;

  for (let y = 0; y < 100; y += 1) {
    for (let x = 0; x < 100; x += 1) {
      const ground = pickWildsGroundVariant(x, y);
      const wall = pickCryptWallFaceVariant(x, y);
      assert.equal(ground, pickWildsGroundVariant(x, y));
      assert.equal(wall, pickCryptWallFaceVariant(x, y));
      if (ground === "flowers") flowers += 1;
      if (wall === "crack") crackedFaces += 1;
      if (wall === "moss") mossyFaces += 1;
    }
  }

  assert.ok(flowers / sampleSize > 0.11 && flowers / sampleSize < 0.17);
  assert.ok(crackedFaces / sampleSize > 0.09 && crackedFaces / sampleSize < 0.15);
  assert.ok(mossyFaces / sampleSize > 0.09 && mossyFaces / sampleSize < 0.15);
});

test("a missing required painted tile selects the existing renderer fallback", () => {
  const loaded = new Set<string>(PAINTED_TILE_NAMES);
  const isLoaded = (name: (typeof PAINTED_TILE_NAMES)[number]) => loaded.has(name);

  assert.equal(canUsePaintedFloorAssets(false, isLoaded), true);
  assert.equal(canUsePaintedFloorAssets(true, isLoaded), true);
  assert.equal(canUsePaintedFloorAssets("cathedral", isLoaded), true);

  loaded.delete("wilds_wall_top");
  assert.equal(canUsePaintedFloorAssets(true, isLoaded), false);
  assert.equal(canUsePaintedFloorAssets(false, isLoaded), true);

  loaded.delete("crypt_wall_face");
  assert.equal(canUsePaintedFloorAssets(false, isLoaded), false);
  loaded.delete("cathedral_wall_face_window");
  assert.equal(canUsePaintedFloorAssets("cathedral", isLoaded), false);
});

test("Cathedral wall windows are deterministic and never adjacent", () => {
  let windows = 0;
  for (let y = 0; y < 80; y += 1) {
    for (let x = 0; x < 80; x += 1) {
      const variant = pickCathedralWallFaceVariant(x, y);
      assert.equal(variant, pickCathedralWallFaceVariant(x, y));
      if (variant !== "window") continue;
      windows += 1;
      assert.notEqual(pickCathedralWallFaceVariant(x + 1, y), "window");
      assert.notEqual(pickCathedralWallFaceVariant(x, y + 1), "window");
    }
  }
  assert.ok(windows > 0 && windows < 500, `expected rare windows, got ${windows}`);
});

test("Cathedral water and carpet are visual-only and stay clear of entrances", () => {
  const width = 24;
  const height = 20;
  const tiles = new Uint8Array(width * height);
  const scenery = new Uint8Array(width * height);
  const level = {
    w: width,
    h: height,
    tiles,
    scenery,
    spawn: { x: 3, y: 3 },
    stairs: { x: 20, y: 16 },
    gates: [],
  };
  const rooms = [
    { x: 1, y: 1, w: 5, h: 5 },
    { x: 8, y: 3, w: 13, h: 10 },
    { x: 7, y: 13, w: 12, h: 6 },
  ];
  addCathedralFloorScenery(level, rooms, () => 0.37);
  assert.ok(scenery.includes(CATHEDRAL_SCENERY_WATER));
  assert.ok(scenery.includes(CATHEDRAL_SCENERY_RUNNER));
  assert.equal(scenery[level.spawn.y * width + level.spawn.x], 0);
  assert.equal(scenery[level.stairs.y * width + level.stairs.x], 0);
  assert.equal(tiles[level.spawn.y * width + level.spawn.x], 0);
  assert.equal(tiles[level.stairs.y * width + level.stairs.x], 0);
});

test("painted background redraws only when camera, display size, or floor changes", () => {
  const frame = {
    cameraX: 16,
    cameraY: 32,
    width: 480,
    height: 320,
    fingerprint: "12x10:crypt:assets-1",
  };
  assert.equal(shouldRedrawPaintedBackground(frame, { ...frame }), false);
  assert.equal(shouldRedrawPaintedBackground(frame, { ...frame, cameraX: 17 }), true);
  assert.equal(shouldRedrawPaintedBackground(frame, { ...frame, height: 640 }), true);
  assert.equal(shouldRedrawPaintedBackground(frame, { ...frame, fingerprint: "new-floor" }), true);
  assert.equal(shouldRedrawPaintedBackground(null, frame), true);
});
