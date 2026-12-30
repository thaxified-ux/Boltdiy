export const HERO_STATS_VERSION = 1;

export type HeroAttribute = "str" | "vit" | "int" | "dex";
export type HeroAttributes = Record<HeroAttribute, number>;

export const BASE_HERO_ATTRIBUTES: HeroAttributes = {
  str: 12,
  vit: 10,
  int: 8,
  dex: 9,
};

export const STAT_POINTS_PER_LEVEL = 3;

function safeAttribute(value: unknown, fallback: number) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value as number)) : fallback;
}

export function migrateHeroStats(save: {
  statsVersion?: number;
  attributes?: Partial<HeroAttributes>;
  statPoints?: number;
  heroLevel?: number;
}) {
  if ((save.statsVersion ?? 0) >= HERO_STATS_VERSION) {
    return {
      statsVersion: HERO_STATS_VERSION,
      attributes: {
        str: safeAttribute(save.attributes?.str, BASE_HERO_ATTRIBUTES.str),
        vit: safeAttribute(save.attributes?.vit, BASE_HERO_ATTRIBUTES.vit),
        int: safeAttribute(save.attributes?.int, BASE_HERO_ATTRIBUTES.int),
        dex: safeAttribute(save.attributes?.dex, BASE_HERO_ATTRIBUTES.dex),
      },
      statPoints: safeAttribute(save.statPoints, 0),
    };
  }
  return {
    statsVersion: HERO_STATS_VERSION,
    attributes: { ...BASE_HERO_ATTRIBUTES },
    statPoints: Math.max(
      0,
      Math.floor((safeAttribute(save.heroLevel, 1) - 1) * STAT_POINTS_PER_LEVEL),
    ),
  };
}

export function grantHeroLevelPoints(hero: { statPoints?: number }) {
  hero.statPoints = Math.max(0, Math.floor(hero.statPoints ?? 0)) + STAT_POINTS_PER_LEVEL;
}

export function changeHeroAttribute(
  hero: {
    attributes: HeroAttributes;
    statPoints: number;
    dmg: number;
    maxHp: number;
    hp: number;
    maxMp: number;
    mp: number;
  },
  attribute: HeroAttribute,
  direction: 1 | -1,
) {
  if (direction === 1 && hero.statPoints <= 0) return false;
  if (direction === -1 && hero.attributes[attribute] <= BASE_HERO_ATTRIBUTES[attribute]) {
    return false;
  }

  hero.attributes[attribute] += direction;
  hero.statPoints -= direction;
  if (attribute === "str") hero.dmg += direction;
  if (attribute === "vit") {
    hero.maxHp += direction * 4;
    hero.hp = Math.min(hero.maxHp, Math.max(0, hero.hp + direction * 4));
  }
  if (attribute === "int") {
    hero.maxMp += direction * 3;
    hero.mp = Math.min(hero.maxMp, Math.max(0, hero.mp + direction * 3));
  }
  return true;
}

export function dexterityBonuses(attributes?: Partial<HeroAttributes>) {
  const added = Math.max(0, safeAttribute(attributes?.dex, BASE_HERO_ATTRIBUTES.dex) - BASE_HERO_ATTRIBUTES.dex);
  const bonus = Math.min(0.2, added * 0.01);
  return { moveSpeed: bonus, critChance: Math.min(0.25, added * 0.01) };
}

export function skillPowerBonus(attributes?: Partial<HeroAttributes>) {
  const added = Math.max(0, safeAttribute(attributes?.int, BASE_HERO_ATTRIBUTES.int) - BASE_HERO_ATTRIBUTES.int);
  return added * 0.02;
}
