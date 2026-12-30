import assert from "node:assert/strict";
import { test } from "node:test";
import { activateShrine, hasNearbyShrineThreat, type ShrineBlessing } from "./shrine";

test("shrine consumes its tile, records progress, and grants the selected restoration", () => {
  const calls: string[] = [];
  const state: any = {
    level: { w: 4, tiles: new Uint8Array(16) },
    hero: { x: 24, y: 40, potHp: 0, potMp: 0 },
    particles: [],
    floats: [],
    shake: 0,
  };
  const blessings: ShrineBlessing[] = [
    { id: "heal", name: "HEAL", color: "#ff0000", dur: 4 },
    { id: "speed", name: "SPEED", color: "#00ff00", dur: 8 },
  ];
  const values = [0, ...Array(34).fill(0)];
  let index = 0;
  const result = activateShrine(state, 2, 1, blessings, {
    tileSize: 16,
    random: () => values[index++] ?? 0,
    recordVillageQuestEvent: (_state, event) => calls.push(event),
    spawnParticles: () => {},
    playLevelSound: () => calls.push("sound"),
    writeSave: () => calls.push("save"),
  });
  assert.equal(state.level.tiles[6], 6);
  assert.deepEqual(calls, ["shrine", "sound", "save"]);
  assert.equal(state.hero.potHp, 1);
  assert.equal(result.text, "FLASK +1");
  assert.equal(state.floats[0].text, "FLASK +1");
  assert.equal(state.particles.length, 34);
  assert.equal(state.shrinePrompt, true);
});

test("shrine waits until living enemies are more than 120 pixels away", () => {
  const state: any = {
    level: { w: 4, tiles: new Uint8Array(16) },
    hero: { x: 24, y: 40, potHp: 0, potMp: 0 },
    enemies: [{ x: 144, y: 40, hp: 5 }],
    particles: [],
    floats: [],
    shake: 0,
  };
  const blessings: ShrineBlessing[] = [
    { id: "heal", name: "HEAL", color: "#ff0000", dur: 4 },
  ];
  assert.equal(hasNearbyShrineThreat(state), true);
  const pending = activateShrine(state, 2, 1, blessings, {
    tileSize: 16,
    random: () => 0,
    recordVillageQuestEvent: () => {},
    spawnParticles: () => {},
    playLevelSound: () => {},
    writeSave: () => {},
  });
  assert.equal(pending.pending, true);
  assert.equal(state.level.tiles[6], 0);
  state.enemies[0].x = 145;
  state.enemies[0].hp = 0;
  assert.equal(hasNearbyShrineThreat(state), false);
  const activated = activateShrine(state, 2, 1, blessings, {
    tileSize: 16,
    random: () => 0,
    recordVillageQuestEvent: () => {},
    spawnParticles: () => {},
    playLevelSound: () => {},
    writeSave: () => {},
  });
  assert.equal(activated.pending, undefined);
  assert.equal(state.level.tiles[6], 6);
});
