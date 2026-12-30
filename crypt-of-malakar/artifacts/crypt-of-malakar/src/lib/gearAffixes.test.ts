import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BELLKEEPERS_ECHO_EFFECT,
  calculateGearAffixTotals,
  cooldownWithAffixes,
  damageAfterWarding,
  goldFromKillWithAffixes,
  migrateSavedGearAffixes,
  normalizeItemAffixes,
  isBellkeepersEcho,
  rerollItemAffixes,
  restoreMpWithAffixes,
  rollCriticalDamage,
  rollGearAffixes,
  uniqueGearEffect,
} from "./gearAffixes";

test("rarity rolls one, two, or three distinct affixes", () => {
  assert.equal(rollGearAffixes("common", () => 0).length, 0);
  assert.equal(rollGearAffixes("magic", () => 0).length, 0);
  assert.equal(rollGearAffixes("rare", () => 0).length, 1);
  const epic = rollGearAffixes("epic", () => 0.1);
  assert.equal(epic.length, 2);
  assert.equal(new Set(epic).size, 2);
  const legendary = rollGearAffixes("legendary", () => 0.1);
  assert.equal(legendary.length, 3);
  assert.equal(new Set(legendary).size, 3);
});

test("equipped affixes stack and the requested percentage caps are enforced", () => {
  const totals = calculateGearAffixTotals([
    { name: "Vampiric Keen Axe", affixes: ["vampiric", "keen", "arcane", "swift", "fortune", "warding", "quick"] },
    { name: "Keen Chain Mail", affixes: ["vampiric", "keen", "arcane", "swift", "fortune", "warding", "quick"] },
    { name: "Keen Crown", affixes: ["vampiric", "keen", "arcane", "swift", "fortune", "warding", "quick"] },
  ]);
  assert.equal(totals.lifesteal, 0.12);
  assert.equal(totals.critChance, 0.18);
  assert.equal(totals.mpRestoreBonus, 0.75);
  assert.equal(totals.moveSpeed, 0.18);
  assert.equal(totals.goldBonus, 0.3);
  assert.equal(totals.damageReduction, 3);
  assert.equal(totals.cooldownReduction, 0.24);

  const capped = calculateGearAffixTotals(Array.from({ length: 6 }, () => ({
    name: "gear",
    affixes: ["vampiric", "keen", "swift", "fortune", "quick"] as const,
  })));
  assert.equal(capped.lifesteal, 0.12);
  assert.equal(capped.critChance, 0.3);
  assert.equal(capped.moveSpeed, 0.2);
  assert.equal(capped.goldBonus, 0.5);
  assert.equal(capped.cooldownReduction, 0.3);
});

test("old gear derives known affixes from its prefix, including nested saved floors", () => {
  const oldSave: any = {
    gold: 12,
    depth: 2,
    weapon: { name: "Vampiric Axe", rarity: "rare" },
    bag: [{ name: "Keen Shortbow", rarity: "magic" }],
    floors: {
      "1": {
        loot: [{ item: { name: "Quick Hood", rarity: "epic" } }],
        merchantStocks: { "99": [{ name: "Warding Mail", rarity: "rare" }] },
      },
    },
  };
  const migrated = migrateSavedGearAffixes(oldSave);
  assert.deepEqual(migrated.weapon.affixes, ["vampiric"]);
  assert.deepEqual(migrated.bag[0].affixes, ["keen"]);
  assert.deepEqual(migrated.floors["1"].loot[0].item.affixes, ["quick"]);
  assert.deepEqual(migrated.floors["1"].merchantStocks["99"][0].affixes, ["warding"]);
  assert.equal(normalizeItemAffixes({ name: "A plain sword" }).affixes, undefined);
});

test("affix reroll preserves item identity, base stats, and rarity", () => {
  const item = {
    uid: 77,
    slot: "weapon",
    name: "Vampiric Keen Axe",
    base: "Axe",
    rarity: "epic" as const,
    classId: "warrior",
    atk: 12,
    def: 2,
    hp: 8,
    affixes: ["vampiric", "keen"] as const,
  };
  const rerolled = rerollItemAffixes(item, () => 0.99);
  assert.equal(rerolled.uid, item.uid);
  assert.equal(rerolled.slot, item.slot);
  assert.equal(rerolled.rarity, item.rarity);
  assert.equal(rerolled.base, item.base);
  assert.equal(rerolled.atk, item.atk);
  assert.equal(rerolled.def, item.def);
  assert.equal(rerolled.hp, item.hp);
  assert.equal(rerolled.affixes.length, 2);
  assert.match(rerolled.name, /Axe$/);
  assert.notEqual(rerolled.name, item.name);
});

test("Bellkeeper's Echo is identified by its base name and describes its unique passive", () => {
  assert.equal(
    isBellkeepersEcho({ name: "Quick Bellkeeper's Echo", base: "Bellkeeper's Echo" }),
    true,
  );
  assert.equal(isBellkeepersEcho({ name: "Bone Charm", base: "Bone Charm" }), false);
  assert.equal(uniqueGearEffect({ name: "Bellkeeper's Echo" }), BELLKEEPERS_ECHO_EFFECT);
  assert.equal(uniqueGearEffect({ name: "Bone Charm" }), null);
});

test("crit, warding, mana, gold, and cooldown helpers preserve minimums and caps", () => {
  assert.deepEqual(rollCriticalDamage(9, 0.3, () => 0.29), { damage: 18, critical: true });
  assert.deepEqual(rollCriticalDamage(9, 0.3, () => 0.3), { damage: 9, critical: false });
  assert.equal(damageAfterWarding(7, 3), 4);
  assert.equal(damageAfterWarding(1, 3), 1);
  assert.equal(restoreMpWithAffixes(20, 0.25), 25);
  assert.equal(goldFromKillWithAffixes(10, 0.5), 15);
  assert.equal(cooldownWithAffixes(5, 0.3), 3.5);
});
