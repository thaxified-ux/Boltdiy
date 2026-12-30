import assert from "node:assert/strict";
import { test } from "node:test";
import { planBestGearUpgrades, sortBackpackItems } from "./bagLogic";
import type { InventoryItem } from "./types";

const item = (
  uid: number,
  slot: InventoryItem["slot"],
  rarity: InventoryItem["rarity"],
  atk: number,
): InventoryItem => ({
  uid,
  slot,
  name: `Gear ${uid}`,
  rarity,
  atk,
  def: 0,
  hp: 0,
});

test("bag sorting keeps the existing slot, rarity, and strongest ordering", () => {
  const bag = [
    item(4, "helmet", "rare", 4),
    item(2, "armor", "common", 2),
    item(3, "weapon", "magic", 3),
    item(1, "weapon", "common", 1),
  ];
  assert.deepEqual(sortBackpackItems(bag, "slot").map(({ uid }) => uid), [3, 1, 2, 4]);
  assert.deepEqual(sortBackpackItems(bag, "rarity").map(({ uid }) => uid), [4, 3, 1, 2]);
  assert.deepEqual(sortBackpackItems(bag, "strongest").map(({ uid }) => uid), [4, 3, 2, 1]);
  assert.deepEqual(bag.map(({ uid }) => uid), [4, 2, 3, 1], "sorting does not mutate the original array");
});

test("best-gear plan picks strict upgrades and skips class-locked accessories", () => {
  const equipment = {
    weapon: item(1, "weapon", "common", 3),
    armor: null,
    helmet: null,
    amulet: null,
    ring: null,
    boots: null,
    gloves: null,
  };
  const bag = [
    item(2, "weapon", "rare", 8),
    item(3, "armor", "magic", 0),
    { ...item(4, "boots", "rare", 10), classId: "ranger" as const },
    item(5, "helmet", "common", 0),
  ];
  assert.deepEqual(
    planBestGearUpgrades(bag, equipment, "warrior").map((candidate) => candidate.uid),
    [2, 3, 5],
  );
});
