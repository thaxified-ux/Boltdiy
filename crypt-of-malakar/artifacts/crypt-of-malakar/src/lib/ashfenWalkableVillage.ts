import type { FloorLevel } from "./floorHistory";

export const TILE_SIZE = 16;
export const ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION = 3;
export const ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION = 2;
export const ASHFEN_LEGACY_VILLAGE_SAVE_VERSION = 1;
export const ASHFEN_VILLAGE_WIDTH = 40;
export const ASHFEN_VILLAGE_HEIGHT = 26;
export const ASHFEN_PAINTED_VILLAGE_WIDTH = 384;
export const ASHFEN_PAINTED_VILLAGE_HEIGHT = 258;
export const ASHFEN_PAINTED_VILLAGE_TILE_WIDTH = 24;
export const ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT = 17;
// 4 is already the dungeon portal tile; use an otherwise unused walkable tile.
export const ASHFEN_VILLAGE_COBBLESTONE = 12;

export type VillageDirection = "up" | "down" | "left" | "right";

export type AshfenVillager = {
  id: "elder" | "sister" | "smith" | "merchant" | "ghost";
  x: number;
  y: number;
  direction: VillageDirection;
  collisionRadius: number;
};

/** Tile coordinates used by FloorLevel.spawn. */
export const ASHFEN_VILLAGE_SPAWN = { x: 19, y: 21 } as const;
export const ASHFEN_LEGACY_VILLAGE_SPAWN = { x: 14, y: 9 } as const;
export const ASHFEN_PREVIOUS_VILLAGE_SPAWN = { x: 19, y: 21 } as const;
/** The crypt threshold is a walkable tile; use it for stairs/exit interaction. */
export const ASHFEN_VILLAGE_GATE = { x: 36, y: 23 } as const;
export const ASHFEN_FIRST_ARRIVAL_POSITION = { x: 192, y: 220.8 } as const;
export const ASHFEN_RETURN_ARRIVAL_POSITION = { x: 192, y: 92 } as const;

/** NPC positions are world-pixel centers, deliberately spaced apart. */
export const ASHFEN_VILLAGERS: readonly AshfenVillager[] = [
  { id: "elder", x: 134.4, y: 99.8, direction: "up", collisionRadius: 5 },
  { id: "sister", x: 69.1, y: 80.6, direction: "down", collisionRadius: 5 },
  { id: "smith", x: 267.8, y: 75.3, direction: "left", collisionRadius: 5 },
  { id: "merchant", x: 312, y: 169.9, direction: "up", collisionRadius: 5 },
  // Stand beside the well, not on its blocked footprint.
  { id: "ghost", x: 213.1, y: 130.6, direction: "right", collisionRadius: 4 },
];

const LEGACY_ASHFEN_VILLAGERS: readonly AshfenVillager[] = [
  { id: "elder", x: 7 * TILE_SIZE + 8, y: 11 * TILE_SIZE + 8, direction: "up", collisionRadius: 5 },
  { id: "sister", x: 18 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, direction: "down", collisionRadius: 5 },
  { id: "smith", x: 29 * TILE_SIZE + 8, y: 14 * TILE_SIZE + 8, direction: "left", collisionRadius: 5 },
  { id: "merchant", x: 19 * TILE_SIZE + 8, y: 19 * TILE_SIZE + 8, direction: "up", collisionRadius: 5 },
  { id: "ghost", x: 21 * TILE_SIZE + 8, y: 13 * TILE_SIZE + 8, direction: "right", collisionRadius: 4 },
];

const PREVIOUS_ASHFEN_VILLAGERS: readonly AshfenVillager[] = [
  { id: "elder", x: 12 * TILE_SIZE + 8, y: 13 * TILE_SIZE + 8, direction: "up", collisionRadius: 5 },
  { id: "sister", x: 6 * TILE_SIZE + 8, y: 7 * TILE_SIZE + 8, direction: "down", collisionRadius: 5 },
  { id: "smith", x: 33 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, direction: "left", collisionRadius: 5 },
  { id: "merchant", x: 14 * TILE_SIZE + 8, y: 18 * TILE_SIZE + 8, direction: "up", collisionRadius: 5 },
  { id: "ghost", x: 22 * TILE_SIZE + 8, y: 13 * TILE_SIZE + 8, direction: "right", collisionRadius: 4 },
];

export type AshfenLandmarkId =
  | "bellTower"
  | "marenHouse"
  | "chapel"
  | "forge"
  | "hillCottage"
  | "tomasCottage"
  | "darkCottage"
  | "graveChapel"
  | "oldCrypt"
  | "northernPass"
  | "lakeAshmere"
  | "wildsSign"
  | "craftingBench";

export type AshfenLandmark = {
  id: AshfenLandmarkId;
  x: number;
  y: number;
  action: "enter" | "read";
  speaker: string;
  text: string;
  afterTomasFound?: string;
  afterMalakarDefeated?: string;
  afterMalakarBeforeGhost?: string;
  afterThornlordDefeated?: string;
};

export const ASHFEN_LANDMARKS: readonly AshfenLandmark[] = [
  {
    id: "bellTower", x: 192, y: 75.8, action: "enter", speaker: "BELL TOWER",
    text: "The bell tower. Beneath it, stairs spiral down into the crypt. DESCEND?",
  },
  {
    id: "marenHouse", x: 120.6, y: 88.3, action: "enter", speaker: "MAREN'S HOUSE",
    text: "Maren's house. A warm hearth glows inside. The door is barred for now.",
  },
  {
    id: "chapel", x: 54.9, y: 71.4, action: "enter", speaker: "CHAPEL OF THE OLD GODS",
    text: "The chapel. Candles, an old altar... Later, a place for the relics you bring home.",
  },
  {
    id: "forge", x: 278.4, y: 76.8, action: "enter", speaker: "THE FORGE",
    text: "Brannoch's forge. The fire never goes out. Talk to the smith to reroll your gear.",
  },
  {
    id: "craftingBench", x: 290, y: 94, action: "enter", speaker: "CRAFTING BENCH",
    text: "A scarred wooden bench, crowded with monster parts and alchemical tools.",
  },
  {
    id: "hillCottage", x: 336.4, y: 113.7, action: "enter", speaker: "HILL COTTAGE",
    text: "A quiet cottage on the hill. Locked. Someone might live here later.",
  },
  {
    id: "tomasCottage", x: 278.8, y: 165.5, action: "enter", speaker: "TOMAS'S COTTAGE",
    text: "The bell-ringer's cottage. Locked until you've found Tomas.",
    afterTomasFound: "Tomas's cottage. He's home now, resting.",
  },
  {
    id: "darkCottage", x: 336.8, y: 165.5, action: "enter", speaker: "DARK COTTAGE",
    text: "A dark cottage. Something moves behind the window... Not yet.",
  },
  {
    id: "graveChapel", x: 107.5, y: 190.1, action: "enter", speaker: "GRAVE CHAPEL",
    text: "The grave chapel. Cold air rises from a stair beneath the floor. Sealed, for now.",
  },
  {
    id: "oldCrypt", x: 314.1, y: 222.7, action: "enter", speaker: "OLD CRYPT",
    text: "An older crypt, sealed with iron and wax. Not yet.",
  },
  {
    id: "northernPass", x: 6.5, y: 128.3, action: "read", speaker: "SIGN: NORTHERN PASS",
    text: "NORTHERN PASS. A rockslide buries the west road. Opens later in the story.",
  },
  {
    id: "lakeAshmere", x: 377.5, y: 128.3, action: "read", speaker: "SIGN: LAKE ASHMERE",
    text: "LAKE ASHMERE. The east road is flooded with black water. Opens after the Thornlord.",
  },
  {
    id: "wildsSign", x: 192, y: 251.5, action: "read", speaker: "SIGN: THE WILDS",
    text: "THE WILDS. Thorns and a fallen oak block the south road. Opens after Malakar.",
    afterMalakarDefeated:
      "THE WILDS. The thorns have pulled back... but the safe way in is still beneath the bell tower.",
    afterMalakarBeforeGhost:
      "THE WILDS. The thorns stir, but the road stays sealed. Ask the Warden's Ghost by the well.",
    afterThornlordDefeated:
      "THE WILDS. The forest has gone quiet. Nothing calls you south... for now.",
  },
];

/** Exact collision rectangles for the painted 384 x 258 world map. */
export const ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS: readonly (readonly [
  number, number, number, number,
])[] = [
  [0, 0, 28.8, 34.6], [355.2, 0, 28.8, 38.4], [2.9, 36.5, 23, 17.3],
  [2.9, 99.8, 9.6, 11.5], [324.5, 11.5, 57.6, 38.4], [0, 142.1, 23, 30.7],
  [0, 218.9, 26.9, 38.8], [26.9, 238.1, 30.7, 17.3], [345.6, 240, 17.3, 17.7],
  [357.1, 218.9, 26.9, 38.8], [39.4, 11.5, 30.7, 54.7], [101.4, 29.8, 39.2, 54.7],
  [178.6, 0, 26.9, 72], [256.3, 25.9, 45.1, 31.7], [256.3, 57.6, 3.8, 14.4],
  [297.6, 57.6, 3.8, 14.4], [320.6, 71, 32.3, 39.4], [181.4, 115.2, 22.1, 22.1],
  [263, 132.5, 31.1, 28.8], [321, 126.7, 31.7, 34.6], [31.3, 151.7, 55.7, 7.7],
  [90.2, 151.7, 44.2, 7.7], [31.3, 151.7, 6.7, 82.6], [128.3, 151.7, 6.7, 82.6],
  [31.3, 226.6, 49.3, 7.7], [95.2, 226.6, 39.2, 7.7], [95.6, 145.9, 23.4, 40.3],
  [41.3, 166.1, 32.6, 53.8], [210.2, 170.9, 27.8, 23], [284.2, 188.2, 23, 30.7],
  [320.6, 188.2, 25, 30.7], [307.2, 188.2, 13.4, 17.3], [0, 256.9, 384, 1.9],
  [0, 115.2, 1.9, 25.9], [382.1, 115.2, 1.9, 25.9], [179.5, 255.4, 25, 2.3],
  [304.3, 151.7, 15.4, 13.4], [241, 169, 20.2, 23], [217.9, 204.5, 11.5, 8.6],
  [364.8, 147.8, 7.7, 10.6], [352.3, 161.3, 8.6, 9.6], [360.6, 175.7, 7.3, 8.6],
  [363.8, 201.6, 11.5, 11.5], [367.7, 78.7, 7.7, 11.5], [370.6, 103.7, 7.7, 7.7],
  [12.5, 91.8, 7.3, 11.5], [28.8, 90.2, 6.7, 17.3], [21.5, 55.1, 5.8, 7.3],
  [13.4, 177.6, 7.7, 9.6], [9, 208.9, 6.9, 6.1], [118.5, 196.8, 6.3, 8.6],
];

export function getAshfenVillageVersion(value: unknown): number | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const version = (value as { walkableVillageVersion?: unknown }).walkableVillageVersion;
  return version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION ||
    version === ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION ||
    version === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
    ? version
    : undefined;
}

export function isWalkableVillageSave(value: unknown): boolean {
  return getAshfenVillageVersion(value) !== undefined;
}

export function getAshfenVillagers(version = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION) {
  if (version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION) return LEGACY_ASHFEN_VILLAGERS;
  if (version === ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION) return PREVIOUS_ASHFEN_VILLAGERS;
  return ASHFEN_VILLAGERS;
}

export function getAshfenVillageSpawn(version = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION) {
  if (version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION) return ASHFEN_LEGACY_VILLAGE_SPAWN;
  if (version === ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION) return ASHFEN_PREVIOUS_VILLAGE_SPAWN;
  return { x: 12, y: 13 };
}

export function getAshfenVillageResume(
  savedVersion: number | undefined,
  savedPosition: unknown,
  freshRun = false,
): { position: { x: number; y: number }; direction: VillageDirection } {
  if (
    !freshRun &&
    savedVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION &&
    typeof savedPosition === "object" &&
    savedPosition !== null &&
    Number.isFinite((savedPosition as { x?: unknown }).x) &&
    Number.isFinite((savedPosition as { y?: unknown }).y)
  ) {
    const position = savedPosition as { x: number; y: number };
    if (
      position.x >= 0 && position.x <= ASHFEN_PAINTED_VILLAGE_WIDTH &&
      position.y >= 0 && position.y <= ASHFEN_PAINTED_VILLAGE_HEIGHT
    ) {
      return { position: { x: position.x, y: position.y }, direction: "down" };
    }
  }
  return { position: { ...ASHFEN_FIRST_ARRIVAL_POSITION }, direction: "up" };
}

function setRect(tiles: Uint8Array, x: number, y: number, w: number, h: number, value: number) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (px >= 0 && py >= 0 && px < ASHFEN_VILLAGE_WIDTH && py < ASHFEN_VILLAGE_HEIGHT) {
        tiles[py * ASHFEN_VILLAGE_WIDTH + px] = value;
      }
    }
  }
}

function setTile(tiles: Uint8Array, x: number, y: number, value: number) {
  if (x >= 0 && y >= 0 && x < ASHFEN_VILLAGE_WIDTH && y < ASHFEN_VILLAGE_HEIGHT) {
    tiles[y * ASHFEN_VILLAGE_WIDTH + x] = value;
  }
}

/**
 * A fixed village layout. Tile 0 is open ground, 1 is an impassable footprint,
 * Tile 12 is the walkable cobblestone road used by the current village map.
 */
function createLegacyAshfenVillageLevel(): FloorLevel {
  const w = ASHFEN_VILLAGE_WIDTH;
  const h = ASHFEN_VILLAGE_HEIGHT;
  const tiles = new Uint8Array(w * h);
  const scenery = new Uint8Array(w * h);

  // Dense treeline and fence establish a readable edge around the settlement.
  setRect(tiles, 0, 0, w, 1, 1);
  setRect(tiles, 0, h - 1, w, 1, 1);
  setRect(tiles, 0, 0, 1, h, 1);
  setRect(tiles, w - 1, 0, 1, h, 1);

  // A broad open plaza joins the western lane, chapel path, forge lane and gate road.
  setRect(tiles, 14, 10, 12, 8, 3);
  // A direct north-south road through the village and east-west cross street.
  setRect(tiles, 19, 6, 3, 18, 0);
  setRect(tiles, 7, 13, 29, 3, 0);
  setRect(tiles, 31, 14, 6, 3, 0);
  setRect(tiles, 33, 16, 4, 8, 0);
  setRect(tiles, 3, 19, 18, 3, 0);

  // Elder's timber house, west of the square, with the front porch left open.
  setRect(tiles, 3, 4, 8, 5, 1);
  setRect(tiles, 6, 9, 3, 2, 1);
  setRect(tiles, 7, 9, 1, 1, 0);

  // Chapel and bell tower on the northern rise; approach lanes stay clear.
  setRect(tiles, 14, 2, 9, 4, 1);
  setRect(tiles, 17, 6, 3, 1, 0);
  setRect(tiles, 29, 2, 6, 6, 1);

  // Forge and stockyard on the east, open facing the main cross street.
  setRect(tiles, 30, 10, 7, 4, 1);
  setRect(tiles, 31, 14, 4, 1, 0);

  // Fenced gardens and tree clumps are tile-solid; their gaps are intentional gates.
  setRect(tiles, 2, 2, 1, 14, 1);
  setRect(tiles, 2, 16, 1, 4, 1);
  setRect(tiles, 11, 3, 1, 5, 1);
  setRect(tiles, 11, 10, 1, 3, 1);
  setRect(tiles, 25, 2, 1, 6, 1);
  setRect(tiles, 27, 2, 1, 6, 1);
  setRect(tiles, 27, 9, 1, 6, 1);
  setRect(tiles, 27, 17, 1, 5, 1);
  setRect(tiles, 4, 17, 6, 1, 1);
  setRect(tiles, 11, 18, 1, 3, 1);
  setRect(tiles, 22, 20, 8, 1, 1);

  // Covered cart occupies its footprint, leaving its south/front side approachable.
  setRect(tiles, 14, 20, 5, 2, 1);
  setTile(tiles, 16, 21, 0);
  // The well's stone ring and timber posts block the center of the plaza.
  setRect(tiles, 22, 11, 3, 3, 1);

  // Crypt approach walls and barred threshold at the lower-right. The marker itself
  // stays walkable so the game can place the player on and interact with it.
  setRect(tiles, 32, 20, 1, 4, 1);
  setRect(tiles, 34, 20, 5, 1, 1);
  setRect(tiles, 38, 20, 1, 5, 1);
  setRect(tiles, ASHFEN_VILLAGE_GATE.x, ASHFEN_VILLAGE_GATE.y, 1, 1, 0);

  // Gate interruptions in otherwise solid visual border/fence runs.
  setTile(tiles, 2, 13, 0);
  setTile(tiles, 11, 9, 0);
  setTile(tiles, 25, 8, 0);
  setTile(tiles, 27, 15, 0);

  return {
    w,
    h,
    tiles,
    scenery,
    gates: [],
    spawn: { ...ASHFEN_LEGACY_VILLAGE_SPAWN },
    stairs: { ...ASHFEN_VILLAGE_GATE },
    stairsUnlocked: true,
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsTargetKilled: true,
  };
}

/**
 * New Ashfen layout: a cross-shaped cobblestone road connects the plaza,
 * north-side buildings, graveyard, merchant cart, cottages and crypt approach.
 * Tile 12 is cobblestone; unlike tile 4, it cannot trigger the dungeon portal.
 */
function createCurrentAshfenVillageLevel(): FloorLevel {
  const w = ASHFEN_VILLAGE_WIDTH;
  const h = ASHFEN_VILLAGE_HEIGHT;
  const tiles = new Uint8Array(w * h);
  const scenery = new Uint8Array(w * h);
  const cobble = ASHFEN_VILLAGE_COBBLESTONE;

  // Tree-lined settlement boundary.
  setRect(tiles, 0, 0, w, 1, 1);
  setRect(tiles, 0, h - 1, w, 1, 1);
  setRect(tiles, 0, 0, 1, h, 1);
  setRect(tiles, w - 1, 0, 1, h, 1);

  // The main roads meet in a broad central square around the well.
  setRect(tiles, 18, 0, 3, h, cobble);
  setRect(tiles, 0, 14, w, 3, cobble);
  setRect(tiles, 13, 10, 13, 10, cobble);
  // Clear the outer walkable entrances through the boundary.
  setRect(tiles, 18, 0, 3, 1, 0);
  setRect(tiles, 18, h - 1, 3, 1, 0);
  setRect(tiles, 0, 14, 1, 3, 0);

  // Chapel, upper left. Its down-facing doorway opens onto a two-tile path.
  setRect(tiles, 2, 1, 8, 6, 1);
  setRect(tiles, 5, 6, 2, 1, cobble);
  setRect(tiles, 5, 7, 2, 7, cobble);

  // Elder's timber house is just above the main road, with a clear porch.
  setRect(tiles, 7, 7, 9, 6, 1);
  setRect(tiles, 11, 12, 2, 1, cobble);
  setRect(tiles, 11, 13, 2, 1, cobble);

  // Bell tower at the head of the north-south road; its door faces south.
  setRect(tiles, 16, 0, 7, 7, 1);
  setRect(tiles, 18, 5, 3, 3, cobble);

  // Forge on the upper-right edge, with an open approach to the cross street.
  setRect(tiles, 29, 3, 8, 5, 1);
  setRect(tiles, 32, 7, 3, 1, cobble);
  setRect(tiles, 32, 8, 3, 6, cobble);

  // Two small cottages face north toward the main road.
  setRect(tiles, 26, 18, 5, 3, 1);
  setRect(tiles, 31, 18, 5, 3, 1);
  setRect(tiles, 28, 18, 1, 1, cobble);
  setRect(tiles, 33, 18, 1, 1, cobble);
  setRect(tiles, 28, 17, 1, 1, cobble);
  setRect(tiles, 33, 17, 1, 1, cobble);

  // A low-walled graveyard in the south-west. The opening and chapel door line
  // up so the grave rows remain walkable instead of forming a dead-end maze.
  setRect(tiles, 2, 18, 9, 1, 1);
  setRect(tiles, 2, 18, 1, 7, 1);
  setRect(tiles, 10, 18, 1, 7, 1);
  setRect(tiles, 2, 24, 9, 1, 1);
  setRect(tiles, 5, 18, 2, 1, cobble);
  setRect(tiles, 5, 19, 2, 3, cobble);
  // Small graveyard chapel and an open north-facing door.
  setRect(tiles, 4, 21, 5, 3, 1);
  setRect(tiles, 5, 21, 2, 1, cobble);
  setRect(tiles, 5, 20, 2, 1, cobble);
  // Gravestones sit beside, not across, the chapel path.
  for (const [x, y] of [[3, 20], [8, 20], [3, 22], [8, 22]] as const) {
    setTile(tiles, x, y, 1);
  }

  // Covered merchant cart below the plaza, parked beside (not on) the main road.
  setRect(tiles, 11, 19, 6, 4, 1);
  setRect(tiles, 17, 19, 1, 4, cobble);

  // The well occupies the center of the cobblestone square.
  setRect(tiles, 18, 10, 4, 4, 1);

  // A clear side road leads east from the square to the barred crypt entrance.
  setRect(tiles, 35, 17, 3, 6, cobble);
  setRect(tiles, 32, 20, 1, 4, 1);
  setRect(tiles, 34, 20, 5, 1, 1);
  setRect(tiles, 38, 20, 1, 5, 1);
  setTile(tiles, ASHFEN_VILLAGE_GATE.x, ASHFEN_VILLAGE_GATE.y, cobble);

  // Restore the central road and building approaches after the plaza / props.
  setRect(tiles, 18, 14, 3, 3, cobble);
  setRect(tiles, 32, 14, 3, 4, cobble);
  setRect(tiles, 35, 17, 3, 6, cobble);
  setTile(tiles, ASHFEN_VILLAGE_GATE.x, ASHFEN_VILLAGE_GATE.y, cobble);

  return {
    w,
    h,
    tiles,
    scenery,
    gates: [],
    spawn: { ...ASHFEN_VILLAGE_SPAWN },
    stairs: { ...ASHFEN_VILLAGE_GATE },
    stairsUnlocked: true,
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsTargetKilled: true,
  };
}

function createPaintedAshfenVillageLevel(): FloorLevel {
  const w = ASHFEN_PAINTED_VILLAGE_TILE_WIDTH;
  const h = ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT;
  return {
    w,
    h,
    tiles: new Uint8Array(w * h),
    scenery: new Uint8Array(w * h),
    gates: [],
    spawn: { x: 12, y: 13 },
    stairs: { x: 12, y: 4 },
    stairsUnlocked: true,
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsTargetKilled: true,
  };
}

export function createAshfenVillageLevel(
  version = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
): FloorLevel {
  if (version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION) return createLegacyAshfenVillageLevel();
  if (version === ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION) return createCurrentAshfenVillageLevel();
  return createPaintedAshfenVillageLevel();
}

const PREVIOUS_VILLAGE_COLLISION_TILES =
  createAshfenVillageLevel(ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION).tiles;
const LEGACY_VILLAGE_COLLISION_TILES =
  createAshfenVillageLevel(ASHFEN_LEGACY_VILLAGE_SAVE_VERSION).tiles;

export type VillageNpcCollision = Pick<AshfenVillager, "id" | "x" | "y" | "collisionRadius">;
export type AshfenVillageTarget = AshfenVillager["id"] | "crypt" | AshfenLandmarkId;

export function getAshfenLandmarkDialogue(
  id: AshfenLandmarkId,
  progress: {
    tomasFound?: boolean;
    malakarDefeated?: boolean;
    wildsBriefingHeard?: boolean;
    thornlordDefeated?: boolean;
    cathedralBriefingHeard?: boolean;
    southRoadOpen?: boolean;
  } = {},
) {
  const landmark = ASHFEN_LANDMARKS.find((entry) => entry.id === id);
  if (!landmark) return null;
  const text = id === "graveChapel" && progress.thornlordDefeated
    ? progress.cathedralBriefingHeard
      ? "The grave chapel stair is open. The Drowned Cathedral begins below. DESCEND?"
      : "The grave chapel stair is sealed. Speak with Elder Maren about the bells."
    : id === "lakeAshmere" && progress.thornlordDefeated
      ? "LAKE ASHMERE. The east road leads to Bellwater."
      : id === "wildsSign" && progress.thornlordDefeated
    ? landmark.afterThornlordDefeated ?? landmark.text
    : id === "wildsSign" && progress.southRoadOpen
      ? "THE WILDS. The thorns have pulled back. The south road is open: keep walking south to travel into the Wilds."
      : id === "tomasCottage" && progress.tomasFound
    ? landmark.afterTomasFound ?? landmark.text
    : id === "wildsSign" && progress.malakarDefeated
      ? progress.wildsBriefingHeard
        ? landmark.afterMalakarDefeated ?? landmark.text
        : landmark.afterMalakarBeforeGhost ?? landmark.afterMalakarDefeated ?? landmark.text
      : landmark.text;
  return { speaker: landmark.speaker, text };
}

export function getAshfenTargetAction(
  target: AshfenVillageTarget | null,
  towerBlocked = false,
): "TALK" | "ENTER" | "READ" | "BLOCKED" | null {
  if (!target) return null;
  if (target === "elder" || target === "sister" || target === "smith" ||
    target === "merchant" || target === "ghost") return "TALK";
  if (target === "crypt" || target === "bellTower") {
    return towerBlocked ? "BLOCKED" : "ENTER";
  }
  return ASHFEN_LANDMARKS.find((entry) => entry.id === target)?.action.toUpperCase() as
    "ENTER" | "READ" | undefined ?? null;
}

/** Finds the nearest actor or landmark within the map version's interaction radius. */
export function findNearbyAshfenTarget(
  x: number,
  y: number,
  ghostVisible: boolean,
  range?: number,
  villageVersion = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
): AshfenVillageTarget | null {
  const paintedVillage =
    villageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
  const interactionRange = range ?? (paintedVillage ? 25 : TILE_SIZE * 1.7);
  let nearestActor: { target: AshfenVillageTarget; distance: number } | null = null;
  for (const villager of getAshfenVillagers(villageVersion)) {
    if (villager.id === "ghost" && !ghostVisible) continue;
    const distance = Math.hypot(x - villager.x, y - villager.y);
    if (distance <= interactionRange &&
      (!nearestActor || distance < nearestActor.distance)) {
      nearestActor = { target: villager.id, distance };
    }
  }
  if (paintedVillage) {
    let nearestLandmark: {
      target: AshfenVillageTarget;
      distance: number;
    } | null = null;
    for (const landmark of ASHFEN_LANDMARKS) {
      const distance = Math.hypot(x - landmark.x, y - landmark.y);
      const landmarkRange = landmark.id === "forge"
        ? Math.min(15, interactionRange)
        : interactionRange;
      if (distance <= landmarkRange + 1e-6 &&
        (!nearestLandmark || distance < nearestLandmark.distance)) {
        nearestLandmark = { target: landmark.id, distance };
      }
    }
    if (nearestActor && nearestLandmark?.target === "forge") {
      return nearestActor.target;
    }
    if (nearestActor && (
      !nearestLandmark || nearestActor.distance <= nearestLandmark.distance
    )) return nearestActor.target;
    return nearestLandmark?.target ?? nearestActor?.target ?? null;
  }
  let nearest = nearestActor?.target ?? null;
  let nearestDistance = nearestActor?.distance ?? interactionRange;
  {
    const gateX = ASHFEN_VILLAGE_GATE.x * TILE_SIZE + TILE_SIZE / 2;
    const gateY = ASHFEN_VILLAGE_GATE.y * TILE_SIZE + TILE_SIZE / 2;
    const gateDistance = Math.hypot(x - gateX, y - gateY);
    if (gateDistance <= interactionRange + 1e-6 &&
      gateDistance < nearestDistance) return "crypt";
  }
  return nearest;
}

/**
 * Tests a player footprint against map solids and nearby
 * villagers. `ignoreNpc` accepts an NPC id or object (useful while approaching
 * a character for interaction).
 */
export function isAshfenVillagePositionBlocked(
  x: number,
  y: number,
  npcs: readonly VillageNpcCollision[],
  ghostVisible: boolean,
  ignoreNpc?: string | VillageNpcCollision,
  villageVersion = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  southRoadOpen = false,
): boolean {
  const playerRadius = 5;
  if (villageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION) {
    const left = x - 4;
    const right = x + 4;
    const top = y - 4;
    const bottom = y;
    if (
      left < 0 || top < 0 ||
      right > ASHFEN_PAINTED_VILLAGE_WIDTH ||
      bottom > ASHFEN_PAINTED_VILLAGE_HEIGHT
    ) return true;
    for (const [rx, ry, rw, rh] of ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS) {
      if (southRoadOpen && rx === 179.5 && ry === 255.4 && rw === 25 && rh === 2.3) continue;
      if (right > rx && left < rx + rw && bottom > ry && top < ry + rh) return true;
    }
  } else {
    const minTileX = Math.floor((x - playerRadius) / TILE_SIZE);
    const maxTileX = Math.floor((x + playerRadius) / TILE_SIZE);
    const minTileY = Math.floor((y - playerRadius) / TILE_SIZE);
    const maxTileY = Math.floor((y + playerRadius) / TILE_SIZE);
    const collisionTiles = villageVersion === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION
      ? LEGACY_VILLAGE_COLLISION_TILES
      : PREVIOUS_VILLAGE_COLLISION_TILES;
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        if (tx < 0 || ty < 0 || tx >= ASHFEN_VILLAGE_WIDTH || ty >= ASHFEN_VILLAGE_HEIGHT) return true;
        if (collisionTiles[ty * ASHFEN_VILLAGE_WIDTH + tx] === 1) return true;
      }
    }
  }

  const ignoredId = typeof ignoreNpc === "string" ? ignoreNpc : ignoreNpc?.id;
  for (const npc of npcs) {
    if (npc.id === "ghost" && !ghostVisible) continue;
    if (npc.id === ignoredId) continue;
    const combinedRadius = playerRadius + npc.collisionRadius;
    const dx = x - npc.x;
    const dy = y - npc.y;
    if (dx * dx + dy * dy < combinedRadius * combinedRadius) return true;
  }
  return false;
}
