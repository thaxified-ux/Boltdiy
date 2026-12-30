export function wasFloorPreviouslyCleared(
  state: any,
  depth: number,
  bossKind: string | null,
): boolean {
  if (Number.isFinite(state?.deepestDepth) && state.deepestDepth > depth) return true;
  const quests = state?.ashfenQuests;
  return bossKind === "malakar" && quests?.malakarDefeated === true ||
    bossKind === "thornlord" && quests?.thornlordDefeated === true;
}

/** Recovered geometry for a known-cleared floor must not repopulate encounters. */
export function markRegeneratedFloorCleared(state: any, bossKind: string | null): void {
  const level = state?.level;
  if (!level || (!Array.isArray(level.tiles) && !(level.tiles instanceof Uint8Array))) return;
  state.enemies = [];
  state.bossAlive = false;

  const goal = Number.isInteger(level.stairsKillGoal)
    ? Math.max(0, level.stairsKillGoal)
    : 0;
  level.stairsKillCount = goal;
  level.stairsUnlocked = true;
  level.stairsTargetKilled = true;
  delete level.stairsTargetEnemyId;
  delete level.stairsTargetKind;
  delete level.stairTargetSpawn;

  const stairs = level.stairs;
  if (!stairs || !Number.isInteger(stairs.x) || !Number.isInteger(stairs.y)) return;
  const index = stairs.y * level.w + stairs.x;
  if (index < 0 || index >= level.tiles.length || level.teleportPit) return;
  // A defeated boss has an exit portal (tile 4); ordinary recovered floors
  // retain their stairs. Do not overwrite a sealed gate or wall.
  const tile = level.tiles[index];
  if (bossKind) {
    if (tile !== 1 && tile !== 13) level.tiles[index] = 4;
  } else if (tile === 0 || tile === 2 || tile === 3) {
    level.tiles[index] = 2;
  }
}
