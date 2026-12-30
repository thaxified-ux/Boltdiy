import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isKnightGuardingFromHero,
  reduceKnightGuardDamage,
} from "./knightGuard";

test("a raised shield reduces damage only from the knight's front", () => {
  const knight = { x: 20, y: 20, dir: "right" as const, knightGuardT: 0.8 };
  assert.equal(isKnightGuardingFromHero(knight, { x: 30, y: 20 }), true);
  assert.equal(isKnightGuardingFromHero(knight, { x: 10, y: 20 }), false);
  assert.equal(isKnightGuardingFromHero(
    { ...knight, knightGuardT: 0 },
    { x: 30, y: 20 },
  ), false);
  assert.equal(reduceKnightGuardDamage(10), 4);
  assert.equal(reduceKnightGuardDamage(1), 1);
});
