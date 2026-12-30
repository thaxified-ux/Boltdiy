import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GATE_CLOSED,
  GATE_OPEN,
  RUNE_EYE,
  RUNE_MOON,
  RUNE_SUN,
  addWildsRuneClues,
  placeCryptGate,
} from "./dungeonGates";
import { LOOT_PICKUP_RADIUS } from "./worldLoot";

function reachable(tiles: Uint8Array, width: number, start: number) {
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % width;
    const y = Math.floor(index / width);
    for (const next of [
      y > 0 ? index - width : -1,
      x + 1 < width ? index + 1 : -1,
      y + 1 < tiles.length / width ? index + width : -1,
      x > 0 ? index - 1 : -1,
    ]) {
      if (next < 0 || seen.has(next) || tiles[next] === 1 || tiles[next] === GATE_CLOSED) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

test("a gate is placed at a corridor choke point with its switch reachable from spawn", () => {
  const width = 11;
  const height = 7;
  const tiles = new Uint8Array(width * height).fill(1);
  for (let x = 1; x <= 9; x++) tiles[3 * width + x] = 0;
  const spawn = { x: 1, y: 3 };

  const gate = placeCryptGate(tiles, width, height, spawn, () => 0);

  assert.ok(gate);
  assert.ok(gate.guardianChamber);
  assert.equal(gate.runeIndices.length, 3);
  assert.equal(gate.runeOrder.length, 3);
  assert.equal(new Set(gate.runeIndices).size, 3);
  assert.equal(tiles[gate.gateIndex], GATE_CLOSED);
  const fromSpawn = reachable(tiles, width, spawn.y * width + spawn.x);
  assert.ok(fromSpawn.has(gate.switchIndex));
  assert.ok(gate.runeIndices.every((index) => fromSpawn.has(index)));
  assert.deepEqual(
    gate.runeOrder.map((_, index) => tiles[gate.runeIndices[index]]),
    gate.runeOrder.map((rune) => ({ sun: RUNE_SUN, eye: RUNE_EYE, moon: RUNE_MOON }[rune])),
  );
  const otherSide = gate.orientation === "horizontal"
    ? gate.switchIndex < gate.gateIndex ? gate.gateIndex + 1 : gate.gateIndex - 1
    : gate.switchIndex < gate.gateIndex ? gate.gateIndex + width : gate.gateIndex - width;
  assert.ok(!fromSpawn.has(otherSide));
  assert.ok(!fromSpawn.has(gate.rewardIndex), "the reward should be sealed behind the gate");
  assert.ok(
    Math.hypot(
      gate.rewardIndex % width - gate.switchIndex % width,
      Math.floor(gate.rewardIndex / width) - Math.floor(gate.switchIndex / width),
    ) * 16 > LOOT_PICKUP_RADIUS,
    "the reward should not be collectible from the switch",
  );
  const openedTiles = tiles.slice();
  openedTiles[gate.gateIndex] = GATE_OPEN;
  const behindGate = reachable(
    openedTiles,
    width,
    gate.switchIndex,
  );
  assert.ok(behindGate.has(gate.rewardIndex), "the reward should be reachable after opening");
  assert.notEqual(gate.guardianChamber.spawnIndex, gate.rewardIndex);
  assert.ok(gate.guardianChamber.tileIndices.includes(gate.guardianChamber.spawnIndex));
  assert.ok(gate.guardianChamber.tileIndices.every((index) => behindGate.has(index)));
});

test("a fallback relic alcove keeps its guardian inside the carved chamber", () => {
  const width = 15;
  const height = 13;
  const tiles = new Uint8Array(width * height).fill(1);
  for (let y = 5; y <= 7; y++) {
    for (let x = 1; x <= 3; x++) tiles[y * width + x] = 0;
  }
  tiles[6 * width + 4] = 0;
  const spawn = { x: 1, y: 6 };

  const gate = placeCryptGate(tiles, width, height, spawn, () => 0);

  assert.ok(gate);
  assert.ok(gate.guardianChamber);
  assert.equal(gate.runeIndices.length, 3);
  assert.ok(gate.runeIndices.every((index) => reachable(tiles, width, spawn.y * width + spawn.x).has(index)));
  assert.ok(gate.guardianChamber.tileIndices.length >= 9);
  assert.ok(gate.guardianChamber.tileIndices.includes(gate.guardianChamber.spawnIndex));
  assert.ok(!gate.guardianChamber.tileIndices.includes(gate.gateIndex));
  assert.ok(gate.guardianChamber.tileIndices.every((index) => tiles[index] === 0));
});

test("Wilds rune routes place three reachable story fragments that reveal the order in pieces", () => {
  const width = 20;
  const height = 7;
  const tiles = new Uint8Array(width * height).fill(1);
  for (let x = 1; x <= 18; x += 1) tiles[3 * width + x] = 0;
  const spawn = { x: 1, y: 3 };
  const gate = placeCryptGate(tiles, width, height, spawn, () => 0.5);
  assert.ok(gate);
  assert.equal(addWildsRuneClues(tiles, width, height, spawn, gate, () => 0.5), true);
  assert.equal(gate.runeClueIndices?.length, 3);
  assert.equal(gate.runeClueTexts?.length, 3);
  assert.deepEqual(gate.runeClueTexts?.map((text) => text.split(":")[0]), ["FIRST", "THEN", "LAST"]);
  assert.match(gate.runeClueTexts?.[0] ?? "", /WHERE OLD ROOTS DRINK/);
  assert.match(gate.runeClueTexts?.[1] ?? "", /CROWN THE THORN/);
  assert.match(gate.runeClueTexts?.[2] ?? "", /LEAVE ONE COAL/);
  const clueMark: Record<string, string> = {
    sun: "THE SUN MARK",
    eye: "THE EYE MARK",
    moon: "THE MOON MARK",
  };
  assert.ok(gate.runeClueTexts?.every((text, index) =>
    text.includes(clueMark[gate.runeOrder[index]!] ?? ""),
  ));
  const fromSpawn = reachable(tiles, width, spawn.y * width + spawn.x);
  assert.ok(gate.runeClueIndices?.every((index) => fromSpawn.has(index)));
  assert.ok(gate.runeClueIndices?.every((index) =>
    !gate.runeIndices.includes(index) &&
    !gate.guardianChamber?.tileIndices.includes(index),
  ));
});

test("a gate is not placed when the map has no narrow corridor", () => {
  const width = 7;
  const height = 7;
  const tiles = new Uint8Array(width * height).fill(0);

  assert.equal(placeCryptGate(tiles, width, height, { x: 1, y: 1 }, () => 0), null);
});
