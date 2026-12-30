export type LootGrid = {
  w: number;
  h: number;
  tiles: ArrayLike<number>;
};

export const LOOT_PICKUP_RADIUS = 20;

export function findGateRewardPosition(
  level: LootGrid,
  rewardIndex: number,
  tileSize = 16,
) {
  if (
    !Number.isInteger(rewardIndex) ||
    rewardIndex < 0 ||
    rewardIndex >= level.w * level.h ||
    rewardIndex >= level.tiles.length ||
    tileSize <= 0 ||
    (level.tiles[rewardIndex] !== 0 && level.tiles[rewardIndex] !== 3)
  ) {
    return null;
  }
  return {
    x: ((rewardIndex % level.w) + 0.5) * tileSize,
    y: (Math.floor(rewardIndex / level.w) + 0.5) * tileSize,
  };
}

export function findWalkableLootPosition(
  level: LootGrid,
  x: number,
  y: number,
  tileSize = 16,
  excludedIndices: readonly number[] = [],
) {
  const { w, h, tiles } = level;
  if (
    w < 1 ||
    h < 1 ||
    tileSize <= 0 ||
    tiles.length < w * h ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return { x, y };
  }

  const startX = Math.max(0, Math.min(w - 1, Math.floor(x / tileSize)));
  const startY = Math.max(0, Math.min(h - 1, Math.floor(y / tileSize)));
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const start = startY * w + startX;
  const excluded = new Set(excludedIndices);
  let readIndex = 0;
  let writeIndex = 0;
  queue[writeIndex++] = start;
  visited[start] = 1;

  const neighbors = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  while (readIndex < writeIndex) {
    const index = queue[readIndex++];
    const tx = index % w;
    const ty = Math.floor(index / w);
    if (tiles[index] !== 1 && !excluded.has(index)) {
      return { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
    }

    for (const [dx, dy] of neighbors) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (visited[next]) continue;
      visited[next] = 1;
      queue[writeIndex++] = next;
    }
  }

  return { x: (startX + 0.5) * tileSize, y: (startY + 0.5) * tileSize };
}

export function isLootWithinPickupRadius(
  heroX: number,
  heroY: number,
  lootX: number,
  lootY: number,
  radius = LOOT_PICKUP_RADIUS,
) {
  const dx = heroX - lootX;
  const dy = heroY - lootY;
  return dx * dx + dy * dy <= radius * radius;
}
