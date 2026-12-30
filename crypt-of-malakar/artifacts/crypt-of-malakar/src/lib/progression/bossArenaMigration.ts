import {
  NEW_AREA_LAYOUT_VERSION,
  TELEPORT_PIT_LAYOUT_VERSION,
} from "../areaDefinitions";
import { bossRoomProps } from "../bossRoomDetails";
import { installTeleportPit } from "../teleportPit";

type SavedRun = {
  mapCatalogVersion?: number;
  depth: number;
  deepestDepth?: number;
  bossStage?: string;
  malakarGateOpen?: boolean;
  villageNextDepth?: number | null;
  villageVictoryPending?: boolean;
  floors?: Record<string, any>;
};

function hasMalakarBeenDefeated(save: SavedRun, floors: Record<string, any>) {
  const arenaSnapshot = floors["4:arena"] ?? floors["4"];
  const level = arenaSnapshot?.level;
  const stairsIndex = level?.stairs && Number.isInteger(level.w)
    ? level.stairs.y * level.w + level.stairs.x
    : -1;
  const victoryPortal = stairsIndex >= 0 && level.tiles?.[stairsIndex] === 4;
  return (save.deepestDepth ?? save.depth) > 4 ||
    (save.villageNextDepth ?? 0) > 4 ||
    save.villageVictoryPending === true ||
    arenaSnapshot?.bossAlive === false && victoryPortal;
}

function levelFromSnapshot(snapshot: any) {
  const level = snapshot?.level;
  if (
    !level ||
    !Number.isInteger(level.w) ||
    !Number.isInteger(level.h) ||
    !Array.isArray(level.tiles) ||
    !Array.isArray(level.scenery) ||
    level.tiles.length !== level.w * level.h ||
    level.scenery.length !== level.w * level.h
  ) return null;
  return {
    ...level,
    tiles: Uint8Array.from(level.tiles),
    scenery: Uint8Array.from(level.scenery),
  };
}

function persistLevel(snapshot: any, level: any) {
  return {
    ...snapshot,
    level: {
      ...level,
      tiles: Array.from(level.tiles as Uint8Array),
      scenery: Array.from(level.scenery as Uint8Array),
    },
  };
}

function upgradeD3PitSnapshot(
  snapshot: any,
  malakarGateOpen: boolean,
) {
  const level = levelFromSnapshot(snapshot);
  if (!level || level.teleportPit) return snapshot;

  const pit = installTeleportPit(level, {
    destinationDepth: 4,
    style: "crypt",
    requiresRelic: true,
  });
  // Older four-floor runs may already have spent the relic on the D4 seal.
  // Carry that opened state forward instead of charging them a second time.
  if (malakarGateOpen) {
    pit.open = true;
    pit.relicConsumed = true;
  }
  return persistLevel(snapshot, level);
}

function upgradeD4ArenaSnapshot(snapshot: any) {
  const level = levelFromSnapshot(snapshot);
  if (!level?.bossRoom) return null;
  const boss = Array.isArray(snapshot.enemies)
    ? snapshot.enemies.find((enemy: any) => enemy?.kind === "malakar")
    : undefined;
  if (!boss) return null;

  level.bossRoomStyle = "malakar";
  level.stairsKillGoal = 0;
  level.stairsKillCount = 0;
  level.stairsUnlocked = true;
  level.stairsTargetKilled = true;
  delete level.stairTargetSpawn;
  delete level.stairsTargetEnemyId;
  delete level.stairsTargetKind;
  delete level.bossDoor;
  level.gates = [];
  level.tiles[level.bossRoom.gateIndex] = 0;
  for (const prop of bossRoomProps(level.bossRoom, "malakar")) {
    if (!prop.solid) continue;
    for (let y = prop.y; y < prop.y + prop.h; y += 1) {
      for (let x = prop.x; x < prop.x + prop.w; x += 1) {
        level.tiles[y * level.w + x] = 1;
      }
    }
  }
  level.tiles[level.bossRoom.gateIndex] = 0;
  const enemies = Array.isArray(snapshot.enemies)
    ? snapshot.enemies.filter((enemy: any) => enemy?.boss)
    : [];
  for (const enemy of enemies) enemy.atkCd = Math.max(enemy.atkCd ?? 0, 1.4);
  return {
    ...persistLevel(snapshot, level),
    enemies,
    bossAlive: true,
  };
}

/**
 * Moves only active four-floor campaigns onto the pit arena rules. Catalogs
 * 0–4 retain the original D1–D10 campaign; completed Malakar runs are untouched.
 */
export function prepareBossPitSave(save: SavedRun | null | undefined) {
  if (!save) return null;
  const oldVersion = save.mapCatalogVersion ?? 0;
  const floors = { ...(save.floors ?? {}) };
  const isFourFloorCampaign =
    oldVersion >= NEW_AREA_LAYOUT_VERSION &&
    oldVersion < TELEPORT_PIT_LAYOUT_VERSION;
  const isPitCampaign = oldVersion >= TELEPORT_PIT_LAYOUT_VERSION;
  if (
    (!isFourFloorCampaign && !isPitCampaign) ||
    save.depth > 4 ||
    hasMalakarBeenDefeated(save, floors)
  ) return null;

  if (oldVersion < TELEPORT_PIT_LAYOUT_VERSION) {
    // v5 had a regular D4 snapshot; v6 had a separate antechamber. Neither is
    // the new boss arena. An existing v6 arena snapshot can be upgraded below.
    delete floors["4"];
    delete floors["4:antechamber"];
  }

  const d3 = upgradeD3PitSnapshot(floors["3"], Boolean(save.malakarGateOpen));
  if (d3) floors["3"] = d3;
  const arena = upgradeD4ArenaSnapshot(floors["4:arena"]);
  if (arena) floors["4:arena"] = arena;
  else delete floors["4:arena"];

  return {
    // Newer catalogs add content without changing the existing boss-arena
    // rules. Preserve their version so Continue does not silently fall back
    // to an older floor layout.
    mapCatalogVersion: Math.max(oldVersion, TELEPORT_PIT_LAYOUT_VERSION),
    bossStage: save.depth === 4 ? "arena" : save.bossStage,
    floors,
  };
}
