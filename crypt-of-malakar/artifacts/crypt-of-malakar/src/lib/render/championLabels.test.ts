import assert from "node:assert/strict";
import test from "node:test";
import { layoutChampionLabels } from "./championLabels";

test("champion tags stack without overlap when several labels occupy the same spot", () => {
  const positions = layoutChampionLabels([
    { id: 1, x: 80, baselineY: 42, width: 34 },
    { id: 2, x: 82, baselineY: 42, width: 34 },
    { id: 3, x: 81, baselineY: 43, width: 34 },
  ]);
  assert.equal(new Set(positions.values()).size, 3);
});

test("separated champion tags keep their original baseline and style placement", () => {
  const positions = layoutChampionLabels([
    { id: 1, x: 30, baselineY: 32, width: 34 },
    { id: 2, x: 180, baselineY: 32, width: 34 },
  ]);
  assert.equal(positions.get(1), 32);
  assert.equal(positions.get(2), 32);
});
