import type { SaveData } from "../saveGame";
import { normalizeFirstCryptEncounter } from "./firstCryptEncounter";
import { syncTeleportPitRelicState } from "../teleportPit";
import {
  markRegeneratedFloorCleared,
  wasFloorPreviouslyCleared,
} from "./floorSnapshotRecovery";

export function restoreRunFloorState(
  state: any,
  load: SaveData | null,
  options: {
    skipDungeonRestore: boolean;
    hasFloorRecord: boolean;
    floorRecord: unknown;
    tileSize: number;
    stairsUp: number;
    gateClosed: number;
    resetFloorForDepth: (state: any, depth: number) => void;
    restoreFloorOrFallback: (
      state: any,
      record: unknown,
      fallback: () => void,
      options?: { playerPosition?: unknown; validatePlayerPosition?: boolean },
    ) => boolean;
    isSaveRecord: (value: unknown) => value is Record<string, unknown>;
    refreshEquippedAffixTotals: (hero: any) => void;
    grandfatherLegacyStairs: (level: any) => void;
    preserveLegacyStairs: (level: any) => void;
    restorePuzzleEncounters: (state: any) => void;
    keepPuzzleChambersClear: (state: any) => void;
    ensurePuzzleTrapElites: (state: any) => void;
    syncBossRoomGate: (state: any, gateClosed: number) => void;
    monsterName: (kind?: string) => string;
    isSolid: (level: any, tileX: number, tileY: number) => boolean;
    ensureTomasSpawn: (state: any) => void;
    getBossForDepth: (depth: number, mapCatalogVersion: number) => string | null;
  },
) {
  const depth = state.depth;
  const bossStage = state.bossStage;
  const bossKind = options.getBossForDepth(depth, state.mapCatalogVersion);
  const knownCleared = wasFloorPreviouslyCleared(state, depth, bossKind);
  const restoredCurrentFloor = options.skipDungeonRestore
    ? false
    : options.restoreFloorOrFallback(
        state,
        options.floorRecord,
        () => options.resetFloorForDepth(state, depth),
        {
          playerPosition: load?.heroPosition,
          validatePlayerPosition: Boolean(load && options.hasFloorRecord && load.hp !== 0),
        },
      );
  if (!options.skipDungeonRestore && !restoredCurrentFloor && knownCleared) {
    markRegeneratedFloorCleared(state, bossKind);
  }
  syncTeleportPitRelicState(state);
  options.refreshEquippedAffixTotals(state.hero);
  if (
    !options.skipDungeonRestore &&
    load &&
    !options.hasFloorRecord &&
    bossStage === "normal" &&
    !knownCleared
  ) {
    options.grandfatherLegacyStairs(state.level);
  } else if (!options.skipDungeonRestore && restoredCurrentFloor && bossStage === "normal") {
    options.preserveLegacyStairs(state.level);
  }
  if (!options.skipDungeonRestore && state.level.stairsTargetKilled) {
    for (const enemy of state.enemies as any[]) enemy.stairTarget = false;
  }
  if (!options.skipDungeonRestore && bossStage === "normal") {
    options.restorePuzzleEncounters(state);
    options.keepPuzzleChambersClear(state);
    options.ensurePuzzleTrapElites(state);
  } else if (!options.skipDungeonRestore && bossStage === "arena") {
    state.enemies = (state.enemies as any[]).filter((enemy) => enemy.boss);
    if (state.bossAlive && !state.enemies.some((enemy: any) => enemy.boss)) {
      options.resetFloorForDepth(state, depth);
    } else {
      state.bossAlive = state.enemies.some((enemy: any) => enemy.boss);
      state.level.stairsKillGoal = 0;
      state.level.stairsKillCount = 0;
      state.level.stairsUnlocked = true;
      state.level.stairsTargetKilled = true;
    }
  }
  if (!options.skipDungeonRestore) {
    normalizeFirstCryptEncounter(state);
    options.syncBossRoomGate(state, options.gateClosed);
  }
  if (!options.skipDungeonRestore && !state.level.stairsUnlocked &&
    !state.level.stairsEliteRequired) {
    state.msg = !state.level.stairsTargetKilled
      ? `FIND ${depth === 1 ? "" : "ELITE "}${options.monsterName(state.level.stairsTargetKind)}`
      : `SLAY ${state.level.stairsKillGoal} TO REVEAL STAIRS`;
    state.msgT = 2.5;
  }
  const candidatePosition = load?.hp !== 0 ? load?.heroPosition : undefined;
  const position = options.isSaveRecord(candidatePosition) &&
    typeof candidatePosition.x === "number" &&
    Number.isFinite(candidatePosition.x) &&
    typeof candidatePosition.y === "number" &&
    Number.isFinite(candidatePosition.y) &&
    candidatePosition.x >= 0 &&
    candidatePosition.x < state.level.w * options.tileSize &&
    candidatePosition.y >= 0 &&
    candidatePosition.y < state.level.h * options.tileSize
    ? candidatePosition as { x: number; y: number }
    : undefined;
  const savedTileX = position ? Math.floor(position.x / options.tileSize) : -1;
  const savedTileY = position ? Math.floor(position.y / options.tileSize) : -1;
  if (position && !options.isSolid(state.level, savedTileX, savedTileY)) {
    state.hero.x = position.x;
    state.hero.y = position.y;
  } else {
    state.hero.x = state.level.spawn.x * options.tileSize + options.tileSize / 2;
    state.hero.y = state.level.spawn.y * options.tileSize + options.tileSize / 2;
  }
  const initialIndex =
    Math.floor(state.hero.y / options.tileSize) * state.level.w +
    Math.floor(state.hero.x / options.tileSize);
  state.travelArrivalIndex = !options.skipDungeonRestore &&
    [2, 4, options.stairsUp].includes(state.level.tiles[initialIndex])
    ? initialIndex
    : -1;
  if (!options.skipDungeonRestore) options.ensureTomasSpawn(state);
  return { restoredCurrentFloor };
}
