import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BAG_CAPACITY,
  autoSellPowerScore,
  compareGear,
  equipStoredGear,
  gearSellValue,
  planFullBagAutoSell,
  planMerchantPurchase,
  purchaseMerchantGear,
  storeLoot,
  type GearItem,
} from "./gearComparison";

const weapon = (uid: number, atk = 10, def = 1, hp = 2): GearItem => ({
  uid, slot: "weapon", name: `Sword ${uid}`, rarity: "common", atk, def, hp,
});

const equipment = {
  weapon: weapon(900, 100, 20, 100),
  armor: { ...weapon(901), slot: "armor" as const, def: 100 },
  helmet: { ...weapon(902), slot: "helmet" as const, def: 100 },
};

test("gear comparison shows positive, negative and unchanged stat differences", () => {
  assert.deepEqual(compareGear(weapon(2, 16, 0, 2), weapon(1)), {
    attack: 6, defense: -1, maxHealth: 0, maxMana: 0, criticalChance: 0,
  });
  assert.deepEqual(compareGear(weapon(2), null), {
    attack: 10, defense: 1, maxHealth: 2, maxMana: 0, criticalChance: 0,
  });
});

test("merchant preview is read-only; confirmation buys once without equipping", () => {
  const item = weapon(2, 16);
  const hero = { gold: 100, bag: [] as GearItem[], equip: { ...equipment } };
  const stock = [item];
  const before = structuredClone({ hero, stock });
  assert.equal(planMerchantPurchase(hero, item, 40, false, null).blockedReason, null);
  assert.deepEqual({ hero, stock }, before);
  assert.deepEqual(purchaseMerchantGear(hero, stock, item.uid, 40, false, null), { item, sold: null });
  assert.equal(hero.gold, 60);
  assert.deepEqual(hero.bag, [item]);
  assert.deepEqual(hero.equip, before.hero.equip);
  assert.equal(stock.length, 0);
  assert.equal(purchaseMerchantGear(hero, stock, item.uid, 40, false, null), null);
  assert.equal(hero.gold, 60, "stale or double confirmation must not charge twice");
});

test("merchant confirmation rechecks affordability and bag space", () => {
  const item = weapon(99);
  const hero = { gold: 39, bag: [] as GearItem[], equip: { ...equipment } };
  const stock = [item];
  assert.equal(planMerchantPurchase(hero, item, 40, false, null).blockedReason, "Not enough gold");
  assert.equal(purchaseMerchantGear(hero, stock, item.uid, 40, false, null), null);
  assert.equal(hero.gold, 39);
  hero.gold = 40;
  hero.bag = Array.from({ length: BAG_CAPACITY }, (_, uid) => weapon(uid));
  const before = structuredClone({ hero, stock });
  assert.match(planMerchantPurchase(hero, item, 40, false, null).blockedReason!, /Bag full/);
  assert.equal(purchaseMerchantGear(hero, stock, item.uid, 40, false, null), null);
  assert.deepEqual({ hero, stock }, before);
  hero.bag.pop();
  assert.ok(purchaseMerchantGear(hero, stock, item.uid, 40, false, null));
  assert.equal(hero.gold, 0, "exactly enough gold should be accepted");
  assert.equal(hero.bag.length, BAG_CAPACITY);
});

test("merchant auto-sale is previewed and only executed on explicit purchase", () => {
  const hero = {
    gold: 100,
    bag: Array.from({ length: BAG_CAPACITY }, (_, uid) => weapon(uid, 1, 0, 0)),
    equip: { ...equipment },
  };
  const item = weapon(999, 9, 0, 0);
  const stock = [item];
  const before = structuredClone(hero);
  assert.equal(planMerchantPurchase(hero, item, 40, true, null).sale?.kind, "replace");
  assert.deepEqual(hero, before);
  const result = purchaseMerchantGear(hero, stock, item.uid, 40, true, null);
  assert.equal(result?.sold?.uid, 0);
  assert.equal(hero.gold, 62);
  assert.equal(hero.bag.length, BAG_CAPACITY);
  assert.deepEqual(hero.equip, before.equip);
  const weaker = weapon(1000, 0, 0, 0);
  assert.equal(planMerchantPurchase(hero, weaker, 10, true, null).sale?.kind, "sell-incoming");
  assert.equal(purchaseMerchantGear(hero, [weaker], weaker.uid, 10, true, null)?.sold, weaker);
  assert.equal(hero.gold, 54);
  assert.equal(hero.bag.length, BAG_CAPACITY);
  const protectedItem = { ...weapon(1001), rarity: "rare" as const };
  assert.equal(purchaseMerchantGear(hero, [protectedItem], protectedItem.uid, 10, true, null), null);
  assert.equal(hero.gold, 54);
});

test("picking up loot keeps equipment unchanged until explicit equip", () => {
  const previous = weapon(1);
  const item = weapon(2, 25);
  const equipment = { weapon: previous, armor: null, helmet: null };
  const bag: GearItem[] = [];
  assert.equal(storeLoot(bag, item), true);
  assert.equal(equipment.weapon, previous);
  assert.deepEqual(bag, [item]);
  assert.equal(equipStoredGear(bag, equipment, item.uid), true);
  assert.equal(equipment.weapon, item);
  assert.deepEqual(bag, [previous]);
});

test("full bags reject new loot without selling or deleting existing gear", () => {
  const bag = Array.from({ length: BAG_CAPACITY }, (_, index) => weapon(index));
  const original = [...bag];
  assert.equal(BAG_CAPACITY, 24);
  assert.equal(storeLoot(bag, weapon(99)), false);
  assert.deepEqual(bag, original);
});

test("the twenty-fourth slot accepts loot and the next pickup is rejected", () => {
  const bag = Array.from({ length: BAG_CAPACITY - 1 }, (_, index) => weapon(index));
  assert.equal(bag.length, 23);
  assert.equal(storeLoot(bag, weapon(23)), true);
  assert.equal(bag.length, 24);
  assert.equal(storeLoot(bag, weapon(24)), false);
  assert.equal(bag.length, 24);
});

test("equipping from a full bag preserves the limit and swaps only the matching slot", () => {
  const bag = Array.from({ length: BAG_CAPACITY }, (_, index) => weapon(index));
  const previous = weapon(99);
  const armor = { ...weapon(100), slot: "armor" as const };
  const equipment = { weapon: previous, armor, helmet: null };
  assert.equal(equipStoredGear(bag, equipment, 0), true);
  assert.equal(bag.length, BAG_CAPACITY);
  assert.equal(equipment.weapon.uid, 0);
  assert.equal(equipment.armor, armor);
  assert.ok(bag.includes(previous));
  assert.equal(equipStoredGear(bag, equipment, -1), false);
  assert.equal(bag.length, BAG_CAPACITY);
});

test("full-bag auto-sell replaces only the weakest unprotected item when incoming gear is stronger", () => {
  const bag = Array.from({ length: BAG_CAPACITY }, (_, index) =>
    weapon(index, index === 0 ? 0 : 4 + index),
  );
  const incoming = weapon(999, 30, 0, 0);

  const plan = planFullBagAutoSell(bag, incoming, equipment, 0);

  assert.equal(plan.kind, "replace");
  if (plan.kind !== "replace") return;
  assert.equal(plan.index, 1, "the selected item must be excluded from sale");
  assert.equal(plan.sold.uid, 1);
});

test("full-bag auto-sell sells an incoming weaker item instead of removing a stored item", () => {
  const bag = Array.from({ length: BAG_CAPACITY }, (_, index) => weapon(index, 5 + index));
  const incoming = weapon(999, 1, 0, 0);

  assert.deepEqual(planFullBagAutoSell(bag, incoming, equipment, null), {
    kind: "sell-incoming",
  });
  assert.equal(gearSellValue(weapon(1, 4, 2, 4)), 14);
});

test("rarity weights contribute to auto-sell score while rare and higher incoming gear is protected", () => {
  const common = weapon(1, 8, 0, 0);
  const magic = { ...weapon(2, 7, 0, 0), rarity: "magic" as const };
  const rare = { ...weapon(3, 7, 0, 0), rarity: "rare" as const };
  const epic = { ...weapon(4, 7, 0, 0), rarity: "epic" as const };
  const legendary = { ...weapon(5, 7, 0, 0), rarity: "legendary" as const };

  assert.ok(autoSellPowerScore(magic) > autoSellPowerScore(common));
  for (const incoming of [rare, epic, legendary]) {
    assert.deepEqual(planFullBagAutoSell([weapon(10, 1)], incoming, equipment, null), {
      kind: "blocked",
    });
  }
});

test("auto-sell protects upgrades, new slots, selected gear, and bags with no sellable items", () => {
  const weakBag = [weapon(1, 1)];
  assert.deepEqual(
    planFullBagAutoSell(weakBag, weapon(2, 101, 20, 100), equipment, null),
    { kind: "blocked" },
  );
  assert.deepEqual(
    planFullBagAutoSell(weakBag, weapon(2, 1, 0, 0), { ...equipment, weapon: null }, null),
    { kind: "blocked" },
  );

  const allProtected: GearItem[] = [
    { ...weapon(1), rarity: "rare" },
    weapon(2, 1),
  ];
  assert.deepEqual(
    planFullBagAutoSell(allProtected, weapon(3, 1, 0, 0), equipment, 2),
    { kind: "blocked" },
  );
});
