export const BOSS_PROJECTILE_WARNING_SECONDS = 0.6;
export const BOSS_MELEE_WARNING_SECONDS = 0.55;
export const BOSS_TELEGRAPH_COLOR = "#f05848";
export const BOSS_MELEE_WARNING_RADIUS = 24;
export const BOSS_SPIKE_WARNING_SECONDS = 0.62;
export const BOSS_SWEEP_WARNING_SECONDS = 0.58;
export const BOSS_RIPPLE_WARNING_SECONDS = 0.48;

export type BossTelegraphKind = "volley" | "melee" | "spikes" | "sweep" | "ripple";

export type BossTelegraphState = {
  bossTelegraphKind?: BossTelegraphKind;
  bossTelegraphT?: number;
  bossAimX?: number;
  bossAimY?: number;
};

export function startBossTelegraph(
  state: BossTelegraphState,
  kind: BossTelegraphKind,
  target: { x: number; y: number },
) {
  state.bossTelegraphKind = kind;
  const duration = kind === "volley"
    ? BOSS_PROJECTILE_WARNING_SECONDS
    : kind === "spikes"
      ? BOSS_SPIKE_WARNING_SECONDS
      : kind === "sweep"
        ? BOSS_SWEEP_WARNING_SECONDS
        : kind === "ripple"
          ? BOSS_RIPPLE_WARNING_SECONDS
          : BOSS_MELEE_WARNING_SECONDS;
  state.bossTelegraphT = duration;
  state.bossAimX = target.x;
  state.bossAimY = target.y;
}

export function advanceBossTelegraph(
  state: BossTelegraphState,
  dt: number,
): { kind: BossTelegraphKind; target: { x: number; y: number } } | null {
  const kind = state.bossTelegraphKind;
  if (!kind || state.bossTelegraphT === undefined) return null;
  state.bossTelegraphT = Math.max(0, state.bossTelegraphT - dt);
  if (state.bossTelegraphT > 0) return null;
  const target = {
    x: state.bossAimX ?? 0,
    y: state.bossAimY ?? 0,
  };
  state.bossTelegraphKind = undefined;
  state.bossTelegraphT = undefined;
  return { kind, target };
}

