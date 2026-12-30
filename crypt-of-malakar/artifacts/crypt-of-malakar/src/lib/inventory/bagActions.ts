import { gearSellValue } from "../gearComparison";
import type { EquipmentSlot, InventoryHero, InventoryItem, Rarity } from "./types";
import type { PlayerClassId } from "../playerClasses";

const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  magic: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

export type BackpackBulkSalePlan = {
  items: InventoryItem[];
  totalGold: number;
};

export function planBackpackBulkSale(
  bag: InventoryItem[],
  belowRarity: Rarity,
): BackpackBulkSalePlan {
  const items = bag.filter((item) =>
    !item.kind &&
    item.slot !== "material" &&
    item.slot !== "consumable" &&
    RARITY_ORDER[item.rarity] < RARITY_ORDER[belowRarity],
  );
  return {
    items,
    totalGold: items.reduce((total, item) => total + gearSellValue(item), 0),
  };
}

/** Explicitly confirmed bulk sales affect bag gear only, never worn gear or stacks. */
export function sellBackpackItemsBelowRarity(
  hero: InventoryHero,
  belowRarity: Rarity,
): BackpackBulkSalePlan {
  const sale = planBackpackBulkSale(hero.bag, belowRarity);
  if (!sale.items.length) return sale;
  const soldUids = new Set(sale.items.map((item) => item.uid));
  hero.bag = hero.bag.filter((item) => !soldUids.has(item.uid));
  hero.gold += sale.totalGold;
  return sale;
}

export type DraggedInventoryItem = {
  item: InventoryItem;
  from: "bag" | EquipmentSlot;
};

export type BagDropTarget = "bag" | "sell" | EquipmentSlot | string;

export type BagDropResult =
  | { kind: "bag-full"; sold: null }
  | { kind: "class-locked"; sold: null }
  | { kind: "changed"; sold: InventoryItem | null; selectedUid?: number | null };

export function applyDraggedItemDrop(
  hero: InventoryHero,
  drag: DraggedInventoryItem,
  target: BagDropTarget,
  index: number,
  selectedBagUid: number | null,
  bagCapacity: number,
  equippingClassId?: PlayerClassId,
): BagDropResult {
  const item = drag.item;
  if (
    target === item.slot &&
    item.classId &&
    item.classId !== equippingClassId &&
    (
      item.rarity === "legendary" ||
      ["boots", "gloves", "amulet", "ring"].includes(item.slot)
    )
  ) {
    return { kind: "class-locked", sold: null };
  }
  const wasSelected = drag.from === "bag" && selectedBagUid === item.uid;
  let nextSelectedUid: number | null | undefined;

  if (target === "bag" && drag.from !== "bag" && hero.bag.length >= bagCapacity) {
    return { kind: "bag-full", sold: null };
  }

  if (drag.from === "bag") {
    const sourceIndex = hero.bag.findIndex((candidate) => candidate.uid === item.uid);
    if (sourceIndex >= 0) hero.bag.splice(sourceIndex, 1);
  } else {
    hero.equip[drag.from] = null;
  }

  const putBack = () => {
    if (drag.from === "bag") hero.bag.push(item);
    else hero.equip[drag.from] = item;
  };

  let sold: InventoryItem | null = null;
  if (target === "sell") {
    hero.gold += gearSellValue(item);
    sold = item;
    if (drag.from === "bag" && (wasSelected || selectedBagUid === null)) {
      nextSelectedUid = hero.bag[0]?.uid ?? null;
    }
  } else if (
    target === "weapon" || target === "armor" || target === "helmet" ||
    target === "amulet" || target === "ring" || target === "boots" || target === "gloves"
  ) {
    if (item.kind || item.slot === "material" || item.slot === "consumable" || item.slot !== target) {
      putBack();
    } else {
      const slot = target as EquipmentSlot;
      const previous = hero.equip[slot];
      hero.equip[slot] = item;
      if (previous) hero.bag.push(previous);
      if (drag.from === "bag" && (wasSelected || selectedBagUid === null)) {
        nextSelectedUid = previous?.uid ?? hero.bag[0]?.uid ?? null;
      }
    }
  } else {
    const at = Math.min(Math.max(index, 0), hero.bag.length);
    hero.bag.splice(at, 0, item);
  }

  return {
    kind: "changed",
    sold,
    ...(nextSelectedUid !== undefined ? { selectedUid: nextSelectedUid } : {}),
  };
}

export function unequipStoredGear(
  hero: InventoryHero,
  slot: EquipmentSlot,
  bagCapacity: number,
): boolean {
  const item = hero.equip[slot];
  if (!item || hero.bag.length >= bagCapacity) return false;
  hero.equip[slot] = null;
  hero.bag.push(item);
  return true;
}
