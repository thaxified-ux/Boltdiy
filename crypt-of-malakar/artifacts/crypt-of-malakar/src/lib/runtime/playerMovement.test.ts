import assert from "node:assert/strict";
import test from "node:test";
import {
  moveEntityWithCollision,
  movePlayerForFrame,
  recoverBlockedHeroPosition,
  type MovementState,
} from "./playerMovement";

const openLevel = { w: 10, h: 10 };
const neverSolid = () => false;

function state(overrides: Partial<MovementState> = {}): MovementState {
  return {
    level: openLevel,
    hero: { x: 48, y: 48, step: 0, dir: "down" },
    ...overrides,
  };
}

test("player movement normalizes diagonal input and updates facing and walk animation", () => {
  const game = state();
  const moved = movePlayerForFrame(game, { x: 1, y: 1 }, 0.5, {
    tileSize: 16,
    hitStopped: false,
    speed: 40,
    isSolid: neverSolid,
  });

  assert.equal(moved, true);
  assert.ok(Math.abs(game.hero.x - (48 + Math.SQRT1_2 * 20)) < 1e-9);
  assert.ok(Math.abs(game.hero.y - (48 + Math.SQRT1_2 * 20)) < 1e-9);
  assert.equal(game.hero.dir, "right");
  assert.equal(game.hero.step, 4);
  assert.ok(Math.abs((game.hero.walkedDistance ?? 0) - 20) < 1e-9);
  assert.equal(game.hero.moving, true);
});

test("movement is stopped during hit-stop and locked village conversations", () => {
  const stopped = state();
  assert.equal(movePlayerForFrame(stopped, { x: 1, y: 0 }, 1, {
    tileSize: 16,
    hitStopped: true,
    speed: 40,
    isSolid: neverSolid,
  }), false);
  assert.deepEqual(stopped.hero, { x: 48, y: 48, step: 0, dir: "down", moving: false });

  const village = state({
    villageOpen: true,
    walkableVillage: true,
    villageConversationOpen: true,
  });
  assert.equal(movePlayerForFrame(village, { x: 1, y: 0 }, 1, {
    tileSize: 16,
    hitStopped: false,
    speed: 40,
    isSolid: neverSolid,
  }), false);
  assert.equal(village.hero.x, 48);
  assert.equal(village.hero.moving, false);
});

test("walking distance stops accumulating as soon as movement stops", () => {
  const game = state();
  movePlayerForFrame(game, { x: 1, y: 0 }, 0.25, {
    tileSize: 16,
    hitStopped: false,
    speed: 62,
    isSolid: neverSolid,
  });
  assert.equal(game.hero.walkedDistance, 15.5);
  assert.equal(game.hero.moving, true);
  movePlayerForFrame(game, { x: 0, y: 0 }, 0.25, {
    tileSize: 16,
    hitStopped: false,
    speed: 62,
    isSolid: neverSolid,
  });
  assert.equal(game.hero.walkedDistance, 15.5);
  assert.equal(game.hero.moving, false);
});

test("axis-separated collision preserves wall sliding and prevents blocked village movement", () => {
  const game = state();
  moveEntityWithCollision(game, game.hero, 64, 64, 5, {
    tileSize: 16,
    isSolid: (_level, tileX, tileY) => tileX === 4 && tileY === 2,
  });
  assert.equal(game.hero.x, 48);
  assert.equal(game.hero.y, 64);

  const village = state({ villageOpen: true, walkableVillage: true });
  moveEntityWithCollision(village, village.hero, 64, 48, 5, {
    tileSize: 16,
    isSolid: neverSolid,
    isVillagePositionBlocked: (x) => x > 60,
  });
  assert.equal(village.hero.x, 48);
});

test("blocked forge/NPC positions recover even without input and can then move away", () => {
  const village = state({
    villageOpen: true,
    walkableVillage: true,
    hero: { x: 268, y: 75, step: 0, dir: "down" },
  });
  const dependencies = {
    tileSize: 16,
    hitStopped: false,
    speed: 40,
    isSolid: neverSolid,
    isVillagePositionBlocked: (x: number, y: number) => Math.hypot(x - 268, y - 75) < 10,
  };
  movePlayerForFrame(village, { x: 0, y: 0 }, 0.016, dependencies);
  assert.ok(Math.hypot(village.hero.x - 268, village.hero.y - 75) >= 10);
  const recoveredX = village.hero.x;
  movePlayerForFrame(village, { x: 1, y: 0 }, 0.1, dependencies);
  assert.ok(village.hero.x > recoveredX);
});

test("recovery preserves safe positions and dislodges a saved hero from solid dungeon tiles", () => {
  const game = state();
  assert.equal(recoverBlockedHeroPosition(game, { tileSize: 16, isSolid: neverSolid }), false);
  assert.deepEqual({ x: game.hero.x, y: game.hero.y }, { x: 48, y: 48 });
  const solid = (_level: unknown, tx: number, ty: number) => tx === 3 && ty === 3;
  assert.equal(recoverBlockedHeroPosition(game, { tileSize: 16, isSolid: solid }), true);
  assert.ok([-4, 4].every((dx) => [-4, 4].every((dy) =>
    !solid(game.level, Math.floor((game.hero.x + dx) / 16), Math.floor((game.hero.y + dy) / 16)),
  )));
});
