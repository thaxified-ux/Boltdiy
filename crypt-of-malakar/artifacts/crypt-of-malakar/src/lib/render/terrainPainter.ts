import { createRenderSurface } from "./cache";
import { TILE } from "./constants";

/** Everything here draws on the painted floor, which holds two pixels per world pixel. */
const CELL = TILE * 2;

export type TerrainGrid = { w: number; h: number };
type TileTest = (x: number, y: number) => boolean;
type Rgba = readonly [number, number, number, number];

export function terrainHash(x: number, y: number, salt = 0) {
  let value = Math.imul((x + 1) | 0, 0x45d9f3b) ^ Math.imul((y + 1) | 0, 0x119de1f3) ^ salt;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

/** Smooth value noise from 0 to 1; `size` is the width of one bump in pixels. */
export function terrainNoise(x: number, y: number, size: number, salt = 0) {
  const gx = Math.floor(x / size);
  const gy = Math.floor(y / size);
  let tx = x / size - gx;
  let ty = y / size - gy;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const at = (dx: number, dy: number) => terrainHash(gx + dx, gy + dy, salt) / 0xffffffff;
  const top = at(0, 0) * (1 - tx) + at(1, 0) * tx;
  const bottom = at(0, 1) * (1 - tx) + at(1, 1) * tx;
  return top * (1 - ty) + bottom * ty;
}

const CORNER = 15;

/** How far a pixel lies inside a tile region, with rounded outer corners. */
function depthInRegion(inside: TileTest, tx: number, ty: number, u: number, v: number) {
  const near = CELL / 2;
  const right = u >= near;
  const down = v >= near;
  const du = right ? CELL - 1 - u : u;
  const dv = down ? CELL - 1 - v : v;
  const sx = tx + (right ? 1 : -1);
  const sy = ty + (down ? 1 : -1);
  const openX = !inside(sx, ty);
  const openY = !inside(tx, sy);
  if (openX && openY) {
    if (du < CORNER && dv < CORNER) return CORNER - Math.hypot(CORNER - du, CORNER - dv);
    return Math.min(du, dv);
  }
  if (openX) return du;
  if (openY) return dv;
  return inside(sx, sy) ? near : Math.hypot(du, dv);
}

/** Paints a region of tiles pixel by pixel so its outline can wander. */
function paintRegion(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  inside: TileTest,
  shade: (depth: number, x: number, y: number) => Rgba | null,
) {
  let tile: ReturnType<typeof createRenderSurface> | null = null;
  // The world beyond the map continues whatever touches its border.
  const test: TileTest = (x, y) => inside(
    Math.max(0, Math.min(grid.w - 1, x)),
    Math.max(0, Math.min(grid.h - 1, y)),
  );
  for (let ty = 0; ty < grid.h; ty += 1) {
    for (let tx = 0; tx < grid.w; tx += 1) {
      if (!inside(tx, ty)) continue;
      tile ??= createRenderSurface(ctx.canvas, CELL, CELL);
      const image = tile.context.createImageData(CELL, CELL);
      for (let v = 0; v < CELL; v += 1) {
        for (let u = 0; u < CELL; u += 1) {
          const color = shade(depthInRegion(test, tx, ty, u, v), tx * CELL + u, ty * CELL + v);
          if (!color) continue;
          const offset = (v * CELL + u) * 4;
          image.data[offset] = color[0];
          image.data[offset + 1] = color[1];
          image.data[offset + 2] = color[2];
          image.data[offset + 3] = color[3];
        }
      }
      tile.context.putImageData(image, 0, 0);
      ctx.drawImage(tile.canvas, tx * CELL, ty * CELL);
    }
  }
}

const LAKE = {
  sand: [198, 178, 122, 255],
  wetSand: [146, 126, 84, 255],
  foam: [196, 228, 218, 255],
  shades: [
    [92, 168, 176, 255],
    [66, 141, 160, 255],
    [50, 116, 143, 255],
    [40, 95, 126, 255],
  ],
} as const satisfies Record<string, Rgba | readonly Rgba[]>;

/** A lake with a sandy shore, a line of foam and water that deepens inwards. */
export function paintLake(ctx: CanvasRenderingContext2D, grid: TerrainGrid, isWater: TileTest) {
  paintRegion(ctx, grid, isWater, (rawDepth, x, y) => {
    const depth = rawDepth - terrainNoise(x, y, 11, 0x31) * 6;
    if (depth < 0) return null;
    if (depth < 3.2) return LAKE.sand;
    if (depth < 4.4) return LAKE.wetSand;
    if (depth < 5.6) return LAKE.foam;
    const wave = terrainNoise(x * 0.55, y * 1.6, 9, 0x77) - 0.5;
    const level = Math.min(3, Math.max(0, Math.floor((depth - 5) / 4 + wave * 1.5)));
    return LAKE.shades[level]!;
  });
}

/** Clear, shallow water that leaves the cathedral paving visible beneath it. */
export function paintFlood(ctx: CanvasRenderingContext2D, grid: TerrainGrid, isWater: TileTest) {
  paintRegion(ctx, grid, isWater, (rawDepth, x, y) => {
    const depth = rawDepth - terrainNoise(x, y, 13, 0x53) * 8;
    if (depth < 0) return null;
    if (depth < 1.6) return [150, 214, 212, 150];
    if (depth < 3) return [14, 40, 52, 170];
    const wave = terrainNoise(x * 0.5, y * 1.8, 8, 0x91);
    if (wave > 0.82) return [104, 178, 186, 150];
    return depth < 9 ? [22, 74, 90, 150] : [14, 56, 76, 182];
  });
}

/** The shaded forest floor beneath the trees. */
export function paintUndergrowth(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  isForest: TileTest,
) {
  paintRegion(ctx, grid, isForest, (rawDepth, x, y) => {
    const depth = rawDepth - terrainNoise(x, y, 9, 0x19) * 9;
    if (depth < 0) return null;
    if (depth < 3) return [22, 48, 30, 120];
    const leaf = terrainNoise(x, y, 5, 0x67);
    if (depth < 7) return leaf > 0.6 ? [34, 66, 40, 235] : [25, 52, 33, 225];
    return leaf > 0.66 ? [24, 50, 33, 255] : leaf > 0.4 ? [18, 39, 28, 255] : [13, 30, 24, 255];
  });
}

/** Worn earth where feet have thinned the grass; purely decorative. */
export function paintDirtPatches(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  dirt: CanvasImageSource,
  salt: number,
) {
  const width = grid.w * CELL;
  const height = grid.h * CELL;
  const surface = createRenderSurface(ctx.canvas, width, height);
  // Worked out at half size to keep loading quick; the edge stays pixel-sharp.
  const half = createRenderSurface(ctx.canvas, width / 2, height / 2);
  const image = half.context.createImageData(width / 2, height / 2);
  const data = image.data;
  for (let y = 0; y < height / 2; y += 1) {
    for (let x = 0; x < width / 2; x += 1) {
      const field = terrainNoise(x, y, 62, salt) * 0.78 + terrainNoise(x, y, 9, salt ^ 0x2b) * 0.22;
      if (field > 0.655) {
        data[(y * (width / 2) + x) * 4 + 3] =
          field > 0.685 ? 235 : (x + y) % 2 ? 190 : 90;
      }
    }
  }
  half.context.putImageData(image, 0, 0);
  surface.context.imageSmoothingEnabled = false;
  surface.context.drawImage(half.canvas, 0, 0, width, height);
  surface.context.globalCompositeOperation = "source-in";
  const pattern = surface.context.createPattern(dirt, "repeat");
  if (!pattern) return;
  surface.context.fillStyle = pattern;
  surface.context.fillRect(0, 0, width, height);
  ctx.drawImage(surface.canvas, 0, 0);
}

export const GROUND_DETAIL_CELLS = 8;

/** Which ground stamp to use: tufts are common, stones and mushrooms rare. */
export function pickGroundDetail(x: number, y: number, flowerBed: boolean) {
  const roll = terrainHash(x, y, 0x3d1f) % 100;
  if (flowerBed) {
    // One colour for each bed, with grass between the blooms.
    const color = 2 + terrainHash(Math.floor(x / 4), Math.floor(y / 3), 0x8b) % 3;
    return roll < 72 ? color : roll % 2;
  }
  if (roll < 50) return 0;
  if (roll < 68) return 1;
  if (roll < 80) return 5;
  if (roll < 92) return 6;
  return 7;
}

export function drawGroundDetail(
  ctx: CanvasRenderingContext2D,
  details: CanvasImageSource,
  cell: number,
  x: number,
  y: number,
) {
  const shift = terrainHash(x, y, 0x5e) % 7 - 3;
  ctx.drawImage(details, cell * CELL, 0, CELL, CELL, x * CELL + shift, y * CELL, CELL, CELL);
}

const TREE_WIDTH = 56;
const TREE_HEIGHT = 68;

/** Fills solid Wilds tiles with overlapping trees, back row first. */
export function drawForest(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  isForest: TileTest,
  trees: CanvasImageSource,
) {
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!isForest(x, y)) continue;
      const hash = terrainHash(x, y, 0x7ee5);
      const openNorth = y > 0 && !isForest(x, y - 1);
      const openSouth = y < grid.h - 1 && !isForest(x, y + 1);
      const alone = openNorth && openSouth &&
        !isForest(x - 1, y) && !isForest(x + 1, y);
      // Low bushes line the north side, where tall crowns would hide the path.
      const bush = openNorth && !(alone && hash % 5 < 3);
      const grove = terrainNoise(x, y, 7, 0x44) > 0.56;
      const variant = bush
        ? 6 + hash % 2
        : grove
          ? 4 + (hash >>> 4) % 2
          : hash % 4;
      const edge = openSouth || openNorth;
      const shiftX = alone ? 0 : (hash >>> 8) % 9 - 4;
      const shiftY = edge ? -1 : (hash >>> 12) % 9 - 4;
      const centerX = x * CELL + CELL / 2 + shiftX;
      const groundY = (y + 1) * CELL + shiftY;
      if (edge) {
        ctx.fillStyle = "rgba(6,18,14,0.4)";
        ctx.beginPath();
        ctx.ellipse(centerX + 3, groundY - 3, bush ? 19 : 21, bush ? 5 : 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(
        trees,
        variant * TREE_WIDTH, 0, TREE_WIDTH, TREE_HEIGHT,
        Math.round(centerX - TREE_WIDTH / 2), groundY - TREE_HEIGHT + 3, TREE_WIDTH, TREE_HEIGHT,
      );
    }
  }
}

export type WallRimColors = { light: string; mid: string; dark: string };
export const WALL_RIMS: Record<"crypt" | "cathedral", WallRimColors> = {
  crypt: { light: "#aa9d99", mid: "#7b7275", dark: "#1a181f" },
  cathedral: { light: "#a4bcbd", mid: "#648089", dark: "#101a24" },
};
const RIM = 7;

/** Coping stones around the wall tops, so rooms read clearly against solid rock. */
export function drawWallRims(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  layerAt: (x: number, y: number) => "face" | "top" | null,
  colors: WallRimColors,
) {
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < grid.w && y < grid.h;
  const horizontal = (px: number, py: number, width: number) => {
    ctx.fillStyle = colors.mid;
    ctx.fillRect(px, py, width, RIM);
    ctx.fillStyle = colors.light;
    ctx.fillRect(px, py, width, 2);
    ctx.fillStyle = colors.dark;
    ctx.fillRect(px, py + RIM - 1, width, 1);
    for (let joint = 0; joint < width; joint += 16) ctx.fillRect(px + joint, py, 1, RIM);
  };
  const vertical = (px: number, py: number, lightLeft: boolean) => {
    ctx.fillStyle = colors.mid;
    ctx.fillRect(px, py, RIM, CELL);
    ctx.fillStyle = colors.light;
    ctx.fillRect(lightLeft ? px + 1 : px + RIM - 3, py, 2, CELL);
    ctx.fillStyle = colors.dark;
    ctx.fillRect(lightLeft ? px + RIM - 1 : px, py, 1, CELL);
    for (let joint = 0; joint < CELL; joint += 16) ctx.fillRect(px, py + joint, RIM, 1);
  };
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const layer = layerAt(x, y);
      if (!layer) continue;
      const px = x * CELL;
      const py = y * CELL;
      if (layer === "face") {
        if (inMap(x, y - 1) && layerAt(x, y - 1) === null) horizontal(px, py, CELL);
        ctx.fillStyle = colors.dark;
        if (inMap(x - 1, y) && layerAt(x - 1, y) === null) ctx.fillRect(px, py, 2, CELL);
        if (inMap(x + 1, y) && layerAt(x + 1, y) === null) ctx.fillRect(px + CELL - 2, py, 2, CELL);
        continue;
      }
      const lower = (nx: number, ny: number) => inMap(nx, ny) && layerAt(nx, ny) !== "top";
      const north = lower(x, y - 1);
      const south = lower(x, y + 1);
      const west = lower(x - 1, y);
      const east = lower(x + 1, y);
      if (west) vertical(px, py, true);
      if (east) vertical(px + CELL - RIM, py, false);
      if (north) horizontal(px, py, CELL);
      if (south) horizontal(px, py + CELL - RIM, CELL);
      // Close the gap where only the diagonal neighbour is lower.
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        if (dx < 0 ? west : east) continue;
        if (dy < 0 ? north : south) continue;
        if (!lower(x + dx, y + dy)) continue;
        horizontal(dx < 0 ? px : px + CELL - RIM, dy < 0 ? py : py + CELL - RIM, RIM);
      }
    }
  }
}

/** Gold braid along the outer edges of the cathedral carpet. */
export function drawCarpetTrim(
  ctx: CanvasRenderingContext2D,
  grid: TerrainGrid,
  isCarpet: TileTest,
) {
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!isCarpet(x, y)) continue;
      const px = x * CELL;
      const py = y * CELL;
      const strip = (inset: number, thickness: number, color: string) => {
        ctx.fillStyle = color;
        if (!isCarpet(x - 1, y)) ctx.fillRect(px + inset, py, thickness, CELL);
        if (!isCarpet(x + 1, y)) ctx.fillRect(px + CELL - inset - thickness, py, thickness, CELL);
        if (!isCarpet(x, y - 1)) ctx.fillRect(px, py + inset, CELL, thickness);
        if (!isCarpet(x, y + 1)) ctx.fillRect(px, py + CELL - inset - thickness, CELL, thickness);
      };
      strip(0, 1, "#22080f");
      strip(1, 2, "#6d1c29");
      strip(3, 2, "#c9a455");
      strip(5, 1, "#3d1019");
    }
  }
}
