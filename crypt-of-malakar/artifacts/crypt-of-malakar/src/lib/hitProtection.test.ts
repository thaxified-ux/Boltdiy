import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canDamagePlayer,
  canStartHitStop,
  playerHitOpacity,
  startPlayerHitProtection,
  tickProtection,
} from "./hitProtection";

test("damage is rejected during protection and allowed after 500ms", () => {
  let remaining = startPlayerHitProtection(0);
  assert.equal(remaining, 0.5);
  assert.equal(canDamagePlayer(remaining), false);
  remaining = tickProtection(remaining, 0.32);
  assert.equal(canDamagePlayer(remaining), false);
  remaining = tickProtection(remaining, 0.18);
  assert.equal(remaining, 0);
  assert.equal(canDamagePlayer(remaining), true);
});

test("protection does not refresh while active and blinks at 80ms intervals", () => {
  const initial = startPlayerHitProtection(0);
  assert.equal(startPlayerHitProtection(initial), initial);
  assert.equal(playerHitOpacity(initial, 0), 1);
  assert.equal(playerHitOpacity(initial, 80), 0.2);
  assert.equal(playerHitOpacity(initial, 160), 1);
});

test("hit-stop limiter allows a hit only when its 120ms window has elapsed", () => {
  assert.equal(canStartHitStop(0), true);
  assert.equal(canStartHitStop(119), false);
  assert.equal(canStartHitStop(120), false);
  assert.equal(canStartHitStop(-1), true);
});
