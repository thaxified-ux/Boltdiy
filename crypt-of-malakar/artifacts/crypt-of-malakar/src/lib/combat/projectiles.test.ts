import assert from "node:assert/strict";
import { test } from "node:test";
import type { Enemy, Shot } from "./types";
import {
  heroProjectileHitRadius,
  updateProjectiles,
  type ProjectileUpdateContext,
} from "./projectiles";

function enemy(id: number, x: number, y: number, extra: Partial<Enemy> = {}): Enemy {
  return {
    id, kind: "slime", x, y, hp: 20, maxHp: 20, dmg: 1, spd: 0, atkCd: 0,
    hurtT: 0, dir: "down", xp: 1, gold: 0, ...extra,
  };
}

function shot(extra: Partial<Shot> & Record<string, unknown> = {}): Shot {
  return {
    id: 1, kind: "hero", x: 0, y: 0, vx: 0, vy: 0, life: 2, dmg: 7,
    color: "#fff", ...extra,
  } as Shot;
}

function fixture(
  shots: Shot[],
  enemies: Enemy[],
  options: { wallAtTileX?: number; hero?: { x: number; y: number; hitProtectionT?: number } } = {},
) {
  const hits: number[] = [];
  const hurt: string[] = [];
  const particles: Array<{ x: number; y: number; count: number }> = [];
  const context: ProjectileUpdateContext = {
    isSolid: (_level, tileX) => tileX === options.wallAtTileX,
    hitEnemy: (target) => hits.push(target.id),
    hurtHero: (_amount, source) => {
      hurt.push(source);
      return true;
    },
    spawnParticles: (_state, x, y, _color, count = 0) => particles.push({ x, y, count }),
  };
  const state = {
    shots,
    enemies,
    hero: { x: 500, y: 500, ...options.hero },
    level: {},
  };
  return { state, context, hits, hurt, particles };
}

test("hero projectiles hit at 12 px but miss at 40 px", () => {
  const hit = fixture([shot({ x: 112 })], [enemy(1, 100, 0)]);
  updateProjectiles(hit.state, 0.01, hit.context);
  assert.deepEqual(hit.hits, [1]);

  const miss = fixture([shot({ x: 140 })], [enemy(1, 100, 0)]);
  updateProjectiles(miss.state, 0.01, miss.context);
  assert.deepEqual(miss.hits, []);
  assert.equal(miss.state.shots.length, 1);
});

test("segment collision catches a fast arrow that crosses an enemy in one frame", () => {
  const state = fixture(
    [shot({ x: 0, vx: 40 / 0.14 })],
    [enemy(1, 20, 0)],
  );
  updateProjectiles(state.state, 0.14, state.context);
  assert.deepEqual(state.hits, [1]);
  assert.equal(state.state.shots.length, 0);
});

test("the first enemy along the path is hit, regardless of array order", () => {
  const near = enemy(1, 14, 0);
  const far = enemy(2, 34, 0);
  const state = fixture([shot({ x: 0, vx: 500 })], [far, near]);
  updateProjectiles(state.state, 0.1, state.context);
  assert.deepEqual(state.hits, [1]);
});

test("an enemy is hit before a same-frame wall removal; empty paths still stop at walls", () => {
  const enemyBeforeWall = fixture(
    [shot({ x: 4, vx: 100 })],
    [enemy(1, 14, 0)],
    { wallAtTileX: 1 },
  );
  updateProjectiles(enemyBeforeWall.state, 0.16, enemyBeforeWall.context);
  assert.deepEqual(enemyBeforeWall.hits, [1]);
  assert.equal(enemyBeforeWall.state.shots.length, 0);

  const wallOnly = fixture(
    [shot({ x: 4, vx: 100 })],
    [],
    { wallAtTileX: 1 },
  );
  updateProjectiles(wallOnly.state, 0.16, wallOnly.context);
  assert.equal(wallOnly.state.shots.length, 0);
  assert.deepEqual(wallOnly.particles, [{ x: 20, y: 0, count: 6 }]);
});

test("Ranger pierce hits each crossed enemy once and keeps moving", () => {
  const state = fixture(
    [shot({ x: 0, vx: 500, rangerPierce: true, rangerHitIds: [] })],
    [enemy(3, 40, 0), enemy(1, 10, 0), enemy(2, 25, 0)],
  );
  updateProjectiles(state.state, 0.1, state.context);
  assert.deepEqual(state.hits, [1, 2, 3]);
  assert.equal(state.state.shots.length, 1);
  updateProjectiles(state.state, 0.1, state.context);
  assert.deepEqual(state.hits, [1, 2, 3]);
  assert.equal(state.state.shots.length, 1);
});

test("Windpiercer arrows hit one extra enemy and stop after their second target", () => {
  const state = fixture(
    [shot({ x: 0, vx: 500, pierceTargets: 2, rangerHitIds: [] })],
    [enemy(3, 40, 0), enemy(1, 10, 0), enemy(2, 25, 0)],
  );
  updateProjectiles(state.state, 0.1, state.context);
  assert.deepEqual(state.hits, [1, 2]);
  assert.equal(state.state.shots.length, 0);
});

test("splash shots use the segment-selected direct target and preserve splash range", () => {
  const state = fixture(
    [shot({ x: 0, vx: 200, splashRadius: 16 })],
    [enemy(2, 14, 0), enemy(1, 6, 0)],
  );
  updateProjectiles(state.state, 0.1, state.context);
  assert.deepEqual(state.hits, [1, 2]);
});

test("hit radii track enemy sprite sizes, bosses, and champions", () => {
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0)), 15);
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0, { smallSlime: true })), 12);
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0, { kind: "ogre" })), 20);
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0, { elite: "SAVAGE" })), 17);
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0, { boss: true })), 26);
  assert.equal(heroProjectileHitRadius(enemy(1, 0, 0, { kind: "malakar", boss: true, elite: "SAVAGE" })), 26);
});

test("enemy projectiles keep the existing player-hit behavior and never hit enemies", () => {
  for (const kind of ["arrow", "boss"] as const) {
    const state = fixture(
      [shot({ kind, x: 2, vx: 20 })],
      [enemy(1, 2, 0)],
      { hero: { x: 2, y: 0 } },
    );
    updateProjectiles(state.state, 0.1, state.context);
    assert.deepEqual(state.hits, []);
    assert.deepEqual(state.hurt, ["projectile"]);
    assert.equal(state.state.shots.length, 0);
  }
});
