import assert from "node:assert/strict";
import { test } from "node:test";
import { GATE_CLOSED, placeCryptGate } from "./dungeonGates";
import {
  createBossAntechamber,
  createDedicatedBossLevel,
  createPureBossArenaLevel,
  finalDepthForMapCatalog,
  malakarDepthForMapCatalog,
} from "./bossLevels";
import { captureFloor, isValidFloorSnapshot, STAIRS_UP } from "./floorHistory";
import { isInsideBossRoom } from "./bossRoom";
import { bossRoomProps } from "./bossRoomDetails";
import { isSolidWorldTile } from "./render/worldTiles";

test("v6 boss floors separate a safe one-shrine antechamber from a boss-only arena", () => {
  for (const [depth, kind] of [[4, "malakar"], [8, "thornlord"]] as const) {
    const antechamber = createBossAntechamber(depth, kind);
    assert.equal(antechamber.stairsKillGoal, 0);
    assert.equal(antechamber.stairsTargetKilled, true);
    assert.equal(antechamber.tiles.filter((tile) => tile === 5).length, 1);
    assert.equal(antechamber.bossDoor?.bossKind, kind);
    assert.equal(antechamber.tiles[
      antechamber.bossDoor!.y * antechamber.w + antechamber.bossDoor!.x
    ], GATE_CLOSED);

    const arena = createPureBossArenaLevel(depth, 6);
    assert.ok(arena?.bossRoom);
    assert.equal(arena!.gates.length, 0);
    assert.equal(arena!.stairsKillGoal, 0);
    assert.equal(arena!.stairsUnlocked, true);
    assert.deepEqual(arena!.spawn, arena!.stairs);
    assert.equal(arena!.tiles[
      arena!.bossRoom!.gateIndex
    ], 0, "the boss door is already open from inside the arena");
  }
  assert.equal(createPureBossArenaLevel(4, 5), null);
});

test("v7 boss arenas add their area-specific style and blocking ruin props", () => {
  for (const [depth, style] of [
    [4, "malakar"],
    [8, "thornlord"],
    [12, "reaper"],
  ] as const) {
    const level = createPureBossArenaLevel(depth, 7)!;
    assert.equal(level.bossRoomStyle, style);
    const solids = bossRoomProps(level.bossRoom!, style).filter((prop) => prop.solid);
    if (style !== "reaper") assert.ok(solids.length >= 7);
    for (const prop of solids) {
      for (let y = prop.y; y < prop.y + prop.h; y += 1) {
        for (let x = prop.x; x < prop.x + prop.w; x += 1) {
          assert.equal(level.tiles[y * level.w + x], 1);
          assert.equal(isSolidWorldTile(level, x, y), true);
        }
      }
    }
    assert.notEqual(
      level.tiles[level.spawn.y * level.w + level.spawn.x],
      1,
      "the arena entrance remains clear",
    );
  }
  assert.equal(createPureBossArenaLevel(4, 6)!.bossRoomStyle, undefined);
  const reaperArena = createPureBossArenaLevel(12, 7)!;
  assert.equal(reaperArena.w, 44);
  assert.equal(reaperArena.h, 30);
  assert.ok(reaperArena.scenery.includes(5), "the flooded arena has water pools");
  assert.ok(reaperArena.scenery.includes(6), "the flooded arena has a central carpet");
});

function canReach(
  level: NonNullable<ReturnType<typeof createDedicatedBossLevel>>,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const seen = new Uint8Array(level.tiles.length);
  const start = from.y * level.w + from.x;
  const end = to.y * level.w + to.x;
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    if (index === end) return true;
    const x = index % level.w;
    const y = Math.floor(index / level.w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      const next = ny * level.w + nx;
      if (seen[next] || level.tiles[next] === 1 || level.tiles[next] === GATE_CLOSED) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

test("new and legacy boss floors are repeatable and keep their boss-room gates", () => {
  const cases = [
    { depth: 4, version: 5 },
    { depth: 8, version: 5 },
    { depth: 5, version: 4 },
    { depth: 10, version: 4 },
    { depth: 6, version: 3 },
    { depth: 10, version: 3 },
  ];
  for (const { depth, version } of cases) {
    const first = createDedicatedBossLevel(depth, 3, version);
    const second = createDedicatedBossLevel(depth, 3, version);
    assert.ok(first && second);
    assert.deepEqual(Array.from(first.tiles), Array.from(second.tiles));
    assert.deepEqual(first.bossRoom, second.bossRoom);
    assert.equal(first.tiles[first.spawn.y * first.w + first.spawn.x], STAIRS_UP);
    assert.equal(first.tiles[first.bossRoom.gateIndex], GATE_CLOSED);
    assert.equal(first.tiles[first.bossRoom.bossSpawn.y * first.w + first.bossRoom.bossSpawn.x], 0);
    assert.equal(first.tiles[first.stairs.y * first.w + first.stairs.x], 0);

    const gateX = first.bossRoom.gateIndex % first.w;
    const gateY = Math.floor(first.bossRoom.gateIndex / first.w);
    const outside = gateX === first.bossRoom.x
      ? { x: gateX - 1, y: gateY }
      : { x: gateX + 1, y: gateY };
    assert.equal(canReach(first, first.spawn, outside), true, `depth ${depth} entrance reaches boss gate`);
    assert.equal(canReach(first, first.spawn, first.bossRoom.bossSpawn), false, `depth ${depth} gate seals boss`);
    first.tiles[first.bossRoom.gateIndex] = 0;
    assert.equal(canReach(first, first.spawn, first.bossRoom.bossSpawn), true, `depth ${depth} boss path opens`);

    const snapshot = captureFloor({
      level: second,
      enemies: [],
      loot: [],
      explored: new Uint8Array(second.tiles.length),
      bossAlive: false,
      merchantStocks: {},
    });
    assert.equal(isValidFloorSnapshot(snapshot), true);
  }

  const malakar = createDedicatedBossLevel(4, 3, 5)!;
  const thornlord = createDedicatedBossLevel(8, 3, 5)!;
  assert.equal(malakarDepthForMapCatalog(3), 6, "older maps keep Malakar on D6");
  assert.equal(malakarDepthForMapCatalog(4), 5, "legacy catalog 4 keeps Malakar on D5");
  assert.equal(malakarDepthForMapCatalog(5), 4, "new maps place Malakar on D4");
  assert.equal(finalDepthForMapCatalog(5), 12);
  assert.equal(finalDepthForMapCatalog(7), 12);
  assert.equal(finalDepthForMapCatalog(4), 10);
  assert.notDeepEqual(
    { w: malakar.w, h: malakar.h, tiles: Array.from(malakar.tiles) },
    { w: thornlord.w, h: thornlord.h, tiles: Array.from(thornlord.tiles) },
  );
});

test("dedicated boss floors follow the selected map catalog", () => {
  assert.ok(createDedicatedBossLevel(4, 3, 5));
  assert.ok(createDedicatedBossLevel(8, 3, 5));
  assert.equal(createDedicatedBossLevel(5, 3, 5), null);
  assert.ok(createDedicatedBossLevel(5, 3, 4));
  assert.ok(createDedicatedBossLevel(10, 3, 4));
  assert.ok(createDedicatedBossLevel(6, 3, 3));
  assert.ok(createDedicatedBossLevel(10, 3, 3));
  assert.equal(createDedicatedBossLevel(7, 3, 5), null);
  assert.equal(createDedicatedBossLevel(11, 3, 5), null);
});

test("the new D4 bait chest and trap elites stay outside the sealed boss arena", () => {
  const level = createDedicatedBossLevel(4, 3, 5)!;
  const gate = placeCryptGate(level.tiles, level.w, level.h, level.spawn, () => 0.5);
  assert.ok(gate);
  assert.notEqual(gate.gateIndex, level.bossRoom!.gateIndex);
  const rewardX = gate.rewardIndex % level.w;
  const rewardY = Math.floor(gate.rewardIndex / level.w);
  assert.equal(isInsideBossRoom(level.bossRoom, rewardX, rewardY), false);
  assert.ok(gate.guardianChamber?.tileIndices.every((index) =>
    !isInsideBossRoom(level.bossRoom, index % level.w, Math.floor(index / level.w)),
  ));
});
