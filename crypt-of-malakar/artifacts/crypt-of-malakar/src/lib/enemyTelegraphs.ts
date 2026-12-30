export const TELEGRAPH_COLOR = "#f05848";
export const TELEGRAPH_FILL_ALPHA = 0.35;

export const BONE_ARCHER_AIM_SECONDS = 0.78;
export const BONE_ARCHER_RANGE = 122;
export const MAX_BONE_ARCHER_ARROWS = 2;
export const BOAR_CHARGE_WINDUP_SECONDS = 0.68;
export const BOAR_CHARGE_RANGE = { min: 32, max: 92, cooldownSeconds: 2.2 } as const;
export const GUARDIAN_SLAM = {
  windupSeconds: 0.72,
  radius: 26,
  triggerDistance: 42,
  cooldownSeconds: 2.1,
} as const;
export const ARCHER_WARNING_BLINK_MS = 160;
export const ARCHER_WARNING_MARGIN = 7;
export const ARCHER_WARNING_SIZE = 7;
export const GAME_VIEWPORT_TOP = 14;
export const GAME_VIEWPORT_BOTTOM_INSET = 16;

export const OGRE_SLAM = {
  triggerDistance: 24,
  radius: 24,
  windupSeconds: 0.8,
  recoverySeconds: 1,
  cooldownSeconds: 2.5,
  flashSeconds: 0.12,
} as const;

export const WOLF_SPEED_BURST = {
  triggerDistance: 88,
  windupSeconds: 0.65,
  durationSeconds: 0.72,
  speedMultiplier: 1.7,
  recoverySeconds: 0.3,
  cooldownSeconds: 4,
} as const;

export const SLIME_SPLIT = {
  hpMultiplier: 0.4,
  damageMultiplier: 0.6,
  speedMultiplier: 1.2,
  childGoldMultiplier: 0.5,
  enemyCountCap: 32,
} as const;

export type Point = { x: number; y: number };

export function shouldStartOgreSlam(
  distance: number,
  cooldown: number,
  windup: number | undefined,
  recovery: number,
): boolean {
  return distance <= OGRE_SLAM.triggerDistance &&
    cooldown <= 0 &&
    windup === undefined &&
    recovery <= 0;
}

export function isInsideSlam(center: Point, player: Point): boolean {
  return Math.hypot(player.x - center.x, player.y - center.y) <= OGRE_SLAM.radius;
}

export function shouldStartBoarCharge(
  kind: string,
  distance: number,
  cooldown: number,
  windupActive: boolean,
): boolean {
  return kind === "boar" &&
    distance >= BOAR_CHARGE_RANGE.min &&
    distance <= BOAR_CHARGE_RANGE.max &&
    cooldown <= 0 &&
    !windupActive;
}

export function shouldStartWolfSpeedBurst(
  distance: number,
  cooldown: number,
  windupActive: boolean,
): boolean {
  return distance > 20 &&
    distance <= WOLF_SPEED_BURST.triggerDistance &&
    cooldown <= 0 &&
    !windupActive;
}

export function wolfSpeedBurstSpeed(normalSpeed: number): number {
  return Math.max(0, normalSpeed) * WOLF_SPEED_BURST.speedMultiplier;
}

export function wolfSpeedBurstDistance(normalSpeed: number): number {
  return wolfSpeedBurstSpeed(normalSpeed) * WOLF_SPEED_BURST.durationSeconds;
}

export function getWolfBurstDirection(from: Point, target: Point): Point {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const distance = Math.hypot(dx, dy);
  return distance > 0
    ? { x: dx / distance, y: dy / distance }
    : { x: 1, y: 0 };
}

export function getViewportEdgeWarning(
  target: Point,
  enemy: Point,
  width: number,
  height: number,
  margin = ARCHER_WARNING_MARGIN,
): { x: number; y: number; angle: number } | null {
  if (
    enemy.x >= 0 && enemy.x <= width &&
    enemy.y >= 0 && enemy.y <= height
  ) return null;

  const dx = enemy.x - target.x;
  const dy = enemy.y - target.y;
  if (dx === 0 && dy === 0) return null;
  const candidates: number[] = [];
  if (dx > 0) candidates.push((width - margin - target.x) / dx);
  if (dx < 0) candidates.push((margin - target.x) / dx);
  if (dy > 0) candidates.push((height - margin - target.y) / dy);
  if (dy < 0) candidates.push((margin - target.y) / dy);
  const t = candidates.filter((candidate) => candidate >= 0).sort((a, b) => a - b)[0];
  if (t === undefined) return null;
  return {
    x: Math.max(margin, Math.min(width - margin, target.x + dx * t)),
    y: Math.max(margin, Math.min(height - margin, target.y + dy * t)),
    angle: Math.atan2(dy, dx),
  };
}

export type SlimeSplitParent = {
  id: number;
  x: number;
  y: number;
  maxHp: number;
  dmg: number;
  spd: number;
  gold: number;
  dir?: string;
};

export type SmallSlimeChild = {
  id: number;
  kind: "slime";
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  spd: number;
  atkCd: number;
  hurtT: number;
  dir: string;
  xp: number;
  gold: number;
  elite: null;
  smallSlime: true;
};

export function shouldSplitSlimeOnDeath(
  isSmallSlime: boolean,
  isChampion: boolean,
  availableSlots: number,
): boolean {
  return !isSmallSlime && !isChampion && availableSlots > 0;
}

export function createSmallSlimes(
  parent: SlimeSplitParent,
  firstId: number,
  availableSlots: number,
): SmallSlimeChild[] {
  const count = Math.max(0, Math.min(2, Math.floor(availableSlots)));
  const hp = Math.max(1, Math.round(parent.maxHp * SLIME_SPLIT.hpMultiplier));
  const dmg = Math.max(1, Math.round(parent.dmg * SLIME_SPLIT.damageMultiplier));
  const speed = Math.round(parent.spd * SLIME_SPLIT.speedMultiplier);
  const gold = Math.floor(parent.gold * SLIME_SPLIT.childGoldMultiplier);
  return Array.from({ length: count }, (_, index) => ({
    id: firstId + index,
    kind: "slime",
    x: parent.x + (index === 0 ? -6 : 6),
    y: parent.y,
    hp,
    maxHp: hp,
    dmg,
    spd: speed,
    atkCd: 0,
    hurtT: 0,
    dir: parent.dir ?? "down",
    xp: 0,
    gold,
    elite: null,
    smallSlime: true,
  }));
}
