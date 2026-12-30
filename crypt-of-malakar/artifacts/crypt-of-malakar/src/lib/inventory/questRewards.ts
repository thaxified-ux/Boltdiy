import { BAG_CAPACITY } from "../gearComparison";
import { createBellkeepersEchoItem, rollItem } from "./itemGeneration";
import type { PlayerClassId } from "../playerClasses";
import type { InventoryHero, InventoryItem } from "./types";

export type InventoryQuestReward =
  | { kind: "gold"; amount: number }
  | { kind: "gear"; item: InventoryItem }
  | { kind: "bag-full" };

export type BellwaterShrineRewardResult =
  | { kind: "claimed"; item: InventoryItem }
  | { kind: "bag-full" }
  | { kind: "unavailable" };

export function claimBellwaterShrineReward(input: {
  hero: InventoryHero;
  questAccepted: boolean;
  battleCleared: boolean;
  alreadyClaimed: boolean;
}): BellwaterShrineRewardResult {
  if (!input.questAccepted || !input.battleCleared || input.alreadyClaimed) {
    return { kind: "unavailable" };
  }
  if (input.hero.bag.length >= BAG_CAPACITY) return { kind: "bag-full" };
  const item = createBellkeepersEchoItem();
  input.hero.bag.push(item);
  return { kind: "claimed", item };
}

export function canReceiveVillageQuestReward(
  hero: InventoryHero,
  questId: string,
): boolean {
  return questId !== "archers" || hero.bag.length < BAG_CAPACITY;
}

export function grantVillageQuestInventoryReward(input: {
  hero: InventoryHero;
  questId: string;
  depth: number;
  classId: PlayerClassId;
  mapCatalogVersion?: number;
  random?: () => number;
}): InventoryQuestReward | null {
  if (input.questId === "tomas" || input.questId === "wilds-hunt") {
    const amount = input.questId === "tomas" ? 150 : 200;
    input.hero.gold += amount;
    return { kind: "gold", amount };
  }
  if (input.questId !== "archers") return null;
  if (!canReceiveVillageQuestReward(input.hero, input.questId)) {
    return { kind: "bag-full" };
  }
  const item = rollItem(
    input.depth,
    input.random ?? Math.random,
    input.classId,
    "rare",
    input.mapCatalogVersion,
  );
  input.hero.bag.push(item);
  return { kind: "gear", item };
}
