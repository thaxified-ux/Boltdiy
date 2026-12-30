import type { CombatDirection } from "./types";

export const KNIGHT_GUARD_DURATION_SECONDS = 1;
export const KNIGHT_GUARD_CYCLE_SECONDS = 4.8;
export const KNIGHT_DEFLECT_DURATION_SECONDS = 0.5;
export const KNIGHT_GUARD_DAMAGE_MULTIPLIER = 0.35;

export function isKnightGuardingFromHero(
  enemy: { x: number; y: number; dir: CombatDirection; knightGuardT?: number },
  hero: { x: number; y: number },
): boolean {
  if ((enemy.knightGuardT ?? 0) <= 0) return false;
  const dx = hero.x - enemy.x;
  const dy = hero.y - enemy.y;
  const heroSide: CombatDirection = Math.abs(dx) > Math.abs(dy)
    ? dx < 0 ? "left" : "right"
    : dy < 0 ? "up" : "down";
  return heroSide === enemy.dir;
}

export function reduceKnightGuardDamage(damage: number): number {
  return Math.max(1, Math.round(damage * KNIGHT_GUARD_DAMAGE_MULTIPLIER));
}
