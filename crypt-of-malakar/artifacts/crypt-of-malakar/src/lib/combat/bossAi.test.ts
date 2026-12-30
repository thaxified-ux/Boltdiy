import assert from "node:assert/strict";
import { test } from "node:test";
import { updateBossBehavior, type BossAiContext } from "./bossAi";
import type { Enemy } from "./types";

test("boss locks a volley telegraph and fires its projectile pattern", () => {
  const boss: Enemy = {
    id: 1,
    kind: "malakar",
    x: 0,
    y: 0,
    hp: 380,
    maxHp: 380,
    dmg: 12,
    spd: 22,
    atkCd: 1,
    castCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 0,
    gold: 0,
    boss: true,
  };
  const state = {
    enemies: [boss],
    shots: [],
    lastId: 2,
    depth: 4,
    mapCatalogVersion: 1,
  };
  const hero = { x: 60, y: 0 };
  const context: BossAiContext = {
    state,
    hero,
    level: { gates: [] },
    dt: 0.01,
    dx: hero.x - boss.x,
    dy: 0,
    distance: 60,
    moveEnemy: () => undefined,
    hurtHero: () => true,
    playSound: () => undefined,
    spawnParticles: () => undefined,
    isSolid: () => false,
    isInGuardianChamber: () => false,
  };

  updateBossBehavior(boss, context);
  assert.equal(boss.bossTelegraphKind, "volley");
  assert.equal(boss.bossAimX, hero.x);

  context.dt = 1;
  updateBossBehavior(boss, context);
  assert.ok(state.shots.length > 0);
  assert.ok(state.shots.every((shot) => shot.dmg > 0));
});

test("the Warlock aims a dodgeable bolt, then warns before its ground spikes", () => {
  const warlock: Enemy = {
    id: 5,
    kind: "warlock",
    x: 32,
    y: 32,
    hp: 150,
    maxHp: 150,
    dmg: 12,
    spd: 18,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 120,
    gold: 90,
    boss: true,
    stairsElite: true,
    phase: 0,
  };
  const state = { enemies: [warlock], shots: [], lastId: 6, depth: 10, mapCatalogVersion: 7 };
  const hero = { x: 96, y: 32 };
  const hurt: number[] = [];
  const context: BossAiContext = {
    state,
    hero,
    level: { w: 20, h: 20, tiles: new Uint8Array(400), scenery: new Uint8Array(400), gates: [] },
    dt: 0.01,
    dx: hero.x - warlock.x,
    dy: 0,
    distance: 64,
    moveEnemy: () => undefined,
    hurtHero: (damage) => { hurt.push(damage); return true; },
    playSound: () => undefined,
    spawnParticles: () => undefined,
    isSolid: () => false,
    isInGuardianChamber: () => false,
  };

  updateBossBehavior(warlock, context);
  assert.equal(warlock.aimT, 0.55);
  context.dt = 0.56;
  updateBossBehavior(warlock, context);
  assert.equal(state.shots[0]?.kind, "warlock");
  assert.ok(state.shots[0]!.dmg > 0);

  warlock.phase = 2;
  warlock.atkCd = 0;
  context.dt = 0.01;
  updateBossBehavior(warlock, context);
  assert.equal(warlock.bossTelegraphKind, "spikes");
  assert.equal(hurt.length, 0, "the warning phase does not damage the hero");
  context.dt = 0.63;
  updateBossBehavior(warlock, context);
  assert.equal(hurt.length, 1, "the spike strike lands after its warning");
});

test("the Reaper telegraphs a sweep and uses water for its rage teleport", () => {
  const reaper: Enemy = {
    id: 8,
    kind: "reaper",
    x: 32,
    y: 32,
    hp: 400,
    maxHp: 900,
    dmg: 20,
    spd: 16,
    atkCd: 0,
    hurtT: 0,
    dir: "right",
    xp: 800,
    gold: 1200,
    boss: true,
    reaperBlinkCooldown: 0,
    reaperSummonCooldown: 20,
  };
  const tiles = new Uint8Array(20 * 20);
  const scenery = new Uint8Array(20 * 20);
  scenery[10 * 20 + 10] = 5;
  const state = { enemies: [reaper], shots: [], lastId: 9, depth: 12, mapCatalogVersion: 7 };
  const hero = { x: 64, y: 64 };
  const context: BossAiContext = {
    state,
    hero,
    level: { w: 20, h: 20, tiles, scenery, gates: [] },
    dt: 0.01,
    dx: hero.x - reaper.x,
    dy: hero.y - reaper.y,
    distance: Math.hypot(hero.x - reaper.x, hero.y - reaper.y),
    moveEnemy: () => undefined,
    hurtHero: () => true,
    playSound: () => undefined,
    spawnParticles: () => undefined,
    isSolid: () => false,
    isInGuardianChamber: () => false,
  };

  updateBossBehavior(reaper, context);
  assert.equal(reaper.bossTelegraphKind, "ripple");
  assert.ok(reaper.bossAimX !== undefined && reaper.bossAimY !== undefined);

  reaper.bossTelegraphKind = undefined;
  reaper.bossTelegraphT = undefined;
  reaper.reaperBlinkCooldown = 10;
  reaper.atkCd = 0;
  updateBossBehavior(reaper, context);
  assert.equal(reaper.bossTelegraphKind, "sweep");
});
