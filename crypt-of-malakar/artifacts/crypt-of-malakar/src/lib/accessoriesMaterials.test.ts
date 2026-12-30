import assert from "node:assert/strict";
import test from "node:test";
import { getItemArtCell } from "./itemArt";
import {
  createMaterialItem,
  rollItem,
  type MaterialId,
} from "./inventory/itemGeneration";
import { createEnemyKillRewards } from "./inventory/lootRewards";
import { resolveLootPickup } from "./inventory/lootPickup";
import { gearSellValue, storeLoot, sumEquippedGearStats } from "./gearComparison";
import { calculateGearAffixTotals } from "./gearAffixes";
import { applyDraggedItemDrop, unequipStoredGear } from "./inventory/bagActions";
import { readSave, SAVE_KEY, writeSave, type SaveStorage } from "./saveGame";
import type { InventoryHero, InventoryItem } from "./inventory/types";

test("new accessories and materials map to their uploaded icon cells", () => {
  const accessories = [
    ["amulet", "Bone Charm", 0, 0],
    ["amulet", "Soul Locket", 0, 1],
    ["amulet", "Moss Pendant", 0, 2],
    ["amulet", "Sunfire Amulet", 0, 3],
    ["ring", "Tarnished Band", 1, 0],
    ["ring", "Grave Signet", 1, 1],
    ["ring", "Thorn Ring", 1, 2],
    ["ring", "Storm Loop", 1, 3],
    ["boots", "Worn Boots", 2, 0],
    ["boots", "Crypt Treads", 2, 1],
    ["boots", "Trail Boots", 2, 2],
    ["boots", "Windrunner Boots", 2, 3],
  ] as const;
  for (const [slot, name, row, column] of accessories) {
    assert.deepEqual(
      getItemArtCell({ slot, name, base: name }),
      { sheet: "accessories", row, column },
      name,
    );
  }

  const materials: Array<[MaterialId, number, number]> = [
    ["Bone Dust", 0, 0],
    ["Slime Gel", 0, 1],
    ["Bat Wing", 0, 2],
    ["Goblin Tooth", 0, 3],
    ["Wolf Fang", 1, 0],
    ["Boar Tusk", 1, 1],
    ["Wisp Essence", 1, 2],
    ["Ogre Hide", 1, 3],
  ];
  for (const [name, row, column] of materials) {
    assert.deepEqual(
      getItemArtCell({ slot: "material", kind: "material", name, base: name }),
      { sheet: "materials", row, column },
      name,
    );
  }
});

test("accessory rolls are class-neutral, keep their signature affix, and use the existing stat scale", () => {
  const firstAccessoryRoll = (selection: number) => {
    let call = 0;
    return rollItem(1, () => call++ === 0 ? selection : 0.5, "arcanist");
  };
  const amulet = firstAccessoryRoll(0.71);
  const ring = firstAccessoryRoll(0.72);
  const boots = firstAccessoryRoll(0.9);

  assert.equal(amulet.slot, "amulet");
  assert.equal(amulet.classId, undefined);
  assert.equal(amulet.base, "Soul Locket");
  assert.ok(amulet.affixes?.includes("arcane"));
  assert.equal(ring.slot, "ring");
  assert.equal(boots.slot, "boots");
  assert.equal(boots.classId, undefined);
});

test("materials stack in the bag and sell for the catalog price per item", () => {
  const stack = createMaterialItem("Bone Dust", 2);
  const pickup = createMaterialItem("Bone Dust", 3);
  const bag: InventoryItem[] = [stack];

  assert.equal(storeLoot(bag, pickup), true);
  assert.equal(bag.length, 1);
  assert.equal(bag[0]?.count, 5);
  assert.equal(gearSellValue(bag[0]!), 15);

  const hero: InventoryHero = {
    gold: 0,
    bag,
    equip: {
      weapon: null,
      armor: null,
      helmet: null,
      amulet: null,
      ring: null,
      boots: null,
    },
  };
  const result = resolveLootPickup({
    loot: {
      id: 1,
      x: 10,
      y: 10,
      kind: "item",
      amount: 0,
      bob: 0,
      item: createMaterialItem("Bone Dust"),
    },
    playerX: 10,
    playerY: 10,
    hero,
    autoSellEnabled: false,
    selectedBagUid: null,
    claimedPuzzleRewards: [],
  });
  assert.equal(result.event, "item");
  assert.equal(hero.bag[0]?.count, 6);
});

test("all three accessory slots equip, unequip, sell and survive save reloads", () => {
  const storageMap = new Map<string, string>();
  const storage: SaveStorage = {
    getItem: (key) => storageMap.get(key) ?? null,
    setItem: (key, value) => { storageMap.set(key, value); },
    removeItem: (key) => { storageMap.delete(key); },
  };
  const accessorySlots = ["amulet", "ring", "boots"] as const;
  const accessories = accessorySlots.map((slot, index) => ({
    uid: 500 + index,
    slot,
    name: `Test ${slot}`,
    base: `Test ${slot}`,
    rarity: "common" as const,
    atk: index + 1,
    def: index,
    hp: index * 2,
  }));
  const hero = {
    gold: 0,
    bag: [...accessories],
    equip: {
      weapon: null,
      armor: null,
      helmet: null,
      amulet: null,
      ring: null,
      boots: null,
    },
  };

  for (const item of accessories) {
    const equipTarget = item.slot;
    const result = applyDraggedItemDrop(
      hero,
      { item, from: "bag" },
      equipTarget,
      0,
      item.uid,
      24,
    );
    assert.equal(result.kind, "changed");
    assert.equal(hero.equip[equipTarget]?.uid, item.uid);
    assert.equal(unequipStoredGear(hero, equipTarget, 24), true);
    assert.equal(hero.equip[equipTarget], null);
    assert.ok(hero.bag.some((candidate) => candidate.uid === item.uid));
  }

  for (const item of accessories) {
    hero.equip[item.slot] = item;
    hero.bag = hero.bag.filter((candidate) => candidate.uid !== item.uid);
  }
  const material = createMaterialItem("Bat Wing", 4);
  hero.bag.push(material);
  const sold = applyDraggedItemDrop(
    hero,
    { item: material, from: "bag" },
    "sell",
    0,
    material.uid,
    24,
  );
  assert.equal(sold.sold?.uid, material.uid);
  assert.equal(hero.gold, 20);
  assert.equal(hero.bag.some((candidate) => candidate.uid === material.uid), false);

  const saveState = {
    completed: false,
    updating: false,
    villageOpen: true,
    walkableVillage: true,
    depth: 1,
    hero: {
      ...hero,
      level: 1,
      xp: 0,
      nextXp: 20,
      maxHp: 30,
      maxMp: 10,
      hp: 30,
      mp: 10,
      dmg: 6,
      x: 20,
      y: 24,
      classId: "warrior" as const,
    },
  };
  writeSave(saveState, storage);
  const saved = readSave({ storage });
  assert.deepEqual(
    [saved?.amulet?.base, saved?.ring?.base, saved?.boots?.base],
    accessories.map((item) => item.base),
    "the equipped accessories persist",
  );
  assert.equal(saved?.gold, 20);

  storage.setItem(SAVE_KEY, JSON.stringify({ gold: 5, depth: 1 }));
  const legacy = readSave({ storage });
  assert.equal(legacy?.amulet ?? null, null);
  assert.equal(legacy?.ring ?? null, null);
  assert.equal(legacy?.boots ?? null, null);
});

test("monster rewards add the listed material drops without replacing normal drops", () => {
  const reward = createEnemyKillRewards({
    nextId: 1,
    x: 40,
    y: 50,
    gold: 2,
    goldBonus: 0,
    depth: 1,
    classId: "warrior",
    gearPity: 0,
    enemyKind: "slime",
    random: () => 0,
  });
  assert.ok(reward.loot.some((drop) => drop.kind === "gold"));
  assert.ok(reward.loot.some((drop) => drop.item?.kind !== "material"));
  assert.ok(reward.loot.some(
    (drop) => drop.item?.kind === "material" && drop.item.base === "Slime Gel",
  ));
});

test("equipped accessory stats are included in total gear bonuses", () => {
  const totals = sumEquippedGearStats({
    weapon: { uid: 1, slot: "weapon", name: "Wand", rarity: "common", atk: 2, def: 0, hp: 0, mp: 20 },
    armor: null,
    helmet: null,
    amulet: { uid: 2, slot: "amulet", name: "Charm", rarity: "common", atk: 1, def: 2, hp: 10 },
    ring: { uid: 3, slot: "ring", name: "Band", rarity: "common", atk: 3, def: 0, hp: 0 },
    boots: { uid: 4, slot: "boots", name: "Boots", rarity: "common", atk: 0, def: 1, hp: 4 },
  });
  assert.deepEqual(totals, { atk: 6, def: 3, hp: 14, mp: 20 });

  const affixes = calculateGearAffixTotals([
    { slot: "amulet", name: "Arcane Amulet", affixes: ["arcane"] },
    { slot: "ring", name: "Quick Ring", affixes: ["quick"] },
  ]);
  assert.equal(affixes.mpRestoreBonus, 0.25);
  assert.equal(affixes.cooldownReduction, 0.08);
});
