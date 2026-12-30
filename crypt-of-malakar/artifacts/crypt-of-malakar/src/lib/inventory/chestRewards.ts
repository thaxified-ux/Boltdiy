import { resetGearPity } from "../lootDrops";
import { createConsumableItem, rollItem, type ConsumableId } from "./itemGeneration";
import { getAreaBoundedDropDepth } from "../areaDefinitions";
import type { GearRarity } from "../lootDrops";
import type { InventoryItem, LootDrop } from "./types";
import type { PlayerClassId } from "../playerClasses";

export function createChestRewards(input: {
  nextId: number;
  x: number;
  y: number;
  depth: number;
  classId: PlayerClassId;
  mapCatalogVersion?: number;
  bossChest: boolean;
  random: () => number;
  createItem?: (
    depth: number,
    random: () => number,
    classId: PlayerClassId,
    minimumRarity: GearRarity,
    mapCatalogVersion?: number,
  ) => InventoryItem;
}) {
  const createItem = input.createItem ?? rollItem;
  const loot: LootDrop[] = [];
  let nextId = input.nextId;
  const count = 2 + Math.floor(input.random() * 3);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    loot.push({
      id: nextId++,
      x: input.x + Math.cos(angle) * 4,
      y: input.y + Math.sin(angle) * 4,
      kind: "gold",
      amount: 8 + Math.floor(input.random() * 10) + input.depth * 4,
      bob: input.random() * 6,
    });
  }
  loot.push({
    id: nextId++,
    x: input.x,
    y: input.y + 4,
    kind: "item",
    amount: 0,
    bob: input.random() * 6,
    item: createItem(
      getAreaBoundedDropDepth(
        input.depth,
        input.random() < 0.3 ? 2 : 1,
        input.mapCatalogVersion,
      ),
      input.random,
      input.classId,
      input.bossChest ? "epic" : "common",
      input.mapCatalogVersion,
    ),
  });
  if (input.random() < 0.25) {
    const consumables: ConsumableId[] = ["Ironskin Tonic", "Fury Brew", "Swiftstep Elixir"];
    const item = createConsumableItem(
      consumables[Math.floor(input.random() * consumables.length)]!,
    );
    loot.push({
      id: nextId++,
      x: input.x + 2,
      y: input.y - 3,
      kind: "item",
      amount: 0,
      bob: input.random() * 6,
      item,
    });
  }
  return {
    loot,
    nextId,
    gearPity: resetGearPity(),
  };
}

export function createBossFallbackGearDrop(input: {
  id: number;
  x: number;
  y: number;
  depth: number;
  classId: PlayerClassId;
  mapCatalogVersion?: number;
  random: () => number;
  createItem?: (
    depth: number,
    random: () => number,
    classId: PlayerClassId,
    minimumRarity: GearRarity,
    mapCatalogVersion?: number,
  ) => InventoryItem;
}): LootDrop {
  const createItem = input.createItem ?? rollItem;
  return {
    id: input.id,
    x: input.x,
    y: input.y + 5,
    kind: "item",
    amount: 0,
    bob: input.random() * 6,
    item: createItem(
      getAreaBoundedDropDepth(input.depth, 1, input.mapCatalogVersion),
      input.random,
      input.classId,
      "epic",
      input.mapCatalogVersion,
    ),
  };
}
