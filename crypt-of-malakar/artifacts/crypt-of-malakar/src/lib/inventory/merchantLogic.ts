import {
  getAreaBoundedDropDepth,
} from "../areaDefinitions";
import { createConsumableItem, rollItem } from "./itemGeneration";
import type { InventoryItem } from "./types";
import type { PlayerClassId } from "../playerClasses";
import { itemScore } from "./bagLogic";

export const POTION_PRICE = 30;
export const ETHER_PRICE = 40;

export function itemPrice(item: InventoryItem, depth: number): number {
  if (item.kind === "consumable") return Math.max(25, (item.sellPrice ?? 0) * 2);
  return Math.max(25, Math.round(itemScore(item) * 3 + depth * 6));
}

export function rollShopStock(
  depth: number,
  classId: PlayerClassId = "warrior",
  mapCatalogVersion?: number,
  random: () => number = Math.random,
): InventoryItem[] {
  const stockDepth = getAreaBoundedDropDepth(depth, 1, mapCatalogVersion);
  return [
    ...[0, 1, 2].map(() =>
    rollItem(stockDepth, random, classId, "common", mapCatalogVersion),
    ),
    createConsumableItem("Ironskin Tonic"),
    createConsumableItem("Fury Brew"),
    createConsumableItem("Swiftstep Elixir"),
  ];
}
