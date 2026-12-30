import assert from "node:assert/strict";
import test from "node:test";
import { advanceFrameEffects } from "./frameEffects";

test("frame effects advance particles and floating text and clamp the camera", () => {
  const state = {
    particles: [
      { x: 4, y: 8, vx: 10, vy: 0, life: 1 },
      { x: 0, y: 0, vx: 0, vy: 0, life: 0.1 },
      { x: 1, y: 1, vx: 0, vy: 0, life: 1 },
    ],
    floats: [{ y: 30, life: 1 }],
    cam: { x: 0, y: 0 },
    hero: { x: 30, y: 40 },
    level: { w: 8, h: 8 },
    shake: 10,
    msgT: 2,
    saveElapsed: 0,
  };
  const saves: unknown[] = [];
  advanceFrameEffects(state, 0.25, {
    tileSize: 16,
    viewWidth: 80,
    viewHeight: 64,
    particleLimit: 1,
    save: (snapshot) => saves.push(snapshot),
  });

  assert.equal(state.particles.length, 1);
  assert.equal(state.particles[0].x, 1);
  assert.equal(state.particles[0].vy, 15);
  assert.equal(state.floats[0].y, 25);
  assert.equal(state.floats[0].life, 0.75);
  assert.equal(state.cam.x, 0);
  assert.equal(state.cam.y, 16);
  assert.equal(state.shake, 5);
  assert.equal(state.msgT, 1.75);
  assert.equal(saves.length, 0);
});

test("frame effects save on the existing five-second cadence and reset its timer", () => {
  const state = {
    particles: [],
    floats: [],
    cam: { x: 0, y: 0 },
    hero: { x: 100, y: 100 },
    level: { w: 20, h: 20 },
    shake: 0,
    msgT: 0,
    saveElapsed: 4.9,
  };
  const saves: unknown[] = [];
  advanceFrameEffects(state, 0.2, {
    tileSize: 16,
    viewWidth: 80,
    viewHeight: 64,
    particleLimit: 60,
    save: (snapshot) => saves.push(snapshot),
  });

  assert.equal(saves.length, 1);
  assert.equal(state.saveElapsed, 0);
  assert.equal(state.cam.x, 60);
  assert.equal(state.cam.y, 76);
});
