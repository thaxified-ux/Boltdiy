import assert from "node:assert/strict";
import { test } from "node:test";
import { startRangerCast, advanceRangerCombat, RANGER_NOCK_OFFSETS } from "./rangerCombat";
import { updateProjectiles } from "./projectiles";

function fixture(direction = "right") {
  return { shots: [] as any[], lastId: 1, hero: {
    classId: "ranger", hp: 30, hurtT: 0, dir: direction, x: 100, y: 100,
    moving: false, hitProtectionT: 0, equip: { weapon: { slot: "weapon", name: "Sunpiercer", rarity: "common" } },
    rangerCast: null as any,
  } };
}
const stay = () => {};
test("standing and walking Ranger shots release once at their authored frame", () => {
  for (const moving of [false, true]) {
    const state = fixture();
    state.hero.moving = moving;
    assert.equal(startRangerCast(state.hero, "attack", 7), true);
    assert.equal(startRangerCast(state.hero, "pierce", 20), false, "cannot replace an active cast");
    const release = (moving ? 3 / 6 : 5 / 8) * 0.36;
    advanceRangerCombat(state, release - 0.001, stay);
    assert.equal(state.shots.length, 0);
    advanceRangerCombat(state, 0.002, stay);
    assert.equal(state.shots.length, 1);
    assert.equal(state.shots[0].rangerLook, "ebony");
    assert.equal(state.shots[0].x, 100 + RANGER_NOCK_OFFSETS.right[0] * 0.198);
    advanceRangerCombat(state, 0.3, stay);
    assert.equal(state.shots.length, 1);
    assert.equal(state.hero.rangerCast, null);
  }
});
test("Piercing Shot and exactly three Volley arrows respect frame 9 and frame 6", () => {
  for (const [action, duration, keyFrame, count, shots] of [
    ["pierce", 0.66, 9, 12, 1], ["volley", 0.55, 6, 10, 3],
  ] as const) {
    const state = fixture("up");
    startRangerCast(state.hero, action, 12);
    const release = duration * keyFrame / count;
    advanceRangerCombat(state, release - 0.001, stay);
    assert.equal(state.shots.length, 0);
    advanceRangerCombat(state, 0.002, stay);
    assert.equal(state.shots.length, shots);
    assert.equal(state.shots[0].rangerPierce, action === "pierce");
    if (action === "volley") {
      const angles = state.shots.map((shot) => Math.atan2(shot.vy, shot.vx));
      assert.ok(Math.abs(angles[0] + Math.PI / 2 + 0.22) < 1e-8);
      assert.ok(Math.abs(angles[2] + Math.PI / 2 - 0.22) < 1e-8);
    }
  }
});
test("roll only moves and grants protection in frames 1–9; hurt/death cancel shots", () => {
  const state = fixture();
  startRangerCast(state.hero, "roll", 0);
  const move = (x: number, y: number) => { state.hero.x = x; state.hero.y = y; };
  advanceRangerCombat(state, 0.054, move);
  assert.equal(state.hero.x, 100);
  assert.equal(state.hero.hitProtectionT, 0);
  advanceRangerCombat(state, 0.056, move);
  assert.ok(state.hero.x > 100);
  assert.ok(state.hero.hitProtectionT > 0);
  advanceRangerCombat(state, 0.55, move);
  assert.ok(Math.abs(state.hero.x - (100 + 160 * 0.495)) < 1e-7);
  assert.equal(state.hero.rangerCast, null);
  for (const property of ["hurtT", "hp"] as const) {
    const hit = fixture();
    startRangerCast(hit.hero, "pierce", 10);
    hit.hero[property] = property === "hp" ? 0 : 0.3;
    advanceRangerCombat(hit, 0.5, stay);
    assert.equal(hit.shots.length, 0);
    assert.equal(hit.hero.rangerCast, null);
  }
  const warrior = fixture();
  warrior.hero.classId = "warrior";
  assert.equal(startRangerCast(warrior.hero, "attack", 10), false);
  advanceRangerCombat(warrior, 1, move);
  assert.equal(warrior.shots.length, 0);
});
test("Ranger piercing projectiles damage each crossed enemy once without changing other shots", () => {
  const state = { shots: [{ kind: "hero", x: 100, y: 100, vx: 0, vy: 0, life: 1,
    dmg: 12, color: "#fff", rangerPierce: true, rangerHitIds: [] }], hero: {}, level: {},
    enemies: [{ id: 1, x: 100, y: 100, hp: 30 }, { id: 2, x: 102, y: 100, hp: 30 }] };
  const hits: number[] = [];
  const context = { isSolid: () => false, spawnParticles() {}, hurtHero: () => false,
    hitEnemy(enemy: any) { hits.push(enemy.id); } };
  updateProjectiles(state, 0.01, context);
  updateProjectiles(state, 0.01, context);
  assert.deepEqual(hits, [1, 2]);
  assert.equal(state.shots.length, 1);
  delete (state.shots[0] as any).rangerPierce;
  updateProjectiles(state, 0.01, context);
  assert.equal(state.shots.length, 0, "ordinary hero projectile keeps its existing single-hit rule");
});
