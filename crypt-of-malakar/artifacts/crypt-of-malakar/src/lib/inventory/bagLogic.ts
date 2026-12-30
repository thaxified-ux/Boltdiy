import type {
  BackpackSortMode,
  InventoryItem,
  ItemSlot,
  Rarity,
} from "./types";

const SLOT_ORDER: Record<ItemSlot, number> = {
  weapon: 0,
  armor: 1,
  helmet: 2,
  amulet: 3,
  ring: 4,
  boots: 5,
  gloves: 6,
  material: 7,
  consumable: 8,
};
const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  magic: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

export function itemScore(item: InventoryItem): number {
  return item.atk * 2 + item.def * 2 + item.hp * 0.5;
}

const EQUIPMENT_SLOTS = [
  "weapon",
  "armor",
  "helmet",
  "amulet",
  "ring",
  "boots",
  "gloves",
] as const;

function equipScore(item: InventoryItem) {
  return item.atk * 2 +
    item.def * 2 +
    item.hp * 0.5 +
    (item.mp ?? 0) * 0.5 +
    (item.critChance ?? 0) * 40;
}

function canEquipForClass(item: InventoryItem, classId: string) {
  return !item.classId ||
    item.classId === classId ||
    (
      item.rarity !== "legendary" &&
      !["boots", "gloves", "amulet", "ring"].includes(item.slot)
    );
}

/** Selects only strict upgrades, so the explicit BEST button never downgrades gear. */
export function planBestGearUpgrades(
  bag: InventoryItem[],
  equipment: Record<(typeof EQUIPMENT_SLOTS)[number], InventoryItem | null>,
  classId: string,
): InventoryItem[] {
  const upgrades: InventoryItem[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    const current = equipment[slot];
    const currentScore = current ? equipScore(current) : -1;
    const best = bag
      .filter((item) =>
        item.slot === slot &&
        !item.kind &&
        canEquipForClass(item, classId) &&
        equipScore(item) > currentScore,
      )
      .sort((a, b) => equipScore(b) - equipScore(a) || a.uid - b.uid)[0];
    if (best) upgrades.push(best);
  }
  return upgrades;
}

export function sortBackpackItems(
  items: InventoryItem[],
  mode: BackpackSortMode,
): InventoryItem[] {
  return [...items].sort((a, b) => {
    const byScore = itemScore(b) - itemScore(a);
    const byRarity = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    const bySlot = SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot];
    const primary =
      mode === "slot" ? bySlot : mode === "rarity" ? byRarity : byScore;
    const secondary =
      mode === "slot"
        ? byScore || byRarity
        : mode === "rarity"
          ? bySlot || byScore
          : byRarity || bySlot;
    return primary || secondary || a.uid - b.uid;
  });
}
