import { goldFromKillWithAffixes } from "../gearAffixes";
import { rollEnemyRewardPlan, resetGearPity } from "../lootDrops";
import {
  createIronSwordItem,
  createConsumableItem,
  createLegendaryItem,
  createMaterialItem,
  rollItem,
  type MaterialId,
  type ConsumableId,
} from "./itemGeneration";
import type { InventoryItem, LootDrop } from "./types";
import type { GearRarity } from "../lootDrops";
import type { PlayerClassId } from "../playerClasses";
import { LEGENDARY_ITEMS } from "../legendaryItems";

export type EnemyKillRewardInput = {
  nextId: number;
  x: number;
  y: number;
  gold: number;
  goldBonus: number;
  depth: number;
  guaranteedGearDepth?: number;
  classId: PlayerClassId;
  mapCatalogVersion?: number;
  gearPity: number;
  boss?: boolean;
  champion?: boolean;
  smallSlime?: boolean;
  enemyKind?: string;
  ownedLegendaryNames?: readonly string[];
  random: () => number;
  onChampion?: () => void;
  createItem?: (
    depth: number,
    random: () => number,
    classId: PlayerClassId,
    minimumRarity: GearRarity,
    mapCatalogVersion?: number,
  ) => InventoryItem;
};

export type EnemyKillRewardResult = {
  loot: LootDrop[];
  nextId: number;
  gearPity: number;
};

export function createFirstKillIronSwordDrop(
  id: number,
  x: number,
  y: number,
  random: () => number,
): LootDrop {
  return {
    id,
    x,
    y,
    kind: "item",
    amount: 0,
    bob: random() * 6,
    item: createIronSwordItem(),
  };
}

export function shouldDropFirstKillIronSword(input: {
  alreadyClaimed: boolean;
  classId: PlayerClassId;
  weapon: InventoryItem | null | undefined;
  bag: readonly InventoryItem[];
}): boolean {
  if (input.alreadyClaimed) return false;
  if (input.classId !== "warrior") return true;
  const hasIronSword = [input.weapon, ...input.bag].some(
    (item) => item?.slot === "weapon" &&
      (item.base === "Iron Sword" || item.name === "Iron Sword"),
  );
  return !hasIronSword;
}

/**
 * Creates the drops awarded for a kill. Boss chest placement/portal effects
 * remain world interactions; this function owns the gold, potion and gear rolls.
 */
export function createEnemyKillRewards(
  input: EnemyKillRewardInput,
): EnemyKillRewardResult {
  const createItem = input.createItem ?? rollItem;
  const loot: LootDrop[] = [];
  let nextId = input.nextId;

  loot.push({
    id: nextId++,
    x: input.x,
    y: input.y,
    kind: "gold",
    amount: goldFromKillWithAffixes(input.gold, input.goldBonus),
    bob: input.random() * 6,
  });

  const reward = rollEnemyRewardPlan(
    input.random,
    {
      boss: input.boss,
      champion: input.champion,
      smallSlime: input.smallSlime,
    },
    input.gearPity,
  );
  let gearPity = reward.nextGearPity;
  const dropKind = reward.gearFloor === "common"
    ? "gear"
    : reward.potion
      ? "potion"
      : "gold-only";

  if (dropKind === "potion") {
    loot.push({
      id: nextId++,
      x: input.x + 4,
      y: input.y,
      kind: input.random() < 0.6 ? "hp" : "mp",
      amount: 10,
      bob: input.random() * 6,
    });
  }

  if (dropKind === "gear" && !input.smallSlime) {
    gearPity = resetGearPity();
    loot.push({
      id: nextId++,
      x: input.x - 4,
      y: input.y + 2,
      kind: "item",
      amount: 0,
      bob: input.random() * 6,
      item: createItem(
        input.depth,
        input.random,
        input.classId,
        "common",
        input.mapCatalogVersion,
      ),
    });
  }

  if (input.champion) {
    input.onChampion?.();
    loot.push({
      id: nextId++,
      x: input.x + 4,
      y: input.y + 3,
      kind: "item",
      amount: 0,
      bob: input.random() * 6,
      item: createItem(
        input.guaranteedGearDepth ?? input.depth,
        input.random,
        input.classId,
        "rare",
        input.mapCatalogVersion,
      ),
    });
    if (input.random() < 0.1) {
      const consumables: ConsumableId[] = ["Ironskin Tonic", "Fury Brew", "Swiftstep Elixir"];
      loot.push({
        id: nextId++,
        x: input.x + 2,
        y: input.y - 3,
        kind: "item",
        amount: 0,
        bob: input.random() * 6,
        item: createConsumableItem(
          consumables[Math.floor(input.random() * consumables.length)]!,
        ),
      });
    }
  }

  if (
    input.boss &&
    (input.enemyKind === "malakar" ||
      input.enemyKind === "thornlord" ||
      input.enemyKind === "reaper")
  ) {
    const eligibleLegendaries = LEGENDARY_ITEMS.filter(
      (item) =>
        item.classId === input.classId &&
        !input.ownedLegendaryNames?.some(
          (owned) => owned.toLowerCase() === item.name.toLowerCase(),
        ),
    );
    const guaranteedFinalBossLegendary = input.enemyKind === "reaper";
    if (
      eligibleLegendaries.length > 0 &&
      (guaranteedFinalBossLegendary || input.random() < 0.08)
    ) {
      const definition = eligibleLegendaries[
        Math.floor(input.random() * eligibleLegendaries.length)
      ]!;
      loot.push({
        id: nextId++,
        x: input.x + 3,
        y: input.y - 5,
        kind: "item",
        amount: 0,
        bob: input.random() * 6,
        item: createLegendaryItem(definition.name),
      });
    }
  }

  const materialDrop: Partial<Record<string, {
    name: MaterialId;
    chance: number;
    eliteOnly?: boolean;
  }>> = {
    skeleton: { name: "Bone Dust", chance: 0.4 },
    boneArcher: { name: "Bone Dust", chance: 0.4 },
    slime: { name: "Slime Gel", chance: 0.4 },
    bat: { name: "Bat Wing", chance: 0.3 },
    eye: { name: "Bat Wing", chance: 0.3 },
    goblin: { name: "Goblin Tooth", chance: 0.3 },
    wolf: { name: "Wolf Fang", chance: 0.3 },
    boar: { name: "Boar Tusk", chance: 0.25 },
    wisp: { name: "Wisp Essence", chance: 0.2 },
    ogre: { name: "Ogre Hide", chance: 0.15, eliteOnly: true },
  };
  const material = input.enemyKind ? materialDrop[input.enemyKind] : undefined;
  if (
    material &&
    (!material.eliteOnly || input.champion) &&
    input.random() < material.chance
  ) {
    loot.push({
      id: nextId++,
      x: input.x + 2,
      y: input.y - 3,
      kind: "item",
      amount: 0,
      bob: input.random() * 6,
      item: createMaterialItem(material.name),
    });
  }

  return { loot, nextId, gearPity };
}
