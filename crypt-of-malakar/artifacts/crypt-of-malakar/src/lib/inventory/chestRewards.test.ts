import assert from "node:assert/strict";
import { test } from "node:test";
import { createBossFallbackGearDrop, createChestRewards } from "./chestRewards";
import type { InventoryItem } from "./types";

const makeItem = (
  _depth: number,
  _random: () => number,
  _classId: "warrior" | "ranger" | "arcanist",
  rarity: InventoryItem["rarity"],
): InventoryItem => ({
  uid: 1,
  slot: "helmet",
  name: `${rarity} helm`,
  rarity,
  atk: 0,
  def: 1,
  hp: 0,
});

test("boss chest reward includes epic-or-better gear and resets gear luck", () => {
  const chest = createChestRewards({
    nextId: 12,
    x: 40,
    y: 60,
    depth: 4,
    classId: "warrior",
    bossChest: true,
    random: () => 0,
    createItem: makeItem,
  });
  assert.equal(chest.loot[0].kind, "gold");
  assert.equal(chest.loot.at(-2)?.kind, "item");
  assert.equal(chest.loot.at(-2)?.item?.rarity, "epic");
  assert.equal(chest.loot.at(-1)?.item?.kind, "consumable");
  assert.equal(chest.gearPity, 0);
  assert.equal(chest.loot.length, 4, "the chest can also contain a consumable");
});

test("fallback boss reward also creates an epic item at the original drop location", () => {
  const fallback = createBossFallbackGearDrop({
    id: 7,
    x: 30,
    y: 42,
    depth: 4,
    classId: "warrior",
    random: () => 0,
    createItem: makeItem,
  });
  assert.equal(fallback.id, 7);
  assert.equal(fallback.x, 30);
  assert.equal(fallback.y, 47);
  assert.equal(fallback.item?.rarity, "epic");
});

test("Warrior chest gear rolls can produce a tiered helmet item", () => {
  const chest = createChestRewards({
    nextId: 20,
    x: 12,
    y: 18,
    depth: 4,
    classId: "warrior",
    bossChest: false,
    random: () => 0.5,
  });
  const item = chest.loot.at(-1)?.item;
  assert.equal(item?.slot, "helmet");
  assert.equal(item?.classId, "warrior");
  assert.ok(
    ["Cloth Hood", "Leather Cap", "Chain Coif", "Iron Helm"].includes(item?.base ?? ""),
  );
});
