import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activateRuneSequence,
  findNearbyCryptRune,
  findNearbyCryptRuneClue,
  readCryptRuneClue,
} from "./runePuzzle";

function makeState() {
  return {
    depth: 2,
    lastId: 4,
    puzzleAttackLatch: false,
    puzzleProgress: {},
    solvedPuzzles: [],
    floats: [] as any[],
    loot: [] as any[],
    level: { w: 5, tiles: new Uint8Array(25) },
  };
}

function dependencies() {
  const saved: string[] = [];
  return {
    saved,
    value: {
      tileSize: 16,
      gateOpen: 14,
      placePuzzleChest: (level: any, gate: any) => {
        level.tiles[gate.rewardIndex] = 8;
        return true;
      },
      findWalkableLootPosition: (_level: any, x: number, y: number) => ({ x, y }),
      spawnParticles: () => {},
      writeSave: () => saved.push("saved"),
    },
  };
}

test("rune progression persists each correct symbol and rewards the solved gate once", () => {
  const state = makeState();
  const deps = dependencies();
  const gate = { progress: 0, runeOrder: ["sun", "eye"], gateIndex: 10, rewardIndex: 18, open: false };
  assert.equal(activateRuneSequence(state, { gate, runeOrderIndex: 0, runeIndex: 2 }, deps.value), true);
  assert.equal(gate.progress, 1);
  assert.equal(state.puzzleProgress["2"], 1);
  state.puzzleAttackLatch = false;
  assert.equal(activateRuneSequence(state, { gate, runeOrderIndex: 1, runeIndex: 3 }, deps.value), true);
  assert.equal(gate.open, true);
  assert.equal(state.level.tiles[10], 14);
  assert.equal(state.level.tiles[18], 8);
  assert.equal(state.solvedPuzzles[0], 2);
  assert.equal(state.loot.length, 1);
  assert.equal(deps.saved.length, 2);
});

test("wrong rune resets saved progress and is not reported as activated", () => {
  const state = makeState();
  state.puzzleProgress["2"] = 1;
  const deps = dependencies();
  const gate = { progress: 1, runeOrder: ["sun", "eye"], gateIndex: 10, rewardIndex: 18, open: false };
  assert.equal(activateRuneSequence(state, { gate, runeOrderIndex: 0, runeIndex: 2 }, deps.value), false);
  assert.equal(gate.progress, 0);
  assert.equal("2" in state.puzzleProgress, false);
  assert.equal(state.msg, "WRONG RUNE — ORDER RESET");
  assert.equal(deps.saved.length, 1);
});

test("a wrong Wilds mark gives feedback without losing awakened progress", () => {
  const state = makeState();
  state.depth = 6;
  state.puzzleProgress["6"] = 1;
  const deps = dependencies();
  const gate = { progress: 1, runeOrder: ["sun", "eye", "moon"], gateIndex: 10, rewardIndex: 18, open: false };

  assert.equal(activateRuneSequence(
    state,
    { gate, runeOrderIndex: 0, runeIndex: 2 },
    { ...deps.value, wildsStoryBeat: true },
  ), false);
  assert.equal(gate.progress, 1);
  assert.equal(state.puzzleProgress["6"], 1);
  assert.equal(state.msg, "THAT MARK STAYS COLD — NO MARK LOST");
  assert.equal(deps.saved.length, 1);
});

test("nearby rune targeting selects the closest unopened sequence rune", () => {
  const state = { hero: { x: 41, y: 40 } };
  const level = {
    w: 10,
    gates: [
      { open: true, runeIndices: [42] },
      { open: false, runeIndices: [22, 43] },
    ],
  };
  assert.deepEqual(findNearbyCryptRune(state, level, 16), {
    gate: level.gates[1],
    runeIndex: 22,
    runeOrderIndex: 0,
    distance: Math.hypot(41 - (2 * 16 + 8), 40 - (2 * 16 + 8)),
  });
});

test("Wilds rune inscriptions are read one fragment at a time and persist their discovery", () => {
  const state = makeState();
  state.hero = { x: 40, y: 40 };
  state.level.gates = [{
    open: false,
    runeClueIndices: [12, 14, 22],
    runeClueTexts: ["FIRST: SEEK THE SUN MARK.", "THEN: SEEK THE EYE MARK.", "LAST: SEEK THE MOON MARK."],
    runeClueRead: [false, false, false],
  }];
  const clue = findNearbyCryptRuneClue(state, state.level, 16);
  assert.ok(clue);
  assert.equal(clue.clueText, "FIRST: SEEK THE SUN MARK.");
  const deps = dependencies();
  let particles = 0;
  assert.equal(readCryptRuneClue(state, clue, {
    ...deps.value,
    spawnParticles: () => { particles += 1; },
  }), true);
  assert.equal(state.level.gates[0].runeClueRead[0], true);
  assert.equal(state.msg, "FIRST: SEEK THE SUN MARK.");
  assert.equal(particles, 1);
  assert.equal(deps.saved.length, 1);
  assert.equal(findNearbyCryptRuneClue(state, state.level, 16), null,
    "reading the nearby fragment prevents it from being offered again");
});

test("solving a Wilds rune seal gives a short story beat", () => {
  const state = makeState();
  const deps = dependencies();
  const gate = { progress: 0, runeOrder: ["sun"], gateIndex: 10, rewardIndex: 18, open: false };
  assert.equal(activateRuneSequence(
    state,
    { gate, runeOrderIndex: 0, runeIndex: 2 },
    { ...deps.value, wildsStoryBeat: true },
  ), true);
  assert.equal(state.msg, "ROOTBOUND WAY OPEN. RELIC STIRS.");
});
