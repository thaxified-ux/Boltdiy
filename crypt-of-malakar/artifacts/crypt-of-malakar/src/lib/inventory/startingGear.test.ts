import assert from "node:assert/strict";
import test from "node:test";
import { artKeyFor } from "../../components/itemIcons";
import {
  createArcanistStartingKit,
  createRangerStartingKit,
  createWarriorStartingKit,
  CLASS_BOOT_CATALOG,
  getArmorDefense,
  getStartingGearForRun,
  rollItem,
} from "./itemGeneration";
import { getItemDisplayName } from "./itemNames";
import { classGearBase, PLAYER_CLASSES } from "../playerClasses";
import { CLASS_ACCESSORY_CATALOG } from "./itemGeneration";
import { getAreaThemeKey } from "../areaDefinitions";
import { rollShopStock } from "./merchantLogic";

test("fresh classes start with empty equipment and Arcanist gear is not auto-equipped", () => {
  assert.deepEqual(getStartingGearForRun("warrior", null), {
    armor: null,
    helmet: null,
  });

  assert.deepEqual(getStartingGearForRun("ranger", null), {
    armor: null,
    helmet: null,
  });

  assert.deepEqual(getStartingGearForRun("arcanist", null), {
    armor: null,
    helmet: null,
  });
});

test("a new Arcanist kit contains its three marked common items in the bag", () => {
  const kit = createArcanistStartingKit();
  assert.deepEqual(kit.map(({ name, base, slot, atk, def, hp, rarity, affixes, classId, isNew }) => ({
    name, base, slot, atk, def, hp, rarity, affixes, classId, isNew,
  })), [
    {
      name: "Ash Wand", base: "Ash Wand", slot: "weapon", atk: 2, def: 0, hp: 0,
      rarity: "common", affixes: [], classId: "arcanist", isNew: true,
    },
    {
      name: "Apprentice Robe", base: "Apprentice Robe", slot: "armor", atk: 0, def: 1, hp: 0,
      rarity: "common", affixes: [], classId: "arcanist", isNew: true,
    },
    {
      name: "Apprentice Hat", base: "Apprentice Hat", slot: "helmet", atk: 0, def: 1, hp: 0,
      rarity: "common", affixes: [], classId: "arcanist", isNew: true,
    },
  ]);
  assert.equal(artKeyFor(kit[2]!), "wizardhat");
});

test("a new Ranger kit contains the three requested marked common items", () => {
  const kit = createRangerStartingKit();
  assert.deepEqual(kit.map(({ name, base, slot, atk, def, hp, rarity, affixes, classId, isNew }) => ({
    name,
    base,
    slot,
    atk,
    def,
    hp,
    rarity,
    affixes,
    classId,
    isNew,
  })), [
    {
      name: "Worn Shortbow",
      base: "Worn Shortbow",
      slot: "weapon",
      atk: 2,
      def: 0,
      hp: 0,
      rarity: "common",
      affixes: [],
      classId: "ranger",
      isNew: true,
    },
    {
      name: "Scout Leathers",
      base: "Scout Leathers",
      slot: "armor",
      atk: 0,
      def: 1,
      hp: 0,
      rarity: "common",
      affixes: [],
      classId: "ranger",
      isNew: true,
    },
    {
      name: "Scout Hood",
      base: "Scout Hood",
      slot: "helmet",
      atk: 0,
      def: 1,
      hp: 0,
      rarity: "common",
      affixes: [],
      classId: "ranger",
      isNew: true,
    },
  ]);
  assert.equal(new Set(kit.map(({ uid }) => uid)).size, 3, "each starter item gets a fresh UID");
});

test("an existing Ranger save retains its selected armor and helmet", () => {
  const armor = {
    uid: 901,
    slot: "armor" as const,
    name: "Worldroot Leathers",
    base: "Worldroot Leathers",
    rarity: "rare" as const,
    atk: 0,
    def: 8,
    hp: 0,
    affixes: [],
    classId: "ranger" as const,
  };
  const helmet = {
    uid: 902,
    slot: "helmet" as const,
    name: "Warden Hood",
    base: "Warden Hood",
    rarity: "epic" as const,
    atk: 0,
    def: 5,
    hp: 4,
    affixes: [],
    classId: "ranger" as const,
  };

  assert.deepEqual(getStartingGearForRun("ranger", { armor, helmet }), { armor, helmet });
  assert.deepEqual(getStartingGearForRun("ranger", { armor, helmet: null }), {
    armor,
    helmet: null,
  });
});

test("the Warrior receives an Iron Sword and Cloth as common, marked starter items", () => {
  const kit = createWarriorStartingKit();
  assert.deepEqual(kit.map(({ name, slot, rarity, isNew }) => ({
    name,
    slot,
    rarity,
    isNew,
  })), [
    { name: "Iron Sword", slot: "weapon", rarity: "common", isNew: true },
    { name: "Cloth", slot: "armor", rarity: "common", isNew: true },
  ]);
  assert.deepEqual(kit.map(({ atk, def, hp, affixes, classId }) => ({
    atk,
    def,
    hp,
    affixes,
    classId,
  })), [
    { atk: 2, def: 0, hp: 0, affixes: [], classId: "warrior" },
    { atk: 0, def: 1, hp: 0, affixes: [], classId: "warrior" },
  ]);
  assert.equal(kit.some(({ slot }) => slot === "helmet"), false);
});

test("rolled loot uses each class's own configured armor, weapons and loose helmets", () => {
  for (const classId of ["warrior", "ranger", "arcanist"] as const) {
    for (const depth of [1, 5]) {
      let seed = 731 + depth;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x1_0000_0000;
      };
      const observedSlots = new Set<string>();
      for (let index = 0; index < 120; index += 1) {
        const item = rollItem(depth, random, classId);
        observedSlots.add(item.slot);
        assert.ok(item.name.endsWith(item.base ?? ""));
        if (item.slot === "weapon") {
          if (classId === "ranger") {
            assert.ok(PLAYER_CLASSES.ranger.gear[getAreaThemeKey(depth)].weapon.includes(item.base ?? ""));
          } else if (classId === "arcanist") {
            assert.ok(PLAYER_CLASSES.arcanist.gear[getAreaThemeKey(depth)].weapon.includes(item.base ?? ""));
          } else assert.equal(item.base, "Iron Sword");
        } else if (item.slot === "helmet") {
          assert.ok(
            (classId === "ranger"
              ? PLAYER_CLASSES.ranger.gear[getAreaThemeKey(depth)].helmet
              : classId === "warrior"
                ? ["Cloth Hood", "Leather Cap", "Chain Coif", "Iron Helm"]
                : PLAYER_CLASSES.arcanist.gear[getAreaThemeKey(depth)].helmet).includes(item.base ?? ""),
          );
        } else if (item.slot === "armor") {
          const allowedArmor = classId === "warrior"
            ? ["Leather Vest", "Chain Mail", "Iron Plate"]
            : classId === "ranger"
              ? PLAYER_CLASSES.ranger.gear[getAreaThemeKey(depth)].armor
              : PLAYER_CLASSES.arcanist.gear[getAreaThemeKey(depth)].armor;
          assert.ok(allowedArmor.includes(item.base ?? ""));
          assert.notEqual(item.base, "Cloth", "Cloth is a blacksmith starter item, not a drop");
        } else if (item.slot === "boots" && item.classId) {
          assert.equal(item.classId, classId);
          assert.ok(
            PLAYER_CLASSES[classId].gear[getAreaThemeKey(depth)].boots.includes(item.base ?? ""),
            "class-locked boots match the current class and region",
          );
        } else if (item.slot === "gloves") {
          assert.equal(item.classId, classId);
          assert.ok(
            PLAYER_CLASSES[classId].gear[getAreaThemeKey(depth)].gloves.includes(item.base ?? ""),
            "class-locked gloves match the current class and region",
          );
        } else {
          assert.ok(["amulet", "ring", "boots"].includes(item.slot));
          const classAccessory = CLASS_ACCESSORY_CATALOG.find(
            (entry) => entry.name === item.base,
          );
          assert.equal(
            item.classId,
            classAccessory ? classId : undefined,
            "only the matching class can roll its class accessory",
          );
        }
      }
      assert.deepEqual(
        [...observedSlots].sort(),
        ["amulet", "armor", "boots", "gloves", "helmet", "ring", "weapon"],
      );
    }
  }
});

test("class boots use their class and region catalog, rarity scaling, and signature affixes", () => {
  const forceClassBoot = (
    depth: number,
    classId: "warrior" | "ranger" | "arcanist",
    rarity: "common" | "rare",
  ) => {
    let calls = 0;
    return rollItem(
      depth,
      () => {
        if (calls++ < 2) {
          return 0.999999;
        }
        return 0;
      },
      classId,
      rarity,
    );
  };

  for (const classId of ["warrior", "ranger", "arcanist"] as const) {
    for (const { area, depth } of [
      { area: "crypt" as const, depth: 1 },
      { area: "wilds" as const, depth: 5 },
    ]) {
      const baseList = PLAYER_CLASSES[classId].gear[area].boots;
      const commonBoot = forceClassBoot(depth, classId, "common");
      const rareBoot = forceClassBoot(depth, classId, "rare");
      const expectedBase = baseList[0];
      const expectedRareBase = baseList[1];
      const expectedSignature = CLASS_BOOT_CATALOG.find(
        (entry) => entry.classId === classId && entry.name === expectedRareBase,
      )!.signatures;

      assert.equal(commonBoot.slot, "boots");
      assert.equal(commonBoot.classId, classId);
      assert.equal(commonBoot.base, expectedBase);
      assert.deepEqual(
        commonBoot.affixes,
        CLASS_BOOT_CATALOG.find(
          (entry) => entry.classId === classId && entry.name === expectedBase,
        )!.signatures,
      );
      assert.equal(rareBoot.slot, "boots");
      assert.equal(rareBoot.classId, classId);
      assert.equal(rareBoot.base, expectedRareBase);
      assert.ok(expectedSignature.every((affix) => rareBoot.affixes?.includes(affix)));
      assert.equal(
        new Set(rareBoot.affixes).size,
        rareBoot.affixes?.length,
        "rolled affixes do not duplicate a signature affix",
      );
      assert.ok(
        rareBoot.atk > commonBoot.atk ||
          rareBoot.def > commonBoot.def ||
          rareBoot.hp > commonBoot.hp,
        "higher tier and rarity increase at least one stat",
      );
    }
  }
});

test("merchant stock only offers class boots for its class and current region", () => {
  for (const classId of ["warrior", "ranger", "arcanist"] as const) {
    for (const { area, depth } of [
      { area: "crypt" as const, depth: 1 },
      { area: "wilds" as const, depth: 5 },
    ]) {
      let seed = depth * 97 + classId.length;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x1_0000_0000;
      };
      const stock = Array.from({ length: 50 }, () =>
        rollShopStock(depth, classId, undefined, random),
      ).flat();
      const classBoots = stock.filter(
        (item) => item.slot === "boots" && item.classId !== undefined,
      );
      assert.ok(classBoots.length > 0, `${classId} ${area} merchant stock includes class boots`);
      for (const item of classBoots) {
        assert.equal(item.classId, classId);
        assert.ok(PLAYER_CLASSES[classId].gear[area].boots.includes(item.base ?? ""));
      }
    }
  }
});

test("Warrior helmet drops use the existing rarity roll and tier-scaled DEF/HP", () => {
  const samples = [
    { base: "Cloth Hood", depth: 1, rarity: "common" as const, defBonus: 0, hpBonus: 1 },
    { base: "Leather Cap", depth: 1, rarity: "rare" as const, defBonus: 1, hpBonus: 2 },
    { base: "Chain Coif", depth: 1, rarity: "epic" as const, defBonus: 2, hpBonus: 3 },
    { base: "Iron Helm", depth: 3, rarity: "epic" as const, defBonus: 3, hpBonus: 4 },
  ];
  const rarityTier = { common: 0, magic: 1, rare: 2, epic: 3, legendary: 4 };

  for (const sample of samples) {
    let first = true;
    const item = rollItem(
      sample.depth,
      () => {
        if (first) {
          first = false;
          return 0.55;
        }
        return 0;
      },
      "warrior",
      sample.rarity,
    );
    const rolledTier = rarityTier[item.rarity];
    assert.equal(item.slot, "helmet");
    assert.equal(item.base, sample.base);
    assert.equal(item.classId, "warrior");
    assert.equal(
      item.def,
      Math.max(1, Math.floor(
        (1 + Math.floor((sample.depth - 1 + rolledTier) / 1.4) + rolledTier * 2) * 0.45,
      )) + sample.defBonus,
    );
    assert.equal(
      item.hp,
      (rolledTier >= 2 ? rolledTier * 4 : 0) + sample.hpBonus,
    );
  }
});

test("Warrior helmet names reuse pixel-art helmet icons", () => {
  assert.equal(artKeyFor({
    slot: "helmet",
    rarity: "common",
    name: "Cloth Hood",
    base: "Cloth Hood",
    classId: "warrior",
  }), "hood");
  assert.equal(artKeyFor({
    slot: "helmet",
    rarity: "magic",
    name: "Leather Cap",
    base: "Leather Cap",
    classId: "warrior",
  }), "cap");
  assert.equal(artKeyFor({
    slot: "helmet",
    rarity: "rare",
    name: "Chain Coif",
    base: "Chain Coif",
    classId: "warrior",
  }), "helm");
  assert.equal(artKeyFor({
    slot: "helmet",
    rarity: "epic",
    name: "Iron Helm",
    base: "Iron Helm",
    classId: "warrior",
  }), "helm");
});

test("Iron Plate is available to Warriors from tier four and has 25% higher defense scaling", () => {
  assert.equal(classGearBase("warrior", false, "armor", 1), "Chain Mail");
  assert.equal(classGearBase("warrior", false, "armor", 2), "Iron Plate");
  assert.equal(classGearBase("ranger", false, "armor", 2), "Boneweave Tunic");

  const fixedPower = 40;
  const chainMailDefense = getArmorDefense("Chain Mail", fixedPower);
  const ironPlateDefense = getArmorDefense("Iron Plate", fixedPower);
  assert.equal(ironPlateDefense / chainMailDefense, 1.25);
});

test("loading an old run never grants starter gear or replaces saved equipment", () => {
  assert.deepEqual(getStartingGearForRun("warrior", {}), {
    armor: null,
    helmet: null,
  });

  const oldArmor = {
    uid: 8,
    slot: "armor" as const,
    name: "Worn Rags",
    rarity: "common" as const,
    atk: 0,
    def: 1,
    hp: 0,
  };
  const oldHelmet = {
    uid: 9,
    slot: "helmet" as const,
    name: "Old Hood",
    rarity: "common" as const,
    atk: 0,
    def: 1,
    hp: 0,
  };
  const loaded = getStartingGearForRun("arcanist", {
    armor: oldArmor,
    helmet: oldHelmet,
  });
  assert.equal(loaded.armor, oldArmor);
  assert.equal(loaded.helmet, oldHelmet);

  const loadedWarrior = getStartingGearForRun("warrior", {
    armor: oldArmor,
    helmet: oldHelmet,
  });
  assert.equal(loadedWarrior.armor, oldArmor);
  assert.equal(loadedWarrior.helmet, oldHelmet);
});

test("legacy Rags items display as Cloth without changing their saved identity", () => {
  assert.equal(getItemDisplayName({ name: "Rags", base: "Rags" }), "Cloth");
  assert.equal(getItemDisplayName({ name: "Worn Rags", base: "Rags" }), "Worn Cloth");
  assert.equal(getItemDisplayName({ name: "Ancient Rags" }), "Ancient Cloth");
  assert.equal(getItemDisplayName({ name: "Cloth", base: "Cloth" }), "Cloth");
  assert.equal(getItemDisplayName({ name: "Leather Vest", base: "Leather Vest" }), "Leather Vest");
});

