import {
  getFinalDepthForLayout,
  isNewAreaLayout,
  NEW_AREA_LAYOUT_VERSION,
} from "./areaDefinitions";

export const NORMAL_GEAR_DROP_CHANCE = 0.12;
export const NORMAL_POTION_DROP_CHANCE = 0.18;
export const GEAR_PITY_MAX_PERCENT = 18;
export const GEAR_PITY_STEP_PERCENT = 1;

export type NormalDropKind = "gold-only" | "potion" | "gear";

export type NormalDropRoll = {
  kind: NormalDropKind;
  gearChance: number;
  nextGearPity: number;
};

export type EnemyRewardPlan = {
  potion: boolean;
  gearFloor: GearRarity | null;
  nextGearPity: number;
};

export type GearRarity = "common" | "magic" | "rare" | "epic" | "legendary";

const RARITIES: GearRarity[] = ["common", "magic", "rare", "epic", "legendary"];
const CRYPT_RARITY_WEIGHTS = [0.72, 0.21, 0.06, 0.009, 0.001];
const WILDS_RARITY_WEIGHTS = [0.55, 0.30, 0.12, 0.027, 0.003];
const RARITY_PROGRESS_DEPTH = 7;
const POST_WILDS_QUALITY_STEP = 0.005;
const POST_WILDS_QUALITY_CAP = 0.02;

function normalizedRandom(random: () => number): number {
  const value = random();
  return Number.isFinite(value) ? Math.max(0, Math.min(0.999999999, value)) : 0;
}

export function normalizeGearPity(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(GEAR_PITY_MAX_PERCENT, Math.floor(value)));
}

export function restoreGearPity<T extends { gearLuck?: unknown }>(
  save: T,
): T & { gearLuck: number } {
  return { ...save, gearLuck: normalizeGearPity(save.gearLuck) };
}

export function advanceGearPityAfterMiss(value: unknown): number {
  return Math.min(
    GEAR_PITY_MAX_PERCENT,
    normalizeGearPity(value) + GEAR_PITY_STEP_PERCENT,
  );
}

export function resetGearPity(): number {
  return 0;
}

/**
 * One roll chooses exactly one ordinary-enemy bonus outcome. Gold itself is
 * always awarded separately; the pity bonus takes its probability from the
 * gold-only result, leaving potion odds fixed.
 */
export function rollNormalEnemyDrop(
  random: () => number,
  gearPity: unknown,
): NormalDropRoll {
  const pity = normalizeGearPity(gearPity);
  const gearChance = NORMAL_GEAR_DROP_CHANCE + pity / 100;
  const roll = normalizedRandom(random);
  if (roll < gearChance) {
    return { kind: "gear", gearChance, nextGearPity: resetGearPity() };
  }
  if (roll < gearChance + NORMAL_POTION_DROP_CHANCE) {
    return {
      kind: "potion",
      gearChance,
      nextGearPity: advanceGearPityAfterMiss(pity),
    };
  }
  return {
    kind: "gold-only",
    gearChance,
    nextGearPity: advanceGearPityAfterMiss(pity),
  };
}

/** Champions and bosses use this for their normal potion chance while their
 * guaranteed gear is supplied separately. */
export function rollPotionDrop(random: () => number): boolean {
  return normalizedRandom(random) < NORMAL_POTION_DROP_CHANCE;
}

export function rollEnemyRewardPlan(
  random: () => number,
  enemy: {
    boss?: boolean;
    champion?: boolean;
    smallSlime?: boolean;
  },
  gearPity: unknown,
): EnemyRewardPlan {
  const pity = normalizeGearPity(gearPity);
  if (enemy.boss) {
    return {
      potion: rollPotionDrop(random),
      gearFloor: "epic",
      nextGearPity: resetGearPity(),
    };
  }
  if (enemy.champion) {
    return {
      potion: rollPotionDrop(random),
      gearFloor: "rare",
      nextGearPity: resetGearPity(),
    };
  }
  if (enemy.smallSlime) {
    return {
      potion: false,
      gearFloor: null,
      nextGearPity: advanceGearPityAfterMiss(pity),
    };
  }
  const ordinary = rollNormalEnemyDrop(random, pity);
  return {
    potion: ordinary.kind === "potion",
    gearFloor: ordinary.kind === "gear" ? "common" : null,
    nextGearPity: ordinary.nextGearPity,
  };
}

export function rarityWeightsForDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): number[] {
  const safeDepth = Math.max(1, Number.isFinite(depth) ? depth : 1);
  const progressDepth = isNewAreaLayout(mapCatalogVersion)
    // Keep the Crypt and Wilds rarity curve intact; future depths continue
    // from the same post-Wilds step instead of stretching Acts 1 and 2.
    ? Math.min(8, getFinalDepthForLayout(mapCatalogVersion))
    : RARITY_PROGRESS_DEPTH;
  const progress = Math.max(
    0,
    Math.min(1, (safeDepth - 1) / (progressDepth - 1)),
  );
  const weights = CRYPT_RARITY_WEIGHTS.map((weight, index) =>
    weight + (WILDS_RARITY_WEIGHTS[index] - weight) * progress,
  );
  const laterDepthGain = Math.min(
    POST_WILDS_QUALITY_CAP,
    Math.max(0, safeDepth - progressDepth) * POST_WILDS_QUALITY_STEP,
  );
  const higherRarityWeight = weights
    .slice(1)
    .reduce((sum, weight) => sum + weight, 0);
  weights[0] -= laterDepthGain;
  if (higherRarityWeight > 0) {
    for (let index = 1; index < weights.length; index += 1) {
      weights[index] += laterDepthGain * (weights[index] / higherRarityWeight);
    }
  }
  return weights;
}

export function rollGearRarity(
  depth: number,
  random: () => number,
  minimum: GearRarity = "common",
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): GearRarity {
  const minIndex = Math.max(0, RARITIES.indexOf(minimum));
  const weights = rarityWeightsForDepth(depth, mapCatalogVersion);
  const eligibleWeights = weights.map((weight, index) =>
    index < minIndex ? 0 : weight,
  );
  const total = eligibleWeights.reduce((sum, weight) => sum + weight, 0);
  let roll = normalizedRandom(random) * total;
  for (let index = minIndex; index < RARITIES.length; index += 1) {
    roll -= eligibleWeights[index];
    if (roll < 0) return RARITIES[index];
  }
  return RARITIES[RARITIES.length - 1];
}

export function scaledGoldSinkCost(
  baseAtDepthOne: number,
  perDepth: number,
  depth: number,
): number {
  return Math.max(
    1,
    Math.round(baseAtDepthOne + Math.max(0, depth - 1) * perDepth),
  );
}

export function affixRerollCost(depth: number): number {
  return scaledGoldSinkCost(80, 20, depth);
}

export function stockRefreshCost(depth: number): number {
  return scaledGoldSinkCost(50, 10, depth);
}

export function paidShrineBlessingCost(depth: number): number {
  return scaledGoldSinkCost(120, 20, depth);
}

export type StockOffer = {
  uid?: number;
  name?: string;
  rarity?: string;
  atk?: number;
  def?: number;
  hp?: number;
};

function offerSignature(offer: StockOffer): string {
  return [
    offer.name ?? "",
    offer.rarity ?? "",
    offer.atk ?? "",
    offer.def ?? "",
    offer.hp ?? "",
  ].join("|");
}

/**
 * Retry a refresh if its visible offers happen to match the current stock.
 * This makes a paid refresh observably useful rather than a no-op.
 */
export function generateChangedStock<T extends StockOffer>(
  current: readonly T[],
  generate: () => T[],
): T[] {
  let next = generate();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const signatures = next.map(offerSignature);
    if (
      next.length !== current.length ||
      signatures.some((signature, index) => signature !== offerSignature(current[index] ?? {}))
    ) {
      return next;
    }
    next = generate();
  }
  return next;
}
