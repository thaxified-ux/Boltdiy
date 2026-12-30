import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyDuskwatcherBonus,
  applyEventideKillRestore,
  bulwarkDamageReductionPercent,
  malakarsEdgeHeal,
  resolveMalakarsEdgeHit,
  shouldStaffSpellBeFree,
  windpiercerTargetCount,
} from "./legendaryEffects";

test("Malakar's Edge doubles every fifth valid hit and heals three percent of max HP", () => {
  let hitCount = 0;
  for (let hit = 1; hit <= 4; hit += 1) {
    const result = resolveMalakarsEdgeHit(10, hitCount, true);
    hitCount = result.hitCount;
    assert.equal(result.damage, 10);
    assert.equal(result.triggered, false);
  }
  const fifth = resolveMalakarsEdgeHit(10, hitCount, true);
  assert.equal(fifth.hitCount, 5);
  assert.equal(fifth.damage, 20);
  assert.equal(fifth.triggered, true);
  assert.equal(malakarsEdgeHeal(100), 3);
  assert.equal(resolveMalakarsEdgeHit(10, 5, false).hitCount, 5);
});

test("Bulwark activates only below thirty percent health", () => {
  assert.equal(bulwarkDamageReductionPercent(true, 29, 100), 0.25);
  assert.equal(bulwarkDamageReductionPercent(true, 30, 100), 0);
  assert.equal(bulwarkDamageReductionPercent(false, 10, 100), 0);
});

test("Staff of Hollow Star has a twenty percent free-spell chance", () => {
  assert.equal(shouldStaffSpellBeFree(true, () => 0.199), true);
  assert.equal(shouldStaffSpellBeFree(true, () => 0.2), false);
  let rolled = false;
  assert.equal(shouldStaffSpellBeFree(false, () => { rolled = true; return 0; }), false);
  assert.equal(rolled, false);
});

test("Windpiercer adds one target and Duskwatcher boosts the next attack by forty percent", () => {
  assert.equal(windpiercerTargetCount(1, true), 2);
  assert.equal(windpiercerTargetCount(3, true), 4);
  assert.equal(windpiercerTargetCount(1, false), 1);
  assert.equal(applyDuskwatcherBonus(10, true), 14);
  assert.equal(applyDuskwatcherBonus(10, false), 10);
});

test("Robes of Eventide restore five MP and reduce current cooldowns by ten percent", () => {
  assert.deepEqual(applyEventideKillRestore(4, 20, [10, 5, 1], true), {
    mp: 9,
    cooldowns: [9, 4.5, 0.9],
  });
  assert.deepEqual(applyEventideKillRestore(20, 20, [1], true), {
    mp: 20,
    cooldowns: [0.9],
  });
  assert.deepEqual(applyEventideKillRestore(4, 20, [10], false), {
    mp: 4,
    cooldowns: [10],
  });
});
