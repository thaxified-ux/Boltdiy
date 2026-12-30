import type { GateControl } from "./dungeonGates";
import type { FloorLandmark } from "./floorLandmarks";
import type { RegularEnemyKind } from "./combatBalance";
import {
  WILDS_RUNE_PUZZLE_LAYOUT_VERSION,
} from "./areaDefinitions";

// New runs share one map catalog. Legacy runs retain their saved seed.
export const STATIC_WORLD_SEED = 0x4d414c41;
export const STAIRS_UP = 20;
export const CURRENT_MAP_CATALOG_VERSION = WILDS_RUNE_PUZZLE_LAYOUT_VERSION;

export type BossRoomStyle = "malakar" | "thornlord" | "reaper";

export type TeleportPitRecord = {
  x: number;
  y: number;
  width: 4;
  height: 2;
  style: "crypt" | "wilds";
  destinationDepth: number;
  requiresRelic: boolean;
  open: boolean;
  awaitingRelicConfirmation?: boolean;
  relicConsumed?: boolean;
};

export type BossDoorRecord = {
  x: number;
  y: number;
  bossKind: "malakar" | "thornlord" | "reaper";
  open: boolean;
};

export type BossRoomRecord = {
  x: number;
  y: number;
  w: number;
  h: number;
  gateIndex: number;
  bossSpawn: { x: number; y: number };
  stairs: { x: number; y: number };
};

export type FloorLevel = {
  w: number;
  h: number;
  tiles: Uint8Array;
  scenery: Uint8Array;
  gates: GateControl[];
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  stairsKillGoal?: number;
  stairsKillCount?: number;
  stairsUnlocked?: boolean;
  stairTargetSpawn?: { x: number; y: number };
  stairsTargetEnemyId?: number;
  stairsTargetKind?: RegularEnemyKind;
  stairsTargetKilled?: boolean;
  stairsEliteRequired?: boolean;
  stairsEliteSpawned?: boolean;
  landmarks?: FloorLandmark[];
  bossRoom?: BossRoomRecord;
  bossRoomStyle?: BossRoomStyle;
  bossDoor?: BossDoorRecord;
  teleportPit?: TeleportPitRecord;
};

export type FloorSnapshot<E, L, I> = {
  level: Omit<FloorLevel, "tiles" | "scenery"> & {
    tiles: number[];
    scenery: number[];
  };
  enemies: E[];
  loot: L[];
  explored: number[];
  bossAlive: boolean;
  merchantStocks: Record<string, I[]>;
};

type FloorRuntime<E, L, I> = {
  level: FloorLevel;
  enemies: E[];
  loot: L[];
  explored: Uint8Array;
  bossAlive: boolean;
  merchantStocks?: Record<string, I[]>;
};

export type FloorRestoreOptions = {
  playerPosition?: unknown;
  validatePlayerPosition?: boolean;
};

type RecordValue = Record<string, unknown>;

const MAP_MIN_WIDTH = 28;
const MAP_MAX_WIDTH = 46;
const MAP_MIN_HEIGHT = 22;
const MAP_MAX_HEIGHT = 32;
const TILE_SIZE = 16;
const ENEMY_KINDS = new Set([
  "skeleton", "slime", "bat", "goblin", "boneArcher",
  "wolf", "wisp", "ogre", "boar", "knight", "advancedGoblin",
  "eliteGoblin", "warlock", "malakar", "thornlord", "reaper",
]);
const RARITIES = new Set(["common", "magic", "rare", "epic", "legendary"]);
const AFFIXES = new Set(["vampiric", "keen", "arcane", "swift", "fortune", "warding", "quick"]);

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function integerInRange(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && inRange(value, min, max);
}

function isMapPosition(value: unknown, width: number, height: number): value is { x: number; y: number } {
  return isRecord(value) &&
    integerInRange(value.x, 0, width - 1) &&
    integerInRange(value.y, 0, height - 1);
}

function isWorldPosition(value: unknown, width: number, height: number): value is { x: number; y: number } {
  return isRecord(value) &&
    inRange(value.x, 0, width * TILE_SIZE) &&
    value.x < width * TILE_SIZE &&
    inRange(value.y, 0, height * TILE_SIZE) &&
    value.y < height * TILE_SIZE;
}

function hasValidItem(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (
    !integerInRange(value.uid, 0, 2_147_483_647) ||
    typeof value.name !== "string" || value.name.length < 1 || value.name.length > 120 ||
    !["weapon", "armor", "helmet", "amulet", "ring", "boots", "gloves", "material", "consumable"].includes(String(value.slot)) ||
    !RARITIES.has(String(value.rarity)) ||
    !inRange(value.atk, 0, 100_000) ||
    !inRange(value.def, 0, 100_000) ||
    !inRange(value.hp, 0, 100_000)
  ) return false;
  if ("base" in value && value.base !== undefined && (typeof value.base !== "string" || value.base.length > 120)) return false;
  if ("classId" in value && value.classId !== undefined && !["warrior", "ranger", "arcanist"].includes(String(value.classId))) return false;
  if ("affixes" in value && value.affixes !== undefined) {
    if (
      !Array.isArray(value.affixes) ||
      value.affixes.length > 4 ||
      !value.affixes.every((affix) => typeof affix === "string" && AFFIXES.has(affix)) ||
      new Set(value.affixes).size !== value.affixes.length
    ) return false;
  }
  if (value.kind !== undefined && value.kind !== "material" && value.kind !== "consumable") return false;
  if (value.slot === "material" || value.slot === "consumable") {
    if (
      value.kind !== value.slot ||
      !integerInRange(value.count, 1, 1_000_000) ||
      !integerInRange(value.sellPrice, 0, 100_000)
    ) return false;
  }
  return true;
}

function hasValidGate(value: unknown, size: number): boolean {
  if (!isRecord(value)) return false;
  const runeOrder = value.runeOrder;
  if (
    !integerInRange(value.gateIndex, 0, size - 1) ||
    !integerInRange(value.switchIndex, 0, size - 1) ||
    !integerInRange(value.rewardIndex, 0, size - 1) ||
    !Array.isArray(runeOrder) || runeOrder.length < 1 || runeOrder.length > 3 ||
    !runeOrder.every((rune) => ["sun", "eye", "moon"].includes(String(rune))) ||
    !Array.isArray(value.runeIndices) || value.runeIndices.length !== runeOrder.length ||
    !value.runeIndices.every((index) => integerInRange(index, 0, size - 1)) ||
    !integerInRange(value.progress, 0, runeOrder.length) ||
    !["horizontal", "vertical"].includes(String(value.orientation)) ||
    (value.floorTile !== 0 && value.floorTile !== 3) ||
    typeof value.open !== "boolean"
  ) return false;
  if ("runeClueIndices" in value && value.runeClueIndices !== undefined) {
    const indices = value.runeClueIndices;
    const texts = value.runeClueTexts;
    const read = value.runeClueRead;
    if (
      !Array.isArray(indices) ||
      indices.length !== 3 ||
      !indices.every((index) => integerInRange(index, 0, size - 1)) ||
      new Set(indices).size !== indices.length ||
      !Array.isArray(texts) ||
      texts.length !== indices.length ||
      !texts.every((text) => typeof text === "string" && text.length > 0 && text.length <= 80) ||
      !Array.isArray(read) ||
      read.length !== indices.length ||
      !read.every((wasRead) => typeof wasRead === "boolean")
    ) return false;
  }
  for (const key of ["chestTrapStarted", "chestTrapCleared"]) {
    if (key in value && value[key] !== undefined && typeof value[key] !== "boolean") return false;
  }
  if ("chestTrapElitesDefeated" in value && value.chestTrapElitesDefeated !== undefined &&
    !integerInRange(value.chestTrapElitesDefeated, 0, 2)) return false;
  if ("guardianChamber" in value && value.guardianChamber !== undefined) {
    const chamber = value.guardianChamber;
    if (
      !isRecord(chamber) ||
      !integerInRange(chamber.spawnIndex, 0, size - 1) ||
      !Array.isArray(chamber.tileIndices) ||
      chamber.tileIndices.length < 1 ||
      chamber.tileIndices.length > size ||
      !chamber.tileIndices.every((index) => integerInRange(index, 0, size - 1))
    ) return false;
  }
  return true;
}

function hasValidEnemy(value: unknown, width: number, height: number): boolean {
  if (!isRecord(value)) return false;
  if (
    !integerInRange(value.id, 1, 2_147_483_647) ||
    typeof value.kind !== "string" || !ENEMY_KINDS.has(value.kind) ||
    !isWorldPosition({ x: value.x, y: value.y }, width, height) ||
    !inRange(value.hp, Number.MIN_VALUE, 1_000_000) ||
    !inRange(value.maxHp, Number.MIN_VALUE, 1_000_000) ||
    value.hp > value.maxHp ||
    !inRange(value.dmg, 0, 100_000) ||
    !inRange(value.spd, 0, 10_000) ||
    !inRange(value.atkCd, 0, 10_000) ||
    !inRange(value.hurtT, 0, 10_000) ||
    !["up", "down", "left", "right"].includes(String(value.dir)) ||
    !inRange(value.xp, 0, 1_000_000_000) ||
    !inRange(value.gold, 0, 1_000_000_000)
  ) return false;
  if ("elite" in value && value.elite !== undefined && value.elite !== null &&
    !["SAVAGE", "SWIFT", "ARMORED", "CURSED"].includes(String(value.elite))) return false;
  for (const key of ["boss", "guardian", "puzzleElite", "stairTarget", "stairsElite", "stairKillCounted", "chargeHit", "smallSlime", "wolfLungeHit", "cathedralEye"]) {
    if (key in value && value[key] !== undefined && typeof value[key] !== "boolean") return false;
  }
  for (const key of [
    "castCd", "phase", "guardianWindup", "aimT", "chargeWindup", "chargeT",
    "chargeDistance", "hitFlashT", "hitStopT", "animT", "ogreSlamT",
    "ogreSlamCooldown", "ogreRecoverT", "ogreSlamFlashT", "wolfLungeWindup",
    "wolfLungeT", "wolfRecoverT", "wolfCooldown", "wolfLungeDistance",
    "bossTelegraphT", "knightGuardT", "knightGuardCooldown", "knightDeflectT",
    "reaperBlinkCooldown", "reaperSummonCooldown",
  ]) {
    if (key in value && value[key] !== undefined && !inRange(value[key], 0, 10_000)) return false;
  }
  if ("bossTelegraphKind" in value && value.bossTelegraphKind !== undefined) {
    if (!["volley", "melee", "spikes", "sweep", "ripple"].includes(String(value.bossTelegraphKind)) ||
      !inRange(value.bossTelegraphT, Number.MIN_VALUE, 10) ||
      !inRange(value.bossAimX, 0, width * TILE_SIZE) ||
      value.bossAimX === width * TILE_SIZE ||
      !inRange(value.bossAimY, 0, height * TILE_SIZE) ||
      value.bossAimY === height * TILE_SIZE) return false;
  }
  if ("bossAimX" in value && value.bossAimX !== undefined &&
    (!inRange(value.bossAimX, 0, width * TILE_SIZE) || value.bossAimX === width * TILE_SIZE)) return false;
  if ("bossAimY" in value && value.bossAimY !== undefined &&
    (!inRange(value.bossAimY, 0, height * TILE_SIZE) || value.bossAimY === height * TILE_SIZE)) return false;
  for (const key of ["aimX"]) {
    if (key in value && value[key] !== undefined && !inRange(value[key], 0, width * TILE_SIZE)) return false;
  }
  for (const key of ["aimY"]) {
    if (key in value && value[key] !== undefined && !inRange(value[key], 0, height * TILE_SIZE)) return false;
  }
  for (const key of ["chargeX", "chargeY", "wolfLungeX", "wolfLungeY"]) {
    if (key in value && value[key] !== undefined && !inRange(value[key], -1, 1)) return false;
  }
  if ("puzzleDepth" in value && value.puzzleDepth !== undefined && !integerInRange(value.puzzleDepth, 1, 16)) return false;
  if ("puzzleGateIndex" in value && value.puzzleGateIndex !== undefined && !integerInRange(value.puzzleGateIndex, 0, width * height - 1)) return false;
  if ("stairTargetEnemyId" in value && value.stairTargetEnemyId !== undefined && !integerInRange(value.stairTargetEnemyId, 1, 2_147_483_647)) return false;
  if ("guardianHome" in value && value.guardianHome !== undefined && !isWorldPosition(value.guardianHome, width, height)) return false;
  if ("guardianChamber" in value && value.guardianChamber !== undefined) {
    if (!Array.isArray(value.guardianChamber) ||
      !value.guardianChamber.every((index) => integerInRange(index, 0, width * height - 1))) return false;
  }
  return true;
}

function hasValidLoot(value: unknown, width: number, height: number): boolean {
  if (!isRecord(value)) return false;
  if (
    !integerInRange(value.id, 1, 2_147_483_647) ||
    !isWorldPosition({ x: value.x, y: value.y }, width, height) ||
    !["gold", "hp", "mp", "item", "relic", "seal"].includes(String(value.kind)) ||
    !inRange(value.amount, 0, 1_000_000_000) ||
    !inRange(value.bob, -10_000, 10_000)
  ) return false;
  if ("puzzleDepth" in value && value.puzzleDepth !== undefined && !integerInRange(value.puzzleDepth, 1, 16)) return false;
  if (value.kind === "item") return hasValidItem(value.item);
  return value.item === undefined || value.item === null || hasValidItem(value.item);
}

function hasValidLevel(value: unknown): value is RecordValue {
  if (!isRecord(value)) return false;
  const width = value.w;
  const height = value.h;
  if (
    !integerInRange(width, MAP_MIN_WIDTH, MAP_MAX_WIDTH) ||
    !integerInRange(height, MAP_MIN_HEIGHT, MAP_MAX_HEIGHT)
  ) return false;
  const size = width * height;
  if (
    !Array.isArray(value.tiles) || value.tiles.length !== size ||
    !value.tiles.every((tile) => integerInRange(tile, 0, STAIRS_UP)) ||
    !Array.isArray(value.scenery) || value.scenery.length !== size ||
    !value.scenery.every((kind) => integerInRange(kind, 0, 14)) ||
    !Array.isArray(value.gates) || value.gates.length > size ||
    !value.gates.every((gate) => hasValidGate(gate, size)) ||
    !isMapPosition(value.spawn, width, height) ||
    !isMapPosition(value.stairs, width, height)
  ) return false;
  if (value.tiles[value.spawn.y * width + value.spawn.x] === 1) return false;
  if (value.tiles[value.stairs.y * width + value.stairs.x] === 1) return false;
  if (
    !integerInRange(value.stairsKillGoal, 0, size) ||
    !integerInRange(value.stairsKillCount, 0, size) ||
    typeof value.stairsUnlocked !== "boolean" ||
    typeof value.stairsTargetKilled !== "boolean"
  ) return false;
  for (const [key, max] of [["stairsKillGoal", size], ["stairsKillCount", size]] as const) {
    if (key in value && value[key] !== undefined && !integerInRange(value[key], 0, max)) return false;
  }
  for (const key of [
    "stairsUnlocked",
    "stairsTargetKilled",
    "stairsEliteRequired",
    "stairsEliteSpawned",
  ]) {
    if (key in value && value[key] !== undefined && typeof value[key] !== "boolean") return false;
  }
  if ("stairTargetSpawn" in value && value.stairTargetSpawn !== undefined &&
    !isMapPosition(value.stairTargetSpawn, width, height)) return false;
  if ("stairsTargetEnemyId" in value && value.stairsTargetEnemyId !== undefined &&
    !integerInRange(value.stairsTargetEnemyId, 1, 2_147_483_647)) return false;
  if ("stairsTargetKind" in value && value.stairsTargetKind !== undefined &&
    (typeof value.stairsTargetKind !== "string" || !ENEMY_KINDS.has(value.stairsTargetKind) ||
      value.stairsTargetKind === "malakar" || value.stairsTargetKind === "thornlord")) return false;
  const hasStairTargetId = value.stairsTargetEnemyId !== undefined;
  const hasStairTargetKind = value.stairsTargetKind !== undefined;
  const pendingStairElite =
    value.stairsEliteRequired === true &&
    !hasStairTargetId &&
    hasStairTargetKind &&
    (
      (value.stairsEliteSpawned === false &&
        value.stairsTargetKilled === false) ||
      (value.stairsUnlocked === true && value.stairsTargetKilled === true)
    );
  if (hasStairTargetId !== hasStairTargetKind && !pendingStairElite) return false;
  if ("landmarks" in value && value.landmarks !== undefined) {
    if (!Array.isArray(value.landmarks) || value.landmarks.length > size ||
      !value.landmarks.every((landmark) =>
        isRecord(landmark) &&
        integerInRange(landmark.x, 0, width - 1) &&
        integerInRange(landmark.y, 0, height - 1) &&
        typeof landmark.name === "string" &&
        landmark.name.length > 0 &&
        landmark.name.length <= 80 &&
        integerInRange(landmark.kind, 10, 14))) return false;
  }
  if ("bossRoomStyle" in value && value.bossRoomStyle !== undefined &&
    value.bossRoomStyle !== "malakar" &&
    value.bossRoomStyle !== "thornlord" &&
    value.bossRoomStyle !== "reaper") return false;
  if ("teleportPit" in value && value.teleportPit !== undefined) {
    const pit = value.teleportPit;
    if (
      !isRecord(pit) ||
      !integerInRange(pit.x, 1, width - 5) ||
      !integerInRange(pit.y, 1, height - 3) ||
      pit.width !== 4 ||
      pit.height !== 2 ||
      (pit.style !== "crypt" && pit.style !== "wilds") ||
      !integerInRange(pit.destinationDepth, 1, 16) ||
      typeof pit.requiresRelic !== "boolean" ||
      typeof pit.open !== "boolean" ||
      ("awaitingRelicConfirmation" in pit &&
        pit.awaitingRelicConfirmation !== undefined &&
        typeof pit.awaitingRelicConfirmation !== "boolean") ||
      ("relicConsumed" in pit && pit.relicConsumed !== undefined &&
        typeof pit.relicConsumed !== "boolean") ||
      pit.relicConsumed === true && (!pit.open || !pit.requiresRelic)
    ) return false;
    for (let y = pit.y as number; y < (pit.y as number) + 2; y += 1) {
      for (let x = pit.x as number; x < (pit.x as number) + 4; x += 1) {
        const tile = (value.tiles as number[])[y * width + x];
        if (tile === 1 || tile === 2 || tile === 4 || tile === STAIRS_UP) return false;
      }
    }
  }
  if ("bossRoom" in value && value.bossRoom !== undefined) {
    const room = value.bossRoom;
    if (
      !isRecord(room) ||
      !integerInRange(room.x, 1, width - 6) ||
      !integerInRange(room.y, 1, height - 6) ||
      !integerInRange(room.w, 5, width - room.x - 1) ||
      !integerInRange(room.h, 5, height - room.y - 1) ||
      !integerInRange(room.gateIndex, 0, size - 1) ||
      !isMapPosition(room.bossSpawn, width, height) ||
      !isMapPosition(room.stairs, width, height)
    ) return false;
    const roomX = room.x as number;
    const roomY = room.y as number;
    const roomW = room.w as number;
    const roomH = room.h as number;
    const gateIndex = room.gateIndex as number;
    const bossSpawn = room.bossSpawn as { x: number; y: number };
    const bossStairs = room.stairs as { x: number; y: number };
    const levelStairs = value.stairs as { x: number; y: number };
    const gateX = gateIndex % width;
    const gateY = Math.floor(gateIndex / width);
    const onRoomBorder =
      (gateX === roomX || gateX === roomX + roomW - 1) &&
      gateY > roomY && gateY < roomY + roomH - 1 ||
      (gateY === roomY || gateY === roomY + roomH - 1) &&
      gateX > roomX && gateX < roomX + roomW - 1;
    const insideRoom = (point: { x: number; y: number }) =>
      point.x > roomX && point.x < roomX + roomW - 1 &&
      point.y > roomY && point.y < roomY + roomH - 1;
    if (
      !onRoomBorder ||
      !insideRoom(bossSpawn) ||
      !insideRoom(bossStairs) ||
      bossSpawn.x === bossStairs.x && bossSpawn.y === bossStairs.y ||
      bossStairs.x !== levelStairs.x || bossStairs.y !== levelStairs.y ||
      (value.tiles as number[])[bossSpawn.y * width + bossSpawn.x] === 1 ||
      (value.tiles as number[])[bossStairs.y * width + bossStairs.x] === 1 ||
      (value.tiles as number[])[gateIndex] !== 0 &&
        (value.tiles as number[])[gateIndex] !== 13
    ) return false;
  }
  if ("bossDoor" in value && value.bossDoor !== undefined) {
    const door = value.bossDoor;
    if (
      !isRecord(door) ||
      !isMapPosition(door, width, height) ||
      !["malakar", "thornlord", "reaper"].includes(String((door as RecordValue).bossKind)) ||
      typeof (door as RecordValue).open !== "boolean"
    ) return false;
    const record = door as RecordValue;
    const tile = (value.tiles as number[])[record.y as number * width + (record.x as number)];
    if (record.open ? tile !== 0 : tile !== 13) return false;
  }
  return true;
}

export function isValidFloorSnapshot(
  snapshot: unknown,
  options: FloorRestoreOptions = {},
): snapshot is FloorSnapshot<unknown, unknown, unknown> {
  if (!isRecord(snapshot) || !hasValidLevel(snapshot.level)) return false;
  const w = snapshot.level.w as number;
  const h = snapshot.level.h as number;
  const size = w * h;
  if (
    !Array.isArray(snapshot.enemies) || snapshot.enemies.length > 2048 ||
    !snapshot.enemies.every((enemy) => hasValidEnemy(enemy, w, h)) ||
    !Array.isArray(snapshot.loot) || snapshot.loot.length > 2048 ||
    !snapshot.loot.every((loot) => hasValidLoot(loot, w, h)) ||
    !Array.isArray(snapshot.explored) || snapshot.explored.length !== size ||
    !snapshot.explored.every((seen) => seen === 0 || seen === 1) ||
    typeof snapshot.bossAlive !== "boolean" ||
    !isRecord(snapshot.merchantStocks)
  ) return false;
  const stocks = Object.entries(snapshot.merchantStocks);
  if (stocks.length > size || !stocks.every(([tile, items]) =>
    integerInRange(Number(tile), 0, size - 1) &&
    Array.isArray(items) &&
    items.length <= 2048 &&
    items.every(hasValidItem))) return false;
  if (snapshot.bossAlive && !snapshot.enemies.some((enemy) =>
    isRecord(enemy) &&
    (enemy.kind === "malakar" || enemy.kind === "thornlord" ||
      enemy.kind === "reaper" || enemy.kind === "warlock"))) return false;
  if (options.validatePlayerPosition && !isWorldPosition(options.playerPosition, w, h)) return false;
  return true;
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function captureFloor<E extends { hp: number }, L, I>(
  state: FloorRuntime<E, L, I>,
): FloorSnapshot<E, L, I> {
  return copy({
    level: {
      ...state.level,
      tiles: Array.from(state.level.tiles),
      scenery: Array.from(state.level.scenery),
    },
    enemies: state.enemies.filter((enemy) => enemy.hp > 0),
    loot: state.loot,
    explored: Array.from(state.explored),
    bossAlive: state.bossAlive,
    merchantStocks: state.merchantStocks ?? {},
  });
}

export function restoreFloor<E, L, I>(
  state: FloorRuntime<E, L, I>,
  snapshot: unknown,
  options: FloorRestoreOptions = {},
): boolean {
  try {
    if (!isValidFloorSnapshot(snapshot, options)) return false;
    const saved = copy(snapshot as FloorSnapshot<E, L, I>);
    state.level = {
      ...saved.level,
      tiles: Uint8Array.from(saved.level.tiles),
      scenery: Uint8Array.from(saved.level.scenery),
    };
    state.enemies = saved.enemies;
    state.loot = saved.loot;
    state.explored = Uint8Array.from(saved.explored);
    state.bossAlive = saved.bossAlive;
    state.merchantStocks = saved.merchantStocks;
    return true;
  } catch {
    return false;
  }
}

export function restoreFloorOrFallback<E, L, I>(
  state: FloorRuntime<E, L, I>,
  snapshot: unknown,
  fallback: () => void,
  options: FloorRestoreOptions = {},
): boolean {
  try {
    if (restoreFloor(state, snapshot, options)) return true;
  } catch {
    // Last safety net for unexpected malformed snapshot values.
  }
  fallback();
  return false;
}
