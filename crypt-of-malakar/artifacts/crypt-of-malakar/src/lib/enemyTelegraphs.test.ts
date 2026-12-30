import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARCHER_WARNING_MARGIN,
  BOAR_CHARGE_RANGE,
  BONE_ARCHER_AIM_SECONDS,
  createSmallSlimes,
  getWolfBurstDirection,
  getViewportEdgeWarning,
  isInsideSlam,
  OGRE_SLAM,
  shouldStartBoarCharge,
  shouldStartOgreSlam,
  shouldStartWolfSpeedBurst,
  shouldSplitSlimeOnDeath,
  SLIME_SPLIT,
  TELEGRAPH_COLOR,
  TELEGRAPH_FILL_ALPHA,
  WOLF_SPEED_BURST,
  wolfSpeedBurstDistance,
  wolfSpeedBurstSpeed,
} from "./enemyTelegraphs";

test("telegraph timings and visual colors are named and tuned", () => {
  assert.equal(OGRE_SLAM.windupSeconds, 0.8);
  assert.equal(OGRE_SLAM.recoverySeconds, 1);
  assert.equal(OGRE_SLAM.cooldownSeconds, 2.5);
  assert.equal(WOLF_SPEED_BURST.windupSeconds, 0.65);
  assert.equal(WOLF_SPEED_BURST.durationSeconds, 0.72);
  assert.equal(WOLF_SPEED_BURST.speedMultiplier, 1.7);
  assert.equal(WOLF_SPEED_BURST.cooldownSeconds, 4);
  assert.equal(BONE_ARCHER_AIM_SECONDS, 0.78);
  assert.equal(TELEGRAPH_COLOR, "#f05848");
  assert.equal(TELEGRAPH_FILL_ALPHA, 0.35);
});

test("ogre slam requires range and ready timers, and only hits inside its circle", () => {
  assert.equal(shouldStartOgreSlam(24, 0, undefined, 0), true);
  assert.equal(shouldStartOgreSlam(25, 0, undefined, 0), false);
  assert.equal(shouldStartOgreSlam(10, 1, undefined, 0), false);
  assert.equal(shouldStartOgreSlam(10, 0, 0.2, 0), false);
  assert.equal(isInsideSlam({ x: 0, y: 0 }, { x: 24, y: 0 }), true);
  assert.equal(isInsideSlam({ x: 0, y: 0 }, { x: 24.1, y: 0 }), false);
});

test("boars alone keep the charge, while wolves use a timed speed burst", () => {
  assert.equal(shouldStartBoarCharge("boar", 64, 0, false), true);
  assert.equal(shouldStartBoarCharge("wolf", 64, 0, false), false);
  assert.equal(shouldStartBoarCharge("boar", 64, 1, false), false);
  assert.equal(shouldStartBoarCharge("boar", 24, 0, false), false);
  assert.deepEqual(BOAR_CHARGE_RANGE, { min: 32, max: 92, cooldownSeconds: 2.2 });
  assert.equal(shouldStartWolfSpeedBurst(70, 0, false), true);
  assert.equal(shouldStartWolfSpeedBurst(70, 1, false), false);
  assert.equal(shouldStartWolfSpeedBurst(90, 0, false), false);
  assert.equal(shouldStartWolfSpeedBurst(70, 0, true), false);
  assert.ok(Math.abs(wolfSpeedBurstSpeed(42) - 71.4) < 1e-9);
});

test("wolf sprint locks its warning direction and shows the full sprint distance", () => {
  const locked = getWolfBurstDirection({ x: 10, y: 20 }, { x: 40, y: 60 });
  assert.deepEqual(locked, { x: 0.6, y: 0.8 });
  const sprintEnd = {
    x: 10 + locked.x * wolfSpeedBurstDistance(42),
    y: 20 + locked.y * wolfSpeedBurstDistance(42),
  };
  assert.ok(Math.abs(sprintEnd.x - 40.8448) < 1e-9);
  assert.ok(Math.abs(sprintEnd.y - 61.1264) < 1e-9);
  assert.deepEqual(getWolfBurstDirection({ x: 1, y: 1 }, { x: 1, y: 1 }), { x: 1, y: 0 });
});

test("off-screen archer warnings point to the nearest viewport edge", () => {
  const warning = getViewportEdgeWarning(
    { x: 120, y: 80 },
    { x: 400, y: 80 },
    240,
    160,
  );
  assert.ok(warning);
  assert.equal(warning!.x, 240 - ARCHER_WARNING_MARGIN);
  assert.equal(warning!.y, 80);
  assert.equal(getViewportEdgeWarning({ x: 120, y: 80 }, { x: 180, y: 90 }, 240, 160), null);
});

test("normal slimes split into small, weaker, faster children under the cap", () => {
  const children = createSmallSlimes({
    id: 4, x: 10, y: 20, maxHp: 20, dmg: 5, spd: 25, gold: 9,
  }, 10, 2);
  assert.equal(children.length, 2);
  assert.equal(children[0].hp, 8);
  assert.equal(children[0].dmg, 3);
  assert.equal(children[0].spd, 30);
  assert.equal(children[0].gold, 4);
  assert.equal(children[0].xp, 0);
  assert.equal(children[0].smallSlime, true);
  assert.equal(shouldSplitSlimeOnDeath(false, false, 2), true);
  assert.equal(shouldSplitSlimeOnDeath(true, false, 2), false);
  assert.equal(shouldSplitSlimeOnDeath(false, true, 2), false);
  assert.equal(shouldSplitSlimeOnDeath(false, false, 0), false);
  assert.equal(createSmallSlimes({
    id: 4, x: 10, y: 20, maxHp: 20, dmg: 5, spd: 25, gold: 9,
  }, 10, SLIME_SPLIT.enemyCountCap).length, 2);
  assert.equal(createSmallSlimes({
    id: 4, x: 10, y: 20, maxHp: 20, dmg: 5, spd: 25, gold: 9,
  }, 10, 1).length, 1);
});
