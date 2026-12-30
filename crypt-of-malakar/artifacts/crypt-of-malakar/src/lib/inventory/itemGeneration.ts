import {
  getAreaLocalDepth,
  getAreaThemeKey,
} from "../areaDefinitions";
import {
  affixPrefix,
  rollGearAffixes,
} from "../gearAffixes";
import { rollGearRarity, type GearRarity } from "../lootDrops";
import {
  classGearBase,
  PLAYER_CLASSES,
  type ClassLootSlot,
  type PlayerClassId,
} from "../playerClasses";
import type { InventoryItem, ItemSlot, Rarity } from "./types";
import type { GearAffixId } from "../gearAffixes";
import { LEGENDARY_ITEMS, type LegendaryItemDefinition } from "../legendaryItems";

const PREFIX: Record<Rarity, string[]> = {
  common: ["Rusty", "Worn", "Plain"],
  magic: ["Clever", "Sturdy", "Ember"],
  rare: ["Grim", "Blessed", "Vampiric"],
  epic: ["Malakar's", "Godslayer", "Eternal"],
  legendary: ["Ancient", "Mythic", "Fabled"],
};
const WILD_PREFIX: Record<Rarity, string[]> = {
  common: ["Mossy", "Weathered", "Rough"],
  magic: ["Verdant", "Windswept", "Feral"],
  rare: ["Sunblessed", "Storm", "Thornbound"],
  epic: ["Thornlord's", "Worldroot", "Everwild"],
  legendary: ["Elder", "Primal", "Eternal"],
};
const BASE_ARMOR_DEFENSE_MULTIPLIER = 0.7;
const IRON_PLATE_DEFENSE_MULTIPLIER = BASE_ARMOR_DEFENSE_MULTIPLIER * 1.25;
const WARRIOR_HELMET_TIER_BONUS: Readonly<
  Record<string, { def: number; hp: number }>
> = {
  "Cloth Hood": { def: 0, hp: 1 },
  "Leather Cap": { def: 1, hp: 2 },
  "Chain Coif": { def: 2, hp: 3 },
  "Iron Helm": { def: 3, hp: 4 },
};
const RANGER_HOOD_TIER_BONUS: Readonly<Record<string, { def: number; hp: number }>> = {
  "Scout Hood": { def: 0, hp: 1 },
  "Hunter Hood": { def: 1, hp: 2 },
  "Stalker Cowl": { def: 2, hp: 3 },
  "Warden Hood": { def: 3, hp: 4 },
};

type AccessoryDefinition = {
  name: string;
  area: "crypt" | "wilds";
  slot: "amulet" | "ring" | "boots";
  atk: number;
  def: number;
  hp: number;
  signature?: GearAffixId;
};

export const ACCESSORY_CATALOG: readonly AccessoryDefinition[] = [
  { slot: "amulet", name: "Bone Charm", area: "crypt", atk: 0, def: 0, hp: 6 },
  { slot: "amulet", name: "Soul Locket", area: "crypt", atk: 0, def: 2, hp: 10, signature: "arcane" },
  { slot: "amulet", name: "Moss Pendant", area: "wilds", atk: 1, def: 0, hp: 8, signature: "swift" },
  { slot: "amulet", name: "Sunfire Amulet", area: "wilds", atk: 2, def: 0, hp: 12, signature: "fortune" },
  { slot: "ring", name: "Tarnished Band", area: "crypt", atk: 2, def: 0, hp: 0 },
  { slot: "ring", name: "Grave Signet", area: "crypt", atk: 3, def: 1, hp: 0, signature: "vampiric" },
  { slot: "ring", name: "Thorn Ring", area: "wilds", atk: 0, def: 3, hp: 0, signature: "warding" },
  { slot: "ring", name: "Storm Loop", area: "wilds", atk: 4, def: 0, hp: 0, signature: "quick" },
  { slot: "boots", name: "Worn Boots", area: "crypt", atk: 0, def: 1, hp: 4 },
  { slot: "boots", name: "Crypt Treads", area: "crypt", atk: 0, def: 2, hp: 6, signature: "warding" },
  { slot: "boots", name: "Trail Boots", area: "wilds", atk: 0, def: 2, hp: 5, signature: "swift" },
  { slot: "boots", name: "Windrunner Boots", area: "wilds", atk: 0, def: 3, hp: 8, signature: "swift" },
];

type ClassBootDefinition = {
  classId: PlayerClassId;
  name: string;
  area: "crypt" | "wilds";
  atk: number;
  def: number;
  hp: number;
  signatures: readonly GearAffixId[];
};

export const CLASS_BOOT_CATALOG: readonly ClassBootDefinition[] = [
  { classId: "warrior", name: "Recruit Greaves", area: "crypt", atk: 0, def: 3, hp: 6, signatures: [] },
  { classId: "warrior", name: "Gravewarden Greaves", area: "crypt", atk: 0, def: 4, hp: 8, signatures: ["warding"] },
  { classId: "warrior", name: "Ironbark Sabatons", area: "wilds", atk: 0, def: 5, hp: 10, signatures: ["vampiric"] },
  { classId: "warrior", name: "Sunforged Sabatons", area: "wilds", atk: 0, def: 6, hp: 14, signatures: ["fortune"] },
  { classId: "ranger", name: "Scout Boots", area: "crypt", atk: 1, def: 2, hp: 4, signatures: [] },
  { classId: "ranger", name: "Shadowstalker Boots", area: "crypt", atk: 2, def: 2, hp: 5, signatures: ["keen"] },
  { classId: "ranger", name: "Thornstep Boots", area: "wilds", atk: 3, def: 3, hp: 6, signatures: ["swift"] },
  { classId: "ranger", name: "Hawkfeather Boots", area: "wilds", atk: 4, def: 3, hp: 8, signatures: ["swift", "keen"] },
  { classId: "arcanist", name: "Apprentice Slippers", area: "crypt", atk: 1, def: 1, hp: 8, signatures: ["arcane"] },
  { classId: "arcanist", name: "Tombweaver Slippers", area: "crypt", atk: 2, def: 1, hp: 10, signatures: ["quick"] },
  { classId: "arcanist", name: "Mossweave Slippers", area: "wilds", atk: 3, def: 2, hp: 12, signatures: ["arcane"] },
  { classId: "arcanist", name: "Starwalker Slippers", area: "wilds", atk: 4, def: 2, hp: 16, signatures: ["quick", "arcane"] },
];

type ClassGloveDefinition = {
  classId: PlayerClassId;
  name: string;
  area: "crypt" | "wilds";
  atk: number;
  def: number;
  hp: number;
  signatures: readonly GearAffixId[];
};

export const CLASS_GLOVE_CATALOG: readonly ClassGloveDefinition[] = [
  { classId: "warrior", name: "Recruit Gauntlets", area: "crypt", atk: 1, def: 2, hp: 0, signatures: [] },
  { classId: "warrior", name: "Sunforged Gauntlets", area: "wilds", atk: 2, def: 4, hp: 0, signatures: ["fortune"] },
  { classId: "ranger", name: "Scout Bracers", area: "crypt", atk: 2, def: 1, hp: 0, signatures: ["keen"] },
  { classId: "ranger", name: "Thornstep Bracers", area: "wilds", atk: 4, def: 2, hp: 0, signatures: ["swift"] },
  { classId: "arcanist", name: "Apprentice Wraps", area: "crypt", atk: 2, def: 1, hp: 4, signatures: ["arcane"] },
  { classId: "arcanist", name: "Starwalker Wraps", area: "wilds", atk: 4, def: 2, hp: 6, signatures: ["quick"] },
];

type ClassAccessoryDefinition = {
  classId: PlayerClassId;
  name: string;
  slot: "amulet" | "ring";
  atk: number;
  def: number;
  hp: number;
  signatures: readonly GearAffixId[];
};

export const CLASS_ACCESSORY_CATALOG: readonly ClassAccessoryDefinition[] = [
  { classId: "warrior", name: "Oathband", slot: "ring", atk: 4, def: 2, hp: 0, signatures: ["vampiric"] },
  { classId: "ranger", name: "Hunter's Charm", slot: "amulet", atk: 3, def: 0, hp: 10, signatures: ["keen", "swift"] },
  { classId: "arcanist", name: "Arcane Focus Ring", slot: "ring", atk: 5, def: 0, hp: 6, signatures: ["arcane", "quick"] },
];

export type ConsumableId = "Ironskin Tonic" | "Fury Brew" | "Swiftstep Elixir";
export const CONSUMABLE_CATALOG: Readonly<Record<ConsumableId, {
  sellPrice: number;
  duration: number;
  effect: "defense" | "attack" | "speed";
}>> = {
  "Ironskin Tonic": { sellPrice: 12, duration: 60, effect: "defense" },
  "Fury Brew": { sellPrice: 15, duration: 45, effect: "attack" },
  "Swiftstep Elixir": { sellPrice: 12, duration: 60, effect: "speed" },
};

export type MaterialId =
  | "Bone Dust"
  | "Slime Gel"
  | "Bat Wing"
  | "Goblin Tooth"
  | "Wolf Fang"
  | "Boar Tusk"
  | "Wisp Essence"
  | "Ogre Hide";

export const MATERIAL_CATALOG: Readonly<Record<MaterialId, {
  row: number;
  column: number;
  sellPrice: number;
}>> = {
  "Bone Dust": { row: 0, column: 0, sellPrice: 3 },
  "Slime Gel": { row: 0, column: 1, sellPrice: 4 },
  "Bat Wing": { row: 0, column: 2, sellPrice: 5 },
  "Goblin Tooth": { row: 0, column: 3, sellPrice: 6 },
  "Wolf Fang": { row: 1, column: 0, sellPrice: 6 },
  "Boar Tusk": { row: 1, column: 1, sellPrice: 7 },
  "Wisp Essence": { row: 1, column: 2, sellPrice: 10 },
  "Ogre Hide": { row: 1, column: 3, sellPrice: 14 },
};

let nextItemUid = 1;

export function getArmorDefense(base: string | undefined, power: number): number {
  const multiplier = base === "Iron Plate"
    ? IRON_PLATE_DEFENSE_MULTIPLIER
    : BASE_ARMOR_DEFENSE_MULTIPLIER;
  return Math.max(1, Math.floor(power * multiplier));
}

export function ensureNextItemUid(minimum: number): void {
  if (Number.isFinite(minimum)) {
    nextItemUid = Math.max(nextItemUid, Math.floor(minimum));
  }
}

export function createMaterialItem(name: MaterialId, count = 1): InventoryItem {
  const material = MATERIAL_CATALOG[name];
  return {
    uid: nextItemUid++,
    slot: "material",
    kind: "material",
    name,
    base: name,
    rarity: "common",
    atk: 0,
    def: 0,
    hp: 0,
    count: Math.max(1, Math.floor(count)),
    sellPrice: material.sellPrice,
  };
}

export function createBellkeepersEchoItem(): InventoryItem {
  return {
    uid: nextItemUid++,
    slot: "amulet",
    name: "Bellkeeper's Echo",
    base: "Bellkeeper's Echo",
    rarity: "epic",
    atk: 2,
    def: 2,
    hp: 16,
    mp: 8,
    isNew: true,
  };
}

export function createConsumableItem(name: ConsumableId, count = 1): InventoryItem {
  const definition = CONSUMABLE_CATALOG[name];
  return {
    uid: nextItemUid++,
    slot: "consumable",
    kind: "consumable",
    name,
    base: name,
    rarity: "common",
    atk: 0,
    def: 0,
    hp: 0,
    count: Math.max(1, Math.floor(count)),
    sellPrice: definition.sellPrice,
  };
}

function rollClassFixedGear(
  slot: "gloves" | "amulet" | "ring",
  definition: ClassGloveDefinition | ClassAccessoryDefinition,
  depth: number,
  random: () => number,
  minimumRarity: GearRarity,
  wild: boolean,
  mapCatalogVersion?: number,
): InventoryItem {
  const rarity = rollGearRarity(depth, random, minimumRarity, mapCatalogVersion) as Rarity;
  const rarityTier = { common: 0, magic: 1, rare: 2, epic: 3, legendary: 4 }[rarity];
  const areaDepth = wild ? getAreaLocalDepth(depth, mapCatalogVersion) : depth;
  const tier = slot === "gloves" ? 0 : Math.min(5, Math.floor((areaDepth - 1 + rarityTier) / 1.4));
  const power = 1 + tier + rarityTier * 2 + Math.floor(random() * (depth + 1)) + (wild ? 4 : 0);
  const scale = Math.floor(Math.max(0, power - 1) / 3);
  const rolled = rollGearAffixes(rarity, random, definition.signatures);
  const affixes = [...rolled, ...definition.signatures];
  const prefix = affixes.length
    ? affixPrefix(affixes)
    : (wild ? WILD_PREFIX : PREFIX)[rarity][Math.floor(random() * 3)];
  return {
    uid: nextItemUid++,
    slot,
    name: `${prefix} ${definition.name}`,
    base: definition.name,
    rarity,
    affixes,
    classId: definition.classId,
    atk: definition.atk + (definition.atk > 0 ? scale : 0),
    def: definition.def + (definition.def > 0 ? scale : 0),
    hp: definition.hp + (definition.hp > 0 ? scale * 3 : 0),
  };
}

function rollClassGloves(
  depth: number,
  random: () => number,
  classId: PlayerClassId,
  minimumRarity: GearRarity,
  wild: boolean,
  mapCatalogVersion?: number,
): InventoryItem {
  const area = wild ? "wilds" : "crypt";
  const definition = CLASS_GLOVE_CATALOG.find(
    (item) => item.classId === classId && item.area === area,
  );
  if (!definition) throw new Error(`No class gloves are configured for ${classId} in ${area}.`);
  return rollClassFixedGear("gloves", definition, depth, random, minimumRarity, wild, mapCatalogVersion);
}

function rollClassAccessory(
  slot: "amulet" | "ring",
  depth: number,
  random: () => number,
  classId: PlayerClassId,
  minimumRarity: GearRarity,
  wild: boolean,
  mapCatalogVersion?: number,
): InventoryItem {
  const definition = CLASS_ACCESSORY_CATALOG.find(
    (item) => item.classId === classId && item.slot === slot,
  );
  if (!definition) throw new Error(`No class ${slot} is configured for ${classId}.`);
  return rollClassFixedGear(slot, definition, depth, random, minimumRarity, wild, mapCatalogVersion);
}

function rollAccessory(
  slot: "amulet" | "ring" | "boots",
  area: "crypt" | "wilds",
  depth: number,
  random: () => number,
  minimumRarity: GearRarity,
  mapCatalogVersion?: number,
): InventoryItem {
  const candidates = ACCESSORY_CATALOG.filter((item) => item.slot === slot && item.area === area);
  const definition = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))]!;
  const rarity = rollGearRarity(depth, random, minimumRarity, mapCatalogVersion) as Rarity;
  const rarityTier = { common: 0, magic: 1, rare: 2, epic: 3, legendary: 4 }[rarity];
  const areaDepth = getAreaLocalDepth(depth, mapCatalogVersion);
  const tier = Math.min(5, Math.floor(((areaDepth - 1 + rarityTier) / 1.4)));
  const power = 1 + tier + rarityTier * 2 + Math.floor(random() * (depth + 1));
  const rolledAffixes = rollGearAffixes(rarity, random);
  const affixes = definition.signature
    ? [...rolledAffixes.filter((id) => id !== definition.signature), definition.signature]
    : rolledAffixes;
  const prefix = affixes.length
    ? affixPrefix(affixes)
    : (area === "wilds" ? WILD_PREFIX : PREFIX)[rarity][Math.floor(random() * 3)];
  const scale = Math.floor(Math.max(0, power - 1) / 3);
  return {
    uid: nextItemUid++,
    slot,
    name: `${prefix} ${definition.name}`,
    base: definition.name,
    rarity,
    affixes,
    atk: definition.atk ? definition.atk + scale : 0,
    def: definition.def ? definition.def + scale : 0,
    hp: definition.hp ? definition.hp + scale * 3 : 0,
  };
}

function rollClassBoots(
  depth: number,
  random: () => number,
  classId: PlayerClassId,
  minimumRarity: GearRarity,
  wild: boolean,
  mapCatalogVersion?: number,
): InventoryItem {
  const rarity = rollGearRarity(
    depth,
    random,
    minimumRarity,
    mapCatalogVersion,
  ) as Rarity;
  const rarityTier = { common: 0, magic: 1, rare: 2, epic: 3, legendary: 4 }[rarity];
  const areaDepth = wild ? getAreaLocalDepth(depth, mapCatalogVersion) : depth;
  const tier = Math.min(1, Math.floor((areaDepth - 1 + rarityTier) / 1.4));
  const base = classGearBase(classId, wild, "boots", tier);
  const definition = CLASS_BOOT_CATALOG.find(
    (candidate) =>
      candidate.classId === classId &&
      candidate.area === (wild ? "wilds" : "crypt") &&
      candidate.name === base,
  );
  if (!definition) {
    throw new Error(`No class boots are configured for ${classId} in ${wild ? "wilds" : "crypt"}.`);
  }

  const rolledAffixes = rollGearAffixes(rarity, random, definition.signatures);
  const affixes = [...rolledAffixes, ...definition.signatures];
  const prefix = affixes.length
    ? affixPrefix(affixes)
    : (wild ? WILD_PREFIX : PREFIX)[rarity][Math.floor(random() * 3)];
  const power =
    1 +
    tier +
    rarityTier * 2 +
    Math.floor(random() * (depth + 1)) +
    (wild ? 4 : 0);
  const scale = Math.floor(Math.max(0, power - 1) / 3);

  return {
    uid: nextItemUid++,
    slot: "boots",
    name: `${prefix} ${definition.name}`,
    base: definition.name,
    rarity,
    affixes,
    classId,
    atk: definition.atk + scale,
    def: definition.def + scale,
    hp: definition.hp + scale * 3,
  };
}

export function rollCraftedClassAccessory(
  slot: "boots" | "gloves" | "ring",
  depth: number,
  random: () => number,
  classId: PlayerClassId,
  area: "crypt" | "wilds",
  minimumRarity: GearRarity,
  mapCatalogVersion?: number,
): InventoryItem {
  const wild = area === "wilds";
  if (slot === "gloves") {
    return rollClassGloves(depth, random, classId, minimumRarity, wild, mapCatalogVersion);
  }
  if (slot === "boots") {
    return rollClassBoots(depth, random, classId, minimumRarity, wild, mapCatalogVersion);
  }
  const classRing = CLASS_ACCESSORY_CATALOG.some(
    (item) => item.classId === classId && item.slot === "ring",
  );
  if (classRing) {
    return rollClassAccessory("ring", depth, random, classId, minimumRarity, wild, mapCatalogVersion);
  }
  const item = rollAccessory("ring", area, depth, random, minimumRarity, mapCatalogVersion);
  item.classId = classId;
  return item;
}

export function createLegendaryItem(name: string): InventoryItem {
  const definition = LEGENDARY_ITEMS.find((item) => item.name === name);
  if (!definition) throw new Error(`Unknown legendary item: ${name}`);
  return legendaryItemFromDefinition(definition);
}

function legendaryItemFromDefinition(definition: LegendaryItemDefinition): InventoryItem {
  return {
    uid: nextItemUid++,
    slot: definition.slot,
    name: definition.name,
    base: definition.name,
    rarity: "legendary",
    atk: definition.atk,
    def: definition.def,
    hp: definition.hp,
    ...(definition.mp ? { mp: definition.mp } : {}),
    ...(definition.critChance ? { critChance: definition.critChance } : {}),
    affixes: [],
    classId: definition.classId,
  };
}

export function createIronSwordItem(): InventoryItem {
  return {
    uid: nextItemUid++,
    slot: "weapon",
    name: "Iron Sword",
    base: "Iron Sword",
    rarity: "common",
    atk: 2,
    def: 0,
    hp: 0,
    affixes: [],
    classId: "warrior",
  };
}

export function createWarriorStartingKit(): InventoryItem[] {
  const makeItem = (
    slot: InventoryItem["slot"],
    name: string,
    atk: number,
    def: number,
  ): InventoryItem => ({
    uid: nextItemUid++,
    slot,
    name,
    base: name,
    rarity: "common",
    atk,
    def,
    hp: 0,
    affixes: [],
    classId: "warrior",
    isNew: true,
  });

  return [
    makeItem("weapon", "Iron Sword", 2, 0),
    makeItem("armor", "Cloth", 0, 1),
  ];
}

export function createRangerStartingKit(): InventoryItem[] {
  const makeItem = (
    slot: InventoryItem["slot"],
    name: string,
    atk: number,
    def: number,
  ): InventoryItem => ({
    uid: nextItemUid++,
    slot,
    name,
    base: name,
    rarity: "common",
    atk,
    def,
    hp: 0,
    affixes: [],
    classId: "ranger",
    isNew: true,
  });

  return [
    makeItem("weapon", "Worn Shortbow", 2, 0),
    makeItem("armor", "Scout Leathers", 0, 1),
    makeItem("helmet", "Scout Hood", 0, 1),
  ];
}

export function createArcanistStartingKit(): InventoryItem[] {
  const makeItem = (
    slot: InventoryItem["slot"],
    name: string,
    atk: number,
    def: number,
  ): InventoryItem => ({
    uid: nextItemUid++,
    slot,
    name,
    base: name,
    rarity: "common",
    atk,
    def,
    hp: 0,
    affixes: [],
    classId: "arcanist",
    isNew: true,
  });

  return [
    makeItem("weapon", "Ash Wand", 2, 0),
    makeItem("armor", "Apprentice Robe", 0, 1),
    makeItem("helmet", "Apprentice Hat", 0, 1),
  ];
}

export function getStartingGearForRun(
  classId: PlayerClassId,
  savedEquipment: {
    armor?: InventoryItem | null;
    helmet?: InventoryItem | null;
  } | null,
): { armor: InventoryItem | null; helmet: InventoryItem | null } {
  if (savedEquipment !== null) {
    return {
      armor: savedEquipment.armor ?? null,
      helmet: savedEquipment.helmet ?? null,
    };
  }
  if (classId === "warrior") {
    return { armor: null, helmet: null };
  }
  if (classId === "ranger") {
    return { armor: null, helmet: null };
  }
  return { armor: null, helmet: null };
}

export function rollItem(
  depth: number,
  random: () => number,
  classId: PlayerClassId = "warrior",
  minimumRarity: GearRarity = "common",
  mapCatalogVersion?: number,
): InventoryItem {
  const wild = getAreaThemeKey(depth, mapCatalogVersion) === "wilds";
  const gearLists = PLAYER_CLASSES[classId].gear[wild ? "wilds" : "crypt"];
  const slotWeights: Array<{ slot: ItemSlot; weight: number }> = [
    { slot: "weapon", weight: 0.4 },
    { slot: "armor", weight: 0.35 },
    { slot: "helmet", weight: 0.25 },
    { slot: "amulet", weight: 0.25 },
    { slot: "ring", weight: 0.25 },
    { slot: "boots", weight: 0.25 },
  ];
  const accessorySlots = new Set<ItemSlot>(["amulet", "ring", "boots"]);
  const isClassGearSlot = (
    slot: ItemSlot,
  ): slot is ClassLootSlot =>
    slot === "weapon" || slot === "armor" || slot === "helmet" ||
    slot === "boots" || slot === "gloves";
  const weightedSlots = slotWeights.filter(({ slot }) =>
    accessorySlots.has(slot) ||
    (isClassGearSlot(slot) && gearLists[slot].length > 0),
  );
  const totalSlotWeight = weightedSlots.reduce((total, entry) => total + entry.weight, 0);
  if (totalSlotWeight === 0) {
    throw new Error(`No loot bases are configured for ${classId} in ${wild ? "wilds" : "crypt"}.`);
  }
  let slotRoll = random() * totalSlotWeight;
  let slot = weightedSlots[weightedSlots.length - 1]!.slot;
  for (const entry of weightedSlots) {
    if (slotRoll < entry.weight) {
      slot = entry.slot;
      break;
    }
    slotRoll -= entry.weight;
  }
  if (slot === "boots") {
    const kindRoll = random();
    if (kindRoll < 0.25) {
      return rollClassGloves(depth, random, classId, minimumRarity, wild, mapCatalogVersion);
    }
    if (kindRoll >= 0.625) {
      return rollClassBoots(
        depth,
        random,
        classId,
        minimumRarity,
        wild,
        mapCatalogVersion,
      );
    }
  }
  if ((slot === "amulet" || slot === "ring") &&
      CLASS_ACCESSORY_CATALOG.some((item) => item.classId === classId && item.slot === slot) &&
      random() < 0.5) {
    return rollClassAccessory(slot, depth, random, classId, minimumRarity, wild, mapCatalogVersion);
  }
  if (slot === "amulet" || slot === "ring" || slot === "boots") {
    return rollAccessory(
      slot,
      wild ? "wilds" : "crypt",
      depth,
      random,
      minimumRarity,
      mapCatalogVersion,
    );
  }
  if (slot !== "weapon" && slot !== "armor" && slot !== "helmet") {
    throw new Error(`Cannot generate an equippable item for ${slot}.`);
  }
  const rarity = rollGearRarity(
    depth,
    random,
    minimumRarity,
    mapCatalogVersion,
  ) as Rarity;
  const rarityTier = { common: 0, magic: 1, rare: 2, epic: 3, legendary: 4 }[rarity];
  const areaDepth = wild
    ? getAreaLocalDepth(depth, mapCatalogVersion)
    : depth;
  const tier = Math.min(5, Math.floor(((areaDepth - 1 + rarityTier) / 1.4)));
  const base = classGearBase(classId, wild, slot, tier);
  if (!base) {
    throw new Error(`No ${slot} loot base is configured for ${classId} in ${wild ? "wilds" : "crypt"}.`);
  }
  const names = wild ? WILD_PREFIX[rarity] : PREFIX[rarity];
  const affixes = rollGearAffixes(rarity, random);
  const prefix = affixes.length
    ? affixPrefix(affixes)
    : names[Math.floor(random() * names.length)];
  const power =
    1 +
    tier +
    rarityTier * 2 +
    Math.floor(random() * (depth + 1)) +
    (wild ? 4 : 0);
  const helmetBonus =
    classId === "warrior" && slot === "helmet"
      ? WARRIOR_HELMET_TIER_BONUS[base] ?? { def: 0, hp: 0 }
      : classId === "ranger" && slot === "helmet"
        ? RANGER_HOOD_TIER_BONUS[base] ?? { def: 0, hp: 0 }
      : { def: 0, hp: 0 };

  return {
    uid: nextItemUid++,
    slot,
    name: `${prefix} ${base}`,
    base,
    rarity,
    affixes,
    classId,
    atk:
      slot === "weapon"
        ? power
        : rarity === "common"
          ? 0
          : Math.floor(rarityTier / 2),
    def:
      slot === "armor"
        ? getArmorDefense(base, power)
        : slot === "helmet"
          ? Math.max(1, Math.floor(power * 0.45)) + helmetBonus.def
          : 0,
    hp: (rarityTier >= 2 ? rarityTier * 4 : 0) + helmetBonus.hp,
  };
}
