import {
  canDamagePlayer,
  canStartHitStop,
  ENEMY_HIT_FLASH_MS,
  HIT_STOP_MS,
  HIT_STOP_RATE_LIMIT_MS,
  startPlayerHitProtection,
  tickProtection,
} from "../hitProtection";
import { damageAfterWarding, rollCriticalDamage } from "../gearAffixes";
import type { Enemy } from "./types";

export function advanceCombatTimers(state: any, dt: number): boolean {
  state.t += dt;
  const hero = state.hero;
  const playerWasHitStopped = (hero.hitStopT ?? 0) > 0;
  hero.hitStopT = tickProtection(hero.hitStopT ?? 0, dt);
  hero.hitProtectionT = tickProtection(hero.hitProtectionT ?? 0, dt);
  hero.bellkeepersEchoCooldownT = tickProtection(
    hero.bellkeepersEchoCooldownT ?? 0,
    dt,
  );
  hero.animT = (hero.animT ?? (state.t - dt)) + (playerWasHitStopped ? 0 : dt);
  state.hitStopRateLimitT = tickProtection(state.hitStopRateLimitT ?? 0, dt);

  for (const enemy of state.enemies as Enemy[]) {
    const enemyWasHitStopped = (enemy.hitStopT ?? 0) > 0;
    enemy.hitStopT = tickProtection(enemy.hitStopT ?? 0, dt);
    enemy.hitFlashT = tickProtection(enemy.hitFlashT ?? 0, dt);
    enemy.ogreSlamFlashT = tickProtection(enemy.ogreSlamFlashT ?? 0, dt);
    enemy.animT = (enemy.animT ?? (state.t - dt)) + (enemyWasHitStopped ? 0 : dt);
  }
  return playerWasHitStopped;
}

export type EnemyHitContext = {
  bossRoomSealed: boolean;
  critChance: number;
  lifesteal: number;
  maxHp: number;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
  playSound: () => void;
  isInGuardianChamber: (
    level: any,
    tileIndices: number[] | undefined,
    x: number,
    y: number,
  ) => boolean;
  onKilled: (enemy: Enemy) => void;
};

export function applyEnemyHit(
  state: any,
  hero: any,
  level: any,
  enemy: Enemy,
  damage: number,
  recoilX: number,
  recoilY: number,
  color: string,
  context: EnemyHitContext,
): void {
  if (enemy.hp <= 0 || enemy.stairKillCounted) return;
  if (enemy.boss && context.bossRoomSealed) return;

  const hit = rollCriticalDamage(
    Math.max(1, Math.round(damage)),
    context.critChance,
    Math.random,
  );
  const actualDamage = Math.min(enemy.hp, hit.damage);
  const lethalHit = hit.damage >= enemy.hp;
  enemy.hp -= hit.damage;
  enemy.hurtT = 0.2;
  enemy.hitFlashT = ENEMY_HIT_FLASH_MS / 1000;
  if (!lethalHit && canStartHitStop((state.hitStopRateLimitT ?? 0) * 1000)) {
    hero.hitStopT = HIT_STOP_MS / 1000;
    enemy.hitStopT = HIT_STOP_MS / 1000;
    state.hitStopRateLimitT = HIT_STOP_RATE_LIMIT_MS / 1000;
  }
  if (actualDamage > 0 && context.lifesteal > 0) {
    hero.hp = Math.min(
      context.maxHp,
      hero.hp + Math.max(1, Math.floor(actualDamage * context.lifesteal)),
    );
  }
  context.playSound();
  const knockback = enemy.boss || enemy.bellwaterShrineBoss ? 1 : 3;
  enemy.x += recoilX * knockback;
  enemy.y += recoilY * knockback;
  if (
    enemy.guardian &&
    !context.isInGuardianChamber(level, enemy.guardianChamber, enemy.x, enemy.y)
  ) {
    enemy.x -= recoilX * knockback;
    enemy.y -= recoilY * knockback;
  }
  context.spawnParticles(state, enemy.x, enemy.y, color, 8);
  state.floats.push({
    x: enemy.x,
    y: enemy.y - (enemy.boss ? 64 : enemy.bellwaterShrineBoss ? 44 : 28),
    life: 0.8,
    text: hit.critical ? `CRIT! ${hit.damage}` : `${hit.damage}`,
    color: hit.critical ? "#ffd24a" : "#ffffff",
    critical: hit.critical,
  });
  state.shake = 3;

  if (enemy.hp <= 0) {
    enemy.stairKillCounted = true;
    context.onKilled(enemy);
  }
}

export type PlayerDamageContext = {
  defense: number;
  damageReduction: number;
  damageReductionPercent?: number;
  bellkeepersEchoActive?: boolean;
  bloodColor: string;
  healthColor: string;
  playSound: (source: "melee" | "projectile") => void;
  playHurt: () => void;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
  save: (state: any) => void;
  onDeath: () => void;
};

export function applyPlayerDamage(
  state: any,
  hero: any,
  amount: number,
  source: "melee" | "projectile",
  context: PlayerDamageContext,
): boolean {
  if (!canDamagePlayer(hero.hitProtectionT ?? 0)) return false;
  const incomingDamage = Math.max(1, Math.round(amount));
  const defense = Math.max(0, Number.isFinite(context.defense) ? context.defense : 0);
  // Diminishing returns keep armor useful without letting high DEF reduce
  // ordinary endgame hits to one point.
  const damageAfterDefense = Math.max(
    1,
    Math.ceil(incomingDamage * 100 / (100 + defense * 3)),
  );
  const warded = damageAfterWarding(
    damageAfterDefense,
    context.damageReduction,
  );
  const reductionPercent = Math.max(0, Math.min(0.9, context.damageReductionPercent ?? 0));
  let taken = Math.max(1, Math.floor(warded * (1 - reductionPercent)));
  if (context.bellkeepersEchoActive && (hero.bellkeepersEchoCooldownT ?? 0) <= 0) {
    taken = Math.max(1, Math.floor(taken * 0.5));
    hero.bellkeepersEchoCooldownT = 8;
  }
  hero.hp -= taken;
  if (hero.hp <= 0) hero.hp = 0;
  hero.hurtT = 0.3;
  hero.hitProtectionT = startPlayerHitProtection(hero.hitProtectionT ?? 0);
  context.playSound(source);
  context.playHurt();
  state.shake = 4;
  context.spawnParticles(state, hero.x, hero.y, context.bloodColor, 6);
  state.floats.push({
    x: hero.x,
    y: hero.y - 12,
    life: 0.7,
    text: `${taken}`,
    color: context.healthColor,
    damageTaken: true,
  });
  context.save(state);
  if (hero.hp <= 0) context.onDeath();
  return true;
}
