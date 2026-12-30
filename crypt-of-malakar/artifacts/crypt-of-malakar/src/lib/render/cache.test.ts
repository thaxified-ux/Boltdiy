import { CRYPT_FLOOR_LOOKS, getCryptDecorPlacements } from "./cryptFloorDecor";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  floorLayerFingerprint,
  minimapLayerFingerprint,
  type RenderCacheLevel,
} from "./cache";
import type { Theme } from "./types";

const theme: Theme = {
  name: "test",
  bg: "#000",
  floor1: "#111",
  floor2: "#222",
  floorHi: "#333",
  wallLit: "#444",
  wallDark: "#555",
  wallTop: "#666",
  crack: "#777",
  glow: "1,2,3",
  mote: "#888",
};

function level(): RenderCacheLevel {
  return {
    w: 4,
    h: 3,
    tiles: new Uint8Array(12).fill(0),
    scenery: new Uint8Array(12),
    gates: [{
      gateIndex: 5,
      orientation: "vertical",
      open: false,
      progress: 0,
      runeIndices: [1, 2],
    }],
  };
}

test("floor layer fingerprint invalidates when a gate or chest changes", () => {
  const gate = level();
  const beforeGate = floorLayerFingerprint(gate, theme);
  gate.gates![0].open = true;
  assert.notEqual(floorLayerFingerprint(gate, theme), beforeGate);

  const chest = level();
  const beforeChest = floorLayerFingerprint(chest, theme);
  chest.tiles[6] = 8;
  const closedChest = floorLayerFingerprint(chest, theme);
  chest.tiles[6] = 9;
  assert.notEqual(floorLayerFingerprint(chest, theme), closedChest);
  assert.notEqual(closedChest, beforeChest);
});

test("boss room style and teleport pit opening invalidate the cached static layer", () => {
  const special = level();
  const beforeStyle = floorLayerFingerprint(special, theme);
  special.bossRoomStyle = "malakar";
  special.bossRoom = { x: 1, y: 1, w: 2, h: 1 };
  assert.notEqual(floorLayerFingerprint(special, theme), beforeStyle);

  special.teleportPit = {
    x: 1, y: 1, width: 4, height: 2, style: "crypt",
    destinationDepth: 4, open: false, requiresRelic: true,
  };
  const closedPit = floorLayerFingerprint(special, theme);
  special.teleportPit.open = true;
  assert.notEqual(floorLayerFingerprint(special, theme), closedPit);
});

test("minimap fingerprint invalidates when a tile is explored", () => {
  const map = level();
  const explored = new Uint8Array(12);
  const beforeExploration = minimapLayerFingerprint(map, explored, false);
  explored[5] = 1;
  assert.notEqual(minimapLayerFingerprint(map, explored, false), beforeExploration);
});

test("the first three crypt floors have distinct looks and keep props off interactive tiles", () => {
  const looks = [1, 2, 3].map((depth) => CRYPT_FLOOR_LOOKS[depth]!);
  assert.equal(new Set(looks.map((look) => look.decor)).size, 3);
  assert.equal(new Set(looks.map((look) => look.floor1)).size, 3);
  const w = 30;
  const h = 30;
  const tiles = Array.from({ length: w * h }, (_, i) => i < w * 2 ? 1 : i % 7 === 0 ? 5 : 0);
  const placements = getCryptDecorPlacements({ w, h, tiles });
  assert.ok(placements.length > 0);
  assert.ok(placements.every(({ x, y }) => tiles[y * w + x] === 0));
});
