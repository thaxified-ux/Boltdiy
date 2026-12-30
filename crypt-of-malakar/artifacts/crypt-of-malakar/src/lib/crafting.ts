import { affixPrefix, GEAR_AFFIXES, type GearAffixId } from "./gearAffixes";
import { getAreaBoundedDropDepth } from "./areaDefinitions";
import { rollCraftedClassAccessory, createConsumableItem } from "./inventory/itemGeneration";
import { BAG_CAPACITY, storeLoot } from "./gearComparison";
import type { PlayerClassId } from "./playerClasses";
import type { InventoryHero, InventoryItem } from "./inventory/types";

export type CraftingRecipeId =
  | "ironskin-tonic"
  | "fury-brew"
  | "swiftstep-elixir"
  | "crypt-accessory"
  | "wilds-accessory"
  | "warden-charm";
export type CraftedAccessorySlot = "boots" | "gloves" | "ring";
export type CraftingArea = "crypt" | "wilds";

export type CraftingRecipe = {
  id: CraftingRecipeId;
  name: string;
  result: "Ironskin Tonic" | "Fury Brew" | "Swiftstep Elixir" | "accessory";
  area?: CraftingArea;
  rarity?: "magic" | "rare" | "epic";
  materials: Readonly<Record<string, number>>;
  gold: number;
  unlockQuestId?: string;
};

export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  {
    id: "ironskin-tonic",
    name: "Ironskin Tonic",
    result: "Ironskin Tonic",
    materials: { "Bone Dust": 2, "Slime Gel": 1 },
    gold: 10,
  },
  {
    id: "fury-brew",
    name: "Fury Brew",
    result: "Fury Brew",
    materials: { "Goblin Tooth": 2, "Boar Tusk": 1 },
    gold: 15,
  },
  {
    id: "swiftstep-elixir",
    name: "Swiftstep Elixir",
    result: "Swiftstep Elixir",
    materials: { "Wolf Fang": 2, "Bat Wing": 1 },
    gold: 12,
  },
  {
    id: "crypt-accessory",
    name: "Crypt Accessory",
    result: "accessory",
    area: "crypt",
    rarity: "magic",
    materials: { "Bone Dust": 4, "Slime Gel": 3, "Bat Wing": 2 },
    gold: 60,
  },
  {
    id: "wilds-accessory",
    name: "Wilds Accessory",
    result: "accessory",
    area: "wilds",
    rarity: "rare",
    materials: { "Goblin Tooth": 4, "Wolf Fang": 3, "Boar Tusk": 2, "Wisp Essence": 1 },
    gold: 150,
  },
  {
    id: "warden-charm",
    name: "Warden's Charm",
    result: "accessory",
    area: "wilds",
    rarity: "epic",
    materials: { "Wisp Essence": 2, "Ogre Hide": 1, "Boar Tusk": 4 },
    gold: 220,
    unlockQuestId: "smith-wilds-hunt",
  },
];

export type CraftingResources = {
  gold: number;
  materials: Record<string, number>;
  bagSpace: boolean;
};

export function getCraftingResources(hero: Pick<InventoryHero, "gold" | "bag">): CraftingResources {
  const materials: Record<string, number> = {};
  for (const item of hero.bag) {
    if (item.kind !== "material" && item.slot !== "material") continue;
    const name = item.base ?? item.name;
    materials[name] = (materials[name] ?? 0) + Math.max(1, Math.floor(item.count ?? 1));
  }
  return {
    gold: hero.gold,
    materials,
    bagSpace: hero.bag.length < BAG_CAPACITY,
  };
}

function consumeMaterials(bag: InventoryItem[], required: Readonly<Record<string, number>>) {
  for (const [name, needed] of Object.entries(required)) {
    let remaining = needed;
    for (const item of bag) {
      if (
        remaining <= 0 ||
        (item.kind !== "material" && item.slot !== "material") ||
        (item.base ?? item.name) !== name
      ) continue;
      const count = Math.max(1, Math.floor(item.count ?? 1));
      const consumed = Math.min(count, remaining);
      item.count = count - consumed;
      remaining -= consumed;
    }
  }
  for (let index = bag.length - 1; index >= 0; index -= 1) {
    const item = bag[index]!;
    if ((item.kind === "material" || item.slot === "material") && (item.count ?? 0) <= 0) {
      bag.splice(index, 1);
    }
  }
}

function bagAfterIngredientUse(
  bag: readonly InventoryItem[],
  required: Readonly<Record<string, number>>,
): InventoryItem[] {
  const copy = bag.map((item) => ({ ...item }));
  consumeMaterials(copy, required);
  return copy;
}

function hasRoomForResult(
  bag: readonly InventoryItem[],
  recipe: CraftingRecipe,
  required: Readonly<Record<string, number>>,
): boolean {
  const afterIngredients = bagAfterIngredientUse(bag, required);
  if (recipe.result !== "accessory") {
    const stackName = recipe.result.toLowerCase();
    if (afterIngredients.some((item) =>
      (item.kind === "consumable" || item.slot === "consumable") &&
      (item.base ?? item.name).toLowerCase() === stackName,
    )) return true;
  }
  return afterIngredients.length < BAG_CAPACITY;
}

export function getCraftingRecipeStatus(
  hero: Pick<InventoryHero, "gold" | "bag">,
  recipeId: CraftingRecipeId,
  unlockedRecipeIds: readonly string[] = [],
): { canCraft: boolean; reason: "materials" | "gold" | "bag" | "locked" | null; materials: Record<string, number> } {
  const recipe = CRAFTING_RECIPES.find((entry) => entry.id === recipeId);
  if (!recipe) return { canCraft: false, reason: "materials", materials: {} };
  const resources = getCraftingResources(hero);
  if (recipe.unlockQuestId && !unlockedRecipeIds.includes(recipe.id)) {
    return { canCraft: false, reason: "locked", materials: resources.materials };
  }
  const hasMaterials = Object.entries(recipe.materials).every(
    ([name, needed]) => (resources.materials[name] ?? 0) >= needed,
  );
  const reason = !hasMaterials
    ? "materials"
    : hero.gold < recipe.gold
      ? "gold"
      : !hasRoomForResult(hero.bag, recipe, recipe.materials)
        ? "bag"
        : null;
  return { canCraft: reason === null, reason, materials: resources.materials };
}

function areaDepthForCrafting(depth: number, area: CraftingArea, mapCatalogVersion?: number) {
  if (area === "crypt") {
    return Math.min(4, Math.max(1, Math.floor(depth)));
  }
  const wildsDepth = Math.max(5, Math.floor(depth));
  return getAreaBoundedDropDepth(wildsDepth, 0, mapCatalogVersion);
}

export function craftRecipe(input: {
  hero: InventoryHero;
  recipeId: CraftingRecipeId;
  accessorySlot?: CraftedAccessorySlot;
  classId: PlayerClassId;
  depth: number;
  mapCatalogVersion?: number;
  random?: () => number;
  unlockedRecipeIds?: readonly string[];
}): { ok: true; item: InventoryItem } | { ok: false; reason: "materials" | "gold" | "bag" | "slot" | "locked" } {
  const recipe = CRAFTING_RECIPES.find((entry) => entry.id === input.recipeId);
  if (!recipe) return { ok: false, reason: "materials" };
  if (recipe.result === "accessory" && !input.accessorySlot) {
    return { ok: false, reason: "slot" };
  }
  const status = getCraftingRecipeStatus(input.hero, input.recipeId, input.unlockedRecipeIds);
  if (!status.canCraft) return { ok: false, reason: status.reason ?? "materials" };

  const random = input.random ?? Math.random;
  const item = recipe.result === "accessory"
    ? rollCraftedClassAccessory(
        input.accessorySlot!,
        areaDepthForCrafting(input.depth, recipe.area!, input.mapCatalogVersion),
        random,
        input.classId,
        recipe.area!,
        recipe.rarity!,
        input.mapCatalogVersion,
      )
    : createConsumableItem(recipe.result);
  if (!hasRoomForResult(input.hero.bag, recipe, recipe.materials)) {
    return { ok: false, reason: "bag" };
  }
  const nextBag = bagAfterIngredientUse(input.hero.bag, recipe.materials);
  if (!storeLoot(nextBag, item)) return { ok: false, reason: "bag" };
  input.hero.bag = nextBag;
  input.hero.gold -= recipe.gold;
  return { ok: true, item };
}

export const REFORGE_MATERIAL_COST: Readonly<Record<string, number>> = {
  "Wisp Essence": 3,
  "Ogre Hide": 1,
};
export const REFORGE_GOLD_COST = 100;

export type ReforgeCandidate = {
  item: InventoryItem;
  affixes: GearAffixId[];
  equipped: boolean;
};

export function getReforgeCandidates(hero: InventoryHero): ReforgeCandidate[] {
  const candidates: ReforgeCandidate[] = [];
  for (const item of Object.values(hero.equip)) {
    if (!item || item.rarity === "legendary" || item.kind) continue;
    const affixes = item.affixes ?? [];
    if (affixes.length) candidates.push({ item, affixes, equipped: true });
  }
  for (const item of hero.bag) {
    if (item.rarity === "legendary" || item.kind) continue;
    const affixes = item.affixes ?? [];
    if (affixes.length) candidates.push({ item, affixes, equipped: false });
  }
  return candidates;
}

function nextAffixOptions(item: InventoryItem, selectedAffix: GearAffixId) {
  const existing = (item.affixes ?? []).filter(
    (id): id is GearAffixId => Object.prototype.hasOwnProperty.call(GEAR_AFFIXES, id),
  );
  if (!existing.includes(selectedAffix)) return [];
  return (Object.keys(GEAR_AFFIXES) as GearAffixId[]).filter(
    (id) => id !== selectedAffix && !existing.includes(id),
  );
}

export function canReforgeAffix(
  hero: InventoryHero,
  uid: number,
  affix: GearAffixId,
): boolean {
  const item = [...Object.values(hero.equip), ...hero.bag].find(
    (candidate) => candidate?.uid === uid,
  );
  if (!item || !nextAffixOptions(item, affix).length || hero.gold < REFORGE_GOLD_COST) {
    return false;
  }
  const resources = getCraftingResources(hero);
  return Object.entries(REFORGE_MATERIAL_COST).every(
    ([name, count]) => (resources.materials[name] ?? 0) >= count,
  );
}

export function reforgeAffix(input: {
  hero: InventoryHero;
  uid: number;
  affix: GearAffixId;
  random?: () => number;
}): GearAffixId | null {
  if (!canReforgeAffix(input.hero, input.uid, input.affix)) return null;
  const item = [...Object.values(input.hero.equip), ...input.hero.bag].find(
    (candidate) => candidate?.uid === input.uid,
  );
  if (!item) return null;
  const options = nextAffixOptions(item, input.affix);
  const random = input.random ?? Math.random;
  const index = Math.min(
    options.length - 1,
    Math.floor(Math.max(0, Math.min(0.999999999, random())) * options.length),
  );
  const replacement = options[index]!;
  item.affixes = (item.affixes ?? [])
    .filter((id): id is GearAffixId => Object.prototype.hasOwnProperty.call(GEAR_AFFIXES, id))
    .map((id) => id === input.affix ? replacement : id);
  const base = item.base ?? item.name;
  item.name = `${affixPrefix(item.affixes)} ${base}`;
  consumeMaterials(input.hero.bag, REFORGE_MATERIAL_COST);
  input.hero.gold -= REFORGE_GOLD_COST;
  return replacement;
}
