import assert from "node:assert/strict";
import test from "node:test";
import { GROUND_DETAIL_CELLS, pickGroundDetail, terrainHash, terrainNoise } from "./terrainPainter";

test("terrain noise is repeatable, smooth and stays between 0 and 1", () => {
  let largestStep = 0;
  for (let x = 0; x < 400; x += 1) {
    const value = terrainNoise(x, 37, 12, 5);
    assert.ok(value >= 0 && value <= 1);
    assert.equal(value, terrainNoise(x, 37, 12, 5));
    largestStep = Math.max(largestStep, Math.abs(terrainNoise(x + 1, 37, 12, 5) - value));
  }
  assert.ok(largestStep < 0.2);
  assert.notEqual(terrainHash(1, 2, 3), terrainHash(2, 1, 3));
});

test("ground details stay on the sheet and flower beds mostly bloom", () => {
  let blooms = 0;
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      for (const bed of [true, false]) {
        const cell = pickGroundDetail(x, y, bed);
        assert.ok(cell >= 0 && cell < GROUND_DETAIL_CELLS);
        if (bed && cell >= 2 && cell <= 4) blooms += 1;
        if (!bed) assert.ok(cell < 2 || cell > 4, "flowers only grow in beds");
      }
    }
  }
  assert.ok(blooms > 1600 * 0.6);
});
