import {
  gearSellValue,
  planFullBagAutoSell,
  storeLoot,
} from "../gearComparison";
import { isLootWithinPickupRadius } from "../worldLoot";
import type { InventoryHero, LootDrop } from "./types";

export type LootPickupEvent =
  | "outside"
  | "gold"
  | "relic"
  | "seal"
  | "duplicate-relic"
  | "item"
  | "auto-sell-replaced"
  | "auto-sold-incoming"
  | "bag-full"
  | "hp"
  | "mp"
  | "potion-full";

export type LootPickupResult = {
  event: LootPickupEvent;
  keep: boolean;
  persist: boolean;
  gold?: number;
  item?: LootDrop["item"];
  sold?: LootDrop["item"];
};

export function resolveLootPickup(input: {
  loot: LootDrop;
  playerX: number;
  playerY: number;
  hero: InventoryHero;
  autoSellEnabled: boolean;
  selectedBagUid: number | null;
  claimedPuzzleRewards: number[];
  onRelic?: () => void;
  onSeal?: () => void;
}): LootPickupResult {
  const { loot, hero } = input;
  if (!isLootWithinPickupRadius(input.playerX, input.playerY, loot.x, loot.y)) {
    return { event: "outside", keep: true, persist: false };
  }

  if (loot.kind === "gold") {
    hero.gold += loot.amount;
    return { event: "gold", keep: false, persist: true, gold: loot.amount };
  }

  if (loot.kind === "relic") {
    if (
      loot.puzzleDepth !== undefined &&
      input.claimedPuzzleRewards.includes(loot.puzzleDepth)
    ) {
      return { event: "duplicate-relic", keep: false, persist: true };
    }
    input.onRelic?.();
    if (loot.puzzleDepth !== undefined) {
      input.claimedPuzzleRewards.push(loot.puzzleDepth);
    }
    hero.gold += loot.amount;
    return { event: "relic", keep: false, persist: true, gold: loot.amount };
  }

  if (loot.kind === "seal") {
    input.onSeal?.();
    return { event: "seal", keep: false, persist: true };
  }

  if (loot.kind === "item" && loot.item) {
    const item = loot.item;
    if (storeLoot(hero.bag, item)) {
      return { event: "item", keep: false, persist: true, item };
    }
    if (input.autoSellEnabled) {
      const plan = planFullBagAutoSell(
        hero.bag,
        item,
        hero.equip,
        input.selectedBagUid,
      );
      if (plan.kind === "replace") {
        hero.bag[plan.index] = item;
        const gold = gearSellValue(plan.sold);
        hero.gold += gold;
        return {
          event: "auto-sell-replaced",
          keep: false,
          persist: true,
          item,
          sold: plan.sold,
          gold,
        };
      }
      if (plan.kind === "sell-incoming") {
        const gold = gearSellValue(item);
        hero.gold += gold;
        return {
          event: "auto-sold-incoming",
          keep: false,
          persist: true,
          item,
          sold: item,
          gold,
        };
      }
    }
    return { event: "bag-full", keep: true, persist: false, item };
  }

  if (loot.kind === "hp") {
    if ((hero.potHp ?? 0) >= 5) {
      return { event: "potion-full", keep: true, persist: false };
    }
    hero.potHp = (hero.potHp ?? 0) + 1;
    return { event: "hp", keep: false, persist: false };
  }

  if (loot.kind === "mp" || loot.kind === "item") {
    if ((hero.potMp ?? 0) >= 5) {
      return { event: "potion-full", keep: true, persist: false };
    }
    hero.potMp = (hero.potMp ?? 0) + 1;
    return { event: "mp", keep: false, persist: false };
  }

  return { event: "outside", keep: true, persist: false };
}

