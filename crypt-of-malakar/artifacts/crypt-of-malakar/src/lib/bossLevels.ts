import { carveDedicatedBossRoom, type BossRoomLayout, type BossRoomRect } from "./bossRoom";
import { CURRENT_MAP_CATALOG_VERSION, STAIRS_UP, type FloorLevel } from "./floorHistory";
import { GATE_CLOSED } from "./dungeonGates";
import { isPureBossFloorLayout, isTeleportPitLayout } from "./bossFloorFlow";
import { bossRoomProps } from "./bossRoomDetails";
import {
  getAreaForDepth,
  getBossForDepth,
  getFinalDepthForLayout,
  getAreaThemeKey,
  isNewAreaLayout,
} from "./areaDefinitions";

export function malakarDepthForMapCatalog(mapCatalogVersion: number) {
  if (isNewAreaLayout(mapCatalogVersion)) {
    return getAreaForDepth(1, mapCatalogVersion)?.bossDepth ?? 4;
  }
  return mapCatalogVersion >= 4 ? 5 : 6;
}

export function finalDepthForMapCatalog(mapCatalogVersion: number) {
  return getFinalDepthForLayout(mapCatalogVersion);
}

type Point = { x: number; y: number };

function carveEllipse(tiles: Uint8Array, width: number, center: Point, radiusX: number, radiusY: number) {
  for (let y = center.y - radiusY; y <= center.y + radiusY; y++) {
    for (let x = center.x - radiusX; x <= center.x + radiusX; x++) {
      if (x < 1 || y < 1 || x >= width - 1) continue;
      const dx = (x - center.x) / radiusX;
      const dy = (y - center.y) / radiusY;
      if (dx * dx + dy * dy <= 1.08) tiles[y * width + x] = 0;
    }
  }
}

function carveCorridor(tiles: Uint8Array, width: number, start: Point, end: Point, radius = 0) {
  const steps = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
  for (let step = 0; step <= steps; step++) {
    const t = steps === 0 ? 0 : step / steps;
    const x = Math.round(start.x + (end.x - start.x) * t);
    const y = Math.round(start.y + (end.y - start.y) * t);
    for (let oy = -radius; oy <= radius; oy++) {
      for (let ox = -radius; ox <= radius; ox++) {
        const tx = x + ox;
        const ty = y + oy;
        if (tx > 0 && ty > 0 && tx < width - 1) tiles[ty * width + tx] = 0;
      }
    }
  }
}

function carveRect(tiles: Uint8Array, width: number, room: BossRoomRect) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (x > 0 && y > 0 && x < width - 1) tiles[y * width + x] = 0;
    }
  }
}

function buildBossLevel(
  depth: number,
  wildBoss: boolean,
  stairsKillGoal: number,
  pureArena = false,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
): FloorLevel {
  const reaperBoss = getBossForDepth(depth, mapCatalogVersion) === "reaper";
  const w = reaperBoss ? 44 : wildBoss ? 40 : 36;
  const h = reaperBoss ? 30 : wildBoss ? 28 : 26;
  const tiles = new Uint8Array(w * h).fill(1);
  const scenery = new Uint8Array(w * h);
  const spawn = reaperBoss
    ? { x: 6, y: 15 }
    : wildBoss ? { x: 6, y: 14 } : { x: 6, y: 13 };
  const approach: BossRoomRect = reaperBoss
    ? { x: 13, y: 10, w: 9, h: 11 }
    : wildBoss
      ? { x: 14, y: 8, w: 10, h: 13 }
      : { x: 12, y: 7, w: 11, h: 13 };
  const arena: BossRoomRect = reaperBoss
    ? { x: 21, y: 2, w: 22, h: 26 }
    : wildBoss
      ? { x: 24, y: 4, w: 14, h: 20 }
      : { x: 23, y: 4, w: 12, h: 18 };

  if (wildBoss) {
    carveEllipse(tiles, w, spawn, 5, 6);
    carveEllipse(tiles, w, { x: 14, y: 9 }, 5, 3);
    carveEllipse(tiles, w, { x: 17, y: 20 }, 5, 3);
    carveEllipse(tiles, w, { x: 19, y: 14 }, 5, 6);
    carveCorridor(tiles, w, { x: 10, y: 14 }, { x: 15, y: 11 }, 1);
    carveCorridor(tiles, w, { x: 15, y: 11 }, { x: 17, y: 14 }, 1);
    carveCorridor(tiles, w, { x: 17, y: 14 }, { x: 19, y: 14 });
    carveCorridor(tiles, w, { x: 19, y: 14 }, { x: 23, y: 14 });
  } else {
    carveEllipse(tiles, w, spawn, 5, 6);
    carveEllipse(tiles, w, { x: 12, y: 6 }, 4, 3);
    carveEllipse(tiles, w, { x: 15, y: 13 }, 4, 6);
    carveCorridor(tiles, w, { x: 10, y: 13 }, { x: 12, y: 13 }, 1);
    carveCorridor(tiles, w, { x: 13, y: 9 }, { x: 14, y: 8 });
    carveCorridor(tiles, w, { x: 18, y: 13 }, { x: 22, y: 13 });
  }

  const bossRoom: BossRoomLayout | null = carveDedicatedBossRoom(
    tiles,
    scenery,
    w,
    h,
    arena,
    approach,
    spawn,
  );
  if (!bossRoom) {
    throw new Error(`Could not build the dedicated boss floor at depth ${depth}`);
  }

  if (pureArena) {
    const arenaSpawn = bossRoom.stairs;
    tiles[spawn.y * w + spawn.x] = 0;
    tiles[bossRoom.gateIndex] = 0;
    tiles[arenaSpawn.y * w + arenaSpawn.x] = 0;
    const bossRoomStyle: FloorLevel["bossRoomStyle"] = isTeleportPitLayout(mapCatalogVersion)
      ? reaperBoss ? "reaper" : wildBoss ? "thornlord" : "malakar"
      : undefined;
    if (bossRoomStyle) {
      for (const prop of bossRoomProps(bossRoom, bossRoomStyle)) {
        if (!prop.solid) continue;
        for (let y = prop.y; y < prop.y + prop.h; y += 1) {
          for (let x = prop.x; x < prop.x + prop.w; x += 1) {
            tiles[y * w + x] = 1;
          }
        }
      }
    }
    if (reaperBoss) {
      const centerX = bossRoom.x + Math.floor(bossRoom.w / 2);
      for (let y = bossRoom.y + 1; y < bossRoom.y + bossRoom.h - 1; y += 1) {
        for (let x = centerX - 1; x <= centerX + 1; x += 1) {
          const index = y * w + x;
          if (tiles[index] === 0) scenery[index] = 6;
        }
      }
      for (const pool of [
        { x: bossRoom.x + 4, y: bossRoom.y + 5 },
        { x: bossRoom.x + bossRoom.w - 5, y: bossRoom.y + 5 },
        { x: bossRoom.x + 4, y: bossRoom.y + bossRoom.h - 6 },
        { x: bossRoom.x + bossRoom.w - 5, y: bossRoom.y + bossRoom.h - 6 },
      ]) {
        for (let oy = -2; oy <= 2; oy += 1) {
          for (let ox = -3; ox <= 3; ox += 1) {
            if (ox * ox / 9 + oy * oy / 4 > 1) continue;
            const index = (pool.y + oy) * w + pool.x + ox;
            if (tiles[index] === 0 && scenery[index] !== 6) scenery[index] = 5;
          }
        }
      }
    }
    return {
      w,
      h,
      tiles,
      scenery,
      gates: [],
      spawn: arenaSpawn,
      stairs: arenaSpawn,
      stairsKillGoal: 0,
      stairsKillCount: 0,
      stairsUnlocked: true,
      stairsTargetKilled: true,
      bossRoom,
      ...(bossRoomStyle ? { bossRoomStyle } : {}),
    };
  }

  const stairs = bossRoom.stairs;
  tiles[spawn.y * w + spawn.x] = STAIRS_UP;
  tiles[stairs.y * w + stairs.x] = 0;

  return {
    w,
    h,
    tiles,
    scenery,
    gates: [],
    spawn,
    stairs,
    stairsKillGoal,
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
    stairTargetSpawn: wildBoss ? { x: 21, y: 14 } : { x: 20, y: 13 },
    bossRoom,
  };
}

export function createDedicatedBossLevel(
  depth: number,
  stairsKillGoal: number,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
): FloorLevel | null {
  if (mapCatalogVersion < 3 || !getBossForDepth(depth, mapCatalogVersion)) return null;
  const wildBoss = getAreaThemeKey(depth, mapCatalogVersion) === "wilds";
  return buildBossLevel(depth, wildBoss, stairsKillGoal, false, mapCatalogVersion);
}

export function createPureBossArenaLevel(
  depth: number,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
): FloorLevel | null {
  if (!isPureBossFloorLayout(mapCatalogVersion) ||
    !getBossForDepth(depth, mapCatalogVersion)) return null;
  const wildBoss = getAreaThemeKey(depth, mapCatalogVersion) === "wilds";
  return buildBossLevel(depth, wildBoss, 0, true, mapCatalogVersion);
}

export function createBossAntechamber(
  depth: number,
  bossKind: "malakar" | "thornlord" | "reaper",
): FloorLevel {
  const w = 28;
  const h = 22;
  const tiles = new Uint8Array(w * h).fill(1);
  const scenery = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) tiles[y * w + x] = 0;
  }

  const spawn = { x: 5, y: 11 };
  const door = { x: 22, y: 11 };
  const shrine = { x: 14, y: 11 };
  tiles[spawn.y * w + spawn.x] = STAIRS_UP;
  tiles[door.y * w + door.x] = GATE_CLOSED;
  tiles[shrine.y * w + shrine.x] = 5;

  return {
    w,
    h,
    tiles,
    scenery,
    gates: [],
    spawn,
    stairs: spawn,
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsUnlocked: true,
    stairsTargetKilled: true,
    bossDoor: { ...door, bossKind, open: false },
  };
}
