export type StairKillProgress = {
  stairsKillGoal: number;
  stairsKillCount: number;
  stairsUnlocked: boolean;
  stairsTargetKilled?: boolean;
  stairsEliteRequired?: boolean;
};

/** Require a few more defeats as the player reaches deeper floors. */
export function stairKillGoalForDepth(depth: number) {
  if (!Number.isFinite(depth) || depth < 1) return 0;
  return Math.min(7, 3 + Math.floor((Math.floor(depth) - 1) / 2));
}

export function stairEliteHitPoints(normalHp: number) {
  return Math.max(1, Math.ceil(normalHp * 1.25));
}

export function recordStairKill(progress: StairKillProgress, isTarget = false) {
  if (progress.stairsUnlocked) {
    return {
      ...progress,
      stairsKillCount: Math.max(0, progress.stairsKillCount),
      unlockedNow: false,
      remaining: 0,
    };
  }

  const currentCount = Math.max(0, progress.stairsKillCount);
  const requiresFinalElite =
    progress.stairsEliteRequired === true &&
    progress.stairsTargetKilled === false;
  const targetMayCount = !requiresFinalElite ||
    !isTarget ||
    currentCount >= Math.max(0, progress.stairsKillGoal - 1);
  const countLimit = requiresFinalElite && !isTarget
    ? Math.max(0, progress.stairsKillGoal - 1)
    : progress.stairsKillGoal;
  const stairsKillCount = Math.min(
    countLimit,
    currentCount + (targetMayCount ? 1 : 0),
  );
  const stairsTargetKilled = progress.stairsTargetKilled !== false ||
    (isTarget && targetMayCount);
  const quotaComplete =
    progress.stairsKillGoal <= 0 || stairsKillCount >= progress.stairsKillGoal;
  const stairsUnlocked = quotaComplete && stairsTargetKilled;
  return {
    stairsKillGoal: progress.stairsKillGoal,
    stairsKillCount,
    stairsUnlocked,
    stairsTargetKilled,
    ...(progress.stairsEliteRequired === undefined
      ? {}
      : { stairsEliteRequired: progress.stairsEliteRequired }),
    unlockedNow: stairsUnlocked && !progress.stairsUnlocked,
    remaining: Math.max(0, progress.stairsKillGoal - stairsKillCount),
  };
}
