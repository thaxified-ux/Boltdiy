import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GEAR_PITY_MAX_PERCENT,
  NORMAL_GEAR_DROP_CHANCE,
  NORMAL_POTION_DROP_CHANCE,
  advanceGearPityAfterMiss,
  affixRerollCost,
  generateChangedStock,
  normalizeGearPity,
  paidShrineBlessingCost,
  rarityWeightsForDepth,
  resetGearPity,
  restoreGearPity,
  rollEnemyRewardPlan,
  rollGearRarity,
  rollNormalEnemyDrop,
  rollPotionDrop,
  stockRefreshCost,
} from "./lootDrops";

test("normal enemy bonus drops use one roll with 70/18/12 base odds", () => {
  const counts = { "gold-only": 0, potion: 0, gear: 0 };
  for (let i = 0; i < 100_000; i += 1) {
    const roll = (i + 0.5) / 100_000;
    counts[rollNormalEnemyDrop(() => roll, 0).kind] += 1;
  }
  assert.deepEqual(counts, {
    "gold-only": 70_000,
    potion: 18_000,
    gear: 12_000,
  });
  assert.equal(NORMAL_GEAR_DROP_CHANCE, 0.12);
  assert.equal(NORMAL_POTION_DROP_CHANCE, 0.18);
});

test("gear pity rises on misses, caps at +18%, and resets after gear", () => {
  assert.equal(advanceGearPityAfterMiss(0), 1);
  assert.equal(advanceGearPityAfterMiss(17), GEAR_PITY_MAX_PERCENT);
  assert.equal(advanceGearPityAfterMiss(18), GEAR_PITY_MAX_PERCENT);
  assert.equal(normalizeGearPity(-5), 0);
  assert.equal(normalizeGearPity(99), 18);
  assert.equal(normalizeGearPity(undefined), 0);
  assert.equal(resetGearPity(), 0);
  assert.deepEqual(rollNormalEnemyDrop(() => 0, 18), {
    kind: "gear",
    gearChance: 0.3,
    nextGearPity: 0,
  });
  assert.equal(rollNormalEnemyDrop(() => 0.31, 18).kind, "potion");
});

test("old saves without a pity field load it as zero", () => {
  const oldSave = { gold: 45, depth: 3 };
  assert.deepEqual(restoreGearPity(oldSave), {
    gold: 45,
    depth: 3,
    gearLuck: 0,
  });
  assert.equal(restoreGearPity({ gearLuck: 9 }).gearLuck, 9);
});

test("champions guarantee rare gear and bosses guarantee epic gear without a normal gear roll", () => {
  for (const depth of [1, 3, 7, 10]) {
    const champion = rollEnemyRewardPlan(
      () => 0.99,
      { champion: true },
      18,
    );
    const boss = rollEnemyRewardPlan(
      () => 0.99,
      { boss: true },
      18,
    );
    assert.equal(champion.gearFloor, "rare");
    assert.equal(champion.nextGearPity, 0);
    assert.equal(boss.gearFloor, "epic");
    assert.equal(boss.nextGearPity, 0);
    assert.ok(["rare", "epic", "legendary"].includes(
      rollGearRarity(depth, () => 0, "rare"),
    ));
    assert.ok(["epic", "legendary"].includes(
      rollGearRarity(depth, () => 0, "epic"),
    ));
  }
});

test("small slime splits keep gold-only drops while advancing gear pity", () => {
  assert.deepEqual(
    rollEnemyRewardPlan(
      () => {
        throw new Error("small slimes must not roll a potion or gear");
      },
      { smallSlime: true },
      4,
    ),
    { potion: false, gearFloor: null, nextGearPity: 5 },
  );
});

test("rarity improves smoothly by depth without changing gear-drop frequency", () => {
  const d1 = rarityWeightsForDepth(1);
  const d2 = rarityWeightsForDepth(2);
  const d7 = rarityWeightsForDepth(7);
  const d8 = rarityWeightsForDepth(8);
  assert.equal(d1.reduce((sum, weight) => sum + weight, 0), 1);
  assert.equal(d8[0], 0.55);
  assert.ok(d2[0] < d1[0]);
  assert.ok(d8[0] < d7[0]);
  assert.ok(d8.slice(2).reduce((sum, weight) => sum + weight, 0) >
    d7.slice(2).reduce((sum, weight) => sum + weight, 0));
  assert.ok(Math.abs(d8.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-12);
  assert.ok(Math.abs(d8[0] - 0.55) < 1e-12);
  const oldCatalogPeak = rarityWeightsForDepth(7, 4);
  const oldCatalogPostPeak = rarityWeightsForDepth(8, 4);
  assert.equal(oldCatalogPeak[0], 0.55);
  assert.equal(oldCatalogPostPeak[0], 0.545);
});

test("new rarity progression reaches its peak on D8 without a D7 jump", () => {
  const d6 = rarityWeightsForDepth(6);
  const d7 = rarityWeightsForDepth(7);
  const d8 = rarityWeightsForDepth(8);
  assert.ok(d6[0] > d7[0] && d7[0] > d8[0]);
  assert.ok(d8.slice(2).reduce((sum, weight) => sum + weight, 0) >
    d7.slice(2).reduce((sum, weight) => sum + weight, 0));
});

test("opening D9-D12 preserves the original Crypt and Wilds drop curve", () => {
  for (let depth = 1; depth <= 8; depth += 1) {
    assert.deepEqual(rarityWeightsForDepth(depth, 7), rarityWeightsForDepth(depth, 5));
  }
  assert.ok(
    rarityWeightsForDepth(9, 7).slice(1).reduce((sum, weight) => sum + weight, 0) >
      rarityWeightsForDepth(8, 7).slice(1).reduce((sum, weight) => sum + weight, 0),
  );
});

test("champion and boss guaranteed gear does not change the normal potion chance", () => {
  assert.equal(rollPotionDrop(() => 0.179999), true);
  assert.equal(rollPotionDrop(() => 0.18), false);
});

test("gold sinks scale by depth from their requested depth-one prices", () => {
  assert.equal(affixRerollCost(1), 80);
  assert.equal(affixRerollCost(10), 260);
  assert.equal(stockRefreshCost(1), 50);
  assert.equal(stockRefreshCost(10), 140);
  assert.equal(paidShrineBlessingCost(1), 120);
  assert.equal(paidShrineBlessingCost(10), 300);
});

test("refresh stock retries if a reroll reproduces the same visible offers", () => {
  const original = [
    { uid: 1, name: "Worn Axe", rarity: "common", atk: 2, def: 0, hp: 0 },
    { uid: 2, name: "Plain Mail", rarity: "common", atk: 0, def: 1, hp: 0 },
  ];
  let calls = 0;
  const refreshed = generateChangedStock(original, () => {
    calls += 1;
    return calls === 1
      ? original.map((offer) => ({ ...offer, uid: offer.uid! + 10 }))
      : [
          { uid: 21, name: "Grim Axe", rarity: "rare", atk: 4, def: 0, hp: 4 },
          { uid: 22, name: "Sturdy Hood", rarity: "magic", atk: 0, def: 2, hp: 0 },
        ];
  });
  assert.equal(calls, 2);
  assert.notDeepEqual(refreshed.map(({ name }) => name), original.map(({ name }) => name));
});
