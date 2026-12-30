import assert from "node:assert/strict";
import test from "node:test";
import {
  BASE_PLAYER_WALK_SPEED,
  PLAYER_CLASSES,
  applySkillChoice,
  availableSkillChoices,
  classGearBase,
  getPlayerClass,
  legacyWarriorSkillRanks,
  migrateArcanistSkillRanks,
  rankedSkillStats,
  remainingSkillChoiceCapacity,
  restorePendingSkillChoices,
  skillRank,
} from "./playerClasses";

test("each class has its own loot gear pools", () => {
  assert.deepEqual(Object.keys(PLAYER_CLASSES).sort(), ["arcanist", "ranger", "warrior"]);
  for (const playerClass of Object.values(PLAYER_CLASSES)) {
    assert.equal(playerClass.skills.length, 3);
    for (const wilds of [false, true]) {
      const gear = playerClass.gear[wilds ? "wilds" : "crypt"];
      if (playerClass.id === "ranger") {
        assert.equal(gear.weapon.length, 6);
        assert.equal(gear.armor.length, 6);
        assert.deepEqual(gear.helmet, ["Scout Hood", "Hunter Hood", "Stalker Cowl", "Warden Hood"]);
        assert.deepEqual(
          gear.boots,
          wilds ? ["Thornstep Boots", "Hawkfeather Boots"] : ["Scout Boots", "Shadowstalker Boots"],
        );
        assert.deepEqual(gear.gloves, [wilds ? "Thornstep Bracers" : "Scout Bracers"]);
        assert.equal(classGearBase("ranger", wilds, "weapon", 0), wilds ? "Willow Bow" : "Worn Shortbow");
        assert.equal(classGearBase("ranger", wilds, "armor", 99), wilds ? "Worldroot Leathers" : "Gravewarden Leathers");
        assert.equal(classGearBase("ranger", wilds, "helmet", 99), "Warden Hood");
        assert.equal(classGearBase("ranger", wilds, "boots", 0), gear.boots[0]);
        assert.equal(classGearBase("ranger", wilds, "boots", 99), gear.boots[1]);
        continue;
      }
      if (playerClass.id === "arcanist") {
        const expected = wilds
          ? {
              weapon: ["Root Wand", "Willow Staff", "Storm Scepter", "Wildwood Rod", "Sunfire Staff", "Thornlord's Scepter"],
              armor: ["Mossweave Robe", "Wildwood Wraps", "Stormcaller Robe", "Sunfire Vestment", "Thornweave Robe", "Worldroot Mantle"],
              helmet: ["Moss Cowl", "Wildwood Hood", "Storm Circlet", "Sunfire Crown", "Thornweave Hood", "Worldroot Crown"],
              boots: ["Mossweave Slippers", "Starwalker Slippers"],
              gloves: ["Starwalker Wraps"],
            }
          : {
              weapon: ["Ash Wand", "Crypt Scepter", "Bone Staff", "Soul Rod", "Grave Scepter", "Malakar's Staff"],
              armor: ["Apprentice Robe", "Ashen Wraps", "Cryptweave Robe", "Soulbound Vestment", "Gravecaller Robe", "Malakar's Mantle"],
              helmet: ["Dust Cowl", "Apprentice Hood", "Bone Circlet", "Soulseer Crown", "Gravecaller Hood", "Malakar's Crown"],
              boots: ["Apprentice Slippers", "Tombweaver Slippers"],
              gloves: ["Apprentice Wraps"],
            };
        assert.deepEqual(gear, expected);
        assert.equal(classGearBase("arcanist", wilds, "weapon", 0), expected.weapon[0]);
        assert.equal(classGearBase("arcanist", wilds, "armor", 99), expected.armor.at(-1));
        assert.equal(classGearBase("arcanist", wilds, "helmet", 99), expected.helmet.at(-1));
        assert.equal(classGearBase("arcanist", wilds, "boots", 0), expected.boots[0]);
        assert.equal(classGearBase("arcanist", wilds, "boots", 99), expected.boots[1]);
        assert.equal(classGearBase("arcanist", wilds, "gloves", 0), expected.gloves[0]);
        continue;
      }
      assert.deepEqual(gear.weapon, ["Iron Sword"]);
      const expectedArmor = ["Leather Vest", "Chain Mail", "Iron Plate"];
      assert.deepEqual(gear.armor, expectedArmor);
      const expectedHelmets = ["Cloth Hood", "Leather Cap", "Chain Coif", "Iron Helm"];
      assert.deepEqual(gear.helmet, expectedHelmets);
      assert.deepEqual(
        gear.boots,
        wilds
          ? ["Ironbark Sabatons", "Sunforged Sabatons"]
          : ["Recruit Greaves", "Gravewarden Greaves"],
      );
      assert.deepEqual(gear.gloves, [wilds ? "Sunforged Gauntlets" : "Recruit Gauntlets"]);
      assert.equal(classGearBase(playerClass.id, wilds, "weapon", 0), "Iron Sword");
      assert.equal(classGearBase(playerClass.id, wilds, "armor", -5), "Leather Vest");
      assert.equal(classGearBase(playerClass.id, wilds, "armor", 0), "Leather Vest");
      assert.equal(classGearBase(playerClass.id, wilds, "armor", 1), "Chain Mail");
      assert.equal(
        classGearBase(playerClass.id, wilds, "armor", 2),
        "Iron Plate",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "armor", 99),
        "Iron Plate",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "helmet", 0),
        "Cloth Hood",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "helmet", 1),
        "Leather Cap",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "helmet", 2),
        "Chain Coif",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "helmet", 99),
        "Iron Helm",
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "boots", 0),
        gear.boots[0],
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "boots", 99),
        gear.boots[1],
      );
      assert.equal(
        classGearBase(playerClass.id, wilds, "gloves", 0),
        gear.gloves[0],
      );
    }
  }
});

test("all playable classes have a 62 px/s base walking speed", () => {
  for (const playerClass of Object.values(PLAYER_CLASSES)) {
    assert.equal(BASE_PLAYER_WALK_SPEED * playerClass.moveMultiplier, 62);
  }
});

test("new characters can unlock and improve class skills up to rank three", () => {
  const firstChoices = availableSkillChoices("ranger", {});
  assert.equal(firstChoices.length, 3);
  assert.ok(firstChoices.every((choice) => choice.nextRank === 1));

  let ranks = applySkillChoice("ranger", {}, firstChoices[0]);
  assert.ok(ranks);
  assert.equal(skillRank(ranks, firstChoices[0].skillId), 1);

  ranks = applySkillChoice("ranger", ranks, { ...firstChoices[0], nextRank: 2 });
  assert.equal(skillRank(ranks, firstChoices[0].skillId), 2);
  ranks = applySkillChoice("ranger", ranks, { ...firstChoices[0], nextRank: 3 });
  assert.equal(skillRank(ranks, firstChoices[0].skillId), 3);
  assert.equal(applySkillChoice("ranger", ranks, { ...firstChoices[0], nextRank: 4 }), null);
});

test("remaining skill reward capacity accounts for choices already applied", () => {
  assert.equal(remainingSkillChoiceCapacity("warrior", {}), 9);
  assert.equal(remainingSkillChoiceCapacity("warrior", {
    whirlwind: 3,
    charge: 2,
    soulNova: 1,
  }), 3);
  assert.equal(remainingSkillChoiceCapacity("warrior", {
    whirlwind: 3,
    charge: 3,
    soulNova: 3,
  }), 0);
});

test("missing pending skill choices are restored from level and spent ranks", () => {
  assert.equal(restorePendingSkillChoices("ranger", {}, 2, undefined), 1);
  assert.equal(restorePendingSkillChoices("ranger", { piercingShot: 1 }, 3, 0), 1);
  assert.equal(restorePendingSkillChoices("ranger", {}, 3, 2), 2);
  assert.equal(
    restorePendingSkillChoices("warrior", legacyWarriorSkillRanks(), 2, 0),
    0,
    "legacy starting ranks must not create duplicate choices",
  );
  assert.equal(
    restorePendingSkillChoices(
      "ranger",
      { piercingShot: 3, evasiveRoll: 3, arrowVolley: 2 },
      10,
      5,
    ),
    1,
    "recovery is capped by choices the class can still spend",
  );
});

test("skill ranks improve power and slightly reduce mana cost and cooldown", () => {
  const skill = PLAYER_CLASSES.arcanist.skills[0];
  const rankOne = rankedSkillStats(skill, 1);
  const rankThree = rankedSkillStats(skill, 3);
  assert.ok(rankThree.damageMultiplier > rankOne.damageMultiplier);
  assert.ok(rankThree.mp < rankOne.mp);
  assert.ok(rankThree.cooldown < rankOne.cooldown);
  assert.ok(rankThree.splashRadius! > rankOne.splashRadius!);
});

test("Arcanist skill set and legacy ranks migrate to Fireball and Grave Wave", () => {
  assert.deepEqual(PLAYER_CLASSES.arcanist.skills.map(({ id, action, mp, cooldown, damageMultiplier }) =>
    ({ id, action, mp, cooldown, damageMultiplier })),
  [
    { id: "fireball", action: "fireball", mp: 5, cooldown: 1.5, damageMultiplier: 1.4 },
    { id: "blink", action: "blink", mp: 6, cooldown: 3.2, damageMultiplier: 0 },
    { id: "graveWave", action: "wave", mp: 10, cooldown: 6, damageMultiplier: 2.2 },
  ]);
  assert.deepEqual(
    migrateArcanistSkillRanks({ arcaneBolt: 2, soulNova: 1, blink: 3 }),
    { blink: 3, fireball: 2, graveWave: 1 },
  );
  assert.deepEqual(
    migrateArcanistSkillRanks({ arcaneBolt: 1, fireball: 3, soulNova: 2, graveWave: 1 }),
    { fireball: 3, graveWave: 2 },
  );
});

test("unknown class data safely resolves to Warrior for old saves", () => {
  assert.equal(getPlayerClass("missing").id, "warrior");
  assert.deepEqual(
    Object.values(legacyWarriorSkillRanks()).sort(),
    [1, 1, 1],
  );
});
