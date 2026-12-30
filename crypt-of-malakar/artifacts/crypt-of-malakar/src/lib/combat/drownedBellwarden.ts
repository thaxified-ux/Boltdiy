import {
  advanceBossTelegraph,
  BOSS_MELEE_WARNING_RADIUS,
  startBossTelegraph,
} from "../bossTelegraphs";
import type { Enemy } from "./types";

export const DROWNED_BELLWARDEN_NAME = "DROWNED BELLWARDEN";
export const DROWNED_BELLWARDEN_STATS = {
  hp: 460,
  dmg: 16,
  spd: 24,
  xp: 120,
  tollDamage: 9,
  rageThreshold: 0.5,
} as const;

const TOLL_SHOT_SPEED = 62;
const SURFACE_RANGE = 78;

export type BellwardenContext = {
  state: any;
  hero: { x: number; y: number };
  dt: number;
  moveEnemy: (x: number, y: number, radius: number) => void;
  hurtHero: (amount: number) => boolean;
  playSound: (name: "guardianSlam" | "bossProjectile") => void;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
};

/**
 * The shrine's boss. It hammers nearby ground, rings waves of sound, and sinks
 * to resurface beside a distant hero, so the narrow walkways never strand it.
 */
export function updateDrownedBellwarden(enemy: Enemy, context: BellwardenContext): void {
  const { state, hero, dt } = context;
  const stats = DROWNED_BELLWARDEN_STATS;
  const rage = enemy.hp / enemy.maxHp < stats.rageThreshold;
  enemy.moving = false;
  enemy.castCd = Math.max(0, (enemy.castCd ?? 0) - dt);
  enemy.reaperBlinkCooldown = Math.max(0, (enemy.reaperBlinkCooldown ?? 0) - dt);

  if (rage && !enemy.phase) {
    enemy.phase = 1;
    state.msg = "THE DROWNED BELL TOLLS";
    state.msgT = 2;
    state.shake = 6;
    context.spawnParticles(state, enemy.x, enemy.y - 14, "#7ff0e2", 24);
  }

  const resolved = advanceBossTelegraph(enemy, dt);
  if (resolved?.kind === "melee") {
    context.playSound("guardianSlam");
    state.shake = Math.max(state.shake ?? 0, 4);
    context.spawnParticles(state, resolved.target.x, resolved.target.y, "#7ff0e2", 14);
    if (
      Math.hypot(hero.x - resolved.target.x, hero.y - resolved.target.y) <=
        BOSS_MELEE_WARNING_RADIUS
    ) context.hurtHero(enemy.dmg);
  } else if (resolved?.kind === "volley") {
    // The first toll is a fan at the hero; the enraged toll rings all around.
    const count = rage ? 10 : 3;
    const aim = Math.atan2(resolved.target.y - enemy.y, resolved.target.x - enemy.x);
    for (let index = 0; index < count; index += 1) {
      const angle = rage
        ? aim + index * Math.PI * 2 / count
        : aim + (index - (count - 1) / 2) * 0.3;
      state.shots.push({
        id: state.lastId++,
        kind: "boss",
        x: enemy.x,
        y: enemy.y - 8,
        vx: Math.cos(angle) * TOLL_SHOT_SPEED,
        vy: Math.sin(angle) * TOLL_SHOT_SPEED,
        life: 3,
        dmg: stats.tollDamage,
        color: "#7ff0e2",
      });
    }
    context.playSound("bossProjectile");
  } else if (resolved?.kind === "ripple") {
    context.spawnParticles(state, enemy.x, enemy.y, "#3f9fb0", 12);
    enemy.x = resolved.target.x;
    enemy.y = resolved.target.y;
    enemy.atkCd = Math.max(enemy.atkCd, 0.6);
    context.spawnParticles(state, enemy.x, enemy.y, "#7ff0e2", 16);
  }
  if (enemy.bossTelegraphKind) return;

  const dx = hero.x - enemy.x;
  const dy = hero.y - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  if (distance > SURFACE_RANGE && enemy.reaperBlinkCooldown <= 0) {
    enemy.reaperBlinkCooldown = rage ? 4.5 : 6.5;
    // The hero is always standing on stone, so this is always a dry landing.
    startBossTelegraph(enemy, "ripple", { x: hero.x, y: hero.y });
    return;
  }
  if (distance <= 26 && enemy.atkCd <= 0) {
    enemy.atkCd = rage ? 1.15 : 1.6;
    startBossTelegraph(enemy, "melee", { x: hero.x, y: hero.y });
    return;
  }
  if (enemy.castCd <= 0 && distance < 170) {
    enemy.castCd = rage ? 2.4 : 3.4;
    startBossTelegraph(enemy, "volley", { x: hero.x, y: hero.y });
    return;
  }
  if (distance > 18) {
    const oldX = enemy.x;
    const oldY = enemy.y;
    const step = enemy.spd * (rage ? 1.25 : 1) * dt;
    context.moveEnemy(enemy.x + dx / distance * step, enemy.y + dy / distance * step, 6);
    enemy.moving = Math.hypot(enemy.x - oldX, enemy.y - oldY) > 0.01;
  }
}
