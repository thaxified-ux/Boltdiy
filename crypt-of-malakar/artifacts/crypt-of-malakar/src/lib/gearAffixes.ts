export type GearAffixId =
  | "vampiric"
  | "keen"
  | "arcane"
  | "swift"
  | "fortune"
  | "warding"
  | "quick";

export type AffixRarity = "common" | "magic" | "rare" | "epic" | "legendary";

export type AffixItem = {
  name: string;
  base?: string;
  rarity?: AffixRarity;
  affixes?: GearAffixId[];
};

export const BELLKEEPERS_ECHO_EFFECT =
  "When ready, halves the next hit you take. Recharges after 8 seconds.";

export function isBellkeepersEcho(
  item: Pick<AffixItem, "name" | "base"> | null | undefined,
): boolean {
  return item?.base === "Bellkeeper's Echo" || item?.name === "Bellkeeper's Echo";
}

export function uniqueGearEffect(item: Pick<AffixItem, "name" | "base">): string | null {
  return isBellkeepersEcho(item) ? BELLKEEPERS_ECHO_EFFECT : null;
}

export type GearAffixTotals = {
  lifesteal: number;
  critChance: number;
  mpRestoreBonus: number;
  moveSpeed: number;
  goldBonus: number;
  damageReduction: number;
  cooldownReduction: number;
};

export const GEAR_AFFIXES: Record<GearAffixId, {
  name: string;
  description: string;
}> = {
  vampiric: {
    name: "Vampiric",
    description: "Heals 4% of damage dealt, at least 1 HP per hit",
  },
  keen: {
    name: "Keen",
    description: "+6% crit chance; critical hits deal 2x damage",
  },
  arcane: {
    name: "Arcane",
    description: "+25% MP restored by potions and shrines",
  },
  swift: {
    name: "Swift",
    description: "+6% movement speed",
  },
  fortune: {
    name: "Fortune",
    description: "+10% gold from kills",
  },
  warding: {
    name: "Warding",
    description: "Reduce incoming damage by 1 (minimum 1)",
  },
  quick: {
    name: "Quick",
    description: "-8% skill cooldowns",
  },
};

const AFFIX_IDS = Object.keys(GEAR_AFFIXES) as GearAffixId[];
const AFFIX_COUNT_BY_RARITY: Partial<Record<AffixRarity, number>> = {
  rare: 1,
  epic: 2,
  legendary: 3,
};
const LEGACY_PREFIXES = Object.fromEntries(
  AFFIX_IDS.map((id) => [GEAR_AFFIXES[id].name.toLowerCase(), id]),
) as Record<string, GearAffixId>;

export const ZERO_GEAR_AFFIX_TOTALS: GearAffixTotals = {
  lifesteal: 0,
  critChance: 0,
  mpRestoreBonus: 0,
  moveSpeed: 0,
  goldBonus: 0,
  damageReduction: 0,
  cooldownReduction: 0,
};

export function rollGearAffixes(
  rarity: AffixRarity,
  random: () => number,
  excluded: readonly GearAffixId[] = [],
): GearAffixId[] {
  const count = AFFIX_COUNT_BY_RARITY[rarity] ?? 0;
  const excludedSet = new Set(excluded);
  const remaining = AFFIX_IDS.filter((id) => !excludedSet.has(id));
  const rolled: GearAffixId[] = [];
  while (rolled.length < count && remaining.length) {
    const index = Math.min(
      remaining.length - 1,
      Math.floor(Math.max(0, Math.min(0.999999999, random())) * remaining.length),
    );
    rolled.push(remaining.splice(index, 1)[0]);
  }
  return rolled;
}

export function normalizeItemAffixes<T extends AffixItem>(item: T): T {
  const existing = Array.isArray(item.affixes)
    ? item.affixes.filter((id): id is GearAffixId => AFFIX_IDS.includes(id))
    : [];
  if (existing.length) return { ...item, affixes: [...new Set(existing)] };
  const prefix = item.name.trim().split(/\s+/, 1)[0]?.toLowerCase();
  const legacyAffix = prefix ? LEGACY_PREFIXES[prefix] : undefined;
  if (legacyAffix) return { ...item, affixes: [legacyAffix] };
  if (Array.isArray(item.affixes)) return { ...item, affixes: [] };
  return item;
}

export function calculateGearAffixTotals(
  items: Array<AffixItem | null | undefined>,
): GearAffixTotals {
  const counts = new Map<GearAffixId, number>();
  for (const rawItem of items) {
    if (!rawItem) continue;
    const item = normalizeItemAffixes(rawItem);
    for (const id of item.affixes ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const percent = (value: number) => Math.round(value * 1_000_000_000) / 1_000_000_000;
  return {
    lifesteal: percent(Math.min(0.12, (counts.get("vampiric") ?? 0) * 0.04)),
    critChance: percent(Math.min(0.3, (counts.get("keen") ?? 0) * 0.06)),
    mpRestoreBonus: percent((counts.get("arcane") ?? 0) * 0.25),
    moveSpeed: percent(Math.min(0.2, (counts.get("swift") ?? 0) * 0.06)),
    goldBonus: percent(Math.min(0.5, (counts.get("fortune") ?? 0) * 0.1)),
    damageReduction: counts.get("warding") ?? 0,
    cooldownReduction: percent(Math.min(0.3, (counts.get("quick") ?? 0) * 0.08)),
  };
}

export function rollCriticalDamage(
  damage: number,
  critChance: number,
  random: () => number,
): { damage: number; critical: boolean } {
  const critical = random() < Math.max(0, Math.min(0.3, critChance));
  return { damage: critical ? damage * 2 : damage, critical };
}

export function damageAfterWarding(amount: number, warding: number): number {
  return Math.max(1, amount - Math.max(0, Math.floor(warding)));
}

export function restoreMpWithAffixes(amount: number, bonus: number): number {
  return Math.max(0, Math.round(amount * (1 + Math.max(0, bonus))));
}

export function goldFromKillWithAffixes(amount: number, bonus: number): number {
  return Math.max(0, Math.round(amount * (1 + Math.max(0, Math.min(0.5, bonus)))));
}

export function cooldownWithAffixes(seconds: number, reduction: number): number {
  return Math.max(0.1, seconds * (1 - Math.max(0, Math.min(0.3, reduction))));
}

export function affixPrefix(ids: GearAffixId[]): string {
  return ids.map((id) => GEAR_AFFIXES[id].name).join(" ");
}

export function rerollItemAffixes<T extends AffixItem & { base?: string }>(
  item: T,
  random: () => number,
): T {
  const normalized = normalizeItemAffixes(item);
  const oldPrefix = affixPrefix(normalized.affixes ?? []);
  const base =
    typeof item.base === "string" && item.base.trim()
      ? item.base.trim()
      : oldPrefix && item.name.startsWith(`${oldPrefix} `)
        ? item.name.slice(oldPrefix.length + 1)
        : item.name;
  const affixes = rollGearAffixes(item.rarity ?? "common", random);
  return {
    ...item,
    base,
    affixes,
    name: `${affixPrefix(affixes)} ${base}`,
  };
}

export function affixDescriptions(item: AffixItem): Array<{
  id: GearAffixId;
  name: string;
  description: string;
}> {
  return (normalizeItemAffixes(item).affixes ?? []).map((id) => ({
    id,
    name: GEAR_AFFIXES[id].name,
    description: GEAR_AFFIXES[id].description,
  }));
}

type SaveWithGear = {
  weapon?: AffixItem | null;
  armor?: AffixItem | null;
  helmet?: AffixItem | null;
  amulet?: AffixItem | null;
  ring?: AffixItem | null;
  boots?: AffixItem | null;
  gloves?: AffixItem | null;
  bag?: AffixItem[];
  floors?: Record<string, {
    loot?: Array<{ item?: AffixItem }>;
    merchantStocks?: Record<string, AffixItem[]>;
  }>;
};

export function migrateSavedGearAffixes<T extends SaveWithGear>(save: T): T {
  const normalize = (item: AffixItem | null | undefined) =>
    item ? normalizeItemAffixes(item) : item;
  save.weapon = normalize(save.weapon);
  save.armor = normalize(save.armor);
  save.helmet = normalize(save.helmet);
  save.amulet = normalize(save.amulet);
  save.ring = normalize(save.ring);
  save.boots = normalize(save.boots);
  save.gloves = normalize(save.gloves);
  if (Array.isArray(save.bag)) save.bag = save.bag.map((item) => normalize(item)!);
  for (const floor of Object.values(save.floors ?? {})) {
    for (const loot of floor.loot ?? []) {
      if (loot.item) loot.item = normalize(loot.item)!;
    }
    for (const [tile, stock] of Object.entries(floor.merchantStocks ?? {})) {
      floor.merchantStocks![tile] = stock.map((item) => normalize(item)!);
    }
  }
  return save;
}
