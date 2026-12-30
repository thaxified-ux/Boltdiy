import { canDamagePlayer } from "../hitProtection";
import { TILE } from "../render/constants";
import type { Enemy, Shot } from "./types";

export type ProjectileUpdateContext = {
  isSolid: (level: any, tileX: number, tileY: number) => boolean;
  hitEnemy: (
    enemy: Enemy,
    damage: number,
    recoilX: number,
    recoilY: number,
    color?: string,
  ) => void;
  hurtHero: (amount: number, source: "melee" | "projectile") => boolean;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
  onHeroProjectileHit?: (enemy: Enemy, projectile: Shot, direct: boolean) => void;
  onHeroProjectileImpact?: (
    projectile: Shot,
    reason: "enemy" | "wall" | "range",
  ) => void;
};

export function heroProjectileHitRadius(enemy: Enemy): number {
  if (enemy.bellwaterShrineBoss) return 20;
  if (enemy.boss || enemy.kind === "malakar" || enemy.kind === "thornlord") return 26;
  const baseRadius = enemy.smallSlime ? 12 : enemy.kind === "ogre" ? 20 : 15;
  return baseRadius + (enemy.elite ? 2 : 0);
}

type SegmentEnemyHit = { enemy: Enemy; along: number };

function getHeroProjectileSegmentHits(
  enemies: Enemy[],
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radiusOverride?: number,
): SegmentEnemyHit[] {
  const segmentX = toX - fromX;
  const segmentY = toY - fromY;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
  const hits: SegmentEnemyHit[] = [];

  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    // Most enemies are nowhere near this projectile; avoid segment math for them.
    const broadDx = enemy.x - toX;
    const broadDy = enemy.y - toY;
    if (broadDx * broadDx + broadDy * broadDy > 60 * 60) continue;

    const along = segmentLengthSquared === 0
      ? 0
      : Math.max(0, Math.min(
          1,
          ((enemy.x - fromX) * segmentX + (enemy.y - fromY) * segmentY) /
            segmentLengthSquared,
        ));
    const closestX = fromX + along * segmentX;
    const closestY = fromY + along * segmentY;
    const dx = enemy.x - closestX;
    const dy = enemy.y - closestY;
    const radius = radiusOverride ?? heroProjectileHitRadius(enemy);
    const verticalRadius = radius + 4;
    if (dx * dx / (radius * radius) + dy * dy / (verticalRadius * verticalRadius) <= 1) {
      hits.push({ enemy, along });
    }
  }

  return hits.sort((first, second) => first.along - second.along);
}

function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function steerHomingProjectile(projectile: Shot, enemies: Enemy[], dt: number) {
  if (
    projectile.arcanistProjectile !== "fireball" ||
    projectile.homingTargetId == null
  ) return;
  const target = enemies.find((enemy) => enemy.id === projectile.homingTargetId && enemy.hp > 0);
  if (!target) return;
  const speed = Math.hypot(projectile.vx, projectile.vy);
  if (speed <= 0) return;
  const currentAngle = Math.atan2(projectile.vy, projectile.vx);
  const targetAngle = Math.atan2(target.y - projectile.y, target.x - projectile.x);
  const delta = angleDelta(currentAngle, targetAngle);
  const maxAngle = projectile.homingMaxAngle ?? (50 * Math.PI / 180);
  if (Math.abs(delta) > maxAngle) return;
  const turn = projectile.homingTurnRate ?? (125 * Math.PI / 180);
  const nextAngle = currentAngle + Math.max(-turn * dt, Math.min(turn * dt, delta));
  projectile.vx = Math.cos(nextAngle) * speed;
  projectile.vy = Math.sin(nextAngle) * speed;
}

function projectileHitsSolidWall(
  projectile: Shot,
  level: any,
  context: ProjectileUpdateContext,
): boolean {
  return context.isSolid(
    level,
    Math.floor(projectile.x / TILE),
    Math.floor(projectile.y / TILE),
  );
}

export function updateProjectiles(
  state: any,
  dt: number,
  context: ProjectileUpdateContext,
): void {
  if (!state.shots) state.shots = [];
  const hero = state.hero;
  const level = state.level;
  state.shots = state.shots.filter((projectile: Shot) => {
    const previousX = projectile.x;
    const previousY = projectile.y;
    steerHomingProjectile(projectile, state.enemies as Enemy[], dt);
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    projectile.life -= dt;
    if (projectile.life <= 0) {
      if (projectile.arcanistProjectile) {
        context.onHeroProjectileImpact?.(projectile, "range");
      }
      return false;
    }
    if (projectile.kind === "hero") {
      const rangerArrow = projectile as Shot & { rangerPierce?: boolean; rangerHitIds?: number[] };
      const segmentHits = getHeroProjectileSegmentHits(
        state.enemies as Enemy[],
        previousX,
        previousY,
        projectile.x,
        projectile.y,
        projectile.projectileHitRadius,
      );
      if (rangerArrow.rangerPierce || (rangerArrow.pierceTargets ?? 1) > 1) {
        const hitIds = rangerArrow.rangerHitIds ??= [];
        for (const { enemy } of segmentHits) {
          if (hitIds.includes(enemy.id)) continue;
          if (!rangerArrow.rangerPierce && hitIds.length >= (rangerArrow.pierceTargets ?? 1)) break;
          hitIds.push(enemy.id);
          context.hitEnemy(enemy, projectile.dmg, Math.sign(projectile.vx), Math.sign(projectile.vy), projectile.color);
          context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 8);
        }
        if (!rangerArrow.rangerPierce && hitIds.length >= (rangerArrow.pierceTargets ?? 1)) return false;
        if (projectileHitsSolidWall(projectile, level, context)) {
          context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 6);
          if (projectile.arcanistProjectile) {
            context.onHeroProjectileImpact?.(projectile, "wall");
          }
          return false;
        }
        return true;
      }
      const target = segmentHits[0]?.enemy;
      if (!target) {
        if (projectileHitsSolidWall(projectile, level, context)) {
          context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 6);
          if (projectile.arcanistProjectile) {
            context.onHeroProjectileImpact?.(projectile, "wall");
          }
          return false;
        }
        return true;
      }
      if (projectile.splashRadius) {
        const targetDx = target.x - projectile.x;
        const targetDy = target.y - projectile.y;
        const targetDistance = Math.hypot(targetDx, targetDy);
        context.hitEnemy(
          target,
          projectile.dmg,
          targetDx / (targetDistance || 1),
          targetDy / (targetDistance || 1),
          projectile.color,
        );
        context.onHeroProjectileHit?.(target, projectile, true);
        for (const enemy of state.enemies as Enemy[]) {
          if (enemy === target) continue;
          const dx = enemy.x - projectile.x;
          const dy = enemy.y - projectile.y;
          const distance = Math.hypot(dx, dy);
          if (enemy.hp > 0 && distance <= projectile.splashRadius) {
            context.hitEnemy(
              enemy,
              projectile.dmg * (projectile.splashDamageMultiplier ?? 1),
              dx / (distance || 1),
              dy / (distance || 1),
              projectile.color,
            );
            context.onHeroProjectileHit?.(enemy, projectile, false);
          }
        }
      } else {
        context.hitEnemy(
          target,
          projectile.dmg,
          Math.sign(projectile.vx),
          Math.sign(projectile.vy),
          projectile.color,
        );
        context.onHeroProjectileHit?.(target, projectile, true);
      }
      context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 8);
      if (projectile.arcanistProjectile) {
        context.onHeroProjectileImpact?.(projectile, "enemy");
      }
      return false;
    }
    if (projectileHitsSolidWall(projectile, level, context)) {
      context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 6);
      if (projectile.arcanistProjectile) {
        context.onHeroProjectileImpact?.(projectile, "wall");
      }
      return false;
    }
    if (
      Math.hypot(projectile.x - hero.x, projectile.y - hero.y) < 8 &&
      canDamagePlayer(hero.hitProtectionT ?? 0)
    ) {
      context.hurtHero(projectile.dmg, "projectile");
      context.spawnParticles(state, projectile.x, projectile.y, projectile.color, 10);
      return false;
    }
    return true;
  });
}
