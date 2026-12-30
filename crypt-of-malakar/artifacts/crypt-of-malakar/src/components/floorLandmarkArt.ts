import {
  FLOOR_IDENTITIES, LANDMARK_PATH, LANDMARK_ENTRANCE,
  LANDMARK_SHRINE, LANDMARK_MARKET, LANDMARK_APPROACH,
} from "../lib/floorLandmarks";
import type { FloorLevel } from "../lib/floorHistory";
import { getAreaThemeKey, NEW_AREA_LAYOUT_VERSION } from "../lib/areaDefinitions";

/** Low-profile inlays: no tall props hiding enemies, loot, stairs, or runes. */
export function drawFloorLandmark(
  ctx: CanvasRenderingContext2D, level: FloorLevel, depth: number,
  x: number, y: number, sx: number, sy: number,
  mapCatalogVersion = NEW_AREA_LAYOUT_VERSION,
) {
  const i = y * level.w + x;
  const kind = level.scenery[i];
  const art = FLOOR_IDENTITIES[depth - 1];
  if (!art || kind < LANDMARK_PATH || kind > LANDMARK_APPROACH ||
    (level.tiles[i] !== 0 && level.tiles[i] !== 3)) return;
  if (kind === LANDMARK_ENTRANCE) {
    const entrance = level.landmarks?.find(anchor => anchor.kind === LANDMARK_ENTRANCE) ??
      level.spawn;
    if (entrance && (Math.abs(x - entrance.x) > 1 || Math.abs(y - entrance.y) > 1)) return;
  }
  const rect = (dx: number, dy: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(sx + dx, sy + dy, w, h);
  };
  if (kind === LANDMARK_PATH) {
    // Broken paving leaves grass/crypt stone visible between the slabs.
    rect(4, 5, 8, 6, art.stone);
    rect(5, 5, 6, 1, art.light);
     rect(8, 6, 1, 5,
       getAreaThemeKey(depth, mapCatalogVersion) === "wilds" ? "#53724c" : "#4a5361");
    return;
  }
  if (kind === LANDMARK_ENTRANCE) {
    // Use a small inlaid marker, not a full tile frame. Several framed tiles
    // side by side read as a broken-looking checkerboard on the phone display.
    rect(5, 11, 6, 2, art.stone);
  } else {
    rect(1, 1, 14, 14, art.stone);
  }
  if (kind === LANDMARK_MARKET) {
    // Checkered courtyard.
    rect(2, 2, 5, 5, art.light);
    rect(9, 9, 5, 5, art.light);
  } else if (kind === LANDMARK_SHRINE) {
    // A runner of paired borders draws the eye down the shrine hall.
    rect(1, 0, 2, 16, art.light);
    rect(13, 0, 2, 16, art.light);
  } else if (kind === LANDMARK_APPROACH) {
    // Repeated transverse ribs distinguish the exit/boss approach.
    rect(1, 2, 14, 2, art.light);
    rect(1, 12, 14, 2, art.light);
  }
  if ((x + y) % 2 !== 0 || kind === LANDMARK_MARKET) return;
  const c = art.light;
  switch (art.motif) {
    case "candle":
      rect(7, 7, 2, 5, c); rect(6, 12, 4, 1, c);
      rect(7, 4, 2, 2, "#ffe9af"); break;
    case "moon":
      rect(5, 5, 6, 6, c); rect(8, 4, 4, 5, art.stone); break;
    case "bone":
      rect(5, 7, 6, 2, c); rect(4, 6, 2, 4, c); rect(10, 6, 2, 4, c); break;
    case "eye":
      rect(4, 7, 8, 3, c); rect(6, 5, 4, 7, c);
      rect(7, 7, 2, 3, art.stone); break;
    case "ember":
      rect(6, 7, 5, 5, c); rect(7, 4, 2, 5, c);
      rect(4, 8, 2, 3, c); break;
    case "seal":
      rect(5, 5, 6, 1, c); rect(5, 10, 6, 1, c);
      rect(5, 6, 1, 4, c); rect(10, 6, 1, 4, c);
      rect(7, 7, 2, 2, c); break;
    case "sun":
      rect(6, 6, 4, 4, c); rect(7, 3, 2, 2, c);
      rect(7, 11, 2, 2, c); rect(3, 7, 2, 2, c); rect(11, 7, 2, 2, c); break;
    case "bell":
      rect(7, 4, 2, 2, c); rect(6, 6, 4, 4, c);
      rect(5, 10, 6, 1, c); rect(7, 12, 2, 1, c); break;
    case "mushroom":
      rect(5, 5, 6, 2, c); rect(4, 7, 8, 2, c);
      rect(7, 9, 2, 4, c); break;
    case "thorn":
      rect(7, 4, 2, 9, c); rect(4, 6, 3, 2, c);
      rect(9, 9, 3, 2, c); rect(4, 4, 1, 3, c); rect(11, 7, 1, 3, c); break;
  }
}
