import { GATE_CLOSED } from "./dungeonGates";

export type BossRoomRect = { x: number; y: number; w: number; h: number };

export type BossRoomLayout = BossRoomRect & {
  gateIndex: number;
  bossSpawn: { x: number; y: number };
  stairs: { x: number; y: number };
};

type Point = { x: number; y: number };

type EntranceSide = "left" | "right" | "top" | "bottom";

export function chooseBossRoomRect(
  width: number,
  height: number,
  existingRooms: BossRoomRect[],
  spawn: Point,
): BossRoomRect | null {
  const roomW = 11;
  const roomH = 9;
  const candidates: BossRoomRect[] = [];
  for (const x of [1, width - roomW - 1]) {
    for (const y of [1, height - roomH - 1]) {
      const candidate = { x, y, w: roomW, h: roomH };
      if (isInside(candidate, spawn)) continue;
      if (existingRooms.some((room) =>
        candidate.x < room.x + room.w &&
        candidate.x + candidate.w > room.x &&
        candidate.y < room.y + room.h &&
        candidate.y + candidate.h > room.y
      )) continue;
      candidates.push(candidate);
    }
  }
  candidates.sort((a, b) => {
    const aCenter = center(a);
    const bCenter = center(b);
    return Math.hypot(bCenter.x - spawn.x, bCenter.y - spawn.y) -
      Math.hypot(aCenter.x - spawn.x, aCenter.y - spawn.y);
  });
  return candidates[0] ?? null;
}

export function carveConnectedPathAroundBossRoom(
  tiles: Uint8Array,
  scenery: Uint8Array,
  width: number,
  height: number,
  start: Point,
  end: Point,
  blocked: BossRoomRect,
): boolean {
  const size = width * height;
  const startIndex = start.y * width + start.x;
  const endIndex = end.y * width + end.x;
  if (
    tiles.length !== size || scenery.length !== size ||
    startIndex < 0 || endIndex < 0 ||
    startIndex >= size || endIndex >= size ||
    isInside(blocked, start) || isInside(blocked, end)
  ) return false;

  const parents = new Int32Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIndex;
  parents[startIndex] = startIndex;
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  while (head < tail && parents[endIndex] === -1) {
    const index = queue[head++];
    const x = index % width;
    const y = Math.floor(index / width);
    for (const [dx, dy] of directions) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
      if (isInside(blocked, { x: nx, y: ny })) continue;
      const next = ny * width + nx;
      if (parents[next] !== -1) continue;
      parents[next] = index;
      queue[tail++] = next;
    }
  }
  if (parents[endIndex] === -1) return false;

  let index = endIndex;
  while (index !== startIndex) {
    const x = index % width;
    const y = Math.floor(index / width);
    tiles[index] = 0;
    scenery[index] = 0;
    index = parents[index];
  }
  tiles[startIndex] = 0;
  scenery[startIndex] = 0;
  return true;
}

function center(room: BossRoomRect): Point {
  return { x: room.x + (room.w >> 1), y: room.y + (room.h >> 1) };
}

function isInside(room: BossRoomRect, point: Point): boolean {
  return point.x >= room.x && point.x < room.x + room.w &&
    point.y >= room.y && point.y < room.y + room.h;
}

function carvePath(
  tiles: Uint8Array,
  scenery: Uint8Array,
  width: number,
  height: number,
  start: Point,
  end: Point,
  horizontalFirst: boolean,
) {
  const carve = (x: number, y: number) => {
    if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return;
    const index = y * width + x;
    tiles[index] = 0;
    scenery[index] = 0;
  };
  const walkX = (fromX: number, toX: number, y: number) => {
    const step = fromX <= toX ? 1 : -1;
    for (let x = fromX; ; x += step) {
      carve(x, y);
      if (x === toX) break;
    }
  };
  const walkY = (fromY: number, toY: number, x: number) => {
    const step = fromY <= toY ? 1 : -1;
    for (let y = fromY; ; y += step) {
      carve(x, y);
      if (y === toY) break;
    }
  };

  if (horizontalFirst) {
    walkX(start.x, end.x, start.y);
    walkY(start.y, end.y, end.x);
  } else {
    walkY(start.y, end.y, start.x);
    walkX(start.x, end.x, end.y);
  }
}

/**
 * Turns the terminal generated chamber into an isolated boss arena. The only
 * opening is a closed gate facing the approach corridor; its tile is opened
 * by the game when that boss room's progression requirement is met.
 */
export function carveDedicatedBossRoom(
  tiles: Uint8Array,
  scenery: Uint8Array,
  width: number,
  height: number,
  room: BossRoomRect,
  approachRoom: BossRoomRect,
  spawn: Point,
): BossRoomLayout | null {
  if (
    room.x < 1 || room.y < 1 || room.w < 5 || room.h < 5 ||
    room.x + room.w >= width || room.y + room.h >= height ||
    tiles.length !== width * height || scenery.length !== width * height
  ) return null;

  const roomCenter = center(room);
  let source = center(approachRoom);
  if (isInside(room, source)) source = spawn;

  const candidates: Array<{ side: EntranceSide; distance: number }> = [];
  if (source.x < room.x) candidates.push({ side: "left", distance: room.x - source.x });
  if (source.x >= room.x + room.w) {
    candidates.push({ side: "right", distance: source.x - (room.x + room.w - 1) });
  }
  if (source.y < room.y) candidates.push({ side: "top", distance: room.y - source.y });
  if (source.y >= room.y + room.h) {
    candidates.push({ side: "bottom", distance: source.y - (room.y + room.h - 1) });
  }
  if (!candidates.length) {
    if (spawn.x < room.x) candidates.push({ side: "left", distance: room.x - spawn.x });
    if (spawn.x >= room.x + room.w) {
      candidates.push({ side: "right", distance: spawn.x - (room.x + room.w - 1) });
    }
    if (spawn.y < room.y) candidates.push({ side: "top", distance: room.y - spawn.y });
    if (spawn.y >= room.y + room.h) {
      candidates.push({ side: "bottom", distance: spawn.y - (room.y + room.h - 1) });
    }
    source = spawn;
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.distance - b.distance);
  const side = candidates[0].side;

  let gateX = roomCenter.x;
  let gateY = roomCenter.y;
  let outside: Point;
  if (side === "left") {
    gateX = room.x;
    outside = { x: room.x - 1, y: gateY };
  } else if (side === "right") {
    gateX = room.x + room.w - 1;
    outside = { x: room.x + room.w, y: gateY };
  } else if (side === "top") {
    gateY = room.y;
    outside = { x: gateX, y: room.y - 1 };
  } else {
    gateY = room.y + room.h - 1;
    outside = { x: gateX, y: room.y + room.h };
  }

  carvePath(
    tiles,
    scenery,
    width,
    height,
    source,
    outside,
    side === "left" || side === "right",
  );

  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const index = y * width + x;
      const border = x === room.x || x === room.x + room.w - 1 ||
        y === room.y || y === room.y + room.h - 1;
      tiles[index] = border ? 1 : 0;
      scenery[index] = 0;
    }
  }
  const gateIndex = gateY * width + gateX;
  tiles[gateIndex] = GATE_CLOSED;

  let stair: Point;
  if (side === "left") stair = { x: room.x + room.w - 2, y: roomCenter.y };
  else if (side === "right") stair = { x: room.x + 1, y: roomCenter.y };
  else if (side === "top") stair = { x: roomCenter.x, y: room.y + room.h - 2 };
  else stair = { x: roomCenter.x, y: room.y + 1 };

  return {
    ...room,
    gateIndex,
    bossSpawn: roomCenter,
    stairs: stair,
  };
}

export function isInsideBossRoom(
  room: BossRoomRect | undefined,
  tileX: number,
  tileY: number,
): boolean {
  return Boolean(
    room &&
    tileX > room.x && tileX < room.x + room.w - 1 &&
    tileY > room.y && tileY < room.y + room.h - 1,
  );
}

export function isBossRoomSealed(input: {
  depth: number;
  cryptDepth: number;
  finalDepth: number;
  bossAlive: boolean;
  hasBossRoom: boolean;
  malakarGateOpen: boolean;
  stairsUnlocked: boolean;
}): boolean {
  if (!input.bossAlive) return false;
  if (input.hasBossRoom && input.depth === input.finalDepth) {
    return !input.stairsUnlocked;
  }
  return input.depth === input.cryptDepth && !input.malakarGateOpen;
}
