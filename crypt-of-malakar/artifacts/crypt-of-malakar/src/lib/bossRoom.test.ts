import assert from "node:assert/strict";
import { test } from "node:test";
import { GATE_CLOSED } from "./dungeonGates";
import {
  carveConnectedPathAroundBossRoom,
  carveDedicatedBossRoom,
  chooseBossRoomRect,
  isBossRoomSealed,
  isInsideBossRoom,
  type BossRoomRect,
} from "./bossRoom";

function connected(tiles: Uint8Array, width: number, from: { x: number; y: number }, to: { x: number; y: number }) {
  const seen = new Set<number>();
  const queue = [from.y * width + from.x];
  seen.add(queue[0]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % width;
    const y = Math.floor(index / width);
    if (x === to.x && y === to.y) return true;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const next = ny * width + nx;
      if (nx < 0 || ny < 0 || nx >= width || next < 0 || next >= tiles.length ||
        seen.has(next) || tiles[next] === 1 || tiles[next] === GATE_CLOSED) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return false;
}

test("boss arena is isolated behind one gate and remains connected when opened", () => {
  const width = 36;
  const height = 26;
  const tiles = new Uint8Array(width * height).fill(1);
  const scenery = new Uint8Array(width * height);
  const spawn = { x: 5, y: 12 };
  const approach: BossRoomRect = { x: 3, y: 9, w: 7, h: 7 };
  const room: BossRoomRect = { x: 21, y: 7, w: 10, h: 12 };
  for (let x = 3; x <= 10; x++) tiles[12 * width + x] = 0;

  const result = carveDedicatedBossRoom(
    tiles, scenery, width, height, room, approach, spawn,
  );
  assert.ok(result);
  assert.equal(tiles[result.gateIndex], GATE_CLOSED);
  assert.equal(isInsideBossRoom(result, result.bossSpawn.x, result.bossSpawn.y), true);
  assert.equal(isInsideBossRoom(result, result.stairs.x, result.stairs.y), true);
  assert.equal(connected(tiles, width, spawn, result.bossSpawn), false);

  tiles[result.gateIndex] = 0;
  assert.equal(connected(tiles, width, spawn, result.bossSpawn), true);
  assert.equal(isInsideBossRoom(result, 20, 12), false);
});

test("invalid or edge-touching boss room geometry is rejected", () => {
  const width = 28;
  const height = 22;
  const tiles = new Uint8Array(width * height).fill(1);
  const scenery = new Uint8Array(width * height);
  assert.equal(
    carveDedicatedBossRoom(
      tiles, scenery, width, height,
      { x: 22, y: 8, w: 8, h: 8 },
      { x: 3, y: 3, w: 6, h: 6 },
      { x: 5, y: 5 },
    ),
    null,
  );
});

test("new arena reservation avoids the starting room and routes tunnels around it", () => {
  const width = 46;
  const height = 32;
  const rooms: BossRoomRect[] = [
    { x: 5, y: 20, w: 10, h: 6 },
    { x: 4, y: 1, w: 9, h: 7 },
    { x: 12, y: 11, w: 13, h: 5 },
  ];
  const spawn = { x: 10, y: 23 };
  const reserved = chooseBossRoomRect(width, height, rooms, spawn);
  assert.ok(reserved);
  assert.equal(isInsideBossRoom(reserved, spawn.x, spawn.y), false);
  assert.equal(rooms.some((room) =>
    reserved!.x < room.x + room.w && reserved!.x + reserved!.w > room.x &&
    reserved!.y < room.y + room.h && reserved!.y + reserved!.h > room.y
  ), false);

  const tiles = new Uint8Array(width * height).fill(1);
  const scenery = new Uint8Array(width * height);
  const start = { x: 10, y: 23 };
  const end = { x: 30, y: 20 };
  assert.equal(
    carveConnectedPathAroundBossRoom(
      tiles, scenery, width, height, start, end, reserved!,
    ),
    true,
  );
  assert.equal(connected(tiles, width, start, end), true);
  assert.equal(tiles[(reserved!.y + 1) * width + reserved!.x + 1], 1);
});

test("boss visibility follows the relic gate and the kill objective on configured boss floors", () => {
  const base = {
    cryptDepth: 5,
    finalDepth: 10,
    bossAlive: true,
    hasBossRoom: true,
    malakarGateOpen: false,
    stairsUnlocked: false,
  };
  assert.equal(isBossRoomSealed({ ...base, depth: 5 }), true);
  assert.equal(isBossRoomSealed({ ...base, depth: 5, malakarGateOpen: true }), false);
  assert.equal(isBossRoomSealed({ ...base, depth: 4, cryptDepth: 4 }), true);
  assert.equal(isBossRoomSealed({ ...base, depth: 4, cryptDepth: 4, malakarGateOpen: true }), false);
  assert.equal(isBossRoomSealed({ ...base, depth: 8, finalDepth: 8 }), true);
  assert.equal(isBossRoomSealed({ ...base, depth: 8, finalDepth: 8, stairsUnlocked: true }), false);
  assert.equal(isBossRoomSealed({ ...base, depth: 10 }), true);
  assert.equal(isBossRoomSealed({ ...base, depth: 10, stairsUnlocked: true }), false);
  assert.equal(isBossRoomSealed({ ...base, depth: 10, bossAlive: false }), false);
  assert.equal(
    isBossRoomSealed({ ...base, depth: 6, hasBossRoom: false }),
    false,
    "the D6 ordinary floor is no longer Malakar's room in the current catalog",
  );
  assert.equal(isBossRoomSealed({ ...base, depth: 6, cryptDepth: 6 }), true,
    "legacy D6 saves retain their relic-gate behavior");
});
