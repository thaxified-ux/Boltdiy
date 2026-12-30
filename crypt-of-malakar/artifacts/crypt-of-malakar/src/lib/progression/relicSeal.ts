export type SealActivationResult =
  | "not-applicable"
  | "needs-kills"
  | "needs-relic"
  | "opened"
  | "enter-arena";

export function getPendingWarlockSeal(state: any) {
  if (
    state?.depth !== 10 ||
    state?.level?.stairsTargetKind !== "warlock" ||
    !state?.level?.stairsEliteRequired ||
    state?.level?.stairsUnlocked ||
    !Array.isArray(state?.loot)
  ) return null;
  return state.loot.find((loot: any) => loot?.kind === "seal") ?? null;
}

export function openWarlockSealExit(state: any): boolean {
  const level = state?.level;
  if (
    state?.depth !== 10 ||
    !level?.stairsEliteRequired ||
    level.stairsTargetKind !== "warlock" ||
    !level.stairsEliteSpawned
  ) return false;

  level.stairsTargetKilled = true;
  level.stairsKillCount = level.stairsKillGoal ?? level.stairsKillCount;
  level.stairsUnlocked = true;
  const stairs = level.stairs;
  if (stairs && level.tiles) level.tiles[stairs.y * level.w + stairs.x] = 2;
  return true;
}

export function activateBossDoor(
  state: any,
  spendRelic: (state: any) => boolean,
): SealActivationResult {
  const level = state.level;
  const door = level.bossDoor;
  if (!door || state.bossStage !== "antechamber") return "not-applicable";
  if (door.bossKind === "malakar" && !state.malakarGateOpen) {
    if (!spendRelic(state)) {
      state.msg = "THE SEAL WAITS. USE 1 RELIC?";
      state.msgT = 2;
      return "needs-relic";
    }
    state.malakarGateOpen = true;
    door.open = true;
    level.tiles[door.y * level.w + door.x] = 0;
    state.msg = "SEAL OPEN — RELIC USED";
    state.msgT = 1.2;
    return "opened";
  }
  door.open = true;
  level.tiles[door.y * level.w + door.x] = 0;
  return "enter-arena";
}

export function activateLegacyMalakarSeal(
  state: any,
  dependencies: {
    malakarDepth: number;
    spendRelic: (state: any) => boolean;
    getRelicSourceHint: (mapCatalogVersion: number) => string;
  },
): SealActivationResult {
  const level = state.level;
  if (!state.nearbyMalakarSeal) return "not-applicable";
  if (!level.stairsUnlocked) {
    const remaining = Math.max(
      0,
      (level.stairsKillGoal ?? 0) - (level.stairsKillCount ?? 0),
    );
    state.msg = `SLAY ${remaining} MORE BEFORE THE GATE`;
    state.msgT = 2;
    return "needs-kills";
  }
  if (state.depth === dependencies.malakarDepth && dependencies.spendRelic(state)) {
    const position = state.level.bossRoom
      ? {
          x: state.level.bossRoom.gateIndex % level.w,
          y: Math.floor(state.level.bossRoom.gateIndex / level.w),
        }
      : level.stairs;
    const gateIndex = position.y * level.w + position.x;
    level.tiles[gateIndex] = level.bossRoom ? 0 : 2;
    state.nearbyMalakarSeal = false;
    state.msg = "SEAL OPEN — RELIC USED";
    state.msgT = 2;
    return "opened";
  }
  state.msg = `FIND RELICS IN ${dependencies.getRelicSourceHint(state.mapCatalogVersion)}`;
  state.msgT = 2;
  return "needs-relic";
}

export function updateNearbyMalakarSeal(
  state: any,
  tileSize: number,
  dependencies: {
    bossRoomSealed: (state: any) => boolean;
    bossRoomGatePosition: (level: any) => { x: number; y: number };
  },
) {
  const door = state.level.bossDoor;
  const sealPosition = door && state.bossStage === "antechamber"
    ? door
    : dependencies.bossRoomGatePosition(state.level);
  state.nearbyMalakarSeal = Boolean(
    sealPosition &&
    ((door && state.bossStage === "antechamber") || dependencies.bossRoomSealed(state)) &&
    Math.hypot(
      state.hero.x - (sealPosition.x * tileSize + tileSize / 2),
      state.hero.y - (sealPosition.y * tileSize + tileSize / 2),
    ) <= tileSize * 1.65,
  );
  return state.nearbyMalakarSeal;
}

export function openBossExitPortal(
  state: any,
  bossKind: string,
  dependencies: {
    isPureBossDepth: (depth: number, mapCatalogVersion: number) => boolean;
  },
) {
  if (
    bossKind !== "malakar" &&
    !(dependencies.isPureBossDepth(state.depth, state.mapCatalogVersion) && bossKind)
  ) return false;
  const stairs = state.level.stairs;
  state.level.tiles[stairs.y * state.level.w + stairs.x] = 4;
  return true;
}
