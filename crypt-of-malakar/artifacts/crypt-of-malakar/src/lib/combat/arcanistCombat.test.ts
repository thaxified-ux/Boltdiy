import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceArcanistBurn,
  advanceArcanistCombat,
  createGraveWaveSpikes,
  createArcanistBurnState,
  selectArcanistAimTarget,
  startArcanistCast,
} from "./arcanistCombat";

const hero = (overrides: Record<string, unknown> = {}) => ({
  classId: "arcanist",
  hp: 23,
  mp: 16,
  maxMp: 16,
  dir: "right",
  attacking: 0,
  hurtT: 0,
  ...overrides,
});

test("Fireball releases at frame four and refunds its mana when interrupted first", () => {
  const caster = hero();
  assert.equal(startArcanistCast(caster, "fireball", 14, 5), true);
  assert.deepEqual(advanceArcanistCombat(caster, 0.23), []);
  caster.hurtT = 0.2;
  assert.deepEqual(advanceArcanistCombat(caster, 0.01), [
    { type: "refund-mp", amount: 5 },
  ]);
  assert.equal(caster.mp, 16);
  assert.equal(caster.arcanistCast, null);

  caster.hurtT = 0;
  assert.equal(startArcanistCast(caster, "fireball", 14, 5), true);
  assert.deepEqual(advanceArcanistCombat(caster, 0.24), [
    { type: "fireball", damage: 14, direction: "right" },
  ]);
  caster.hurtT = 0.2;
  assert.deepEqual(advanceArcanistCombat(caster, 0.01), []);
  assert.equal(caster.mp, 16, "mana is not refunded after the projectile was released");
});

test("Fireball burn deals four non-stacking ticks, refreshes, and stops on death", () => {
  const burn = createArcanistBurnState(3);
  const ticks: number[] = [];
  let alive = true;
  for (let index = 0; index < 4; index += 1) {
    const remains = advanceArcanistBurn(
      burn,
      0.6,
      () => alive,
      (damage) => ticks.push(damage),
    );
    assert.equal(remains, index < 3);
  }
  assert.deepEqual(ticks, [3, 3, 3, 3]);
  assert.equal(burn.ticksLeft, 0);

  const partiallyUsed = createArcanistBurnState(2, 0.27);
  advanceArcanistBurn(partiallyUsed, 0.6, () => true, () => {});
  const refreshed = createArcanistBurnState(5, partiallyUsed.animationTime);
  assert.deepEqual(
    {
      remaining: refreshed.remaining,
      untilTick: refreshed.untilTick,
      ticksLeft: refreshed.ticksLeft,
      damage: refreshed.damage,
      animationTime: refreshed.animationTime,
    },
    { remaining: 2.4, untilTick: 0.6, ticksLeft: 4, damage: 5, animationTime: 0.27 },
    "a new fireball refreshes one timer instead of stacking another burn",
  );

  const fatalBurn = createArcanistBurnState(9);
  let fatalTicks = 0;
  alive = true;
  assert.equal(
    advanceArcanistBurn(fatalBurn, 0.6, () => alive, () => {
      fatalTicks += 1;
      alive = false;
    }),
    false,
  );
  assert.equal(fatalTicks, 1);
  assert.equal(advanceArcanistBurn(fatalBurn, 0.6, () => alive, () => fatalTicks++), false);
  assert.equal(fatalTicks, 1, "dead enemies receive no later burn ticks");
});

test("Blink moves at the midpoint and Grave Wave releases on frame eight", () => {
  const caster = hero();
  startArcanistCast(caster, "blink");
  assert.deepEqual(advanceArcanistCombat(caster, 0.249), []);
  assert.deepEqual(advanceArcanistCombat(caster, 0.001), [
    { type: "blink", direction: "right" },
  ]);
  assert.equal(caster.arcanistCast.animation, "blink");

  const waveCaster = hero({ dir: "down" });
  startArcanistCast(waveCaster, "grave-wave", 22);
  assert.deepEqual(advanceArcanistCombat(waveCaster, 0.85 * 8 / 14), [
    { type: "grave-wave", damage: 22, direction: "down" },
  ]);
});

test("walking Arcanist attacks use the six-frame walk-attack cast path", () => {
  const caster = hero({ moving: true });
  assert.equal(startArcanistCast(caster, "walk-attack", 9), true);
  assert.deepEqual(advanceArcanistCombat(caster, 0.179), []);
  assert.deepEqual(advanceArcanistCombat(caster, 0.001), [
    { type: "orb", damage: 9, direction: "right" },
  ]);
});

test("Aim assist prefers the smallest angle, applies its cone, and respects range", () => {
  const enemies = [
    { id: 4, x: 100, y: 30, hp: 5 },
    { id: 3, x: 120, y: 12, hp: 5 },
    { id: 2, x: 100, y: 3, hp: 5 },
    { id: 1, x: 20, y: 0, hp: 0 },
  ];
  const target = selectArcanistAimTarget(0, 0, "right", enemies, 140);
  assert.equal(target?.id, 2);
  assert.equal(selectArcanistAimTarget(0, 0, "right", enemies, 15), null);
});

test("Grave Wave lays out fourteen staggered spikes in four tile rows", () => {
  const spikes = createGraveWaveSpikes(8, 8, "right", 16);
  assert.equal(spikes.length, 14);
  assert.deepEqual(
    [1, 2, 3, 4].map((row) => spikes.filter((spike) => spike.tileX === row).length),
    [1, 3, 5, 5],
  );
  assert.ok(Math.abs((spikes.find((spike) => spike.tileX === 2 && spike.tileY === 1)?.delay ?? 0) - 0.09) < 1e-9);
  assert.equal(spikes.find((spike) => spike.tileX === 2 && spike.tileY === 0)?.delay, 0.07);
});

