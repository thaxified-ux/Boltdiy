export const CATHEDRAL_SCENERY_WATER = 5;
export const CATHEDRAL_SCENERY_RUNNER = 6;

export type CathedralRoom = { x: number; y: number; w: number; h: number };
export type CathedralOverlayLevel = {
  w: number;
  h: number;
  tiles: ArrayLike<number>;
  scenery: Uint8Array;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  gates?: readonly { gateIndex: number }[];
};

function hashCell(x: number, y: number) {
  let value = Math.imul((x + 1) | 0, 0x45d9f3b) ^
    Math.imul((y + 1) | 0, 0x119de1f3) ^
    0x6a09e667;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

function isProtected(
  level: CathedralOverlayLevel,
  x: number,
  y: number,
  blocked: ReadonlySet<number>,
) {
  const index = y * level.w + x;
  if (blocked.has(index)) return true;
  return Math.hypot(x - level.spawn.x, y - level.spawn.y) < 3.5 ||
    Math.hypot(x - level.stairs.x, y - level.stairs.y) < 3.5;
}

function canDecorate(
  level: CathedralOverlayLevel,
  x: number,
  y: number,
  blocked: ReadonlySet<number>,
) {
  if (x < 1 || y < 1 || x >= level.w - 1 || y >= level.h - 1) return false;
  const index = y * level.w + x;
  const floor = level.tiles[index] === 0 || level.tiles[index] === 3;
  return floor && level.scenery[index] === 0 && !isProtected(level, x, y, blocked);
}

/** Adds walkable, visual-only water and runner markings to a generated Cathedral floor. */
export function addCathedralFloorScenery(
  level: CathedralOverlayLevel,
  rooms: readonly CathedralRoom[],
  random: () => number,
) {
  const blocked = new Set((level.gates ?? []).map((gate) => gate.gateIndex));
  const halls = rooms.filter((room) => room.w >= 12 && room.h >= 7);

  for (const room of halls) {
    const horizontal = room.w >= room.h;
    if (horizontal) {
      const y = room.y + (room.h >> 1);
      for (let x = room.x + 1; x < room.x + room.w - 1; x += 1) {
        if (canDecorate(level, x, y, blocked)) {
          level.scenery[y * level.w + x] = CATHEDRAL_SCENERY_RUNNER;
        }
      }
    } else {
      const x = room.x + (room.w >> 1);
      for (let y = room.y + 1; y < room.y + room.h - 1; y += 1) {
        if (canDecorate(level, x, y, blocked)) {
          level.scenery[y * level.w + x] = CATHEDRAL_SCENERY_RUNNER;
        }
      }
    }
  }

  const poolRooms = rooms
    .filter((room) =>
      room.w >= 7 &&
      room.h >= 6 &&
      Math.hypot(
        room.x + room.w / 2 - level.spawn.x,
        room.y + room.h / 2 - level.spawn.y,
      ) >= 5 &&
      Math.hypot(
        room.x + room.w / 2 - level.stairs.x,
        room.y + room.h / 2 - level.stairs.y,
      ) >= 5
    )
    .slice();
  for (let i = poolRooms.length - 1; i > 0; i -= 1) {
    const swap = Math.floor(random() * (i + 1));
    [poolRooms[i], poolRooms[swap]] = [poolRooms[swap]!, poolRooms[i]!];
  }

  const poolCount = Math.min(3, Math.max(2, Math.floor(rooms.length / 4)));
  for (const room of poolRooms.slice(0, poolCount)) {
    const centerX = room.x + 2 + random() * Math.max(1, room.w - 4);
    const centerY = room.y + 2 + random() * Math.max(1, room.h - 4);
    const radiusX = 1.4 + random() * 1.4;
    const radiusY = 1.2 + random() * 1.2;
    for (
      let y = Math.max(room.y + 1, Math.floor(centerY - radiusY - 1));
      y <= Math.min(room.y + room.h - 2, Math.ceil(centerY + radiusY + 1));
      y += 1
    ) {
      for (
        let x = Math.max(room.x + 1, Math.floor(centerX - radiusX - 1));
        x <= Math.min(room.x + room.w - 2, Math.ceil(centerX + radiusX + 1));
        x += 1
      ) {
        const nx = (x - centerX) / radiusX;
        const ny = (y - centerY) / radiusY;
        const irregularity = ((hashCell(x, y) % 13) - 6) / 32;
        if (nx * nx + ny * ny <= 1 + irregularity && canDecorate(level, x, y, blocked)) {
          level.scenery[y * level.w + x] = CATHEDRAL_SCENERY_WATER;
        }
      }
    }
  }
}
