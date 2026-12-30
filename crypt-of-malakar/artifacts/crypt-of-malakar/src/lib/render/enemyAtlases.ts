import { ENEMY_HIT_FLASH_MS } from "../hitProtection";
import { BONE_ARCHER_AIM_SECONDS, OGRE_SLAM } from "../enemyTelegraphs";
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
};

type TinyFantasyAsset = keyof typeof TINY_FANTASY_SIZE_SCALE;
export const TINY_FANTASY_SIZE_SCALE = {
  goblin: 1,
  skeleton: 1,
  slime: 1,
  eye: 1,
  knight: 1,
  advancedGoblin: 1,
  eliteGoblin: 1,
  warlock: 1.5,
} as const;

const TINY_FANTASY_SHADOW_WIDTH: Record<TinyFantasyAsset, number> = {
  goblin: 15,
  skeleton: 15,
  slime: 18,
  eye: 13,
  knight: 16,
  advancedGoblin: 17,
  eliteGoblin: 17,
  warlock: 18,
};

const TINY_FANTASY_COUNTS: Record<TinyFantasyAsset, AtlasCounts> = {
  goblin: { idle: 6, run: 8, jump: 3, attack: 6, attack2: 6, hurt: 4, death: 5 },
  skeleton: { idle: 4, run: 8, jump: 3, attack: 5, attack2: 7, hurt: 4, death: 13 },
  slime: { idle: 4, run: 6, jump: 3, attack: 9, attack2: 7, hurt: 4, death: 9 },
  knight: {
    idle: 4,
    run: 8,
    jump: 3,
    attack: 7,
    attack2: 6,
    hurt: 5,
    death: 5,
    shieldUp: 4,
    deflect: 4,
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
  const filename = asset === "goblin" ? "BasicGoblin" :
    asset === "eye" ? "Eye" :
      asset[0].toUpperCase() + asset.slice(1);
  return {
    url: `/enemies/tiny-fantasy/${filename}-Sheet-90.png`,
    cellWidth: 58,
    cellHeight: 29,
    fps: 8,
    standingHeight: 18,
    rows: asset === "eye"
      ? { idle: 0, run: 1, attack: 2, attack2: 3, hurt: 4, death: 5, magicBullet: 6 }
      : asset === "knight"
        ? {
            idle: 0,
            run: 1,
            jump: 2,
            attack: 3,
            attack2: 4,
            hurt: 5,
            death: 6,
            shieldUp: 7,
            deflect: 8,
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
  boneArcher: tinyFantasyDefinition("skeleton"),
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
type AnimationState = {
  animation: EnemyAtlasAnimation;
  elapsed: number;
  opacity: number;
};
type AttackTrack = {
  lastCooldown: number;
  lastTime: number;
  hitAt: number | null;
  attackCount: number;
  variant: "attack" | "attack2";
};
type WalkTrack = { lastTime: number; elapsed: number; moving: boolean };
export type EnemyDeathProgress = { elapsed: number; opacity: number; active: boolean };

const images = new Map<string, HTMLImageElement>();
const attackTracks = new WeakMap<SpriteEnemy, AttackTrack>();
const walkTracks = new WeakMap<SpriteEnemy, WalkTrack>();
const deathStartedAt = new WeakMap<SpriteEnemy, number>();
const DEATH_HOLD_SECONDS = 0.18;
const DEATH_FADE_SECONDS = 0.5;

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

export function getMonsterAtlasFrame(
  kind: AtlasedEnemyKind,
  animation: EnemyAtlasAnimation,
  direction: SpriteDirection,
  elapsed: number,
): AtlasFrame {
  const definition = ATLAS[kind];
  if (definition.sideView) {
    const sideAnimation = animation === "walk" ? "run" : animation;
    const count = definition.counts[sideAnimation] ?? 1;
    const row = definition.rows[sideAnimation] ?? 0;
    const rawColumn = Math.floor(Math.max(0, elapsed) * definition.fps);
    return {
      row,
      column: sideAnimation === "idle" || sideAnimation === "run"
        ? rawColumn % count
        : Math.min(count - 1, rawColumn),
      flipX: direction === "left",
    };
  }
  if (animation === "walk") {
    const facing = direction === "left" ? "right" : direction;
    const count = definition.counts[facing] ?? 1;
    return {
      row: definition.rows[facing] ?? 0,
      column: Math.floor(Math.max(0, elapsed) * definition.fps) % count,
      flipX: direction === "left",
    };
  }
  const count = definition.counts[animation] ?? 1;
  return {
    row: definition.rows[animation] ?? 0,
    column: Math.min(count - 1, Math.floor(Math.max(0, elapsed) * definition.fps)),
    flipX: direction === "left",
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
  const rowDuration = (ATLAS[enemy.kind].counts.death ?? 1) / ATLAS[enemy.kind].fps;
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

function getWalkElapsed(enemy: SpriteEnemy, time: number, moving: boolean): number {
  let track = walkTracks.get(enemy);
  if (!track) {
    track = { lastTime: time, elapsed: 0, moving };
    walkTracks.set(enemy, track);
    return 0;
  }
  const dt = Math.max(0, Math.min(0.1, time - track.lastTime));
  if (moving && track.moving) track.elapsed += dt;
  else if (!moving) track.elapsed = 0;
  track.lastTime = time;
  track.moving = moving;
  return track.elapsed;
}

export function getEnemyAtlasAnimation(
  enemy: SpriteEnemy,
  time: number,
  moving = false,
  distanceToHero = Infinity,
): AnimationState | null {
  if (!isAtlasedEnemyKind(enemy.kind)) return null;

  if (enemy.hp <= 0) {
    const death = getEnemyAtlasDeathProgress(enemy, time);
    return death?.active
      ? { animation: "death", elapsed: death.elapsed, opacity: death.opacity }
      : null;
  }

  const definition = ATLAS[enemy.kind];
  if (enemy.kind === "knight" && (enemy.knightDeflectT ?? 0) > 0) {
    return {
      animation: "deflect",
      elapsed: Math.max(0, 0.5 - (enemy.knightDeflectT ?? 0)),
      opacity: 1,
    };
  }
  if (enemy.kind === "knight" && (enemy.knightGuardT ?? 0) > 0) {
    return {
      animation: "shieldUp",
      elapsed: Math.max(0, 1 - (enemy.knightGuardT ?? 0)),
      opacity: 1,
    };
  }
  const attackDuration = (definition.counts.attack ?? 1) / definition.fps;
  const visualAttackDuration = (animation: "attack" | "attack2") =>
    ((animation === "attack2" ? definition.counts.attack2 : undefined) ??
      definition.counts.attack ?? 1) / definition.fps;
  const attackReach = enemy.kind === "wolf" || enemy.kind === "boar"
    ? 14
    : enemy.kind === "ogre"
      ? 20
      : 12;
  const cooldown = enemy.atkCd ?? 0;
  let attackTrack = attackTracks.get(enemy);
  if (!attackTrack) {
    attackTrack = {
      lastCooldown: 0,
      lastTime: time,
      hitAt: null,
      attackCount: 0,
      variant: "attack",
    };
    attackTracks.set(enemy, attackTrack);
  } else if (time < attackTrack.lastTime) {
    attackTrack.lastCooldown = cooldown;
    attackTrack.hitAt = null;
  }
  if (
    distanceToHero <= attackReach &&
    cooldown > attackTrack.lastCooldown + 0.12
  ) {
    attackTrack.hitAt = time;
    attackTrack.attackCount += 1;
    attackTrack.variant = definition.counts.attack2 && attackTrack.attackCount % 3 === 0
      ? "attack2"
      : "attack";
  }
  attackTrack.lastCooldown = cooldown;
  attackTrack.lastTime = time;

  if ((enemy.hitFlashT ?? 0) > 0) {
    const elapsedFraction = 1 - Math.min(1, (enemy.hitFlashT ?? 0) / (ENEMY_HIT_FLASH_MS / 1000));
    const hurtDuration = definition.counts.hurt / definition.fps;
    return {
      animation: "hurt",
      elapsed: elapsedFraction * hurtDuration,
      opacity: 1,
    };
  }

  if (enemy.kind === "warlock" && enemy.bossTelegraphKind === "spikes") {
    const duration = (definition.counts.attack2 ?? 1) / definition.fps;
    return {
      animation: "attack2",
      elapsed: Math.min(
        duration,
        Math.max(0, 0.62 - (enemy.bossTelegraphT ?? 0)),
      ),
      opacity: 1,
    };
  }
  if (enemy.kind === "warlock" && enemy.aimT !== undefined) {
    return {
      animation: "attack",
      elapsed: Math.max(0, 0.55 - enemy.aimT),
      opacity: 1,
    };
  }

  if (
    (enemy.kind === "boneArcher" || (enemy.kind === "bat" && enemy.cathedralEye)) &&
    enemy.aimT !== undefined
  ) {
    const aimDuration = enemy.cathedralEye ? 0.55 : BONE_ARCHER_AIM_SECONDS;
    const elapsed = Math.min(
      attackDuration,
      Math.max(0, aimDuration - Math.max(0, enemy.aimT)),
    );
    return { animation: "attack", elapsed, opacity: 1 };
  }

  if (enemy.kind === "wolf" && enemy.wolfLungeWindup !== undefined) {
    return { animation: "attack", elapsed: 1 / definition.fps, opacity: 1 };
  }

  if (enemy.kind === "wolf" && enemy.wolfLungeT !== undefined) {
    return {
      animation: "attack",
      elapsed: ((definition.counts.attack ?? 1) - 1) / definition.fps,
      opacity: 1,
    };
  }

  if (enemy.kind === "boar" && enemy.chargeWindup !== undefined) {
    return { animation: "attack", elapsed: 0, opacity: 1 };
  }

  if (enemy.kind === "ogre" && enemy.ogreSlamT !== undefined) {
    const progress = Math.max(0, Math.min(1, 1 - enemy.ogreSlamT / OGRE_SLAM.windupSeconds));
    return { animation: "attack", elapsed: progress * attackDuration, opacity: 1 };
  }

  if (distanceToHero <= attackReach && cooldown <= attackDuration) {
    const progress = Math.max(0, Math.min(1, (attackDuration - cooldown) / attackDuration));
    return {
      animation: attackTrack.variant,
      elapsed: progress * visualAttackDuration(attackTrack.variant),
      opacity: 1,
    };
  }

  if (attackTrack.hitAt !== null) {
    const hitFrameAge = time - attackTrack.hitAt;
    if (hitFrameAge <= 0.04) {
      return {
        animation: attackTrack.variant,
        elapsed: visualAttackDuration(attackTrack.variant),
        opacity: 1,
      };
    }
    attackTrack.hitAt = null;
  }

  const walkElapsed = getWalkElapsed(enemy, time, moving);
  if (definition.sideView) {
    return moving
      ? { animation: "run", elapsed: walkElapsed, opacity: 1 }
      : { animation: "idle", elapsed: time, opacity: 1 };
  }
  return {
    animation: "walk",
    elapsed: moving ? walkElapsed : 0,
    opacity: 1,
  };
}

export function drawEnemyAtlasAnimation(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  animation: EnemyAtlasAnimation,
  elapsed: number,
): boolean {
  if (!isAtlasedEnemyKind(enemy.kind)) return false;
  const definition = ATLAS[enemy.kind];
  const image = getAtlasImage(enemy.kind);
  if (!image) return false;

  const direction = enemy.dir ?? "down";
  const frame = getMonsterAtlasFrame(enemy.kind, animation, direction, elapsed);
  const anchorX = Math.round(enemy.x);
  const anchorY = Math.round(enemy.y);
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
  const destX = Math.round(anchorX - width / 2);
  const destY = anchorY - drawHeight;
  const shadowWidth = (definition.shadowWidth ??
    width * (definition.standingHeight / definition.cellHeight)) * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(anchorX, anchorY, Math.max(2, Math.round(shadowWidth * 0.28)), 1, 0, 0, Math.PI * 2);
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
    Math.round(x - definition.cellWidth / 2),
    Math.round(y - definition.cellHeight / 2),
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
    Math.round(x - width / 2),
    Math.round(y - height / 2),
    width,
    height,
  );
  ctx.restore();
  return true;
}

preloadTinyFantasyEnemyAtlases();
