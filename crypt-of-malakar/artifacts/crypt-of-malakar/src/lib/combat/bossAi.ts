import { isPureBossDepth } from "../bossFloorFlow";
import {
  advanceBossTelegraph,
  BOSS_MELEE_WARNING_RADIUS,
  startBossTelegraph,
} from "../bossTelegraphs";
import { getProgressionBossCombatStats } from "../combatBalance";
import { TILE } from "../render/constants";
import type { Enemy } from "./types";

export type BossAiContext = {
  state: any;
  hero: { x: number; y: number };
  level: any;
  dt: number;
  dx: number;
  dy: number;
  distance: number;
  moveEnemy: (x: number, y: number, radius: number) => void;
  hurtHero: (amount: number) => boolean;
  playSound: (name: "bossProjectile") => void;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
  isSolid: (level: any, tileX: number, tileY: number) => boolean;
  isInGuardianChamber: (
    level: any,
    tileIndices: number[] | undefined,
    x: number,
    y: number,
  ) => boolean;
};

function chooseOpenTile(
  level: any,
  from: { x: number; y: number },
  hero: { x: number; y: number },
  isSolid: BossAiContext["isSolid"],
  requireWater = false,
) {
  const choices: Array<{ x: number; y: number }> = [];
  const tiles = level?.tiles;
  const scenery = level?.scenery;
  if (!tiles || !scenery) return null;
  for (let y = 1; y < level.h - 1; y += 1) {
    for (let x = 1; x < level.w - 1; x += 1) {
      const index = y * level.w + x;
      if (tiles[index] !== 0 && tiles[index] !== 3) continue;
      if (requireWater && scenery[index] !== 5) continue;
      const px = x * TILE + TILE / 2;
      const py = y * TILE + TILE / 2;
      if (Math.hypot(px - from.x, py - from.y) < 48) continue;
      if (Math.hypot(px - hero.x, py - hero.y) < 35) continue;
      if (isSolid(level, x, y)) continue;
      choices.push({ x: px, y: py });
    }
  }
  return choices.length ? choices[Math.floor(Math.random() * choices.length)]! : null;
}

function updateWarlockBehavior(enemy: Enemy, context: BossAiContext) {
  const { state, hero, level, dt, distance, dx, dy } = context;
  const resolved = advanceBossTelegraph(enemy, dt);
  enemy.atkCd = Math.max(0, enemy.atkCd - dt);
  if (resolved?.kind === "spikes") {
    context.spawnParticles(state, resolved.target.x, resolved.target.y, "#b867dc", 12);
    if (Math.hypot(hero.x - resolved.target.x, hero.y - resolved.target.y) <= 17) {
      context.hurtHero(enemy.dmg);
    }
    enemy.phase = (enemy.phase ?? 0) + 1;
  } else if (resolved?.kind === "ripple") {
    context.spawnParticles(state, enemy.x, enemy.y, "#8052b8", 10);
    enemy.x = resolved.target.x;
    enemy.y = resolved.target.y;
    context.spawnParticles(state, enemy.x, enemy.y, "#c58aff", 12);
  }

  if (enemy.aimT !== undefined) {
    enemy.aimT = Math.max(0, enemy.aimT - dt);
    if (enemy.aimT <= 0) {
      const angle = Math.atan2(
        (enemy.aimY ?? hero.y) - enemy.y,
        (enemy.aimX ?? hero.x) - enemy.x,
      );
      state.shots.push({
        id: state.lastId++,
        kind: "warlock",
        x: enemy.x,
        y: enemy.y - 7,
        vx: Math.cos(angle) * 72,
        vy: Math.sin(angle) * 72,
        life: 3.2,
        dmg: enemy.dmg,
        color: "#ae75df",
      });
      context.playSound("bossProjectile");
      context.spawnParticles(state, enemy.x, enemy.y - 7, "#ae75df", 8);
      enemy.aimT = undefined;
      enemy.phase = (enemy.phase ?? 0) + 1;
    }
    enemy.moving = false;
    return;
  }

  if (enemy.bossTelegraphKind) {
    enemy.moving = false;
    return;
  }

  if (enemy.phase !== undefined && enemy.phase >= 3 && enemy.atkCd <= 0) {
    const destination = chooseOpenTile(level, enemy, hero, context.isSolid);
    if (destination) {
      enemy.phase = 0;
      enemy.atkCd = 1.3;
      startBossTelegraph(enemy, "ripple", destination);
      context.spawnParticles(state, destination.x, destination.y, "#a56bd2", 8);
      enemy.moving = false;
      return;
    }
    enemy.phase = 0;
  }

  if (enemy.atkCd <= 0 && distance < 155) {
    enemy.atkCd = (enemy.phase ?? 0) % 3 === 2 ? 1.8 : 1.55;
    if ((enemy.phase ?? 0) % 3 === 2) {
      startBossTelegraph(enemy, "spikes", { x: hero.x, y: hero.y });
    } else {
      enemy.aimT = 0.55;
      enemy.aimX = hero.x;
      enemy.aimY = hero.y;
    }
    enemy.moving = false;
    return;
  }

  if (distance > 100) {
    const oldX = enemy.x;
    const oldY = enemy.y;
    context.moveEnemy(
      enemy.x + (dx / (distance || 1)) * enemy.spd * dt,
      enemy.y + (dy / (distance || 1)) * enemy.spd * dt,
      7,
    );
    enemy.moving = Math.hypot(enemy.x - oldX, enemy.y - oldY) > 0.01;
  } else if (distance < 45) {
    const oldX = enemy.x;
    const oldY = enemy.y;
    context.moveEnemy(
      enemy.x - (dx / (distance || 1)) * enemy.spd * dt,
      enemy.y - (dy / (distance || 1)) * enemy.spd * dt,
      7,
    );
    enemy.moving = Math.hypot(enemy.x - oldX, enemy.y - oldY) > 0.01;
  } else {
    enemy.moving = false;
  }
}

function updateReaperBehavior(enemy: Enemy, context: BossAiContext) {
  const { state, hero, level, dt, distance, dx, dy } = context;
  const stats = getProgressionBossCombatStats("reaper");
  const rage = enemy.hp / enemy.maxHp < stats.rageThreshold;
  enemy.reaperBlinkCooldown = Math.max(0, (enemy.reaperBlinkCooldown ?? 4.5) - dt);
  enemy.reaperSummonCooldown = Math.max(0, (enemy.reaperSummonCooldown ?? 5.5) - dt);

  const resolved = advanceBossTelegraph(enemy, dt);
  if (resolved?.kind === "sweep") {
    const aimAngle = Math.atan2(
      resolved.target.y - enemy.y,
      resolved.target.x - enemy.x,
    );
    const heroAngle = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
    const angleDifference = Math.atan2(
      Math.sin(heroAngle - aimAngle),
      Math.cos(heroAngle - aimAngle),
    );
    if (distance <= 58 && Math.abs(angleDifference) <= 1.05) {
      context.hurtHero(enemy.dmg);
      context.spawnParticles(state, hero.x, hero.y, "#dceff0", 8);
    }
  } else if (resolved?.kind === "ripple") {
    context.spawnParticles(state, enemy.x, enemy.y, "#53cbd7", 12);
    enemy.x = resolved.target.x;
    enemy.y = resolved.target.y;
    context.spawnParticles(state, enemy.x, enemy.y, "#70e0e2", 14);
  }

  if (rage && enemy.reaperSummonCooldown <= 0 && state.enemies.length <= 10) {
    const summonCount = Math.random() < 0.5 ? 2 : 3;
    let spawned = 0;
    for (let i = 0; i < summonCount && state.enemies.length < 13; i += 1) {
      const angle = (Math.PI * 2 * i) / summonCount + Math.random() * 0.3;
      const x = enemy.x + Math.cos(angle) * 34;
      const y = enemy.y + Math.sin(angle) * 34;
      if (context.isSolid(level, Math.floor(x / TILE), Math.floor(y / TILE))) continue;
      state.enemies.push({
        id: state.lastId++,
        kind: "bat",
        x,
        y,
        hp: 26,
        maxHp: 26,
        dmg: 8,
        spd: 34,
        atkCd: 1.1,
        hurtT: 0,
        dir: "down",
        xp: 14,
        gold: 12,
        cathedralEye: true,
      });
      context.spawnParticles(state, x, y, "#61d1d8", 7);
      spawned += 1;
    }
    enemy.reaperSummonCooldown = spawned ? 7.5 : 2;
  }

  if (enemy.bossTelegraphKind) {
    enemy.moving = false;
    return;
  }
  if (rage && enemy.reaperBlinkCooldown <= 0) {
    const pool = chooseOpenTile(level, enemy, hero, context.isSolid, true);
    if (pool) {
      enemy.reaperBlinkCooldown = 6;
      startBossTelegraph(enemy, "ripple", pool);
      enemy.moving = false;
      return;
    }
    enemy.reaperBlinkCooldown = 2;
  }
  if (enemy.atkCd <= 0) {
    enemy.atkCd = rage ? 1.85 : 3.25;
    startBossTelegraph(enemy, "sweep", { x: hero.x, y: hero.y });
    enemy.moving = false;
    return;
  }

  if (distance > 19) {
    const oldX = enemy.x;
    const oldY = enemy.y;
    const speed = enemy.spd * (rage ? 0.78 : 0.55);
    context.moveEnemy(
      enemy.x + (dx / (distance || 1)) * speed * dt,
      enemy.y + (dy / (distance || 1)) * speed * dt,
      9,
    );
    enemy.moving = Math.hypot(enemy.x - oldX, enemy.y - oldY) > 0.01;
  } else {
    enemy.moving = false;
  }
}

/** Advances the existing Malakar/Thornlord movement, telegraphs and attacks. */
export function updateBossBehavior(enemy: Enemy, context: BossAiContext): void {
  const { state: s, hero: h, level: lv, dt, dx, dy, distance: d } = context;
  if (enemy.kind === "warlock") {
    updateWarlockBehavior(enemy, context);
    return;
  }
  if (enemy.kind === "reaper") {
    updateReaperBehavior(enemy, context);
    return;
  }
  if (enemy.kind !== "malakar" && enemy.kind !== "thornlord") return;

  const bossStats = getProgressionBossCombatStats(enemy.kind);
  const rage = enemy.hp / enemy.maxHp < bossStats.rageThreshold;
  enemy.castCd = Math.max(0, (enemy.castCd ?? 0) - dt);
  const nx = dx / (d || 1);
  const ny = dy / (d || 1);
  const resolvedAttack = advanceBossTelegraph(enemy, dt);

  if (
    resolvedAttack?.kind === "melee" &&
    Math.hypot(h.x - resolvedAttack.target.x, h.y - resolvedAttack.target.y) <=
      BOSS_MELEE_WARNING_RADIUS
  ) {
    context.hurtHero(enemy.dmg);
  }

  if (resolvedAttack?.kind === "volley") {
    const count = rage ? bossStats.rageVolleyCount : bossStats.normalVolleyCount;
    const base = Math.atan2(
      resolvedAttack.target.y - enemy.y,
      resolvedAttack.target.x - enemy.x,
    );
    for (let i = 0; i < count; i++) {
      const angle = base + (i - (count - 1) / 2) * 0.28;
      s.shots.push({
        id: s.lastId++,
        x: enemy.x,
        y: enemy.y - 8,
        vx: Math.cos(angle) * 68,
        vy: Math.sin(angle) * 68,
        life: 3,
        dmg: rage ? bossStats.rageProjectileDamage : bossStats.normalProjectileDamage,
        color: rage ? "#ff7a2a" : "#c46cff",
      });
    }
    context.playSound("bossProjectile");
    context.spawnParticles(s, enemy.x, enemy.y - 8, rage ? "#ff7a2a" : "#c46cff", 10);

    if (rage && s.enemies.length < 12 && !isPureBossDepth(s.depth, s.mapCatalogVersion)) {
      for (let i = 0; i < 2; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spawnX = enemy.x + Math.cos(angle) * 26;
        const spawnY = enemy.y + Math.sin(angle) * 26;
        if (context.isSolid(lv, Math.floor(spawnX / TILE), Math.floor(spawnY / TILE))) continue;
        if (
          lv.gates.some((gate: any) =>
            gate.guardianChamber &&
            context.isInGuardianChamber(
              lv,
              gate.guardianChamber.tileIndices,
              spawnX,
              spawnY,
            ),
          )
        ) continue;
        s.enemies.push({
          id: s.lastId++,
          kind: "skeleton",
          x: spawnX,
          y: spawnY,
          hp: 18,
          maxHp: 18,
          dmg: 5,
          spd: 26,
          atkCd: 0,
          hurtT: 0,
          dir: "down",
          xp: 8,
          gold: 5,
        });
        context.spawnParticles(s, spawnX, spawnY, "#c46cff", 8);
      }
    }
  }

  if (!enemy.bossTelegraphKind) {
    if (d > 22) context.moveEnemy(enemy.x + nx * enemy.spd * dt, enemy.y + ny * enemy.spd * dt, 7);
    else if (enemy.atkCd <= 0) {
      enemy.atkCd = 1.1;
      startBossTelegraph(enemy, "melee", { x: h.x, y: h.y });
    }
    if (!enemy.bossTelegraphKind && enemy.castCd <= 0 && d < 150) {
      enemy.castCd = rage
        ? bossStats.rageCastCooldown
        : bossStats.normalCastCooldown;
      startBossTelegraph(enemy, "volley", { x: h.x, y: h.y });
    }
  }
}
