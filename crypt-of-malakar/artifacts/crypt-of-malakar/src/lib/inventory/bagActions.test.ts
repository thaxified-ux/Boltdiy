import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyDraggedItemDrop,
  planBackpackBulkSale,
  sellBackpackItemsBelowRarity,
  unequipStoredGear,
} from "./bagActions";
import type { InventoryHero, InventoryItem } from "./types";

const item = (
  uid: number,
  slot: InventoryItem["slot"] = "weapon",
  atk = 5,
): InventoryItem => ({
  uid,
  slot,
  name: `Gear ${uid}`,
  rarity: "common",
  atk,
  def: slot === "armor" ? 2 : 0,
  hp: 0,
});

const hero = (): InventoryHero => ({
  gold: 0,
  bag: [item(2), item(3, "armor")],
  equip: {
    weapon: item(1),
    armor: null,
    helmet: null,
    amulet: null,
    ring: null,
    boots: null,
  },
});

test("dragging bag gear to its matching equipment slot swaps the prior item", () => {
  const player = hero();
  const result = applyDraggedItemDrop(
    player,
    { from: "bag", item: player.bag[0] },
    "weapon",
    0,
    2,
    24,
  );
  assert.deepEqual(result, { kind: "changed", sold: null, selectedUid: 1 });
  assert.equal(player.equip.weapon?.uid, 2);
  assert.equal(player.bag.length, 2);
  assert.deepEqual(player.bag.map(({ uid }) => uid), [3, 1]);
});

test("dragging a bag item to sell removes it, grants normal gold, and advances selection", () => {
  const player = hero();
  const result = applyDraggedItemDrop(
    player,
    { from: "bag", item: player.bag[0] },
    "sell",
    0,
    2,
    24,
  );
  assert.equal(result.kind, "changed");
  assert.equal(result.sold?.uid, 2);
  assert.equal(result.selectedUid, 3);
  assert.equal(player.gold, 10);
  assert.deepEqual(player.bag.map(({ uid }) => uid), [3]);
});

test("Warrior helmets equip, unequip back into the bag, and sell normally", () => {
  const player = hero();
  const helmet: InventoryItem = {
    uid: 44,
    slot: "helmet",
    name: "Iron Helm",
    base: "Iron Helm",
    rarity: "rare",
    atk: 0,
    def: 5,
    hp: 4,
    classId: "warrior",
  };
  player.bag = [helmet];

  const equipped = applyDraggedItemDrop(
    player,
    { from: "bag", item: helmet },
    "helmet",
    0,
    helmet.uid,
    24,
  );
  assert.equal(equipped.kind, "changed");
  assert.equal(player.equip.helmet?.uid, helmet.uid);
  assert.equal(player.bag.length, 0);

  assert.equal(unequipStoredGear(player, "helmet", 24), true);
  assert.equal(player.equip.helmet, null);
  assert.equal(player.bag[0]?.uid, helmet.uid);

  const sold = applyDraggedItemDrop(
    player,
    { from: "bag", item: helmet },
    "sell",
    0,
    helmet.uid,
    24,
  );
  assert.equal(sold.kind, "changed");
  assert.equal(sold.sold?.uid, helmet.uid);
  assert.ok(player.gold > 0);
  assert.equal(player.bag.length, 0);
});

test("class boots can only be equipped by their matching class", () => {
  const player = hero();
  const boots: InventoryItem = {
    uid: 75,
    slot: "boots",
    name: "Scout Boots",
    base: "Scout Boots",
    rarity: "common",
    atk: 1,
    def: 2,
    hp: 4,
    classId: "ranger",
  };
  player.bag = [boots];

  const rejected = applyDraggedItemDrop(
    player,
    { from: "bag", item: boots },
    "boots",
    0,
    boots.uid,
    24,
    "warrior",
  );
  assert.deepEqual(rejected, { kind: "class-locked", sold: null });
  assert.equal(player.bag[0]?.uid, boots.uid);
  assert.equal(player.equip.boots, null);

  const equipped = applyDraggedItemDrop(
    player,
    { from: "bag", item: boots },
    "boots",
    0,
    boots.uid,
    24,
    "ranger",
  );
  assert.equal(equipped.kind, "changed");
  assert.equal(player.equip.boots?.uid, boots.uid);
  assert.equal(player.bag.length, 0);
});

test("unequip preserves the 24-item capacity and leaves full bags unchanged", () => {
  const player = hero();
  assert.equal(unequipStoredGear(player, "weapon", 24), true);
  assert.equal(player.equip.weapon, null);
  assert.equal(player.bag.at(-1)?.uid, 1);
  player.bag = Array.from({ length: 24 }, (_, index) => item(index + 10));
  player.equip.weapon = item(99);
  assert.equal(unequipStoredGear(player, "weapon", 24), false);
  assert.equal(player.equip.weapon?.uid, 99);
  assert.equal(player.bag.length, 24);
});

test("bulk sale previews and sells only bag gear below the chosen rarity", () => {
  const player = hero();
  const common = item(10, "weapon", 2);
  const magic = { ...item(11, "helmet", 3), rarity: "magic" as const };
  const rare = { ...item(12, "armor", 4), rarity: "rare" as const };
  const potion: InventoryItem = {
    uid: 13,
    slot: "consumable",
    kind: "consumable",
    name: "Health Potion",
    rarity: "common",
    atk: 0,
    def: 0,
    hp: 0,
  };
  player.bag = [common, magic, rare, potion];
  player.equip.helmet = { ...item(14, "helmet", 10), rarity: "common" };

  const preview = planBackpackBulkSale(player.bag, "rare");
  assert.deepEqual(preview.items.map(({ uid }) => uid), [10, 11]);
  const sold = sellBackpackItemsBelowRarity(player, "rare");
  assert.deepEqual(sold.items.map(({ uid }) => uid), [10, 11]);
  assert.equal(player.gold, sold.totalGold);
  assert.deepEqual(player.bag.map(({ uid }) => uid), [12, 13]);
  assert.equal(player.equip.helmet?.uid, 14);
});
