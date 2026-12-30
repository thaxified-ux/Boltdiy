import type { PlayerClassId } from "./playerClasses";
import type { EquipmentSlot, InventoryItem } from "./inventory/types";

export type LegendaryItemDefinition = {
  classId: PlayerClassId;
  name: string;
  slot: "weapon" | "armor";
  atk: number;
  def: number;
  hp: number;
  mp?: number;
  critChance?: number;
  effect: string;
};

export const LEGENDARY_ITEMS: readonly LegendaryItemDefinition[] = [
  {
    classId: "warrior",
    name: "Malakar's Edge",
    slot: "weapon",
    atk: 14, def: 0, hp: 0,
    effect: "Every fifth hit deals double damage and restores 3% of maximum HP.",
  },
  {
    classId: "warrior",
    name: "Bulwark of the Fallen",
    slot: "armor",
    atk: 0, def: 10, hp: 30,
    effect: "Below 30% HP, incoming damage is reduced by 25%.",
  },
  {
    classId: "ranger",
    name: "Windpiercer",
    slot: "weapon",
    atk: 11, def: 0, hp: 0, critChance: 0.08,
    effect: "Arrows pierce one additional enemy.",
  },
  {
    classId: "ranger",
    name: "Duskwatcher Cloak",
    slot: "armor",
    atk: 0, def: 7, hp: 20,
    effect: "After an Evasive Roll, your next attack deals 40% more damage.",
  },
  {
    classId: "arcanist",
    name: "Staff of Hollow Star",
    slot: "weapon",
    atk: 13, def: 0, hp: 0, mp: 20,
    effect: "Spells have a 20% chance to cost no mana.",
  },
  {
    classId: "arcanist",
    name: "Robes of Eventide",
    slot: "armor",
    atk: 0, def: 6, hp: 40,
    effect: "Kills restore 5 MP and reduce current skill cooldowns by 10%.",
  },
];

export function getLegendaryDefinition(
  item: { base?: string; name: string; classId?: PlayerClassId; slot: string } | null | undefined,
): LegendaryItemDefinition | null {
  if (!item) return null;
  const identity = (item.base ?? item.name).trim().toLowerCase();
  return LEGENDARY_ITEMS.find((entry) =>
    entry.name.toLowerCase() === identity &&
    entry.classId === item.classId &&
    entry.slot === item.slot,
  ) ?? null;
}

export function hasLegendaryEquipped(
  equipment: Partial<Record<EquipmentSlot, InventoryItem | null>> | null | undefined,
  classId: PlayerClassId,
  name: string,
): boolean {
  return Object.values(equipment ?? {}).some((item) =>
    item?.classId === classId &&
    item.rarity === "legendary" &&
    (item.base ?? item.name).toLowerCase() === name.toLowerCase(),
  );
}

export function legendaryOwned(
  items: readonly (InventoryItem | null | undefined)[],
  classId: PlayerClassId,
  name: string,
): boolean {
  return items.some((item) =>
    item?.classId === classId &&
    item.rarity === "legendary" &&
    (item.base ?? item.name).toLowerCase() === name.toLowerCase(),
  );
}
