import assert from "node:assert/strict";
import { test } from "node:test";
import { STAIRS_UP } from "../floorHistory";
import { drawWorldTileArt } from "./objects";
import { TILE } from "./constants";
import type { Theme } from "./types";

const theme: Theme = {
  name: "test",
  bg: "#000000",
  floor1: "#111111",
  floor2: "#222222",
  floorHi: "#333333",
  wallLit: "#444444",
  wallDark: "#555555",
  wallTop: "#666666",
  crack: "#777777",
  glow: "1,2,3",
  mote: "#888888",
};

function recordingContext() {
  const fills: Array<{ color: string; x: number; y: number; w: number; h: number }> = [];
  let fillStyle = "";
  const context = {
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(value: string) {
      fillStyle = value;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      fills.push({ color: fillStyle, x, y, w, h });
    },
  } as unknown as CanvasRenderingContext2D;
  return { context, fills };
}

test("stairs have an opaque biome-colored landing on painted floors", () => {
  for (const kind of [2, STAIRS_UP]) {
    const { context, fills } = recordingContext();
    drawWorldTileArt(context, 0, kind, 16, 32, 0, theme, 0, true, "base");

    assert.deepEqual(fills[0], {
      color: theme.floor2,
      x: 16,
      y: 32,
      w: TILE,
      h: TILE,
    });
    assert.ok(fills.length > 1, "stair steps and direction marker are drawn above the landing");
  }
});

test("non-painted stairs retain their existing dark landing", () => {
  const { context, fills } = recordingContext();
  drawWorldTileArt(context, 0, 2, 0, 0, 0, theme, 0, false, "base");

  assert.equal(fills[0]?.color, "#151015");
  assert.deepEqual([fills[0]?.x, fills[0]?.y, fills[0]?.w, fills[0]?.h], [0, 0, TILE, TILE]);
});
