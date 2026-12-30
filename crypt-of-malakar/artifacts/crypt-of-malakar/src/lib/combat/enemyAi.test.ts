import assert from "node:assert/strict";
import { test } from "node:test";
import { getEnemyFacingDirection, updateEnemyAi, type EnemyAiContext } from "./enemyAi";
import type { Enemy } from "./types";

const context: EnemyAiContext = {
  tryMove: (_state, entity, x, y) => {
    entity.x = x;
    entity.y = y;
  },
  isInGuardianChamber: () => false,
  isBossRoomSealed: () => false,
  isSolid: () => false,
  hasClearArrowLine: () => true,
  hurtHero: () => true,
  spawnParticles: () => undefined,
  playSound: () => undefined,
};

test("enemy facing follows the dominant axis toward the hero", () => {
  assert.equal(getEnemyFacingDirection(10, 2), "right");
  assert.equal(getEnemyFacingDirection(-10, 2), "left");
  assert.equal(getEnemyFacingDirection(2, -10), "up");
  assert.equal(getEnemyFacingDirection(2, 10), "down");
});

test("wolf speed burst locks its direction during the warning", () => {
  const wolf: Enemy = {
    id: 1,
    kind: "wolf",
    x: 0,
    y: 0,
    hp: 20,
    maxHp: 20,
    dmg: 4,
    spd: 34,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 6,
    gold: 4,
  };
  const state = {
    hero: { x: 50, y: 0, hp: 30, hitProtectionT: 0 },
    level: { gates: [] },
    enemies: [wolf],
    shots: [],
    lastId: 2,
    depth: 1,
    mapCatalogVersion: 1,
  };

  updateEnemyAi(state, 0.016, context);
  assert.equal(wolf.wolfLungeWindup, 0.65);
  assert.equal(wolf.wolfLungeX, 1);
  assert.equal(wolf.wolfLungeY, 0);
  assert.equal(wolf.x, 0);

  state.hero.x = 0;
  state.hero.y = 50;
  updateEnemyAi(state, 0.1, context);
  assert.equal(wolf.wolfLungeX, 1);
  assert.equal(wolf.wolfLungeY, 0);
  assert.equal(wolf.wolfLungeWindup, 0.55);
});

test("wolf commits to its telegraphed line through the lunge so it can be sidestepped", () => {
  const wolf: Enemy = {
    id: 3,
    kind: "wolf",
    x: 0,
    y: 0,
    hp: 20,
    maxHp: 20,
    dmg: 4,
    spd: 34,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 6,
    gold: 4,
  };
  const state = {
    hero: { x: 50, y: 0, hp: 30, hitProtectionT: 0 },
    level: { gates: [] },
    enemies: [wolf],
    shots: [],
    lastId: 4,
    depth: 1,
    mapCatalogVersion: 1,
  };

  updateEnemyAi(state, 0.016, context);
  assert.equal(wolf.wolfLungeWindup, 0.65);
  assert.equal(wolf.wolfLungeX, 1);
  assert.equal(wolf.wolfLungeY, 0);

  state.hero.x = 0;
  state.hero.y = 50;
  updateEnemyAi(state, 0.65, context);
  assert.equal(wolf.wolfLungeWindup, undefined);
  assert.ok((wolf.wolfLungeT ?? 0) > 0);
  assert.equal(wolf.wolfLungeX, 1);
  assert.equal(wolf.wolfLungeY, 0);

  const launchX = wolf.x;
  const launchY = wolf.y;
  updateEnemyAi(state, 0.1, context);
  assert.ok(wolf.x > launchX);
  assert.equal(wolf.y, launchY);
  assert.equal(wolf.wolfLungeX, 1);
  assert.equal(wolf.wolfLungeY, 0);
});

test("dead atlas enemies do not move or attack while their death animation is rendered", () => {
  const deadSkeleton: Enemy = {
    id: 2,
    kind: "skeleton",
    x: 0,
    y: 0,
    hp: 0,
    maxHp: 20,
    dmg: 5,
    spd: 22,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 5,
    gold: 3,
    moving: true,
  };
  let moveCalls = 0;
  let damageCalls = 0;
  const state = {
    hero: { x: 8, y: 0, hp: 30, hitProtectionT: 0 },
    level: { gates: [] },
    enemies: [deadSkeleton],
    shots: [],
    lastId: 3,
    depth: 1,
    mapCatalogVersion: 1,
  };
  updateEnemyAi(state, 0.1, {
    ...context,
    tryMove: () => { moveCalls += 1; },
    hurtHero: () => { damageCalls += 1; return true; },
  });
  assert.equal(deadSkeleton.moving, false);
  assert.equal(moveCalls, 0);
  assert.equal(damageCalls, 0);
});

test("Cathedral Eyes telegraph then launch a slow aimed magic bullet", () => {
  const eye: Enemy = {
    id: 5,
    kind: "bat",
    cathedralEye: true,
    x: 0,
    y: 0,
    hp: 24,
    maxHp: 24,
    dmg: 5,
    spd: 34,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 10,
    gold: 10,
  };
  const state = {
    hero: { x: 100, y: 0, hp: 30, hitProtectionT: 0 },
    level: { gates: [] },
    enemies: [eye],
    shots: [] as any[],
    lastId: 6,
    depth: 9,
    mapCatalogVersion: 7,
  };
  updateEnemyAi(state, 0.1, context);
  assert.equal(eye.aimT, 0.55);
  assert.equal(state.shots.length, 0);

  updateEnemyAi(state, 0.55, context);
  assert.equal(state.shots.length, 1);
  assert.equal(state.shots[0].kind, "eye");
  assert.equal(Math.hypot(state.shots[0].vx, state.shots[0].vy), 68);
  assert.equal(state.shots[0].dmg, eye.dmg);
  assert.ok((eye.atkCd ?? 0) >= 2.8);
});

test("Cathedral Knight periodically raises its shield", () => {
  const knight: Enemy = {
    id: 7,
    kind: "knight",
    x: 0,
    y: 0,
    hp: 40,
    maxHp: 40,
    dmg: 6,
    spd: 19,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 20,
    gold: 12,
    knightGuardCooldown: 0.01,
  };
  const state = {
    hero: { x: 60, y: 0, hp: 30, hitProtectionT: 0 },
    level: { gates: [] },
    enemies: [knight],
    shots: [],
    lastId: 8,
    depth: 9,
    mapCatalogVersion: 7,
  };
  updateEnemyAi(state, 0.02, context);
  assert.equal(knight.knightGuardT, 1);
  assert.equal(knight.knightGuardCooldown, 4.8);
  assert.equal(knight.moving, false);
});
