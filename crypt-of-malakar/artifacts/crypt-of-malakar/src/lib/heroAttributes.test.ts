import assert from "node:assert/strict";
import test from "node:test";
import {
  BASE_HERO_ATTRIBUTES,
  changeHeroAttribute,
  dexterityBonuses,
  grantHeroLevelPoints,
  migrateHeroStats,
  skillPowerBonus,
} from "./heroAttributes";

test("each gained level grants three spendable attribute points", () => {
  const hero = { statPoints: 0 };
  grantHeroLevelPoints(hero);
  grantHeroLevelPoints(hero);
  assert.equal(hero.statPoints, 6);
});

test("spending and undoing an attribute point immediately adjusts the matching stat", () => {
  const hero = {
    attributes: { ...BASE_HERO_ATTRIBUTES },
    statPoints: 3,
    dmg: 6,
    maxHp: 30,
    hp: 20,
    maxMp: 10,
    mp: 5,
  };
  assert.equal(changeHeroAttribute(hero, "str", 1), true);
  assert.deepEqual([hero.attributes.str, hero.dmg, hero.statPoints], [13, 7, 2]);
  assert.equal(changeHeroAttribute(hero, "str", -1), true);
  assert.deepEqual([hero.attributes.str, hero.dmg, hero.statPoints], [12, 6, 3]);
  assert.equal(changeHeroAttribute(hero, "vit", 1), true);
  assert.deepEqual([hero.maxHp, hero.hp], [34, 24]);
  assert.equal(changeHeroAttribute(hero, "int", 1), true);
  assert.deepEqual([hero.maxMp, hero.mp], [13, 8]);
});

test("legacy save migration preserves old derived stats and grants level-based points once", () => {
  const oldSave = { heroLevel: 8, maxHp: 72, maxMp: 25, dmg: 20 };
  const migrated = migrateHeroStats(oldSave as any);
  assert.equal(migrated.statPoints, 21);
  assert.deepEqual(migrated.attributes, BASE_HERO_ATTRIBUTES);
  assert.deepEqual(
    [oldSave.maxHp, oldSave.maxMp, oldSave.dmg],
    [72, 25, 20],
    "migration leaves legacy power values untouched",
  );
  const continued = migrateHeroStats({ ...oldSave, ...migrated, heroLevel: 8 } as any);
  assert.equal(continued.statPoints, 21);
});

test("dexterity and intelligence bonuses use the requested caps and baseline", () => {
  assert.deepEqual(dexterityBonuses(BASE_HERO_ATTRIBUTES), { moveSpeed: 0, critChance: 0 });
  assert.deepEqual(dexterityBonuses({ ...BASE_HERO_ATTRIBUTES, dex: 40 }), {
    moveSpeed: 0.2,
    critChance: 0.25,
  });
  assert.equal(skillPowerBonus(BASE_HERO_ATTRIBUTES), 0);
  assert.equal(skillPowerBonus({ ...BASE_HERO_ATTRIBUTES, int: 13 }), 0.1);
});
