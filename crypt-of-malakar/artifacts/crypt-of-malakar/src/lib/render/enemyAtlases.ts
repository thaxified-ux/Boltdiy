import { ENEMY_HIT_FLASH_MS } from "../hitProtection";
import {
  BOAR_CHARGE_WINDUP_SECONDS,
  BONE_ARCHER_AIM_SECONDS,
  GUARDIAN_SLAM,
  OGRE_SLAM,
  WOLF_SPEED_BURST,
} from "../enemyTelegraphs";
import { BOSS_RIPPLE_WARNING_SECONDS, BOSS_SPIKE_WARNING_SECONDS } from "../bossTelegraphs";
import { KNIGHT_GUARD_DURATION_SECONDS } from "../combat/knightGuard";
import { snapToScenePixel } from "./constants";
import metadata from "./monsterSpritesV2Meta.json";
import type { SpriteDirection, SpriteEnemy } from "./types";

export type AtlasedEnemyKind =
  | "skeleton" | "boneArcher" | "goblin" | "slime" | "bat"
  | "knight" | "advancedGoblin" | "eliteGoblin" | "warlock"
  | "wolf" | "boar" | "ogre" | "wisp";
export type EnemyAtlasAnimation =
  | "idle" | "walk" | "run" | "attack" | "attack2" | "hurt" | "death"
  | "shieldUp" | "deflect" | "magicBullet";

type AtlasRows = {
  down?: number;
  right?: number;
  up?: number;
  idle?: number;
  run?: number;
  jump?: number;
  attack?: number;
  attack2?: number;
  shieldUp?: number;
  deflect?: number;
  hurt: number;
  death: number;
  magicBullet?: number;
};
type AtlasCounts = {
  down?: number;
  right?: number;
  up?: number;
  idle?: number;
  run?: number;
  jump?: number;
  attack?: number;
  attack2?: number;
  shieldUp?: number;
  deflect?: number;
  hurt: number;
  death: number;
  magicBullet?: number;
};
type AtlasDefinition = {
  url: string;
  cellWidth: number;
  cellHeight: number;
  fps: number;
  standingHeight: number;
  rows: AtlasRows;
  counts: AtlasCounts;
  sideView?: boolean;
  scale?: number;
  shadowWidth?: number;
  /** Frames per second for rows that should not play at the default rate. */
  animationFps?: Partial<Record<EnemyAtlasAnimation, number>>;
  /** Frame index on which each attack lands. */
  strike: { attack: number; attack2?: number };
  /** Distance covered by one walking frame, so feet do not slide. */
  strideLength: number;
  /** Distance at which the enemy starts its melee swing; ranged kinds have none. */
  reach?: number;
};

type TinyFantasyAsset = keyof typeof TINY_FANTASY_SIZE_SCALE;
export const TINY_FANTASY_SIZE_SCALE = {
  goblin: 1,
  skeleton: 1,
  boneArcher: 1,
  slime: 1,
  eye: 1,
  knight: 1,
  advancedGoblin: 1,
  eliteGoblin: 1,
  warlock: 1.5,
} as const;

const TINY_FANTASY_FILES: Record<TinyFantasyAsset, string> = {
  goblin: "BasicGoblin",
  skeleton: "Skeleton",
  boneArcher: "BoneArcher",
  slime: "Slime",
  eye: "Eye",
  knight: "Knight",
  advancedGoblin: "AdvancedGoblin",
  eliteGoblin: "EliteGoblin",
  warlock: "Warlock",
};

const TINY_FANTASY_SHADOW_WIDTH: Record<TinyFantasyAsset, number> = {
  goblin: 17,
  skeleton: 16,
  boneArcher: 16,
  slime: 24,
  eye: 15,
  knight: 18,
  advancedGoblin: 19,
  eliteGoblin: 19,
  warlock: 18,
};

const TINY_FANTASY_COUNTS: Record<TinyFantasyAsset, AtlasCounts> = {
  goblin: { idle: 6, run: 8, jump: 3, attack: 6, attack2: 6, hurt: 4, death: 5 },
  skeleton: { idle: 4, run: 8, jump: 3, attack: 5, attack2: 7, hurt: 4, death: 13 },
  // The archer's attack rows draw, hold and loose an arrow.
  boneArcher: { idle: 4, run: 8, jump: 3, attack: 7, attack2: 7, hurt: 4, death: 13 },
  slime: { idle: 4, run: 6, jump: 3, attack: 9, attack2: 7, hurt: 4, death: 8 },
  knight: {
    idle: 4,
    run: 8,
    jump: 3,
    attack: 7,
    attack2: 6,
    shieldUp: 5,
    deflect: 5,
    hurt: 4,
    death: 4,
  },
  advancedGoblin: { idle: 6, run: 8, jump: 3, attack: 5, attack2: 6, hurt: 4, death: 10 },
  eliteGoblin: { idle: 6, run: 8, jump: 3, attack: 11, attack2: 9, hurt: 4, death: 8 },
  warlock: {
    idle: 4,
    run: 4,
    jump: 3,
    attack: 5,
    attack2: 11,
    hurt: 4,
    death: 11,
    magicBullet: 4,
  },
  // The Eye's last row is its four-frame magic-bullet animation.
  eye: { idle: 4, run: 6, attack: 7, attack2: 12, hurt: 4, death: 10, magicBullet: 4 },
};

const TINY_FANTASY_STRIKE: Record<TinyFantasyAsset, { attack: number; attack2: number }> = {
  goblin: { attack: 3, attack2: 3 },
  skeleton: { attack: 2, attack2: 2 },
  boneArcher: { attack: 5, attack2: 5 },
  slime: { attack: 2, attack2: 3 },
  eye: { attack: 4, attack2: 3 },
  knight: { attack: 4, attack2: 3 },
  advancedGoblin: { attack: 2, attack2: 2 },
  eliteGoblin: { attack: 6, attack2: 5 },
  warlock: { attack: 2, attack2: 3 },
};

const MELEE_REACH = 12;

const COMMON_TINY_ROWS: AtlasRows = {
  idle: 0,
  run: 1,
  jump: 2,
  attack: 3,
  attack2: 4,
  hurt: 5,
  death: 6,
};

function tinyFantasyDefinition(asset: TinyFantasyAsset): AtlasDefinition {
  const ranged = asset === "boneArcher" || asset === "warlock";
  return {
    url: `/enemies/tiny-fantasy/${TINY_FANTASY_FILES[asset]}.png`,
    cellWidth: 64,
    cellHeight: 32,
    fps: 8,
    animationFps: { idle: 6, attack: 12, attack2: 12, death: 10, deflect: 10 },
    strike: TINY_FANTASY_STRIKE[asset],
    strideLength: asset === "slime" ? 5 : 3.6,
    reach: ranged ? undefined : MELEE_REACH,
    standingHeight: 20,
    rows: asset === "eye"
      ? { idle: 0, run: 1, attack: 2, attack2: 3, hurt: 4, death: 5, magicBullet: 6 }
      : asset === "knight"
        ? {
            idle: 0,
            run: 1,
            jump: 2,
            attack: 3,
            attack2: 4,
            shieldUp: 5,
            deflect: 6,
            hurt: 7,
            death: 8,
          }
      : COMMON_TINY_ROWS,
    counts: TINY_FANTASY_COUNTS[asset],
    sideView: true,
    scale: TINY_FANTASY_SIZE_SCALE[asset],
    shadowWidth: TINY_FANTASY_SHADOW_WIDTH[asset],
  };
}

const ATLAS: Record<AtlasedEnemyKind, AtlasDefinition> = {
  skeleton: tinyFantasyDefinition("skeleton"),
  boneArcher: tinyFantasyDefinition("boneArcher"),
  goblin: tinyFantasyDefinition("goblin"),
  slime: tinyFantasyDefinition("slime"),
  bat: tinyFantasyDefinition("eye"),
  knight: tinyFantasyDefinition("knight"),
  advancedGoblin: tinyFantasyDefinition("advancedGoblin"),
  eliteGoblin: tinyFantasyDefinition("eliteGoblin"),
  warlock: {
    ...tinyFantasyDefinition("warlock"),
    rows: {
      idle: 0,
      run: 1,
      jump: 2,
      attack: 3,
      attack2: 4,
      hurt: 5,
      death: 6,
      magicBullet: 7,
    },
  },
  wolf: {
    url: "/monster-wolf.png",
    cellWidth: metadata.wolf.cw,
    cellHeight: metadata.wolf.ch,
    fps: metadata.wolf.fps,
    standingHeight: metadata.wolf.standing_height_game_px,
    strike: { attack: 3 },
    strideLength: 5,
    reach: 14,
    rows: { down: 0, right: 1, up: 2, attack: 3, hurt: 4, death: 5 },
    counts: {
      down: metadata.wolf.counts.down,
      right: metadata.wolf.counts.right,
      up: metadata.wolf.counts.up,
      attack: metadata.wolf.counts.atk,
      hurt: metadata.wolf.counts.hurt,
      death: metadata.wolf.counts.death,
    },
  },
  boar: {
    url: "/monster-boar.png",
    cellWidth: metadata.boar.cw,
    cellHeight: metadata.boar.ch,
    fps: metadata.boar.fps,
    standingHeight: metadata.boar.standing_height_game_px,
    strike: { attack: 2 },
    strideLength: 4,
    reach: 22,
    rows: { down: 0, right: 1, up: 2, attack: 3, hurt: 4, death: 5 },
    counts: {
      down: metadata.boar.counts.down,
      right: metadata.boar.counts.right,
      up: metadata.boar.counts.up,
      attack: metadata.boar.counts.atk,
      hurt: metadata.boar.counts.hurt,
      death: metadata.boar.counts.death,
    },
  },
  ogre: {
    url: "/monster-ogre.png",
    cellWidth: metadata.ogre.cw,
    cellHeight: metadata.ogre.ch,
    fps: metadata.ogre.fps,
    standingHeight: metadata.ogre.standing_height_game_px,
    strike: { attack: 2 },
    strideLength: 3.2,
    reach: 20,
    rows: { down: 0, right: 1, up: 2, attack: 3, hurt: 4, death: 5 },
    counts: {
      down: metadata.ogre.counts.down,
      right: metadata.ogre.counts.right,
      up: metadata.ogre.counts.up,
      attack: metadata.ogre.counts.atk,
      hurt: metadata.ogre.counts.hurt,
      death: metadata.ogre.counts.death,
    },
  },
  wisp: {
    url: "/monster-wisp.png",
    cellWidth: metadata.wisp.cw,
    cellHeight: metadata.wisp.ch,
    fps: metadata.wisp.fps,
    standingHeight: metadata.wisp.standing_height_game_px,
    strike: { attack: 3 },
    strideLength: 4,
    reach: 12,
    rows: { down: 0, right: 1, up: 2, attack: 3, hurt: 4, death: 5 },
    counts: {
      down: metadata.wisp.counts.down,
      right: metadata.wisp.counts.right,
      up: metadata.wisp.counts.up,
      attack: metadata.wisp.counts.atk,
      hurt: metadata.wisp.counts.hurt,
      death: metadata.wisp.counts.death,
    },
  },
};

type AtlasFrame = { row: number; column: number; flipX: boolean };
export type EnemyFacing = "left" | "right";
type AnimationState = {
  animation: EnemyAtlasAnimation;
  elapsed: number;
  opacity: number;
  /** Which way side-view art should look. */
  facing: EnemyFacing;
  /** Height above the ground for floating enemies; the shadow stays put. */
  lift: number;
  /** Step towards (positive) or away from the target during a melee blow. */
  lunge: number;
};
type AttackVariant = "attack" | "attack2";
type AttackTrack = {
  lastCooldown: number;
  lastTime: number;
  hitAt: number | null;
  attackCount: number;
  variant: AttackVariant;
  /** Variant of a telegraphed attack that is still winding up. */
  telegraph: AttackVariant | null;
};
type MotionTrack = {
  lastTime: number;
  x: number;
  y: number;
  /** Walk-cycle time, advanced by distance rather than by the clock. */
  elapsed: number;
  moving: boolean;
  lastMovedAt: number;
  facing: EnemyFacing;
  vanished: boolean;
  appearedAt: number;
};
export type EnemyDeathProgress = { elapsed: number; opacity: number; active: boolean };

const images = new Map<string, HTMLImageElement>();
const attackTracks = new WeakMap<SpriteEnemy, AttackTrack>();
const motionTracks = new WeakMap<SpriteEnemy, MotionTrack>();
const deathStartedAt = new WeakMap<SpriteEnemy, number>();
const DEATH_HOLD_SECONDS = 0.18;
const DEATH_FADE_SECONDS = 0.5;
const HURT_SECONDS = 0.2;
const REAPPEAR_SECONDS = 0.25;

export function isAtlasedEnemyKind(kind: string): kind is AtlasedEnemyKind {
  return kind === "skeleton" || kind === "boneArcher" || kind === "goblin" ||
    kind === "slime" || kind === "bat" || kind === "knight" ||
    kind === "advancedGoblin" || kind === "eliteGoblin" || kind === "warlock" || kind === "wolf" ||
    kind === "boar" || kind === "ogre" || kind === "wisp";
}

function getAtlasImage(kind: AtlasedEnemyKind): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const url = ATLAS[kind].url;
  let image = images.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    images.set(url, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

export function preloadTinyFantasyEnemyAtlases() {
  for (const kind of [
    "skeleton",
    "boneArcher",
    "goblin",
    "slime",
    "bat",
    "knight",
    "advancedGoblin",
    "eliteGoblin",
    "warlock",
  ] as const) {
    getAtlasImage(kind);
  }
}

export function getEnemyAtlasDefinition(kind: AtlasedEnemyKind): Readonly<AtlasDefinition> {
  return ATLAS[kind];
}

function animationFps(definition: AtlasDefinition, animation: EnemyAtlasAnimation) {
  return definition.animationFps?.[animation] ?? definition.fps;
}

export function getMonsterAtlasFrame(
  kind: AtlasedEnemyKind,
  animation: EnemyAtlasAnimation,
  direction: SpriteDirection,
  elapsed: number,
  facing: EnemyFacing = direction === "left" ? "left" : "right",
): AtlasFrame {
  const definition = ATLAS[kind];
  const fps = animationFps(definition, animation);
  const rawColumn = Math.floor(Math.max(0, elapsed) * fps + 1e-6);
  if (definition.sideView) {
    const sideAnimation = animation === "walk" ? "run" : animation;
    const count = definition.counts[sideAnimation] ?? 1;
    return {
      row: definition.rows[sideAnimation] ?? 0,
      column: sideAnimation === "idle" || sideAnimation === "run"
        ? rawColumn % count
        : Math.min(count - 1, rawColumn),
      flipX: facing === "left",
    };
  }
  if (animation === "walk") {
    const row = direction === "left" ? "right" : direction;
    return {
      row: definition.rows[row] ?? 0,
      column: rawColumn % (definition.counts[row] ?? 1),
      flipX: direction === "left",
    };
  }
  return {
    row: definition.rows[animation] ?? 0,
    column: Math.min((definition.counts[animation] ?? 1) - 1, rawColumn),
    flipX: facing === "left",
  };
}

export function getEnemyAtlasDeathProgress(
  enemy: SpriteEnemy,
  time: number,
): EnemyDeathProgress | null {
  if (!isAtlasedEnemyKind(enemy.kind)) return null;
  const startedAt = deathStartedAt.get(enemy);
  if (startedAt === undefined) return null;
  const elapsed = Math.max(0, time - startedAt);
  const rowDuration = (ATLAS[enemy.kind].counts.death ?? 1) /
    animationFps(ATLAS[enemy.kind], "death");
  const fadeStart = rowDuration + DEATH_HOLD_SECONDS;
  const totalDuration = fadeStart + DEATH_FADE_SECONDS;
  if (elapsed >= totalDuration) return { elapsed, opacity: 0, active: false };
  const opacity = elapsed <= fadeStart ? 1 : 1 - (elapsed - fadeStart) / DEATH_FADE_SECONDS;
  return { elapsed, opacity: Math.max(0, Math.min(1, opacity)), active: true };
}

export function beginEnemyAtlasDeath(enemy: SpriteEnemy, time: number): boolean {
  if (!isAtlasedEnemyKind(enemy.kind) || deathStartedAt.has(enemy)) return false;
  deathStartedAt.set(enemy, time);
  return true;
}

export function shouldRetainEnemyAtlasCorpse(enemy: SpriteEnemy, time: number): boolean {
  return getEnemyAtlasDeathProgress(enemy, time)?.active ?? false;
}

/**
 * Follows where the enemy really goes. Most enemy kinds never report that they
 * are moving, so walking is recognised from the ground they cover.
 */
function trackMotion(enemy: SpriteEnemy, time: number, moving: boolean, heroOffsetX: number) {
  const definition = ATLAS[enemy.kind as AtlasedEnemyKind];
  let track = motionTracks.get(enemy);
  if (!track) {
    track = {
      lastTime: time,
      x: enemy.x,
      y: enemy.y,
      elapsed: 0,
      moving,
      lastMovedAt: moving ? time : -Infinity,
      facing: enemy.dir === "left" || heroOffsetX < 0 ? "left" : "right",
      vanished: false,
      appearedAt: -Infinity,
    };
    motionTracks.set(enemy, track);
    return track;
  }
  // The sprite can be drawn twice in one frame; only the first draw counts.
  if (time === track.lastTime) return track;
  const dt = Math.max(0, Math.min(0.1, time - track.lastTime));
  const dx = enemy.x - track.x;
  const distance = Math.hypot(dx, enemy.y - track.y);
  const teleported = distance > 24;
  if (time < track.lastTime) {
    track.lastMovedAt = -Infinity;
    track.appearedAt = -Infinity;
  }
  if (distance > 0.02 && !teleported) track.lastMovedAt = time;
  else if (moving && track.moving) track.lastMovedAt = time;
  const wasMoving = track.moving;
  // A short grace period hides single frames without movement.
  track.moving = moving || time - track.lastMovedAt < 0.12;
  if (!track.moving) {
    track.elapsed = 0;
  } else if (wasMoving && dt > 0) {
    const speed = teleported ? 0 : distance / dt;
    const fps = animationFps(definition, definition.sideView ? "run" : "walk");
    const pace = speed > 0
      ? Math.max(0.55, Math.min(2.6, speed / definition.strideLength / fps))
      : 1;
    track.elapsed += dt * pace;
  }
  // Up and down movement keeps the last side, so sprites do not flicker.
  const lungeX = enemy.wolfLungeT !== undefined || enemy.wolfLungeWindup !== undefined
    ? enemy.wolfLungeX
    : enemy.chargeT !== undefined || enemy.chargeWindup !== undefined
      ? enemy.chargeX
      : undefined;
  const aimOffset = enemy.aimT !== undefined && enemy.aimX !== undefined
    ? enemy.aimX - enemy.x
    : heroOffsetX;
  if (lungeX !== undefined && Math.abs(lungeX) > 0.1) {
    track.facing = lungeX < 0 ? "left" : "right";
  } else if (Math.abs(aimOffset) > 3) {
    track.facing = aimOffset < 0 ? "left" : "right";
  } else if (heroOffsetX === 0) {
    if (enemy.dir === "left" || enemy.dir === "right") track.facing = enemy.dir;
    else if (Math.abs(dx) > 0.2 && !teleported) track.facing = dx < 0 ? "left" : "right";
  }
  track.x = enemy.x;
  track.y = enemy.y;
  track.lastTime = time;
  return track;
}

/** The telegraphed attack in progress and how far through its wind-up it is. */
function getTelegraph(enemy: SpriteEnemy): { variant: AttackVariant; progress: number } | null {
  const progress = (remaining: number, total: number) =>
    Math.max(0, Math.min(1, 1 - remaining / total));
  if (enemy.guardian && enemy.guardianWindup !== undefined) {
    return { variant: "attack", progress: progress(enemy.guardianWindup, GUARDIAN_SLAM.windupSeconds) };
  }
  if (enemy.kind === "warlock" && enemy.bossTelegraphKind === "spikes") {
    return {
      variant: "attack2",
      progress: progress(enemy.bossTelegraphT ?? 0, BOSS_SPIKE_WARNING_SECONDS),
    };
  }
  if (
    enemy.aimT !== undefined &&
    (enemy.kind === "warlock" || enemy.kind === "boneArcher" ||
      (enemy.kind === "bat" && enemy.cathedralEye))
  ) {
    const total = enemy.kind === "boneArcher" ? BONE_ARCHER_AIM_SECONDS : 0.55;
    return { variant: "attack", progress: progress(enemy.aimT, total) };
  }
  if (enemy.kind === "ogre" && enemy.ogreSlamT !== undefined) {
    return { variant: "attack", progress: progress(enemy.ogreSlamT, OGRE_SLAM.windupSeconds) };
  }
  return null;
}

export function getEnemyAtlasAnimation(
  enemy: SpriteEnemy,
  time: number,
  moving = false,
  distanceToHero = Infinity,
  heroOffsetX = 0,
): AnimationState | null {
  if (!isAtlasedEnemyKind(enemy.kind)) return null;
  const definition = ATLAS[enemy.kind];

  if (enemy.hp <= 0) {
    const death = getEnemyAtlasDeathProgress(enemy, time);
    return death?.active
      ? {
          animation: "death",
          elapsed: death.elapsed,
          opacity: death.opacity,
          facing: motionTracks.get(enemy)?.facing ?? (enemy.dir === "left" ? "left" : "right"),
          lift: 0,
          lunge: 0,
        }
      : null;
  }

  const motion = trackMotion(enemy, time, moving, heroOffsetX);
  const floating = enemy.kind === "bat" || enemy.kind === "wisp";
  // Warlocks dissolve before they blink and fade back in where they land.
  const vanishing = enemy.kind === "warlock" && enemy.bossTelegraphKind === "ripple";
  if (motion.vanished && !vanishing) motion.appearedAt = time;
  motion.vanished = vanishing;
  const state = (
    animation: EnemyAtlasAnimation,
    elapsed: number,
    lunge = 0,
  ): AnimationState => ({
    animation,
    elapsed,
    opacity: vanishing
      ? Math.max(0, Math.min(1, (enemy.bossTelegraphT ?? 0) / BOSS_RIPPLE_WARNING_SECONDS))
      : Math.max(0, Math.min(1, (time - motion.appearedAt) / REAPPEAR_SECONDS)),
    facing: motion.facing,
    lift: floating ? 2 + Math.sin(time * 3.2 + enemy.id) * 1.4 : 0,
    lunge,
  });

  const strikeTime = (variant: AttackVariant) =>
    (definition.strike[variant] ?? definition.strike.attack) / animationFps(definition, variant);
  const attackDuration = (variant: AttackVariant) =>
    (definition.counts[variant] ?? definition.counts.attack ?? 1) /
      animationFps(definition, variant);
  const windup = (variant: AttackVariant, progress: number) =>
    // Stop just short of the impact frame until the hit really lands.
    state(variant, Math.min(strikeTime(variant) - 0.001, strikeTime(variant) * progress));

  const cooldown = enemy.atkCd ?? 0;
  const inReach = definition.reach !== undefined && !enemy.guardian &&
    distanceToHero <= definition.reach;
  let track = attackTracks.get(enemy);
  if (!track) {
    track = {
      lastCooldown: cooldown,
      lastTime: time,
      hitAt: null,
      attackCount: 0,
      variant: "attack",
      telegraph: null,
    };
    attackTracks.set(enemy, track);
  } else if (time < track.lastTime) {
    track.hitAt = null;
    track.telegraph = null;
  }
  const telegraph = getTelegraph(enemy);
  if (telegraph) {
    track.telegraph = telegraph.variant;
    track.hitAt = null;
  } else if (track.telegraph) {
    // The warning ended, so the blow lands now.
    track.hitAt = time;
    track.variant = track.telegraph;
    track.telegraph = null;
  } else if (inReach && time > track.lastTime && cooldown > track.lastCooldown + 0.12) {
    track.hitAt = time;
    track.attackCount += 1;
  }
  track.lastCooldown = cooldown;
  track.lastTime = time;

  if (enemy.kind === "knight" && (enemy.knightDeflectT ?? 0) > 0) {
    return state("deflect", 0.5 - (enemy.knightDeflectT ?? 0));
  }
  if (enemy.kind === "knight" && (enemy.knightGuardT ?? 0) > 0) {
    // Raise the shield, hold it, and lower it as the guard runs out.
    const remaining = enemy.knightGuardT ?? 0;
    const raised = Math.min(0.3, Math.max(0, KNIGHT_GUARD_DURATION_SECONDS - remaining));
    return state("shieldUp", remaining < 0.2 ? 0.3 + (0.2 - remaining) : raised);
  }

  const hurtDuration = definition.counts.hurt / animationFps(definition, "hurt");
  if ((enemy.hitFlashT ?? 0) > 0) {
    const progress = 1 - Math.min(1, (enemy.hitFlashT ?? 0) / (ENEMY_HIT_FLASH_MS / 1000));
    return state("hurt", progress * 0.4 * hurtDuration);
  }

  if (telegraph) return windup(telegraph.variant, telegraph.progress);

  if (enemy.kind === "wolf" && enemy.wolfLungeWindup !== undefined) {
    // Sink into a crouch, then spring.
    const progress = 1 - enemy.wolfLungeWindup / WOLF_SPEED_BURST.windupSeconds;
    return state("attack", (progress < 0.45 ? 0 : 1) / definition.fps);
  }
  if (enemy.kind === "wolf" && enemy.wolfLungeT !== undefined) {
    const progress = 1 - enemy.wolfLungeT / WOLF_SPEED_BURST.durationSeconds;
    return state("attack", (progress < 0.7 ? 2 : 3) / definition.fps);
  }
  if (enemy.kind === "wolf" && (enemy.wolfRecoverT ?? 0) > 0) {
    return state("attack", 4 / definition.fps);
  }
  if (enemy.kind === "boar" && enemy.chargeWindup !== undefined) {
    // Paw the ground faster and faster before charging.
    const progress = Math.max(0, 1 - enemy.chargeWindup / BOAR_CHARGE_WINDUP_SECONDS);
    const pawing = Math.floor(progress * progress * 12) % 2;
    return state("attack", (pawing ? 4 : 0) / definition.fps);
  }

  if (track.hitAt !== null) {
    const elapsed = strikeTime(track.variant) + time - track.hitAt;
    if (elapsed < attackDuration(track.variant)) {
      const recovery = (time - track.hitAt) /
        (attackDuration(track.variant) - strikeTime(track.variant));
      const lunge = definition.reach === undefined ? 0 : 4 * (1 - recovery) ** 2;
      return state(track.variant, elapsed, lunge);
    }
    track.hitAt = null;
    track.variant = definition.counts.attack2 && (track.attackCount + 1) % 3 === 0
      ? "attack2"
      : "attack";
  }
  if (inReach && cooldown <= strikeTime(track.variant)) {
    const progress = 1 - cooldown / strikeTime(track.variant);
    return { ...windup(track.variant, progress), lunge: -2.5 * progress };
  }

  if (enemy.hurtT > 0) {
    const progress = 1 - Math.min(1, enemy.hurtT / HURT_SECONDS);
    return state("hurt", Math.min(0.999, progress) * hurtDuration);
  }

  if (definition.sideView) {
    return motion.moving
      ? state("run", motion.elapsed)
      : state("idle", time + (enemy.id % 7) * 0.21);
  }
  // Beasts have no idle row: rest on the first stride, but keep wisps flickering.
  return state(
    "walk",
    motion.moving ? motion.elapsed : enemy.kind === "wisp" ? time * 0.8 : 0,
  );
}

export function drawEnemyAtlasAnimation(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  animation: EnemyAtlasAnimation,
  elapsed: number,
  facing?: EnemyFacing,
  lift = 0,
  lunge = 0,
): boolean {
  if (!isAtlasedEnemyKind(enemy.kind)) return false;
  const definition = ATLAS[enemy.kind];
  const image = getAtlasImage(enemy.kind);
  if (!image) return false;

  const direction = enemy.dir ?? "down";
  const frame = getMonsterAtlasFrame(enemy.kind, animation, direction, elapsed, facing);
  const anchorX = snapToScenePixel(enemy.x + (facing === "left" ? -lunge : lunge));
  const anchorY = snapToScenePixel(enemy.y);
  const scale = (definition.scale ?? 1) *
    (enemy.kind === "slime" && enemy.smallSlime ? 0.65 : 1) *
    (enemy.kind === "eliteGoblin" && enemy.stairsElite ? 1.15 : 1);
  const width = Math.round(definition.cellWidth * scale);
  const height = Math.round(definition.cellHeight * scale);
  const sourceX = frame.column * definition.cellWidth;
  const sourceY = frame.row * definition.cellHeight;
  const sourceWidth = Math.min(definition.cellWidth, image.naturalWidth - sourceX);
  const sourceHeight = Math.min(definition.cellHeight, image.naturalHeight - sourceY);
  const drawWidth = Math.round(sourceWidth * scale);
  const drawHeight = Math.round(sourceHeight * scale);
  const destX = snapToScenePixel(anchorX - width / 2);
  const destY = snapToScenePixel(anchorY - drawHeight - lift);
  const shadowWidth = (definition.shadowWidth ??
    width * (definition.standingHeight / definition.cellHeight)) * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(anchorX, anchorY, Math.max(3, Math.round(shadowWidth * 0.4)), 2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (frame.flipX) {
    ctx.translate(anchorX, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      destX - anchorX,
      destY,
      drawWidth,
      drawHeight,
    );
  } else {
    ctx.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      destX,
      destY,
      drawWidth,
      drawHeight,
    );
  }
  ctx.restore();
  return true;
}

export function drawEyeMagicBullet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): boolean {
  const definition = ATLAS.bat;
  const image = getAtlasImage("bat");
  if (!image) return false;
  const count = definition.counts.magicBullet ?? 1;
  const frame = Math.floor(Math.max(0, time) * definition.fps) % count;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame * definition.cellWidth,
    (definition.rows.magicBullet ?? 0) * definition.cellHeight,
    definition.cellWidth,
    definition.cellHeight,
    snapToScenePixel(x - definition.cellWidth / 2),
    snapToScenePixel(y - definition.cellHeight / 2),
    definition.cellWidth,
    definition.cellHeight,
  );
  ctx.restore();
  return true;
}

export function drawWarlockMagicBullet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): boolean {
  const definition = ATLAS.warlock;
  const image = getAtlasImage("warlock");
  if (!image) return false;
  const count = definition.counts.magicBullet ?? 1;
  const frame = Math.floor(Math.max(0, time) * definition.fps) % count;
  const scale = 0.5;
  const width = definition.cellWidth * scale;
  const height = definition.cellHeight * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame * definition.cellWidth,
    (definition.rows.magicBullet ?? 7) * definition.cellHeight,
    definition.cellWidth,
    definition.cellHeight,
    snapToScenePixel(x - width / 2),
    snapToScenePixel(y - height / 2),
    width,
    height,
  );
  ctx.restore();
  return true;
}

preloadTinyFantasyEnemyAtlases();
