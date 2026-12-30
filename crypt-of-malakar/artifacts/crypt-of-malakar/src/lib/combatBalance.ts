export type CryptEnemyKind = "skeleton" | "slime" | "bat" | "goblin" | "boneArcher";
export type WildEnemyKind = "wolf" | "wisp" | "ogre" | "boar";
export type CathedralEnemyKind = "knight" | "advancedGoblin" | "eliteGoblin" | "warlock";
export type RegularEnemyKind = CryptEnemyKind | WildEnemyKind | CathedralEnemyKind;
export type ChampionAffix = "SAVAGE" | "SWIFT" | "ARMORED" | "CURSED";
export type ProgressionBossKind = "malakar" | "thornlord" | "reaper";

import {
  BONE_ARCHER_AIM_SECONDS,
  BONE_ARCHER_RANGE,
  BOAR_CHARGE_WINDUP_SECONDS,
  MAX_BONE_ARCHER_ARROWS,
} from "./enemyTelegraphs";
import {
  getAreaForDepth,
  getEnemySpawnWeights,
  NEW_AREA_LAYOUT_VERSION,
} from "./areaDefinitions";

export {
  BONE_ARCHER_AIM_SECONDS,
  BONE_ARCHER_RANGE,
  BOAR_CHARGE_WINDUP_SECONDS,
  MAX_BONE_ARCHER_ARROWS,
} from "./enemyTelegraphs";

type BaseCombatStats = { hp: number; dmg: number };

const REGULAR_ENEMY_MOVE_SPEED: Record<RegularEnemyKind, number> = {
  skeleton: 22,
  slime: 14,
  bat: 34,
  goblin: 31,
  boneArcher: 13,
  knight: 19,
  advancedGoblin: 18,
  eliteGoblin: 22,
  warlock: 18,
  wolf: 42,
  wisp: 30,
  ogre: 18,
  boar: 26,
};

const CHAMPION_MOVE_SPEED_MULTIPLIER: Record<ChampionAffix, number> = {
  SAVAGE: 1,
  SWIFT: 1.3,
  ARMORED: 0.85,
  CURSED: 1.2,
};

export type ProgressionBossCombatStats = BaseCombatStats & {
  normalProjectileDamage: number;
  rageProjectileDamage: number;
  rageThreshold: number;
  normalVolleyCount: number;
  rageVolleyCount: number;
  normalCastCooldown: number;
  rageCastCooldown: number;
};

const PROGRESSION_BOSS_BASE_STATS: Record<ProgressionBossKind, ProgressionBossCombatStats> = {
  malakar: {
    hp: 380,
    dmg: 12,
    normalProjectileDamage: 7,
    rageProjectileDamage: 10,
    rageThreshold: 0.45,
    normalVolleyCount: 3,
    rageVolleyCount: 5,
    normalCastCooldown: 2.4,
    rageCastCooldown: 1.4,
  },
  thornlord: {
    hp: 680,
    dmg: 18,
    normalProjectileDamage: 7,
    rageProjectileDamage: 10,
    rageThreshold: 0.45,
    normalVolleyCount: 3,
    rageVolleyCount: 5,
    normalCastCooldown: 2.4,
    rageCastCooldown: 1.4,
  },
  reaper: {
    hp: 900,
    dmg: 20,
    normalProjectileDamage: 0,
    rageProjectileDamage: 0,
    rageThreshold: 0.45,
    normalVolleyCount: 0,
    rageVolleyCount: 0,
    normalCastCooldown: 3.2,
    rageCastCooldown: 1.8,
  },
};

export const REGULAR_ENEMY_BASE_STATS: Record<RegularEnemyKind, BaseCombatStats> = {
  skeleton: { hp: 12, dmg: 4 },
  slime: { hp: 8, dmg: 3 },
  bat: { hp: 6, dmg: 3 },
  goblin: { hp: 9, dmg: 3 },
  boneArcher: { hp: 10, dmg: 2 },
  knight: { hp: 15, dmg: 4 },
  advancedGoblin: { hp: 20, dmg: 6 },
  eliteGoblin: { hp: 25, dmg: 7 },
  warlock: { hp: 42, dmg: 9 },
  wolf: { hp: 18, dmg: 6 },
  wisp: { hp: 12, dmg: 5 },
  ogre: { hp: 34, dmg: 10 },
  boar: { hp: 16, dmg: 5 },
};

export function rollRegularEnemyKind(
  depth: number,
  random: () => number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): RegularEnemyKind {
  const weights = getEnemySpawnWeights(depth, mapCatalogVersion);
  if (!weights?.length) {
    throw new RangeError(`No enemy group is configured for depth ${depth}`);
  }
  const roll = Math.max(0, Math.min(0.999999999, random()));
  let cumulative = 0;
  for (const entry of weights) {
    cumulative += entry.chance;
    if (roll < cumulative) return entry.kind;
  }
  return weights[weights.length - 1].kind;
}

export const REGULAR_ENEMY_CHAMPION_CHANCE = 0.12;

export function getRegularEnemyChampionChance(depth: number): number {
  if (!Number.isFinite(depth) || depth <= 1) return 0;
  return Math.min(REGULAR_ENEMY_CHAMPION_CHANCE, 0.02 + (Math.floor(depth) - 2) * 0.02);
}

export function getRegularEnemyAttackCooldown(depth: number, normalCooldown: number): number {
  const floorDepth = Number.isFinite(depth) ? Math.max(1, Math.floor(depth)) : 1;
  const earlyFloorCooldown = Math.max(normalCooldown, 1.4);
  return Math.max(normalCooldown, earlyFloorCooldown - (floorDepth - 1) * 0.07);
}

function getEarlyFloorProgress(depth: number): number {
  if (!Number.isFinite(depth)) return 0;
  return Math.max(0, Math.min(1, (Math.floor(depth) - 1) / 4));
}

export function getRegularEnemyMoveSpeedScale(depth: number): number {
  return 0.85 + 0.15 * getEarlyFloorProgress(depth);
}

export function getProgressionBossCombatStats(
  kind: ProgressionBossKind,
): ProgressionBossCombatStats {
  return { ...PROGRESSION_BOSS_BASE_STATS[kind] };
}

export const CHAMPION_COMBAT_MULTIPLIERS: Record<
  ChampionAffix,
  Pick<BaseCombatStats, "hp" | "dmg">
> = {
  SAVAGE: { hp: 1.6, dmg: 1.8 },
  SWIFT: { hp: 1.4, dmg: 1.2 },
  ARMORED: { hp: 2.8, dmg: 1.2 },
  CURSED: { hp: 1.8, dmg: 1.5 },
};

export const EARLY_WILDS_SAVAGE_DAMAGE_MULTIPLIER = 1.4;

export function getSavageDamageMultiplier(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): number {
  const area = getAreaForDepth(depth, mapCatalogVersion);
  return area?.id === "wilds" && depth >= 5 && depth <= 6
    ? EARLY_WILDS_SAVAGE_DAMAGE_MULTIPLIER
    : CHAMPION_COMBAT_MULTIPLIERS.SAVAGE.dmg;
}

export function maySpawnSavageChampion(
  depth: number,
  mapCatalogVersion: number,
  savageAlreadySpawned: boolean,
): boolean {
  const earlyWildsFloor = getAreaForDepth(depth, mapCatalogVersion)?.id === "wilds" &&
    depth >= 5 && depth <= 6;
  return !earlyWildsFloor || !savageAlreadySpawned;
}

export function getRegularEnemyCombatStats(
  kind: RegularEnemyKind,
  depth: number,
  champion?: ChampionAffix | null,
  savageDamageMultiplier?: number,
): BaseCombatStats {
  const base = REGULAR_ENEMY_BASE_STATS[kind];
  const multiplier = champion ? CHAMPION_COMBAT_MULTIPLIERS[champion] : null;
  const damageMultiplier = champion === "SAVAGE" && savageDamageMultiplier !== undefined
    ? savageDamageMultiplier
    : multiplier?.dmg ?? 1;
  const earlyFloorProgress = getEarlyFloorProgress(depth);

  return {
    hp: Math.round(
      (base.hp + Math.max(0, depth - 1) * 2) *
        (0.85 + 0.15 * earlyFloorProgress) *
        (multiplier?.hp ?? 1),
    ),
    dmg: Math.round(
      (base.dmg + Math.floor(Math.max(0, depth - 1) / 3)) *
        (0.7 + 0.3 * earlyFloorProgress) *
        damageMultiplier,
    ),
  };
}

export function getRegularEnemyMoveSpeed(
  kind: RegularEnemyKind,
  champion?: ChampionAffix | null,
) {
  return Math.round(
    REGULAR_ENEMY_MOVE_SPEED[kind] * (champion ? CHAMPION_MOVE_SPEED_MULTIPLIER[champion] : 1),
  );
}

export function damageAfterArmor(enemyDamage: number, defense: number) {
  return Math.max(1, enemyDamage - Math.floor(defense / 2));
}

export function attacksToDefeat(enemyHp: number, playerAttack: number) {
  return Math.ceil(enemyHp / playerAttack);
}
