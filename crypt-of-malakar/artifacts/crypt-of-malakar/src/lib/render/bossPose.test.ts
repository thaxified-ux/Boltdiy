import assert from "node:assert/strict";
import test from "node:test";
import { beginBossDeath, BOSS_DEATH_SECONDS, getBossPose, getFallenBosses } from "./bossPose";
import type { SpriteEnemy } from "./types";

function makeBoss(kind = "malakar"): SpriteEnemy {
  return { id: 1, kind, x: 100, y: 100, hp: 100, maxHp: 100, hurtT: 0, dir: "down" };
}

test("bosses breathe at rest and turn to face the hero", () => {
  const boss = makeBoss();
  const heights = new Set<number>();
  for (let frame = 0; frame < 60; frame += 1) {
    heights.add(Math.round(getBossPose(boss, frame / 20, 40).offsetY * 10));
  }
  assert.ok(heights.size > 5);
  assert.equal(getBossPose(boss, 4, 40).flipX, false);
  assert.equal(getBossPose(boss, 4.1, -40).flipX, true);
  assert.equal(getBossPose(boss, 4.2, 2).flipX, true, "no flicker when the hero stands on it");
});

test("a melee blow leans away from the target and then lunges at it", () => {
  const boss = makeBoss("thornlord");
  Object.assign(boss, { bossTelegraphKind: "melee", bossTelegraphT: 0.05, bossAimX: 150, bossAimY: 100 });
  assert.ok(getBossPose(boss, 1, 50).offsetX < -3);
  boss.bossTelegraphKind = undefined;
  boss.bossTelegraphT = undefined;
  getBossPose(boss, 1.05, 50);
  assert.ok(getBossPose(boss, 1.14, 50).offsetX > 6);
  assert.ok(Math.abs(getBossPose(boss, 2, 50).offsetX) < 0.01, "recovers");
});

test("spells charge, sweeps leave a slash and ripples hide the boss", () => {
  const caster = makeBoss();
  Object.assign(caster, { bossTelegraphKind: "volley", bossTelegraphT: 0.1, bossAimX: 160, bossAimY: 100 });
  assert.ok(getBossPose(caster, 1, 60).charge > 0.7);

  const reaper = makeBoss("reaper");
  Object.assign(reaper, { bossTelegraphKind: "sweep", bossTelegraphT: 0.1, bossAimX: 160, bossAimY: 100 });
  assert.equal(getBossPose(reaper, 1, 60).slash, null);
  reaper.bossTelegraphT = undefined;
  getBossPose(reaper, 1.1, 60);
  assert.ok(getBossPose(reaper, 1.2, 60).slash !== null);

  const blinking = makeBoss("reaper");
  Object.assign(blinking, { bossTelegraphKind: "ripple", bossTelegraphT: 0.02 });
  assert.ok(getBossPose(blinking, 1, 60).opacity < 0.15);
});

test("a fallen boss is shown only on its own floor and only for a moment", () => {
  const level = {};
  assert.equal(beginBossDeath(makeBoss("skeleton"), 5, level), false);
  assert.equal(beginBossDeath(makeBoss(), 5, level), true);
  assert.equal(getFallenBosses(5.5, level).length, 1);
  assert.equal(getFallenBosses(5 + BOSS_DEATH_SECONDS, level).length, 0);
  beginBossDeath(makeBoss(), 9, level);
  assert.equal(getFallenBosses(9.1, {}).length, 0);
});
