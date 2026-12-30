import {
  findFloorSnapshotRecord,
  type BossFloorStage,
} from "../bossFloorFlow";
import { syncTeleportPitRelicState } from "../teleportPit";
import { normalizeFirstCryptEncounter } from "./firstCryptEncounter";
import {
  markRegeneratedFloorCleared,
  wasFloorPreviouslyCleared,
} from "./floorSnapshotRecovery";

export type FloorTransitionDependencies = {
  tileSize: number;
  gateClosed: number;
  getBossForDepth: (depth: number, mapCatalogVersion: number) => string | null;
  createBossAntechamber: (depth: number, bossKind: string) => any;
  genLevel: (
    depth: number,
    seed: number,
    mapCatalogVersion: number,
    includeMerchant: boolean,
  ) => any;
  shouldGenerateDungeonMerchant: (villageHubVersion: number) => boolean;
  restoreSavedCryptPuzzles: (
    level: any,
    depth: number,
    solvedPuzzles: number[],
    puzzleProgress: Record<string, number>,
    gateClosed: number,
    gateOpen: number,
  ) => void;
  gateOpen: number;
  populate: (state: any) => void;
  ensureTomasSpawn: (state: any) => void;
  storeFloorSnapshot: (state: any, stage: BossFloorStage) => void;
  stageForFloorDepth: (depth: number, catalog: number) => BossFloorStage;
  restoreFloorOrFallback: (
    state: any,
    record: unknown,
    fallback: () => void,
  ) => boolean;
  resetFloorForDepth: (state: any, depth: number) => void;
  preserveLegacyStairs: (level: any) => void;
  restorePuzzleEncounters: (state: any) => void;
  keepPuzzleChambersClear: (state: any) => void;
  ensurePuzzleTrapElites: (state: any) => void;
  syncBossRoomGate: (state: any, gateClosed: number) => void;
  getAreaNameForDepth: (depth: number, catalog: number) => string;
  recordVillageQuestEvent: (state: any, event: "wilds") => void;
  monsterName: (kind?: string) => string;
  stairKillGoalForDepth: (depth: number) => number;
  audioSfx: (event: "portalEnter") => void;
  writeSave: (state: any) => void;
};

export function resetFloorForDepthState(
  state: any,
  depth: number,
  dependencies: FloorTransitionDependencies,
) {
  state.depth = depth;
  state.stairsOpenedAt = undefined;
  state.stairsOpenedAtDepth = undefined;
  const bossKind = dependencies.getBossForDepth(depth, state.mapCatalogVersion);
  state.level = state.bossStage === "antechamber" && bossKind
    ? dependencies.createBossAntechamber(depth, bossKind)
    : dependencies.genLevel(
        depth,
        state.seed,
        state.mapCatalogVersion,
        dependencies.shouldGenerateDungeonMerchant(state.villageHubVersion),
      );
  dependencies.restoreSavedCryptPuzzles(
    state.level,
    depth,
    state.solvedPuzzles,
    state.puzzleProgress,
    dependencies.gateClosed,
    dependencies.gateOpen,
  );
  state.explored = new Uint8Array(state.level.w * state.level.h);
  state.enemies = [];
  state.loot = [];
  state.merchantStocks = {};
  state.bossAlive = false;
  state.shots = [];
  state.shop = null;
  state.shopTile = -1;
  dependencies.populate(state);
  dependencies.ensureTomasSpawn(state);
}

export function travelToFloorState(
  state: any,
  targetDepth: number,
  dependencies: FloorTransitionDependencies,
) {
  const descending = targetDepth > state.depth;
  const currentStage = (state.bossStage ?? "normal") as BossFloorStage;
  if (!(state.villageOpen && state.walkableVillage)) {
    dependencies.storeFloorSnapshot(state, currentStage);
  }
  state.villageOpen = false;
  state.villageArrivalT = 0;
  state.villageConversationOpen = false;
  state.villagePromptOpen = false;
  state.depth = targetDepth;
  state.stairsOpenedAt = undefined;
  state.stairsOpenedAtDepth = undefined;
  if (targetDepth >= 5 && targetDepth <= 8) {
    dependencies.recordVillageQuestEvent(state, "wilds");
  }
  state.bossStage = dependencies.stageForFloorDepth(targetDepth, state.mapCatalogVersion);
  state.deepestDepth = Math.max(state.deepestDepth ?? targetDepth, targetDepth);
  const targetStage = state.bossStage as BossFloorStage;
  const targetBoss = dependencies.getBossForDepth(targetDepth, state.mapCatalogVersion);
  const knownCleared = wasFloorPreviouslyCleared(state, targetDepth, targetBoss);
  const targetSnapshot = findFloorSnapshotRecord(
    state.floors,
    targetDepth,
    state.mapCatalogVersion,
    targetStage,
  );
  const restoredFloor = dependencies.restoreFloorOrFallback(
    state,
    targetSnapshot.record,
    () => {
      dependencies.resetFloorForDepth(state, targetDepth);
      if (knownCleared) markRegeneratedFloorCleared(state, targetBoss);
    },
  );
  if (targetSnapshot.legacy && targetSnapshot.record !== undefined) {
    state.floors[targetSnapshot.key] = targetSnapshot.record;
  }
  syncTeleportPitRelicState(state);
  if (restoredFloor && state.bossStage === "normal") {
    dependencies.preserveLegacyStairs(state.level);
  }
  dependencies.ensureTomasSpawn(state);
  if (state.bossStage === "normal") {
    dependencies.restorePuzzleEncounters(state);
    dependencies.keepPuzzleChambersClear(state);
    dependencies.ensurePuzzleTrapElites(state);
  } else if (state.bossStage === "arena") {
    state.enemies = (state.enemies as any[]).filter((enemy) => enemy.boss);
    state.bossAlive = state.enemies.some((enemy: any) => enemy.boss);
    state.level.stairsKillGoal = 0;
    state.level.stairsKillCount = 0;
    state.level.stairsUnlocked = true;
    state.level.stairsTargetKilled = true;
  }
  normalizeFirstCryptEncounter(state);
  dependencies.syncBossRoomGate(state, dependencies.gateClosed);
  if (state.bossStage === "normal" && !state.level.stairsUnlocked) {
    state.msg = !state.level.stairsTargetKilled
      ? `FIND ${state.depth === 1 ? "" : "ELITE "}${dependencies.monsterName(state.level.stairsTargetKind)}`
      : `SLAY ${state.level.stairsKillGoal} TO REVEAL STAIRS`;
    state.msgT = 2.5;
  }
  const arrival = descending ? state.level.spawn : state.level.stairs;
  state.hero.x = arrival.x * dependencies.tileSize + dependencies.tileSize / 2;
  state.hero.y = arrival.y * dependencies.tileSize + dependencies.tileSize / 2;
  state.hero.bless = null;
  state.hero.floorBlessingDepth = null;
  state.hero.floorBlessingType = null;
  state.hero.dashT = 0;
  state.hero.spinT = 0;
  state.hero.novaT = 0;
  state.hero.warriorChargeT = 0;
  state.hero.warriorSpinFrame = -1;
  state.hero.warriorChargeHit = false;
  state.hero.warriorNovaHit = false;
  state.travelArrivalIndex = arrival.y * state.level.w + arrival.x;
  state.shots = [];
  state.particles = [];
  state.floats = [];
  state.shop = null;
  state.shopTile = -1;
  state.nearbyPuzzleControl = null;
  state.nearbyPuzzleClue = null;
  state.msg = `${dependencies.getAreaNameForDepth(targetDepth, state.mapCatalogVersion)} D${targetDepth} — ${descending ? "DOWNSTAIRS" : "UPSTAIRS"}`;
  state.msgT = 1.5;
  dependencies.audioSfx("portalEnter");
  dependencies.writeSave(state);
}

export function enterBossArenaState(
  state: any,
  dependencies: FloorTransitionDependencies,
) {
  const door = state.level.bossDoor;
  if (!door || state.bossStage !== "antechamber") return false;

  door.open = true;
  state.level.tiles[door.y * state.level.w + door.x] = 0;
  dependencies.storeFloorSnapshot(state, "antechamber");
  state.bossStage = "arena";
  const arenaSnapshot = findFloorSnapshotRecord(
    state.floors,
    state.depth, state.mapCatalogVersion, "arena",
  );
  const bossKind = door.bossKind;
  const knownCleared = wasFloorPreviouslyCleared(state, state.depth, bossKind);
  const restoredArena = dependencies.restoreFloorOrFallback(
    state,
    arenaSnapshot.record,
    () => {
      dependencies.resetFloorForDepth(state, state.depth);
      if (knownCleared) markRegeneratedFloorCleared(state, bossKind);
    },
  );
  if (arenaSnapshot.legacy && arenaSnapshot.record !== undefined) {
    state.floors[arenaSnapshot.key] = arenaSnapshot.record;
  }
  if (restoredArena) {
    state.enemies = (state.enemies as any[]).filter((enemy) => enemy.boss);
    state.bossAlive = state.enemies.some((enemy: any) => enemy.boss);
    state.level.stairsKillGoal = 0;
    state.level.stairsKillCount = 0;
    state.level.stairsUnlocked = true;
    state.level.stairsTargetKilled = true;
  }
  dependencies.syncBossRoomGate(state, dependencies.gateClosed);
  const arrival = state.level.spawn;
  state.hero.x = arrival.x * dependencies.tileSize + dependencies.tileSize / 2;
  state.hero.y = arrival.y * dependencies.tileSize + dependencies.tileSize / 2;
  state.hero.bless = null;
  state.hero.floorBlessingDepth = null;
  state.hero.floorBlessingType = null;
  state.hero.dashT = 0;
  state.hero.spinT = 0;
  state.hero.novaT = 0;
  state.hero.warriorChargeT = 0;
  state.hero.warriorSpinFrame = -1;
  state.hero.warriorChargeHit = false;
  state.hero.warriorNovaHit = false;
  state.travelArrivalIndex = arrival.y * state.level.w + arrival.x;
  state.shots = [];
  state.particles = [];
  state.floats = [];
  state.nearbyMalakarSeal = false;
  state.msg = door.bossKind === "malakar" ? "MALAKAR'S ARENA" : "THORNLORD'S ARENA";
  state.msgT = 1.8;
  dependencies.audioSfx("portalEnter");
  dependencies.writeSave(state);
  return true;
}
