import { malakarDepthForMapCatalog, finalDepthForMapCatalog } from "../bossLevels";
import { isBossRoomSealed } from "../bossRoom";
import { isTeleportPitLayout } from "../bossFloorFlow";
import { recordStairKill } from "../stairProgress";

export type FloorStateDependencies = {
  gateClosed: number;
  gateOpen: number;
  tileSize: number;
  findWalkableLootPosition: (
    level: any,
    x: number,
    y: number,
    tileSize: number,
    excluded?: number[],
  ) => { x: number; y: number };
  monsterName: (kind?: string) => string;
};

export function restoreSavedCryptPuzzles(
  level: any,
  depth: number,
  solvedPuzzles: number[],
  puzzleProgress: Record<string, number>,
  gateClosed: number,
  gateOpen: number,
) {
  for (const gate of level.gates) {
    gate.open = solvedPuzzles.includes(depth);
    gate.progress = gate.open
      ? gate.runeOrder.length
      : Math.max(0, Math.min(gate.runeOrder.length - 1, puzzleProgress[String(depth)] ?? 0));
    if (gate.open) {
      level.tiles[gate.gateIndex] =
        gate.chestTrapStarted && !gate.chestTrapCleared ? gateClosed : gateOpen;
    }
  }
}

export function grandfatherLegacyStairs(level: any) {
  if (level.teleportPit) return;
  level.stairsKillGoal = 0;
  level.stairsKillCount = 0;
  level.stairsUnlocked = true;
  level.stairsTargetKilled = true;
  delete level.stairsTargetEnemyId;
  delete level.stairsTargetKind;
  const index = level.stairs.y * level.w + level.stairs.x;
  if (level.tiles[index] === 0 || level.tiles[index] === 3) level.tiles[index] = 2;
}

export function preserveLegacyStairs(level: any) {
  if (level.teleportPit) return;
  if (
    !Number.isInteger(level.stairsKillGoal) ||
    !Number.isInteger(level.stairsKillCount) ||
    typeof level.stairsUnlocked !== "boolean"
  ) grandfatherLegacyStairs(level);
  else if (typeof level.stairsTargetKilled !== "boolean") {
    // Existing saved floors keep their old quota progress; only newly generated
    // floors add a required elite target.
    level.stairsTargetKilled = true;
    delete level.stairsTargetEnemyId;
    delete level.stairsTargetKind;
  }
}

export function placePuzzleChest(level: any, gate: any): boolean {
  const index = gate.rewardIndex;
  if (!Number.isInteger(index) || index < 0 || index >= level.tiles.length) return false;
  if (level.tiles[index] === 0 || level.tiles[index] === 3) level.tiles[index] = 8;
  return level.tiles[index] === 8 || level.tiles[index] === 9;
}

export function progressStairsFromKill(
  state: any,
  isTarget = false,
  dependencies: Pick<FloorStateDependencies, "gateClosed" | "monsterName">,
) {
  const level = state.level;
  const result = recordStairKill({
    stairsKillGoal: level.stairsKillGoal ?? 0,
    stairsKillCount: level.stairsKillCount ?? 0,
    stairsUnlocked: level.stairsUnlocked ?? true,
    stairsTargetKilled: level.stairsTargetKilled,
    stairsEliteRequired: level.stairsEliteRequired,
  }, isTarget);
  level.stairsKillCount = result.stairsKillCount;
  level.stairsUnlocked = result.stairsUnlocked;
  level.stairsTargetKilled = result.stairsTargetKilled;
  if (result.unlockedNow) {
    state.stairsOpenedAt = state.t ?? 0;
    state.stairsOpenedAtDepth = state.depth;
    const index = level.stairs.y * level.w + level.stairs.x;
    if (level.tiles[index] !== dependencies.gateClosed && level.tiles[index] !== 4) {
      level.tiles[index] = 2;
    }
    state.msg = level.tiles[index] === dependencies.gateClosed
      ? "KILLS COMPLETE — GATE NEEDS RELICS"
      : level.stairsEliteRequired
        ? "THE WAY DOWN IS OPEN"
        : "STAIRS REVEALED";
    state.msgT = 2.2;
  } else if (level.stairsEliteRequired) {
    // The persistent HUD objective replaces floating "find/slay" prompts.
    return;
  } else if (!level.stairsUnlocked && !result.stairsTargetKilled) {
    state.msg = `FIND ${state.depth === 1 ? "" : "ELITE "}${dependencies.monsterName(level.stairsTargetKind)}`;
    state.msgT = 2;
  } else if (!level.stairsUnlocked) {
    state.msg = `SLAY ${result.remaining} MORE — STAIRS SEALED`;
    state.msgT = 1.8;
  }
}

export function restorePuzzleEncounters(
  state: any,
  dependencies: Pick<FloorStateDependencies, "tileSize" | "findWalkableLootPosition">,
) {
  const level = state.level;
  for (const gate of level.gates) {
    // Older saved floors may predate visible locked-gate chests.
    placePuzzleChest(level, gate);
    if (!gate.open) continue;
    if (!state.claimedPuzzleRewards.includes(state.depth)) {
      const alreadyDropped = state.loot.some((loot: any) => loot.puzzleDepth === state.depth);
      if (!alreadyDropped) {
        const rewardX = ((gate.rewardIndex % level.w) + 0.5) * dependencies.tileSize;
        const rewardY = (Math.floor(gate.rewardIndex / level.w) + 0.5) * dependencies.tileSize;
        const rewardPosition = dependencies.findWalkableLootPosition(
          level, rewardX, rewardY, dependencies.tileSize, [gate.rewardIndex],
        );
        state.loot.push({
          id: state.lastId++,
          ...rewardPosition,
          kind: "relic",
          amount: 25 + state.depth * 5,
          bob: 0,
          puzzleDepth: state.depth,
        });
      }
    }
  }
}

export function malakarSealed(state: any): boolean {
  return state.depth === malakarDepthForMapCatalog(state.mapCatalogVersion) &&
    state.bossAlive && !state.malakarGateOpen;
}

export function syncMalakarSeal(state: any, gateClosed = 13) {
  if (!malakarSealed(state)) return;
  const level = state.level;
  level.tiles[level.stairs.y * level.w + level.stairs.x] = gateClosed;
}

export function bossRoomSealed(state: any): boolean {
  // The teleport-pit layout enters D4/D8 directly inside the arena. Its
  // interior gate is an open doorway, not the legacy Malakar relic seal.
  if (
    isTeleportPitLayout(state.mapCatalogVersion) &&
    state.bossStage === "arena"
  ) return false;
  return isBossRoomSealed({
    depth: state.depth,
    cryptDepth: malakarDepthForMapCatalog(state.mapCatalogVersion),
    finalDepth: finalDepthForMapCatalog(state.mapCatalogVersion),
    bossAlive: Boolean(state.bossAlive),
    hasBossRoom: Boolean(state.level?.bossRoom),
    malakarGateOpen: Boolean(state.malakarGateOpen),
    stairsUnlocked: Boolean(state.level?.stairsUnlocked),
  });
}

export function bossRoomGatePosition(level: any): { x: number; y: number } {
  const room = level.bossRoom;
  return room
    ? { x: room.gateIndex % level.w, y: Math.floor(room.gateIndex / level.w) }
    : level.stairs;
}

export function syncBossRoomGate(state: any, gateClosed: number) {
  const level = state.level;
  if (!level.bossRoom) {
    syncMalakarSeal(state, gateClosed);
    return;
  }
  const gateIndex = level.bossRoom.gateIndex;
  if (bossRoomSealed(state)) level.tiles[gateIndex] = gateClosed;
  else if (level.tiles[gateIndex] === gateClosed) level.tiles[gateIndex] = 0;
}
