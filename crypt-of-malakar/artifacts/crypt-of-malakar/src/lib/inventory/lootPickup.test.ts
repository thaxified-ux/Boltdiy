import assert from "node:assert/strict";
import { test } from "node:test";
import { BAG_CAPACITY } from "../gearComparison";
import { resolveLootPickup } from "./lootPickup";
import type { InventoryHero, InventoryItem, LootDrop } from "./types";

function gear(uid: number, atk: number): InventoryItem {
  return {
    uid,
    slot: "weapon",
    name: `Gear ${uid}`,
    rarity: "common",
    atk,
    def: 0,
    hp: 0,
  };
}

function fullHero(): InventoryHero {
  return {
    gold: 0,
    bag: Array.from({ length: BAG_CAPACITY }, (_, index) =>
      gear(index, index === 0 ? 1 : 2 + index),
    ),
    equip: {
      weapon: gear(500, 100),
      armor: null,
      helmet: null,
    },
  };
}

const itemDrop = (item: InventoryItem): LootDrop => ({
  id: 900,
  x: 12,
  y: 10,
  kind: "item",
  amount: 0,
  bob: 0,
  item,
});

test("full-bag pickup replaces the weakest eligible item and protects the selected item", () => {
  const player = fullHero();
  const incoming = gear(900, 30);
  const result = resolveLootPickup({
    loot: itemDrop(incoming),
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: true,
    selectedBagUid: 0,
    claimedPuzzleRewards: [],
  });
  assert.equal(result.event, "auto-sell-replaced");
  assert.equal(result.keep, false);
  assert.equal(result.item?.uid, 900);
  assert.equal(result.sold?.uid, 1);
  assert.equal(player.bag.length, BAG_CAPACITY);
  assert.equal(player.bag[1].uid, 900);
  assert.equal(player.gold, 6);
});

test("full-bag pickup sells weaker incoming eligible gear but leaves protected gear on the ground", () => {
  const player = fullHero();
  const weak = resolveLootPickup({
    loot: itemDrop(gear(901, 0)),
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: true,
    selectedBagUid: null,
    claimedPuzzleRewards: [],
  });
  assert.equal(weak.event, "auto-sold-incoming");
  assert.equal(weak.keep, false);
  assert.equal(player.bag.length, BAG_CAPACITY);
  const rare = { ...gear(902, 200), rarity: "rare" as const };
  const protectedResult = resolveLootPickup({
    loot: itemDrop(rare),
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: true,
    selectedBagUid: null,
    claimedPuzzleRewards: [],
  });
  assert.equal(protectedResult.event, "bag-full");
  assert.equal(protectedResult.keep, true);
});

test("non-gear pickups retain manual potion caps and relic claims", () => {
  const player = fullHero();
  player.potHp = 5;
  const fullPotion = resolveLootPickup({
    loot: { id: 1, x: 12, y: 10, kind: "hp", amount: 10, bob: 0 },
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: false,
    selectedBagUid: null,
    claimedPuzzleRewards: [],
  });
  assert.equal(fullPotion.event, "potion-full");
  assert.equal(fullPotion.keep, true);

  const claimed = [2];
  const duplicate = resolveLootPickup({
    loot: { id: 2, x: 12, y: 10, kind: "relic", amount: 25, bob: 0, puzzleDepth: 2 },
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: false,
    selectedBagUid: null,
    claimedPuzzleRewards: claimed,
  });
  assert.equal(duplicate.event, "duplicate-relic");
  assert.equal(duplicate.persist, true);
});

test("a Warlock seal is consumed and invokes the stair-unlock callback", () => {
  const player = fullHero();
  let activated = false;
  const result = resolveLootPickup({
    loot: { id: 901, x: 12, y: 10, kind: "seal", amount: 0, bob: 0 },
    playerX: 12,
    playerY: 10,
    hero: player,
    autoSellEnabled: false,
    selectedBagUid: null,
    claimedPuzzleRewards: [],
    onSeal: () => { activated = true; },
  });
  assert.equal(result.event, "seal");
  assert.equal(result.keep, false);
  assert.equal(result.persist, true);
  assert.equal(activated, true);
});
