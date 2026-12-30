import assert from "node:assert/strict";
import test from "node:test";
import { gearSellValue, storeLoot, sumEquippedGearStats } from "../gearComparison";
import { calculateGearAffixTotals } from "../gearAffixes";
import {
  CLASS_ACCESSORY_CATALOG,
  CLASS_GLOVE_CATALOG,
  createConsumableItem,
  type ConsumableId,
  rollItem,
} from "./itemGeneration";
import {
  clearConsumableBuffs,
  setQuickConsumable,
  tickConsumableBuffs,
  useConsumable,
  useQuickConsumable,
} from "./consumables";
import { rollShopStock } from "./merchantLogic";
import { createChestRewards } from "./chestRewards";
import { createEnemyKillRewards } from "./lootRewards";
import { applyDraggedItemDrop } from "./bagActions";
import { readSave, SAVE_KEY, writeSave, type SaveStorage } from "../saveGame";

function sequence(values: number[]) {
  let index = 0;
  return () => values[index++] ?? 0.5;
}

test("each class can roll only its own gloves and class accessory", () => {
  for (const glove of CLASS_GLOVE_CATALOG.filter((item) => item.area === "crypt")) {
    const rolled = rollItem(
      1,
      sequence([0.9, 0.1, 0.5, 0.5, 0.5, 0.5, 0.5]),
      glove.classId,
    );
    assert.equal(rolled.slot, "gloves");
    assert.equal(rolled.classId, glove.classId);
    assert.equal(rolled.base, glove.name);
  }

  for (const accessory of CLASS_ACCESSORY_CATALOG) {
    const slotRoll = accessory.slot === "amulet" ? 0.65 : 0.75;
    const rolled = rollItem(
      1,
      sequence([slotRoll, 0.1, 0.5, 0.5, 0.5, 0.5, 0.5]),
      accessory.classId,
    );
    assert.equal(rolled.slot, accessory.slot);
    assert.equal(rolled.classId, accessory.classId);
    assert.equal(rolled.base, accessory.name);
  }
});

test("gloves and class accessories enforce their class lock and count toward stats", () => {
  const glove = {
    uid: 801,
    slot: "gloves" as const,
    name: "Recruit Gauntlets",
    base: "Recruit Gauntlets",
    classId: "warrior" as const,
    rarity: "common" as const,
    atk: 1,
    def: 2,
    hp: 0,
    affixes: ["fortune"] as const,
  };
  const ring = {
    uid: 802,
    slot: "ring" as const,
    name: "Oathband",
    base: "Oathband",
    classId: "warrior" as const,
    rarity: "common" as const,
    atk: 4,
    def: 2,
    hp: 0,
    affixes: ["vampiric"] as const,
  };
  const hero = {
    gold: 0,
    bag: [glove, ring],
    equip: {
      weapon: null, armor: null, helmet: null, amulet: null, ring: null,
      boots: null, gloves: null,
    },
  };
  assert.equal(
    applyDraggedItemDrop(hero, { item: glove, from: "bag" }, "gloves", 0, glove.uid, 24, "ranger").kind,
    "class-locked",
  );
  assert.equal(
    applyDraggedItemDrop(hero, { item: ring, from: "bag" }, "ring", 0, ring.uid, 24, "arcanist").kind,
    "class-locked",
  );
  assert.equal(
    applyDraggedItemDrop(hero, { item: glove, from: "bag" }, "gloves", 0, glove.uid, 24, "warrior").kind,
    "changed",
  );
  assert.deepEqual(sumEquippedGearStats(hero.equip), { atk: 1, def: 2, hp: 0, mp: 0 });
  assert.equal(calculateGearAffixTotals([hero.equip.gloves]).goldBonus, 0.1);
});

test("stacked consumables sell by unit and can be used from the bag or quick slot", () => {
  const first = createConsumableItem("Fury Brew", 2);
  const second = createConsumableItem("Fury Brew", 3);
  const tonic = createConsumableItem("Ironskin Tonic");
  const hero = {
    bag: [first],
    quickConsumableUid: null as number | null,
    consumableBuffs: {} as Partial<Record<"defense" | "attack" | "speed", number>>,
  };

  assert.equal(storeLoot(hero.bag, second), true);
  assert.equal(hero.bag[0]?.count, 5);
  assert.equal(gearSellValue(hero.bag[0]!), 75);
  assert.equal(setQuickConsumable(hero, first.uid), true);
  assert.equal(useQuickConsumable(hero), "Fury Brew");
  assert.equal(hero.bag[0]?.count, 4);
  assert.equal(hero.consumableBuffs.attack, 45);
  tickConsumableBuffs(hero, 10);
  assert.equal(hero.consumableBuffs.attack, 35);
  assert.equal(useQuickConsumable(hero), "Fury Brew");
  assert.equal(hero.consumableBuffs.attack, 45, "drinking again refreshes the timer");

  hero.bag.push(tonic);
  assert.equal(useConsumable(hero, tonic.uid), "Ironskin Tonic");
  assert.equal(hero.consumableBuffs.defense, 60);
  tickConsumableBuffs(hero, 60);
  assert.equal(hero.consumableBuffs.defense, undefined);
  clearConsumableBuffs(hero);
  assert.deepEqual(hero.consumableBuffs, {}, "death clears all active effects");
});

test("new equipment and timed buffs round-trip while old saves default cleanly", () => {
  const values = new Map<string, string>();
  const storage: SaveStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
  const gloves = {
    uid: 811,
    slot: "gloves" as const,
    name: "Recruit Gauntlets",
    base: "Recruit Gauntlets",
    classId: "warrior" as const,
    rarity: "common" as const,
    atk: 1,
    def: 2,
    hp: 0,
  };
  const brew = createConsumableItem("Fury Brew", 2);
  const state = {
    completed: false,
    updating: false,
    villageOpen: true,
    walkableVillage: true,
    depth: 1,
    hero: {
      gold: 0, x: 12, y: 12, level: 1, xp: 0, nextXp: 20, maxHp: 30,
      maxMp: 10, hp: 30, mp: 10, dmg: 6, classId: "warrior",
      equip: {
        weapon: null, armor: null, helmet: null, amulet: null, ring: null,
        boots: null, gloves,
      },
      bag: [brew],
      quickConsumableUid: brew.uid,
      consumableBuffs: { attack: 22 },
    },
  };
  writeSave(state, storage);
  const saved = readSave({ storage });
  assert.equal(saved?.gloves?.base, "Recruit Gauntlets");
  assert.equal(saved?.bag?.[0]?.count, 2);
  assert.equal(saved?.quickConsumableUid, brew.uid);
  assert.equal(saved?.consumableBuffs?.attack, 22);

  storage.setItem(SAVE_KEY, JSON.stringify({ gold: 5, depth: 1 }));
  const legacy = readSave({ storage });
  assert.equal(legacy?.gloves ?? null, null);
  assert.deepEqual(legacy?.consumableBuffs ?? {}, {});
});

test("chests, elites, and merchant stock can provide the three sale-only buffs", () => {
  const expected: ConsumableId[] = ["Ironskin Tonic", "Fury Brew", "Swiftstep Elixir"];
  const shop = rollShopStock(1, "warrior", undefined, () => 0);
  assert.ok(expected.every((name) => shop.some((item) => item.base === name)));

  const chest = createChestRewards({
    nextId: 1,
    x: 12,
    y: 18,
    depth: 1,
    classId: "warrior",
    bossChest: false,
    random: () => 0,
  });
  assert.ok(chest.loot.some((drop) => drop.item?.kind === "consumable"));

  const elite = createEnemyKillRewards({
    nextId: 50,
    x: 30,
    y: 40,
    gold: 1,
    goldBonus: 0,
    depth: 1,
    classId: "ranger",
    gearPity: 0,
    champion: true,
    random: () => 0,
  });
  assert.ok(elite.loot.some((drop) => drop.item?.kind === "consumable"));
});
