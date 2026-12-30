import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buyMerchantPotion,
  refreshMerchantOffers,
  rerollSelectedGearAffixes,
} from "./merchantServices";
import type { InventoryHero, InventoryItem } from "./types";

const rareItem: InventoryItem = {
  uid: 1,
  slot: "weapon",
  name: "Vampiric Axe",
  base: "Axe",
  rarity: "rare",
  atk: 8,
  def: 0,
  hp: 8,
  affixes: ["vampiric"],
};

function hero(): InventoryHero {
  return {
    gold: 200,
    bag: [{ ...rareItem }],
    equip: { weapon: null, armor: null, helmet: null },
    potHp: 0,
    potMp: 0,
  };
}

test("merchant potion purchase checks funds and capacity before changing inventory", () => {
  const player = hero();
  assert.equal(buyMerchantPotion(player, "potHp", 30), true);
  assert.equal(player.gold, 170);
  assert.equal(player.potHp, 1);
  player.potMp = 5;
  assert.equal(buyMerchantPotion(player, "potMp", 40), false);
  assert.equal(player.gold, 170);
});

test("merchant refresh charges the scaled cost and persists offers to the active stall", () => {
  const player = hero();
  const first = { ...rareItem };
  const next = { ...rareItem, uid: 2, name: "Keen Axe" };
  const state = {
    hero: player,
    shop: { stock: [first] },
    shopTile: 16,
    villageService: "merchant",
    villageMerchantStock: [first],
    merchantStocks: {},
  };
  assert.equal(refreshMerchantOffers(state, 1, () => [next]), true);
  assert.equal(player.gold, 150);
  assert.deepEqual(state.shop.stock, [next]);
  assert.deepEqual(state.villageMerchantStock, [next]);
  const legacyState = {
    ...state,
    shop: { stock: [next] },
    shopTile: 22,
    villageService: null,
  };
  assert.equal(refreshMerchantOffers(legacyState, 1, () => [first]), true);
  assert.deepEqual(legacyState.merchantStocks["22"], [first]);
});

test("merchant refresh does not roll or mutate stock when gold is short", () => {
  const player = hero();
  player.gold = 49;
  const oldStock = [{ ...rareItem }];
  const state = {
    hero: player,
    shop: { stock: oldStock },
    shopTile: 16,
    merchantStocks: {} as Record<string, InventoryItem[]>,
  };
  let rolls = 0;
  assert.equal(refreshMerchantOffers(state, 1, () => {
    rolls += 1;
    return [];
  }), false);
  assert.equal(rolls, 0);
  assert.equal(player.gold, 49);
  assert.deepEqual(state.shop.stock, oldStock);
});

test("smith reroll charges the current depth price and keeps the item's base stats and rarity", () => {
  const player = hero();
  const rerolled = rerollSelectedGearAffixes({
    hero: player,
    selectedUid: 1,
    depth: 1,
    villageHubVersion: 1,
    villageService: "smith",
    legacyShopOpen: false,
    random: () => 0.99,
  });
  assert.ok(rerolled);
  assert.equal(player.gold, 120);
  assert.equal(rerolled?.uid, rareItem.uid);
  assert.equal(rerolled?.rarity, rareItem.rarity);
  assert.equal(rerolled?.atk, rareItem.atk);
  assert.equal(rerolled?.base, rareItem.base);
  assert.equal(rerolled?.affixes?.length, 1);

  const wrongService = hero();
  const before = structuredClone(wrongService);
  assert.equal(rerollSelectedGearAffixes({
    hero: wrongService,
    selectedUid: 1,
    depth: 1,
    villageHubVersion: 1,
    villageService: "merchant",
    legacyShopOpen: false,
    random: () => 0.5,
  }), null);
  assert.deepEqual(wrongService, before);
});
