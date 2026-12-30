import { TILE } from "./constants";
import type { Theme } from "./types";

type DecorLevel = {
  w: number;
  h: number;
  tiles: ArrayLike<number>;
  spawn?: { x: number; y: number };
};

/**
 * The first crypt floors share stone art, so each gets its own colour and
 * floor-level props: candlelit steps, moonlit water, then an ossuary.
 */
export const CRYPT_FLOOR_LOOKS: Partial<Record<number, Partial<Theme>>> = {
  1: {
    grade: { rgb: [255, 170, 88], alpha: 0.7 },
    decor: "candles",
    floor1: "#75654f", floor2: "#6a5b47", floorHi: "#978363",
    wallLit: "#8b7759", wallDark: "#43382a", wallTop: "#b39b75", crack: "#54472f",
    bg: "#2b241b",
  },
  2: {
    grade: { rgb: [84, 148, 240], alpha: 0.6 },
    decor: "moonwater",
    floor1: "#4d6685", floor2: "#455c79", floorHi: "#6f8db2",
    wallLit: "#5d7ba3", wallDark: "#26364f", wallTop: "#8eaed6", crack: "#324763",
    bg: "#18243a", mote: "#9cc4f0",
  },
  3: {
    grade: { rgb: [226, 112, 176], alpha: 0.6 },
    decor: "bones",
    floor1: "#6b566c", floor2: "#604d62", floorHi: "#8d7390",
    wallLit: "#7f6582", wallDark: "#3b2b40", wallTop: "#ad8fb0", crack: "#4c3a50",
    bg: "#291d2d", mote: "#d9c3a4",
  },
};

function hash(x: number, y: number, salt: number) {
  let value = Math.imul(x + 1, 0x45d9f3b) ^ Math.imul(y + 1, 0x119de1f3) ^ salt;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

export type CryptDecorPlacement = { x: number; y: number; spot: "wall" | "open" };

/** Props sit only on plain floor; stairs, runes, switches and gates stay clear. */
export function getCryptDecorPlacements(level: DecorLevel): CryptDecorPlacement[] {
  const tileAt = (x: number, y: number) => level.tiles[y * level.w + x];
  const placements: CryptDecorPlacement[] = [];
  for (let y = 1; y < level.h - 1; y += 1) {
    for (let x = 1; x < level.w - 1; x += 1) {
      if (tileAt(x, y) !== 0) continue;
      if (level.spawn && Math.hypot(x - level.spawn.x, y - level.spawn.y) < 2) continue;
      if (tileAt(x, y - 1) === 1) {
        if (hash(x, y, 0x2f61) % 100 < 24) placements.push({ x, y, spot: "wall" });
      } else if (
        [[-1, 0], [1, 0], [0, 1]].every(([dx, dy]) => tileAt(x + dx, y + dy) === 0) &&
        hash(x, y, 0x71c3) % 100 < 6
      ) placements.push({ x, y, spot: "open" });
    }
  }
  return placements;
}

/** Draws at the painted surface's double resolution, after the colour grade. */
export function drawCryptFloorDecor(
  ctx: CanvasRenderingContext2D,
  level: DecorLevel,
  decor: NonNullable<Theme["decor"]>,
) {
  for (const { x, y, spot } of getCryptDecorPlacements(level)) {
    const px = x * TILE * 2;
    const py = y * TILE * 2;
    const variant = hash(x, y, 0x9b) % 3;
    const rect = (dx: number, dy: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(px + dx, py + dy, w, h);
    };
    const pool = (cx: number, cy: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(px + cx, py + cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    if (decor === "candles") {
      if (spot === "open") {
        // Old wax spilled over the paving.
        pool(15, 17, 9, 5, "rgba(214,184,128,0.22)");
        pool(19, 15, 4, 3, "rgba(232,207,150,0.26)");
        continue;
      }
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const glow = ctx.createRadialGradient(px + 16, py + 6, 2, px + 16, py + 6, 30);
      glow.addColorStop(0, "rgba(255,176,84,0.42)");
      glow.addColorStop(1, "rgba(255,150,60,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(px - 16, py - 26, 64, 64);
      ctx.restore();
      pool(16, 15, 11, 3, "#8c7348");
      for (const [dx, height] of variant === 0
        ? [[8, 7], [14, 11], [20, 5]]
        : variant === 1 ? [[11, 10], [18, 6]] : [[9, 5], [14, 8], [20, 10]]) {
        rect(dx, 15 - height, 4, height, "#e6cf96");
        rect(dx + 3, 15 - height, 1, height, "#b5965c");
        rect(dx + 1, 11 - height, 2, 4, "#ffb84d");
        rect(dx + 1, 12 - height, 1, 2, "#fff1b8");
      }
    } else if (decor === "moonwater") {
      const ry = spot === "wall" ? 5 : 8;
      const cy = spot === "wall" ? 8 : 16;
      pool(16, cy, 13, ry, "rgba(18,40,76,0.72)");
      pool(16, cy, 11, ry - 2, "rgba(56,104,164,0.62)");
      rect(8 + variant * 3, cy - 1, 8, 1, "rgba(206,230,255,0.75)");
      rect(14 + variant * 2, cy + 2, 5, 1, "rgba(170,208,250,0.5)");
      if (spot === "open") {
        // A crescent reflected in the water.
        pool(20, cy - 2, 3, 3, "rgba(226,240,255,0.85)");
        pool(21.5, cy - 3, 2.6, 2.6, "rgba(56,104,164,1)");
      }
    } else {
      const bone = "#c9b896";
      const shade = "#80705f";
      if (spot === "wall") {
        pool(16, 15, 12, 3, "rgba(20,12,22,0.5)");
        for (const dx of variant === 1 ? [6, 17] : [5, 13, 21]) {
          rect(dx, 6, 7, 6, bone);
          rect(dx + 1, 12, 5, 2, bone);
          rect(dx + 1, 8, 2, 2, "#2c1d2c");
          rect(dx + 4, 8, 2, 2, "#2c1d2c");
          rect(dx, 11, 1, 1, shade);
          rect(dx + 6, 6, 1, 6, shade);
        }
      } else {
        rect(8, 15, 13, 2, shade);
        rect(8, 14, 13, 1, bone);
        rect(7, 13, 2, 4, bone);
        rect(20, 13, 2, 4, bone);
        if (variant) rect(14, 20, 8, 1, bone);
      }
    }
  }
}
