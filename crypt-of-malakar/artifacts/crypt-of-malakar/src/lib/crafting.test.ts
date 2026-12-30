import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canReforgeAffix,
  craftRecipe,
  getCraftingRecipeStatus,
  reforgeAffix,
  type CraftedAccessorySlot,
} from "./crafting";
import type { InventoryHero, InventoryItem } from "./inventory/types";

function makeHero(gold = 500): InventoryHero {
  return {
    gold,
    bag: [],
    equip: {
      weapon: null,
      armor: null,
      helmet: null,
      amulet: null,
      ring: null,
      boots: null,
      gloves: null,
    },
  } as unknown as InventoryHero;
}

function material(uid: number, name: string, count: number): InventoryItem {
  return {
    uid,
    slot: "material",
    kind: "material",
    name,
    base: name,
    count,
    rarity: "common",
    atk: 0,
    def: 0,
    hp: 0,
  };
}

test("crafting checks recipe costs and consumes materials and gold only on success", () => {
  const hero = makeHero(100);
  hero.bag.push(material(1, "Bone Dust", 2), material(2, "Slime Gel", 1));
  const missing = getCraftingRecipeStatus(hero, "ironskin-tonic");
  assert.equal(missing.canCraft, true);
  assert.equal(missing.reason, null);

  const crafted = craftRecipe({
    hero,
    recipeId: "ironskin-tonic",
    classId: "warrior",
    depth: 1,
    random: () => 0.5,
  });
  assert.equal(crafted.ok, true);
  assert.equal(hero.gold, 90);
  assert.equal(hero.bag.length, 1);
  assert.equal(hero.bag[0]?.name, "Ironskin Tonic");
  assert.equal(hero.bag[0]?.count, 1);
});

test("accessory crafts use the selected slot, class lock, area, and minimum rarity", () => {
  const hero = makeHero(500);
  hero.bag.push(
    material(1, "Bone Dust", 4),
    material(2, "Slime Gel", 3),
    material(3, "Bat Wing", 2),
  );
  const slot: CraftedAccessorySlot = "gloves";
  const result = craftRecipe({
    hero,
    recipeId: "crypt-accessory",
    accessorySlot: slot,
    classId: "ranger",
    depth: 2,
    mapCatalogVersion: 8,
    random: () => 0.25,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.slot, "gloves");
  assert.equal(result.item.classId, "ranger");
  assert.equal(result.item.rarity, "magic");
  assert.equal(hero.gold, 440);
  assert.equal(hero.bag.length, 1);
});

test("the Warden's Charm recipe stays locked until its commission unlocks it", () => {
  const hero = makeHero(500);
  hero.bag.push(
    material(1, "Wisp Essence", 2),
    material(2, "Ogre Hide", 1),
    material(3, "Boar Tusk", 4),
  );
  assert.deepEqual(getCraftingRecipeStatus(hero, "warden-charm").reason, "locked");
  const lockedCraft = craftRecipe({
    hero,
    recipeId: "warden-charm",
    accessorySlot: "ring",
    classId: "warrior",
    depth: 8,
    random: () => 0.5,
  });
  assert.deepEqual(lockedCraft, { ok: false, reason: "locked" });
  assert.equal(hero.gold, 500);
  assert.equal(hero.bag.length, 3);

  const status = getCraftingRecipeStatus(hero, "warden-charm", ["warden-charm"]);
  assert.equal(status.canCraft, true);
  const crafted = craftRecipe({
    hero,
    recipeId: "warden-charm",
    accessorySlot: "ring",
    classId: "warrior",
    depth: 8,
    unlockedRecipeIds: ["warden-charm"],
    random: () => 0.5,
  });
  assert.equal(crafted.ok, true);
  if (!crafted.ok) return;
  assert.equal(crafted.item.rarity, "epic");
  assert.equal(crafted.item.slot, "ring");
  assert.equal(hero.gold, 280);
});

test("a full bag disables a gear craft without spending its ingredients", () => {
  const hero = makeHero(500);
  hero.bag.push(
    material(1, "Bone Dust", 5),
    material(2, "Slime Gel", 4),
    material(3, "Bat Wing", 3),
  );
  while (hero.bag.length < 24) {
    hero.bag.push(material(100 + hero.bag.length, "Unused Part", 1));
  }
  const before = structuredClone({ gold: hero.gold, bag: hero.bag });
  assert.deepEqual(getCraftingRecipeStatus(hero, "crypt-accessory"), {
    canCraft: false,
    reason: "bag",
    materials: {
      "Bone Dust": 5,
      "Slime Gel": 4,
      "Bat Wing": 3,
      "Unused Part": 21,
    },
  });
  const result = craftRecipe({
    hero,
    recipeId: "crypt-accessory",
    accessorySlot: "boots",
    classId: "warrior",
    depth: 1,
    random: () => 0.5,
  });
  assert.deepEqual(result, { ok: false, reason: "bag" });
  assert.deepEqual({ gold: hero.gold, bag: hero.bag }, before);
});

test("reforging replaces one chosen affix without duplicates and charges once", () => {
  const hero = makeHero(150);
  hero.bag.push(
    material(1, "Wisp Essence", 3),
    material(2, "Ogre Hide", 1),
    {
      uid: 3,
      slot: "weapon",
      name: "Swift Rusted Sword",
      base: "Rusted Sword",
      rarity: "rare",
      atk: 4,
      def: 0,
      hp: 0,
      affixes: ["swift", "keen"],
    },
  );
  assert.equal(canReforgeAffix(hero, 3, "swift"), true);
  const replacement = reforgeAffix({
    hero,
    uid: 3,
    affix: "swift",
    random: () => 0,
  });
  assert.ok(replacement);
  const reforged = hero.bag.find((item) => item.uid === 3)!;
  assert.equal(reforged.affixes?.includes("keen"), true);
  assert.equal(reforged.affixes?.includes("swift"), false);
  assert.equal(new Set(reforged.affixes).size, reforged.affixes?.length);
  assert.equal(hero.gold, 50);
  assert.equal(hero.bag.length, 1);
});

test("reforge rejects missing costs and affixes that are not on the selected item", () => {
  const hero = makeHero(100);
  hero.bag.push({
    uid: 4,
    slot: "armor",
    name: "Sturdy Cloth",
    base: "Cloth",
    rarity: "rare",
    atk: 0,
    def: 2,
    hp: 3,
      affixes: ["vampiric"],
  });
  assert.equal(canReforgeAffix(hero, 4, "vampiric"), false);
  assert.equal(canReforgeAffix(hero, 4, "swift"), false);
  assert.equal(reforgeAffix({ hero, uid: 4, affix: "swift", random: () => 0 }), null);
  assert.equal(hero.gold, 100);
});
