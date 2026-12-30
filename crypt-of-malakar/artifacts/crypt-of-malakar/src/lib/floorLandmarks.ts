import type { FloorLevel } from "./floorHistory";
import { GATE_CLOSED } from "./dungeonGates";

// This catalog is opt-in for new runs, not inferred from the world seed.
export const LANDMARK_CATALOG_VERSION = 1;
export const LANDMARK_PATH = 10;
export const LANDMARK_ENTRANCE = 11;
export const LANDMARK_SHRINE = 12;
export const LANDMARK_MARKET = 13;
export const LANDMARK_APPROACH = 14;

export type FloorLandmark = {
  x: number;
  y: number;
  name: string;
  kind: number;
};

// Each floor has its own material, emblem, and named destinations. These
// decorations never change collision, interactive tiles, or the random stream.
export const FLOOR_IDENTITIES = [
  { names: ["CANDLE STEPS", "CANDLE HALL", "PILGRIM COURT", "AMBER WALK"], stone: "#79674d", light: "#e8c77b", motif: "candle" },
  { names: ["MOON STEPS", "MOON CHAPEL", "SILVER COURT", "LUNAR GALLERY"], stone: "#626e91", light: "#bfcdf2", motif: "moon" },
  { names: ["BONE STEPS", "OSSUARY CHOIR", "BONE MARKET", "RIBBED GALLERY"], stone: "#807b69", light: "#ded5b6", motif: "bone" },
  { names: ["WATCHER STEPS", "EYE SANCTUARY", "MOSAIC COURT", "WATCHER'S WALK"], stone: "#507d7a", light: "#98e1cf", motif: "eye" },
  { names: ["EMBER STEPS", "EMBER CHAPEL", "BRASS BAZAAR", "CINDER AVENUE"], stone: "#91644f", light: "#f3b16f", motif: "ember" },
  { names: ["SEAL VESTIBULE", "LAST VIGIL", "VIGIL COURT", "MALAKAR'S APPROACH"], stone: "#795475", light: "#dfa4dc", motif: "seal" },
  { names: ["DAYLIGHT TRAIL", "SUNFLOWER GROVE", "TRAIL MARKET", "FERN WAY"], stone: "#72875c", light: "#f7df89", motif: "sun" },
  { names: ["BLUEBELL TRAIL", "BLUEBELL SHRINE", "RANGER CAMP", "BROOK WALK"], stone: "#648b92", light: "#b4dcfa", motif: "bell" },
  { names: ["ELDER TRAIL", "ELDER CIRCLE", "MUSHROOM FAIR", "ROOT WALK"], stone: "#8b7469", light: "#edbec9", motif: "mushroom" },
  { names: ["BRIAR TRAIL", "THORN CHAPEL", "WARDEN CAMP", "THORNLORD'S APPROACH"], stone: "#677c70", light: "#c9e4ad", motif: "thorn" },
] as const;

/** Paint connected, walkable approaches without carving or relocating anything. */
export function decorateFloorLandmarks(level: FloorLevel, depth: number) {
  const identity = FLOOR_IDENTITIES[depth - 1];
  if (!identity) return;
  const { w, h, tiles, scenery, spawn, stairs } = level;
  const start = spawn.y * w + spawn.x;
  // Closed puzzle gates remain barriers. No paving suggests a shortcut through
  // their walls or reveals their optional guardian chamber.
  const parent = new Int32Array(tiles.length).fill(-1);
  parent[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % w, y = Math.floor(i / w);
    for (const [nx, ny] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]) {
      const next = ny * w + nx;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h ||
        parent[next] !== -1 || tiles[next] === 1 || tiles[next] === GATE_CLOSED) continue;
      parent[next] = i;
      queue.push(next);
    }
  }
  const anchors: FloorLandmark[] = [{
    ...spawn, name: identity.names[0], kind: LANDMARK_ENTRANCE,
  }];
  for (const [tile, name, kind] of [
    [5, identity.names[1], LANDMARK_SHRINE],
    [7, identity.names[2], LANDMARK_MARKET],
  ] as const) {
    // The furthest existing shrine makes the hall a useful second destination.
    const index = queue.filter(i => tiles[i] === tile).at(-1);
    if (index !== undefined) anchors.push({
      x: index % w, y: Math.floor(index / w), name, kind,
    });
  }
  const exit = stairs.y * w + stairs.x;
  if (parent[exit] !== -1) anchors.push({
    ...stairs, name: identity.names[3], kind: LANDMARK_APPROACH,
  });
  const plain = (i: number) => tiles[i] === 0 || tiles[i] === 3;
  for (const anchor of anchors) {
    let i = anchor.y * w + anchor.x;
    while (i !== start) {
      if (plain(i)) scenery[i] = LANDMARK_PATH;
      i = parent[i];
    }
  }
  for (const anchor of anchors) {
    // Keep the entrance marker to a short 3-by-3 stepping-stone group. A larger
    // radius made the spawn room look like a repeated 5-by-5 tile grid.
    const rx = anchor.kind === LANDMARK_SHRINE ? 1 :
      anchor.kind === LANDMARK_ENTRANCE ? 1 : 2;
    const ry = anchor.kind === LANDMARK_SHRINE ? 3 :
      anchor.kind === LANDMARK_ENTRANCE ? 1 : 2;
    const local = [anchor.y * w + anchor.x];
    const seen = new Set(local);
    for (let head = 0; head < local.length; head++) {
      const i = local[head], x = i % w, y = Math.floor(i / w);
      if (plain(i)) scenery[i] = anchor.kind;
      for (const [nx, ny] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]) {
        const next = ny * w + nx;
        if (nx < 1 || nx >= w - 1 || ny < 1 || ny >= h - 1 ||
          Math.abs(nx - anchor.x) > rx || Math.abs(ny - anchor.y) > ry ||
          parent[next] === -1 || seen.has(next) ||
          tiles[next] === 1 || tiles[next] === GATE_CLOSED) continue;
        seen.add(next);
        local.push(next);
      }
    }
  }
  level.landmarks = anchors;
}

export function nearbyFloorLandmark(level: FloorLevel, x: number, y: number) {
  return level.landmarks?.filter(anchor =>
    Math.abs(anchor.x - x) <= 2 && Math.abs(anchor.y - y) <= 2,
  ).sort((a, b) =>
    Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
  )[0];
}
