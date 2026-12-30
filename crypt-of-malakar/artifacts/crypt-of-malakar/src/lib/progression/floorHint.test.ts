import assert from "node:assert/strict";
import { test } from "node:test";
import { getBottomFloorHint } from "./floorHint";

test("pit-layout hints do not mention descending stairs on the pit floors", () => {
  assert.equal(getBottomFloorHint(3, 7), "Use a relic on the pit to reach the boss.");
  assert.equal(getBottomFloorHint(7, 7), "Open the rot pit to reach the boss.");
  assert.equal(getBottomFloorHint(4, 7), "Defeat Malakar to reach the Wilds.");
  assert.equal(getBottomFloorHint(8, 7), "Defeat the Thornlord to enter the Drowned Cathedral.");
  assert.match(getBottomFloorHint(3, 6), /Stairs.*descend/);
});
