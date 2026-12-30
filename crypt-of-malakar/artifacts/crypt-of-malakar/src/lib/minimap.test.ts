import assert from "node:assert/strict";
import { test } from "node:test";
import { getMinimapSize } from "./minimap";
import { getMinimapPlacement } from "./render/minimap";
import { GBA_W, setGameViewWidth } from "./render/constants";

test("crypt and wilderness minimaps stay within a compact footprint", () => {
  for (const [columns, rows] of [[30, 23], [40, 28], [46, 32], [100, 80]]) {
    const map = getMinimapSize(columns, rows);
    assert.ok(map.width <= 36);
    assert.ok(map.height <= 26);
    assert.ok(map.scale > 0 && map.scale <= 1);
    assert.ok(Math.abs(map.width / map.height - columns / rows) < 0.08);
  }
});

test("minimap frame sits three game pixels from the top and right edges", () => {
  setGameViewWidth(GBA_W);
  const layout = getMinimapPlacement(30, 23);
  assert.equal(layout.frame.y, 3);
  assert.equal(layout.frame.x + layout.frame.width, GBA_W - 3);
});

test("landscape minimap reserves a fixed 44 by 28 pixel frame", () => {
  setGameViewWidth(364);
  try {
    const layout = getMinimapPlacement(30, 23);
    assert.equal(layout.width, 40);
    assert.equal(layout.height, 24);
    assert.deepEqual([layout.frame.width, layout.frame.height], [44, 28]);
    assert.equal(layout.frame.y, 3);
    assert.equal(layout.frame.x + layout.frame.width, 364 - 3);
  } finally {
    setGameViewWidth(GBA_W);
  }
});
