import assert from "node:assert/strict";
import { test } from "node:test";
import { CURRENT_MAP_CATALOG_VERSION } from "../floorHistory";
import { rollFloorChampionAffix } from "./champions";
import type { Enemy } from "./types";

test("a second Savage champion is excluded from the same floor", () => {
  const existingSavage = { elite: "SAVAGE" } as Enemy;
  const result = rollFloorChampionAffix(
    5,
    CURRENT_MAP_CATALOG_VERSION,
    () => 0,
    [existingSavage],
  );
  assert.equal(result, "SWIFT");
});
