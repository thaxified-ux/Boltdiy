import type { EquipmentSlot, ItemSlot } from "./inventory/types";

export type GearItem = {
  uid: number;
  slot: ItemSlot;
  kind?: "material" | "consumable";
  count?: number;
  sellPrice?: number;
  name: string;
  base?: string;
  rarity: "common" | "magic" | "rare" | "epic" | "legendary";
  atk: number;
  def: number;
  hp: number;
  mp?: number;
  critChance?: number;
  isNew?: boolean;
};

export const BAG_CAPACITY = 24;
const RARITY_POWER_WEIGHT: Record<GearItem["rarity"], number> = {
  common: 1,
  magic: 1.25,
  rare: 1.6,
  epic: 2.2,
  legendary: 3,
};

export type GearEquipment = Record<EquipmentSlot, GearItem | null>;

export function sumEquippedGearStats(
  equipment: Partial<Record<EquipmentSlot, GearItem | null>>,
) {
  return Object.values(equipment).reduce(
    (total, item) => ({
      atk: total.atk + (item?.atk ?? 0),
      def: total.def + (item?.def ?? 0),
      hp: total.hp + (item?.hp ?? 0),
      mp: total.mp + (item?.mp ?? 0),
    }),
    { atk: 0, def: 0, hp: 0, mp: 0 },
  );
}

export type FullBagAutoSellPlan =
  | { kind: "replace"; index: number; sold: GearItem }
  | { kind: "sell-incoming" }
  | { kind: "blocked" };

export function compareGear(item: GearItem, equipped: GearItem | null) {
  return {
    attack: item.atk - (equipped?.atk ?? 0),
    defense: item.def - (equipped?.def ?? 0),
    maxHealth: item.hp - (equipped?.hp ?? 0),
    maxMana: (item.mp ?? 0) - (equipped?.mp ?? 0),
    criticalChance: (item.critChance ?? 0) - (equipped?.critChance ?? 0),
  };
}

export function storeLoot(bag: GearItem[], item: GearItem) {
  if (item.kind === "material" || item.kind === "consumable") {
    const stack = bag.find(
      (candidate) =>
        candidate.kind === item.kind &&
        (candidate.base ?? candidate.name) === (item.base ?? item.name),
    );
    if (stack) {
      stack.count = Math.max(1, Math.floor(stack.count ?? 1)) +
        Math.max(1, Math.floor(item.count ?? 1));
      return true;
    }
  }
  if (bag.length >= BAG_CAPACITY) return false;
  bag.push(item);
  return true;
}

type MerchantHero = {
  gold: number;
  bag: GearItem[];
  equip: GearEquipment;
};

export function planMerchantPurchase(
  hero: MerchantHero,
  item: GearItem,
  price: number,
  autoSell: boolean,
  selectedUid: number | null,
) {
  const alreadyStacked = Boolean(item.kind && hero.bag.some(
    (candidate) => candidate.kind === item.kind &&
      (candidate.base ?? candidate.name) === (item.base ?? item.name),
  ));
  const sale = hero.bag.length >= BAG_CAPACITY && !alreadyStacked && autoSell
    ? planFullBagAutoSell(hero.bag, item, hero.equip, selectedUid)
    : null;
  const blockedReason = hero.gold < price
    ? "Not enough gold"
    : hero.bag.length >= BAG_CAPACITY && !alreadyStacked && (!sale || sale.kind === "blocked")
      ? "Bag full — make room before buying"
      : null;
  return { sale, blockedReason };
}

// Revalidate at confirmation time. Inspecting stock never calls this mutation.
export function purchaseMerchantGear(
  hero: MerchantHero,
  stock: GearItem[],
  uid: number,
  price: number,
  autoSell: boolean,
  selectedUid: number | null,
) {
  const index = stock.findIndex((item) => item.uid === uid);
  if (index < 0) return null;
  const item = stock[index];
  const { sale, blockedReason } = planMerchantPurchase(hero, item, price, autoSell, selectedUid);
  if (blockedReason) return null;
  let sold: GearItem | null = null;
  if (sale?.kind === "replace") {
    sold = sale.sold;
    hero.bag[sale.index] = item;
  } else if (sale?.kind === "sell-incoming") {
    sold = item;
  } else {
    storeLoot(hero.bag, item);
  }
  hero.gold -= price;
  if (sold) hero.gold += gearSellValue(sold);
  stock.splice(index, 1);
  return { item, sold };
}

export function autoSellPowerScore(item: GearItem) {
  return (item.atk + item.def + item.hp / 4) * RARITY_POWER_WEIGHT[item.rarity];
}

export function gearSellValue(item: GearItem) {
  if (item.kind === "material" || item.kind === "consumable") {
    return Math.max(0, Math.floor(item.sellPrice ?? 0)) *
      Math.max(1, Math.floor(item.count ?? 1));
  }
  return Math.max(2, Math.floor(item.atk * 2 + item.def * 2 + item.hp * 0.5));
}

function isUpgradeOverEquipped(item: GearItem, equipment: GearEquipment) {
  if (item.kind || item.slot === "material" || item.slot === "consumable") return false;
  const equipped = equipment[item.slot];
  if (!equipped) return true;
  const difference = compareGear(item, equipped);
  const stats = [difference.attack, difference.defense, difference.maxHealth];
  return stats.every((value) => value >= 0) && stats.some((value) => value > 0);
}

function isAutoSellProtected(
  item: GearItem,
  equipment: GearEquipment,
  selectedUid: number | null,
) {
  if (item.kind || item.slot === "material" || item.slot === "consumable") return true;
  return (
    item.rarity !== "common" &&
    item.rarity !== "magic"
  ) || item.uid === selectedUid || isUpgradeOverEquipped(item, equipment);
}

export function planFullBagAutoSell(
  bag: GearItem[],
  incoming: GearItem,
  equipment: GearEquipment,
  selectedUid: number | null,
): FullBagAutoSellPlan {
  if (isAutoSellProtected(incoming, equipment, selectedUid)) return { kind: "blocked" };

  let weakestIndex = -1;
  let weakestScore = Number.POSITIVE_INFINITY;
  bag.forEach((item, index) => {
    if (isAutoSellProtected(item, equipment, selectedUid)) return;
    const score = autoSellPowerScore(item);
    if (score < weakestScore) {
      weakestIndex = index;
      weakestScore = score;
    }
  });

  if (weakestIndex < 0) return { kind: "blocked" };
  const weakest = bag[weakestIndex];
  if (autoSellPowerScore(incoming) > weakestScore) {
    return { kind: "replace", index: weakestIndex, sold: weakest };
  }
  // Equal scores keep the item already in the bag.
  return { kind: "sell-incoming" };
}

export function equipStoredGear(
  bag: GearItem[],
  equipment: Record<EquipmentSlot, GearItem | null>,
  uid: number,
) {
  const index = bag.findIndex((item) => item.uid === uid);
  if (index < 0) return false;
  const [item] = bag.splice(index, 1);
  if (item.kind || item.slot === "material" || item.slot === "consumable") {
    bag.splice(index, 0, item);
    return false;
  }
  const previous = equipment[item.slot];
  equipment[item.slot] = item;
  if (previous) bag.push(previous);
  return true;
}
