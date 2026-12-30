import { canRerollAtSmith } from "../ashfenVillage";
import { affixRerollCost, stockRefreshCost } from "../lootDrops";
import { rerollItemAffixes } from "../gearAffixes";
import type { InventoryHero, InventoryItem } from "./types";

export function buyMerchantPotion(
  hero: InventoryHero,
  field: "potHp" | "potMp",
  price: number,
): boolean {
  if (hero.gold < price || (hero[field] ?? 0) >= 5) return false;
  hero.gold -= price;
  hero[field] = (hero[field] ?? 0) + 1;
  return true;
}

export type MerchantStockState<I extends InventoryItem = InventoryItem> = {
  hero: Pick<InventoryHero, "gold">;
  shop: { stock: I[] } | null;
  shopTile: number;
  villageService?: string | null;
  villageMerchantStock?: I[] | null;
  merchantStocks?: Record<string, I[]>;
};

export function refreshMerchantOffers<I extends InventoryItem>(
  state: MerchantStockState<I>,
  depth: number,
  createStock: () => I[],
): boolean {
  if (!state.shop) return false;
  const cost = stockRefreshCost(depth);
  if (state.hero.gold < cost) return false;
  const nextStock = createStock();
  state.hero.gold -= cost;
  state.shop.stock = nextStock;
  if (state.villageService === "merchant") {
    state.villageMerchantStock = nextStock;
  } else {
    state.merchantStocks ??= {};
    state.merchantStocks[String(state.shopTile)] = nextStock;
  }
  return true;
}

export function rerollSelectedGearAffixes(input: {
  hero: InventoryHero;
  selectedUid: number | null;
  depth: number;
  villageHubVersion: unknown;
  villageService: string | null | undefined;
  legacyShopOpen: boolean;
  random?: () => number;
}): InventoryItem | null {
  const index = input.hero.bag.findIndex(
    (item) => item.uid === input.selectedUid,
  );
  if (index < 0) return null;
  const item = input.hero.bag[index];
  const rareOrBetter = ["rare", "epic", "legendary"].includes(item.rarity);
  if (
    !canRerollAtSmith(
      rareOrBetter,
      input.villageHubVersion,
      input.villageService,
      input.legacyShopOpen,
    )
  ) return null;
  const cost = affixRerollCost(input.depth);
  if (!rareOrBetter || input.hero.gold < cost) return null;
  input.hero.gold -= cost;
  const rerolled = rerollItemAffixes(item, input.random ?? Math.random);
  input.hero.bag[index] = rerolled;
  return rerolled;
}
