import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceBossTelegraph,
  BOSS_MELEE_WARNING_SECONDS,
  BOSS_PROJECTILE_WARNING_SECONDS,
  startBossTelegraph,
} from "./bossTelegraphs";

test("boss projectile volleys lock their aim and warn for 0.6 seconds", () => {
  const state = { bossAimX: 0, bossAimY: 0 };
  startBossTelegraph(state, "volley", { x: 120, y: 80 });
  assert.equal(state.bossTelegraphT, BOSS_PROJECTILE_WARNING_SECONDS);
  assert.equal(advanceBossTelegraph(state, 0.59), null);
  assert.deepEqual(advanceBossTelegraph(state, 0.02), {
    kind: "volley",
    target: { x: 120, y: 80 },
  });
  assert.equal(state.bossTelegraphKind, undefined);
});

test("boss melee attacks telegraph for 0.55 seconds before resolving", () => {
  const state = {};
  startBossTelegraph(state, "melee", { x: 48, y: 64 });
  assert.equal(state.bossTelegraphT, BOSS_MELEE_WARNING_SECONDS);
  assert.equal(advanceBossTelegraph(state, 0.5), null);
  assert.deepEqual(advanceBossTelegraph(state, 0.06), {
    kind: "melee",
    target: { x: 48, y: 64 },
  });
});
