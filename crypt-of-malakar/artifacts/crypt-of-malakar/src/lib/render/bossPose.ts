import {
  BOSS_MELEE_WARNING_SECONDS,
  BOSS_PROJECTILE_WARNING_SECONDS,
  BOSS_RIPPLE_WARNING_SECONDS,
  BOSS_SPIKE_WARNING_SECONDS,
  BOSS_SWEEP_WARNING_SECONDS,
  type BossTelegraphKind,
} from "../bossTelegraphs";
import type { SpriteEnemy } from "./types";

/** How a boss sprite is moved, stretched and turned around its feet. */
export type BossPose = {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  opacity: number;
  /** 0 to 1: strength of the energy gathered for a spell. */
  charge: number;
  /** 0 to 1 while a sweep's slash is visible, otherwise null. */
  slash: number | null;
  slashAngle: number;
  flipX: boolean;
};

type BossTrack = {
  lastTime: number;
  x: number;
  y: number;
  walked: number;
  lean: number;
  moving: number;
  telegraph: BossTelegraphKind | null;
  aimX: number;
  aimY: number;
  released: BossTelegraphKind | null;
  releasedAt: number;
  flipX: boolean;
};

export const NEUTRAL_BOSS_POSE: BossPose = {
  offsetX: 0,
  offsetY: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  opacity: 1,
  charge: 0,
  slash: null,
  slashAngle: 0,
  flipX: false,
};

const WARNING_SECONDS: Record<BossTelegraphKind, number> = {
  volley: BOSS_PROJECTILE_WARNING_SECONDS,
  melee: BOSS_MELEE_WARNING_SECONDS,
  spikes: BOSS_SPIKE_WARNING_SECONDS,
  sweep: BOSS_SWEEP_WARNING_SECONDS,
  ripple: BOSS_RIPPLE_WARNING_SECONDS,
};
const RECOVERY_SECONDS = 0.42;
const tracks = new WeakMap<SpriteEnemy, BossTrack>();

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const easeOut = (value: number) => 1 - (1 - clamp01(value)) ** 3;
const easeIn = (value: number) => clamp01(value) ** 2;
/** Peaks early and settles, like a blow followed by a recovery. */
const impulse = (value: number) =>
  value < 0.22 ? easeOut(value / 0.22) : 1 - easeIn((value - 0.22) / 0.78);

function updateTrack(enemy: SpriteEnemy, time: number, heroOffsetX: number): BossTrack {
  let track = tracks.get(enemy);
  if (!track || time < track.lastTime) {
    track = {
      lastTime: time,
      x: enemy.x,
      y: enemy.y,
      walked: 0,
      lean: 0,
      moving: 0,
      telegraph: null,
      aimX: enemy.x,
      aimY: enemy.y,
      released: null,
      releasedAt: -Infinity,
      flipX: heroOffsetX < 0,
    };
    tracks.set(enemy, track);
  }
  if (time > track.lastTime) {
    const dt = Math.min(0.1, time - track.lastTime);
    const dx = enemy.x - track.x;
    const distance = Math.hypot(dx, enemy.y - track.y);
    const walking = distance > 0.02 && distance < 24;
    const blend = Math.min(1, dt * 8);
    if (walking) track.walked += distance;
    track.moving += ((walking ? 1 : 0) - track.moving) * blend;
    track.lean += ((walking ? Math.sign(dx) * Math.min(1, Math.abs(dx) / distance) : 0) - track.lean) * blend;
    track.x = enemy.x;
    track.y = enemy.y;
    track.lastTime = time;
  }
  const telegraph = (enemy.bossTelegraphT ?? 0) > 0 ? enemy.bossTelegraphKind ?? null : null;
  if (telegraph) {
    track.telegraph = telegraph;
    track.aimX = enemy.bossAimX ?? enemy.x;
    track.aimY = enemy.bossAimY ?? enemy.y;
    track.released = null;
  } else if (track.telegraph) {
    track.released = track.telegraph;
    track.releasedAt = time;
    track.telegraph = null;
  }
  // Commit to a side for the length of an attack.
  if (!telegraph && Math.abs(heroOffsetX) > 6) track.flipX = heroOffsetX < 0;
  return track;
}

/**
 * Turns the boss's combat state into motion. The boss sheets only hold a
 * breathing loop, so steps, wind-ups, blows and recoil are posed here.
 */
export function getBossPose(enemy: SpriteEnemy, time: number, heroOffsetX = 0): BossPose {
  const track = updateTrack(enemy, time, heroOffsetX);
  const pose: BossPose = { ...NEUTRAL_BOSS_POSE, flipX: track.flipX };
  const heavy = enemy.kind === "thornlord" || Boolean(enemy.bellwaterShrineBoss);
  const breath = Math.sin(time * (heavy ? 1.9 : 2.4));

  if (heavy) {
    // Thornlord stamps from foot to foot.
    const stride = track.walked / 9;
    pose.scaleY = 1 + breath * 0.012;
    pose.scaleX = 1 - breath * 0.008;
    pose.rotation = Math.sin(stride * Math.PI) * 0.05 * track.moving;
    pose.offsetY = -Math.abs(Math.sin(stride * Math.PI)) * 2.4 * track.moving;
  } else {
    // Malakar and the Reaper hover, trailing behind their own movement.
    pose.offsetY = -2.5 - breath * 1.8;
    pose.rotation = track.lean * 0.09 + Math.sin(time * 1.3) * 0.012;
  }

  const towardX = Math.sign(track.aimX - enemy.x) || (track.flipX ? -1 : 1);
  const aimAngle = Math.atan2(track.aimY - enemy.y, track.aimX - enemy.x);
  if (track.telegraph) {
    const kind = track.telegraph;
    const progress = clamp01(1 - (enemy.bossTelegraphT ?? 0) / WARNING_SECONDS[kind]);
    const gather = easeOut(progress * 1.4);
    if (kind === "melee") {
      pose.offsetX -= towardX * 5 * gather;
      pose.offsetY -= 4 * gather;
      pose.rotation -= towardX * 0.16 * gather;
      pose.scaleY *= 1 + 0.06 * gather;
    } else if (kind === "sweep") {
      pose.offsetX -= towardX * 4 * gather;
      pose.rotation -= towardX * 0.3 * gather;
    } else if (kind === "ripple") {
      pose.opacity = 1 - easeIn(progress);
      pose.scaleX *= 1 - 0.45 * easeIn(progress);
      pose.scaleY *= 1 + 0.18 * easeIn(progress);
    } else {
      pose.charge = progress;
      pose.offsetY -= 5 * gather;
      pose.scaleY *= 1 + 0.05 * gather;
      pose.scaleX *= 1 - 0.03 * gather;
      pose.offsetX += Math.sin(time * 70) * 0.6 * progress;
    }
  } else if (track.released) {
    const age = time - track.releasedAt;
    const progress = age / RECOVERY_SECONDS;
    if (progress >= 1) {
      track.released = null;
    } else {
      const blow = impulse(progress);
      if (track.released === "melee") {
        pose.offsetX += Math.cos(aimAngle) * 11 * blow;
        pose.offsetY += Math.sin(aimAngle) * 6 * blow + 2 * blow;
        pose.rotation += towardX * 0.2 * blow;
        pose.scaleY *= 1 - 0.1 * blow;
        pose.scaleX *= 1 + 0.08 * blow;
      } else if (track.released === "sweep") {
        pose.offsetX += Math.cos(aimAngle) * 8 * blow;
        pose.offsetY += Math.sin(aimAngle) * 5 * blow;
        pose.rotation += towardX * 0.42 * blow;
        pose.slash = progress;
        pose.slashAngle = aimAngle;
      } else if (track.released === "ripple") {
        pose.opacity = clamp01(progress * 1.6);
        pose.scaleX *= 1 - 0.45 * (1 - easeOut(progress));
        pose.scaleY *= 1 + 0.18 * (1 - easeOut(progress));
      } else {
        pose.offsetX -= Math.cos(aimAngle) * 5 * blow;
        pose.offsetY += 3 * blow;
        pose.scaleY *= 1 - 0.07 * blow;
        pose.scaleX *= 1 + 0.05 * blow;
        pose.charge = 1 - clamp01(progress * 3);
      }
    }
  }
  if (enemy.hurtT > 0) pose.offsetX += Math.sin(time * 90) * 1.6 * clamp01(enemy.hurtT / 0.2);
  return pose;
}

export type FallenBoss = {
  kind: "malakar" | "thornlord" | "reaper";
  x: number;
  y: number;
  startedAt: number;
  flipX: boolean;
  level: unknown;
};

export const BOSS_DEATH_SECONDS = 1.9;
let fallenBosses: FallenBoss[] = [];

/** Bosses leave the enemy list at once, so their collapse is kept separately. */
export function beginBossDeath(enemy: SpriteEnemy, time: number, level: unknown): boolean {
  if (enemy.kind !== "malakar" && enemy.kind !== "thornlord" && enemy.kind !== "reaper") return false;
  fallenBosses.push({
    kind: enemy.kind,
    x: enemy.x,
    y: enemy.y,
    startedAt: time,
    flipX: tracks.get(enemy)?.flipX ?? false,
    level,
  });
  return true;
}

export function getFallenBosses(time: number, level: unknown): readonly FallenBoss[] {
  if (fallenBosses.length === 0) return fallenBosses;
  fallenBosses = fallenBosses.filter((boss) =>
    boss.level === level && time >= boss.startedAt &&
    time - boss.startedAt < BOSS_DEATH_SECONDS
  );
  return fallenBosses;
}
