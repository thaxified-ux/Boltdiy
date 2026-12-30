import type { ProgressionBossKind, RegularEnemyKind } from "./combatBalance";

export const NEW_AREA_LAYOUT_VERSION = 5;
export const PURE_BOSS_FLOOR_LAYOUT_VERSION = 6;
export const TELEPORT_PIT_LAYOUT_VERSION = 7;
export const WILDS_RUNE_PUZZLE_LAYOUT_VERSION = 8;

export type AreaThemeKey = "crypt" | "wilds" | "cathedral";
export type EnemySpawnWeight = {
  kind: RegularEnemyKind;
  chance: number;
};
export type EnemySpawnBand = {
  firstDepth: number;
  lastDepth: number;
  enemies: readonly EnemySpawnWeight[];
};
export type AreaDefinition = {
  id: string;
  name: string;
  firstDepth: number;
  lastDepth: number;
  bossDepth: number;
  bossKind: ProgressionBossKind | null;
  theme: AreaThemeKey;
  accent: string;
  musicTrack: string | null;
  enemyGroups: readonly EnemySpawnBand[];
  runeGateDepths: readonly number[];
  relicPuzzleDepths: readonly number[];
  /** Enemy stat scaling offset, deliberately separate from the visible depth. */
  combatDepthOffset: number;
};

const cryptEarly: readonly EnemySpawnWeight[] = [
  { kind: "skeleton", chance: 0.35 },
  { kind: "slime", chance: 0.22 },
  { kind: "bat", chance: 0.27 },
  { kind: "goblin", chance: 0.16 },
];
const cryptArchers: readonly EnemySpawnWeight[] = [
  { kind: "skeleton", chance: 0.28 },
  { kind: "slime", chance: 0.17 },
  { kind: "bat", chance: 0.22 },
  { kind: "goblin", chance: 0.20 },
  { kind: "boneArcher", chance: 0.13 },
];
const wildsEarly: readonly EnemySpawnWeight[] = [
  { kind: "wolf", chance: 0.38 },
  { kind: "wisp", chance: 0.26 },
  { kind: "ogre", chance: 0.14 },
  { kind: "boar", chance: 0.22 },
];
const wildsLate: readonly EnemySpawnWeight[] = [
  { kind: "wolf", chance: 0.28 },
  { kind: "wisp", chance: 0.22 },
  { kind: "ogre", chance: 0.18 },
  { kind: "boar", chance: 0.32 },
];
const cathedralEarly: readonly EnemySpawnWeight[] = [
  { kind: "knight", chance: 0.34 },
  { kind: "advancedGoblin", chance: 0.36 },
  { kind: "bat", chance: 0.30 },
];
const cathedralLate: readonly EnemySpawnWeight[] = [
  { kind: "knight", chance: 0.30 },
  { kind: "advancedGoblin", chance: 0.40 },
  { kind: "bat", chance: 0.30 },
];

/**
 * The active run layout and future area placeholders live together here.
 * A new area is added by appending another four-floor entry and its enemy bands.
 */
export const AREA_DEFINITIONS: readonly AreaDefinition[] = [
  {
    id: "crypt",
    name: "CRYPT",
    firstDepth: 1,
    lastDepth: 4,
    bossDepth: 4,
    bossKind: "malakar",
    theme: "crypt",
    accent: "#9aa8bb",
    musicTrack: "crypt-theme.mp3",
    enemyGroups: [
      { firstDepth: 1, lastDepth: 2, enemies: cryptEarly },
      { firstDepth: 3, lastDepth: 4, enemies: cryptArchers },
    ],
    runeGateDepths: [2, 4],
    relicPuzzleDepths: [2, 4],
    combatDepthOffset: 0,
  },
  {
    id: "wilds",
    name: "WILDS",
    firstDepth: 5,
    lastDepth: 8,
    bossDepth: 8,
    bossKind: "thornlord",
    theme: "wilds",
    accent: "#91c66a",
    musicTrack: "crypt-theme.mp3",
    enemyGroups: [
      { firstDepth: 5, lastDepth: 6, enemies: wildsEarly },
      { firstDepth: 7, lastDepth: 8, enemies: wildsLate },
    ],
    runeGateDepths: [5, 6],
    relicPuzzleDepths: [5, 6],
    // D5 matches the old D6 Wilds combat scale; D8 remains just below old D10.
    combatDepthOffset: 1,
  },
  {
    id: "cathedral",
    name: "THE DROWNED CATHEDRAL",
    firstDepth: 9,
    lastDepth: 12,
    bossDepth: 12,
    bossKind: "reaper",
    theme: "cathedral",
    accent: "#55aebe",
    musicTrack: null,
    enemyGroups: [
      { firstDepth: 9, lastDepth: 10, enemies: cathedralEarly },
      { firstDepth: 11, lastDepth: 12, enemies: cathedralLate },
    ],
    runeGateDepths: [],
    relicPuzzleDepths: [],
    // One effective level above the old D8 Wilds scale, while continuing to
    // rise gradually through the four Cathedral floors.
    combatDepthOffset: 1,
  },
  {
    id: "area-4",
    name: "AREA 4",
    firstDepth: 13,
    lastDepth: 16,
    bossDepth: 16,
    bossKind: null,
    theme: "wilds",
    accent: "#9dba72",
    musicTrack: null,
    enemyGroups: [],
    runeGateDepths: [],
    relicPuzzleDepths: [],
    combatDepthOffset: 0,
  },
] satisfies readonly AreaDefinition[];

const legacyCryptEnemyGroups: readonly EnemySpawnBand[] = [
  { firstDepth: 1, lastDepth: 2, enemies: cryptEarly },
  { firstDepth: 3, lastDepth: 4, enemies: cryptArchers },
  {
    firstDepth: 5,
    lastDepth: 6,
    enemies: [
      { kind: "skeleton", chance: 0.22 },
      { kind: "slime", chance: 0.15 },
      { kind: "bat", chance: 0.18 },
      { kind: "goblin", chance: 0.21 },
      { kind: "boneArcher", chance: 0.24 },
    ],
  },
];
const legacyWildEnemyGroups: readonly EnemySpawnBand[] = [
  { firstDepth: 7, lastDepth: 8, enemies: wildsEarly },
  { firstDepth: 9, lastDepth: 10, enemies: wildsLate },
];

export function isNewAreaLayout(mapCatalogVersion: number): boolean {
  return mapCatalogVersion >= NEW_AREA_LAYOUT_VERSION;
}

export function getAreaForDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): AreaDefinition | null {
  if (!Number.isFinite(depth) || depth < 1) return null;
  if (isNewAreaLayout(mapCatalogVersion)) {
    return AREA_DEFINITIONS.find((area) =>
      depth >= area.firstDepth && depth <= area.lastDepth
    ) ?? null;
  }

  const legacyDepth = Math.floor(depth);
  const base = AREA_DEFINITIONS[legacyDepth <= 6 ? 0 : 1];
  const firstDepth = legacyDepth <= 6 ? 1 : 7;
  const lastDepth = legacyDepth <= 6 ? 6 : 10;
  const bossDepth = legacyDepth <= 6
    ? (mapCatalogVersion >= 4 ? 5 : 6)
    : 10;
  return { ...base, firstDepth, lastDepth, bossDepth };
}

export function getBossForDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): ProgressionBossKind | null {
  const area = getAreaForDepth(depth, mapCatalogVersion);
  return area?.bossDepth === depth ? area.bossKind : null;
}

export function getFinalDepthForLayout(mapCatalogVersion: number): number {
  return isNewAreaLayout(mapCatalogVersion) ? 12 : 10;
}

export function getCryptDepthsForLayout(mapCatalogVersion: number): number {
  return isNewAreaLayout(mapCatalogVersion) ? 4 : 6;
}

export function getEnemySpawnWeights(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): readonly EnemySpawnWeight[] | null {
  const groups = isNewAreaLayout(mapCatalogVersion)
    ? getAreaForDepth(depth, mapCatalogVersion)?.enemyGroups ?? []
    : [...legacyCryptEnemyGroups, ...legacyWildEnemyGroups];
  return groups.find((group) =>
    depth >= group.firstDepth && depth <= group.lastDepth
  )?.enemies ?? null;
}

export function getEnemyCombatDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): number {
  const area = getAreaForDepth(depth, mapCatalogVersion);
  return Math.max(1, Math.floor(depth + (isNewAreaLayout(mapCatalogVersion)
    ? area?.combatDepthOffset ?? 0
    : 0)));
}

export function getAreaLocalDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): number {
  const area = getAreaForDepth(depth, mapCatalogVersion);
  return area ? Math.max(1, Math.floor(depth - area.firstDepth + 1)) : depth;
}

export function getAreaBoundedDropDepth(
  depth: number,
  depthOffset: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): number {
  const requestedDepth = Math.max(1, Math.floor(depth + depthOffset));
  if (!isNewAreaLayout(mapCatalogVersion)) return requestedDepth;
  const area = getAreaForDepth(depth, mapCatalogVersion);
  return area ? Math.min(requestedDepth, area.lastDepth) : requestedDepth;
}

export function getAreaStairsEliteKind(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): RegularEnemyKind | null {
  const area = getAreaForDepth(depth, mapCatalogVersion);
  if (area?.id !== "cathedral" || depth >= area.lastDepth) return null;
  return depth === 10 ? "warlock" : "eliteGoblin";
}

export function shouldGenerateCryptRuneGate(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): boolean {
  if (isNewAreaLayout(mapCatalogVersion)) {
    if (mapCatalogVersion >= PURE_BOSS_FLOOR_LAYOUT_VERSION &&
      getBossForDepth(depth, mapCatalogVersion)) return false;
    const area = getAreaForDepth(depth, mapCatalogVersion);
    if (
      area?.id === "wilds" &&
      mapCatalogVersion < WILDS_RUNE_PUZZLE_LAYOUT_VERSION
    ) return false;
    return area?.runeGateDepths.includes(depth) ?? false;
  }
  return depth >= 2 && depth <= 6 && depth % 2 === 0;
}

export function getRelicPuzzleDepths(
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): readonly number[] {
  if (isNewAreaLayout(mapCatalogVersion)) {
    return AREA_DEFINITIONS.flatMap((area) =>
      area.relicPuzzleDepths.filter((depth) =>
        (area.id !== "wilds" ||
          mapCatalogVersion >= WILDS_RUNE_PUZZLE_LAYOUT_VERSION) &&
        (mapCatalogVersion < PURE_BOSS_FLOOR_LAYOUT_VERSION ||
          depth !== area.bossDepth),
      ),
    );
  }
  return [2, 4, 5, 6];
}

export function getRelicSourceHint(
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): string {
  return isNewAreaLayout(mapCatalogVersion)
    ? "D2"
    : `D2 / D4 / D${getAreaForDepth(1, mapCatalogVersion)?.bossDepth ?? 6}`;
}

export function getAreaNameForDepth(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): string {
  return getAreaForDepth(depth, mapCatalogVersion)?.name ?? "UNKNOWN AREA";
}

export function getAreaThemeKey(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): AreaThemeKey {
  return getAreaForDepth(depth, mapCatalogVersion)?.theme ?? "crypt";
}

export function getAreaMusicTrack(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): string | null {
  return getAreaForDepth(depth, mapCatalogVersion)?.musicTrack ?? null;
}

export function getAreaAccent(
  depth: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
): string {
  return getAreaForDepth(depth, mapCatalogVersion)?.accent ?? "#f5c542";
}
