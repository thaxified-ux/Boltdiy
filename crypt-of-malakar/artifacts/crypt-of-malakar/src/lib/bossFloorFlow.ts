import {
  getBossForDepth,
  PURE_BOSS_FLOOR_LAYOUT_VERSION,
  TELEPORT_PIT_LAYOUT_VERSION,
} from "./areaDefinitions";

/** Version 5 introduced four-floor areas; version 6 makes their boss floors boss-only. */
export type BossFloorStage = "normal" | "antechamber" | "arena";

export function isPureBossFloorLayout(mapCatalogVersion: number): boolean {
  return mapCatalogVersion >= PURE_BOSS_FLOOR_LAYOUT_VERSION;
}

export function isTeleportPitLayout(mapCatalogVersion: number): boolean {
  return mapCatalogVersion >= TELEPORT_PIT_LAYOUT_VERSION;
}

export function isPureBossDepth(depth: number, mapCatalogVersion: number): boolean {
  return isPureBossFloorLayout(mapCatalogVersion) &&
    getBossForDepth(depth, mapCatalogVersion) !== null;
}

export function resolveBossFloorStage(
  depth: number,
  mapCatalogVersion: number,
  savedStage: unknown,
  retryingAfterDeath = false,
): BossFloorStage {
  if (!isPureBossDepth(depth, mapCatalogVersion)) return "normal";
  if (savedStage === "arena" && !retryingAfterDeath) return "arena";
  return "antechamber";
}

export function stageForFloorDepth(
  depth: number,
  mapCatalogVersion: number,
): BossFloorStage {
  if (!isPureBossDepth(depth, mapCatalogVersion)) return "normal";
  return isTeleportPitLayout(mapCatalogVersion) ? "arena" : "antechamber";
}

export function floorSnapshotKey(
  depth: number,
  mapCatalogVersion: number,
  stage: BossFloorStage,
): string {
  const catalogDepth = `v${mapCatalogVersion}:d${depth}`;
  if (isPureBossDepth(depth, mapCatalogVersion) && stage !== "normal") {
    return `${catalogDepth}:${stage}`;
  }
  return catalogDepth;
}

/** Snapshot keys written before catalog-versioned keys were introduced. */
export function legacyFloorSnapshotKey(
  depth: number,
  mapCatalogVersion: number,
  stage: BossFloorStage,
): string {
  if (isPureBossDepth(depth, mapCatalogVersion) && stage !== "normal") {
    return `${depth}:${stage}`;
  }
  return String(depth);
}

export function findFloorSnapshotRecord(
  floors: unknown,
  depth: number,
  mapCatalogVersion: number,
  stage: BossFloorStage,
): { key: string; record: unknown; found: boolean; legacy: boolean } {
  const records = typeof floors === "object" && floors !== null && !Array.isArray(floors)
    ? floors as Record<string, unknown>
    : {};
  const key = floorSnapshotKey(depth, mapCatalogVersion, stage);
  if (Object.prototype.hasOwnProperty.call(records, key)) {
    return { key, record: records[key], found: true, legacy: false };
  }
  const legacyKey = legacyFloorSnapshotKey(depth, mapCatalogVersion, stage);
  if (Object.prototype.hasOwnProperty.call(records, legacyKey)) {
    return { key, record: records[legacyKey], found: true, legacy: true };
  }
  return { key, record: undefined, found: false, legacy: false };
}

