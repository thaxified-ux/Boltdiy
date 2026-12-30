import type { RenderCacheLevel } from "./cache";
import { createRenderSurface, floorLayerFingerprint } from "./cache";
import { drawCryptFloorDecor } from "./cryptFloorDecor";
import { GBA_H, getGameViewWidth, snapToScenePixel, TILE } from "./constants";
import type { Theme } from "./types";
import {
  drawCarpetTrim,
  drawForest,
  drawGroundDetail,
  drawWallRims,
  paintDirtPatches,
  paintFlood,
  paintLake,
  paintUndergrowth,
  pickGroundDetail,
  WALL_RIMS,
} from "./terrainPainter";
import {
  CATHEDRAL_SCENERY_RUNNER,
  CATHEDRAL_SCENERY_WATER,
} from "../cathedralFloor";

export const PAINTED_TILE_NAMES = [
  "crypt_floor",
  "crypt_wall_face",
  "crypt_wall_face_crack",
  "crypt_wall_face_moss",
  "crypt_wall_top",
  "wilds_floor_grass",
  "wilds_floor_flowers",
  "wilds_path_dirt",
  "wilds_wall_top",
  "wilds_wall_face",
  "wilds_trees",
  "cathedral_floor",
  "cathedral_floor_water",
  "cathedral_floor_runner",
  "cathedral_wall_face",
  "cathedral_wall_face_window",
  "cathedral_wall_face_drip",
  "cathedral_wall_top",
] as const;

export type PaintedTileName = (typeof PAINTED_TILE_NAMES)[number];
export type PaintedBiome = "crypt" | "wilds" | "cathedral";
type PaintedBiomeInput = PaintedBiome | boolean;
export type PaintedFloorLevel = RenderCacheLevel & {
  tiles: ArrayLike<number>;
  scenery?: ArrayLike<number>;
  gates?: Array<{ gateIndex: number }>;
  bossRoom?: unknown;
};
export type PaintedWallTorch = {
  x: number;
  y: number;
  seed: number;
  kind?: "candle" | "window";
};
export type PaintedBackgroundFrameKey = {
  cameraX: number;
  cameraY: number;
  width: number;
  height: number;
  fingerprint: string;
};

type PaintedAssets = Record<PaintedTileName, HTMLImageElement | null>;
type PaintedSurface = {
  fingerprint: string;
  canvas: HTMLCanvasElement;
  torches: PaintedWallTorch[];
};

const EMPTY_TORCHES: PaintedWallTorch[] = [];
const assets: PaintedAssets = {
  crypt_floor: null,
  crypt_wall_face: null,
  crypt_wall_face_crack: null,
  crypt_wall_face_moss: null,
  crypt_wall_top: null,
  wilds_floor_grass: null,
  wilds_floor_flowers: null,
  wilds_path_dirt: null,
  wilds_wall_top: null,
  wilds_wall_face: null,
  wilds_trees: null,
  cathedral_floor: null,
  cathedral_floor_water: null,
  cathedral_floor_runner: null,
  cathedral_wall_face: null,
  cathedral_wall_face_window: null,
  cathedral_wall_face_drip: null,
  cathedral_wall_top: null,
};
const attempted = new Set<PaintedTileName>();
const paintedSurfaces = new WeakMap<HTMLCanvasElement, PaintedSurface>();
type PaintedBackgroundCanvasState = {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  pixelWidth: number;
  pixelHeight: number;
  lastFrame: PaintedBackgroundFrameKey | null;
  observer?: ResizeObserver;
  resizeHandler?: () => void;
};
const backgroundCanvasStates = new WeakMap<HTMLCanvasElement, PaintedBackgroundCanvasState>();
let assetRevision = 0;

const CRYPT_REQUIRED: readonly PaintedTileName[] = [
  "crypt_floor",
  "crypt_wall_face",
  "crypt_wall_face_crack",
  "crypt_wall_face_moss",
  "crypt_wall_top",
];
const WILDS_REQUIRED: readonly PaintedTileName[] = [
  "wilds_floor_grass",
  "wilds_floor_flowers",
  "wilds_path_dirt",
  "wilds_wall_face",
  "wilds_wall_top",
  "wilds_trees",
];
const CATHEDRAL_REQUIRED: readonly PaintedTileName[] = [
  "cathedral_floor",
  "cathedral_floor_water",
  "cathedral_floor_runner",
  "cathedral_wall_face",
  "cathedral_wall_face_window",
  "cathedral_wall_face_drip",
  "cathedral_wall_top",
];

function paintedBiome(input: PaintedBiomeInput): PaintedBiome {
  if (typeof input !== "boolean") return input;
  return input ? "wilds" : "crypt";
}

function tileUrl(name: PaintedTileName) {
  const base = import.meta.env?.BASE_URL ?? "/";
  return `${base}painted-tiles/${name}.png`;
}

function requestTile(name: PaintedTileName) {
  if (attempted.has(name) || typeof Image === "undefined") return;
  attempted.add(name);
  const image = new Image();
  image.decoding = "async";
  image.onload = () => { assetRevision += 1; };
  image.onerror = () => { assetRevision += 1; };
  image.src = tileUrl(name);
  assets[name] = image;
}

function requiredTileNames(biome: PaintedBiomeInput) {
  const key = paintedBiome(biome);
  return key === "wilds"
    ? WILDS_REQUIRED
    : key === "cathedral"
      ? CATHEDRAL_REQUIRED
      : CRYPT_REQUIRED;
}

export function canUsePaintedFloorAssets(
  biome: PaintedBiomeInput,
  isLoaded: (name: PaintedTileName) => boolean,
) {
  const required = requiredTileNames(biome);
  for (const name of required) {
    if (!isLoaded(name)) return false;
  }
  return true;
}

function isNamedImageReady(name: PaintedTileName) {
  requestTile(name);
  const image = assets[name];
  return Boolean(image?.complete && image.naturalWidth > 0);
}

function hasReadyImages(biome: PaintedBiomeInput) {
  return canUsePaintedFloorAssets(biome, isNamedImageReady);
}

function getAsset(name: PaintedTileName) {
  requestTile(name);
  return assets[name];
}

function hashPosition(x: number, y: number, salt = 0) {
  let value = Math.imul((x + 1) | 0, 0x45d9f3b) ^
    Math.imul((y + 1) | 0, 0x119de1f3) ^
    salt;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

export function pickWildsGroundVariant(x: number, y: number): "grass" | "flowers" {
  return hashPosition(x, y, 0x51ed270b) % 100 < 14 ? "flowers" : "grass";
}

export function pickCryptWallFaceVariant(
  x: number,
  y: number,
): "face" | "crack" | "moss" {
  const variant = hashPosition(x, y, 0x2c1b3c6d) % 100;
  if (variant < 12) return "crack";
  if (variant < 24) return "moss";
  return "face";
}

function cathedralWindowCandidateScore(x: number, y: number) {
  const value = hashPosition(x, y, 0x51c0a7ed);
  return value % 100 < 8 ? value : null;
}

export function pickCathedralWallFaceVariant(
  x: number,
  y: number,
): "face" | "window" | "drip" {
  const score = cathedralWindowCandidateScore(x, y);
  if (score !== null) {
    const adjacent = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const;
    const hasHigherPriorityNeighbor = adjacent.some(([nx, ny]) => {
      const neighbor = cathedralWindowCandidateScore(nx, ny);
      return neighbor !== null && neighbor < score;
    });
    if (!hasHigherPriorityNeighbor) return "window";
  }
  return hashPosition(x, y, 0x6f41bd25) % 100 < 30 ? "drip" : "face";
}

export function isPaintedWallTile(
  level: Pick<PaintedFloorLevel, "w" | "h" | "tiles" | "scenery">,
  x: number,
  y: number,
  outdoor: boolean,
): boolean {
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
  const index = y * level.w + x;
  const scenery = level.scenery?.[index] ?? 0;
  // Wilds water, fences and signs replace the old solid-tree drawing with a
  // ground tile plus scenery. Keep those tiles out of wall faces and shadows.
  if (outdoor && scenery > 0 && scenery < 4) return false;
  return level.tiles[index] === 1;
}

export function getPaintedWallLayer(
  level: Pick<PaintedFloorLevel, "w" | "h" | "tiles" | "scenery">,
  x: number,
  y: number,
  outdoor: boolean,
): "face" | "top" | null {
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return null;
  if (!isPaintedWallTile(level, x, y, outdoor)) return null;
  const bottomEdge = y === level.h - 1;
  const southWall = !bottomEdge && isPaintedWallTile(level, x, y + 1, outdoor);
  return southWall || bottomEdge ? "top" : "face";
}

function wallAssetName(
  biome: PaintedBiome,
  layer: "face" | "top",
  x: number,
  y: number,
): PaintedTileName {
  if (biome === "wilds") return layer === "top" ? "wilds_wall_top" : "wilds_wall_face";
  if (biome === "cathedral") {
    if (layer === "top") return "cathedral_wall_top";
    const variant = pickCathedralWallFaceVariant(x, y);
    if (variant === "window") return "cathedral_wall_face_window";
    if (variant === "drip") return "cathedral_wall_face_drip";
    return "cathedral_wall_face";
  }
  if (layer === "top") return "crypt_wall_top";
  const variant = pickCryptWallFaceVariant(x, y);
  if (variant === "crack") return "crypt_wall_face_crack";
  if (variant === "moss") return "crypt_wall_face_moss";
  return "crypt_wall_face";
}

function buildTorchList(
  level: PaintedFloorLevel,
  biome: PaintedBiome,
): PaintedWallTorch[] {
  if (biome === "wilds") return EMPTY_TORCHES;
  const blocked = new Set((level.gates ?? []).map((gate) => gate.gateIndex));
  const candidates: PaintedWallTorch[] = [];
  for (let y = 0; y < level.h; y += 1) {
    for (let x = 0; x < level.w; x += 1) {
      const index = y * level.w + x;
      if (
        level.tiles[index] === 1 &&
        getPaintedWallLayer(level, x, y, false) === "face" &&
        !blocked.has(index)
      ) {
        if (biome === "cathedral") {
          if (pickCathedralWallFaceVariant(x, y) === "window") {
            candidates.push({
              x: x * TILE + TILE / 2,
              y: (y + 1) * TILE + TILE / 2,
              seed: hashPosition(x, y),
              kind: "window",
            });
          } else if (hashPosition(x, y, 0x2b7e1516) % 100 < 13) {
            candidates.push({
              x: x * TILE + TILE / 2,
              y: y * TILE + TILE / 2,
              seed: hashPosition(x, y),
              kind: "candle",
            });
          }
        } else {
          candidates.push({
            x: x * TILE + TILE / 2,
            y: y * TILE + TILE / 2,
            seed: hashPosition(x, y),
          });
        }
      }
    }
  }
  const torches: PaintedWallTorch[] = [];
  if (biome === "cathedral") {
    for (const light of candidates) {
      if (
        light.kind === "window" ||
        !blocked.has(Math.floor(light.y / TILE) * level.w + Math.floor(light.x / TILE))
      ) {
        torches.push(light);
      }
    }
  } else {
    let index = hashPosition(level.w, level.h, 0x43a5f121) % 6;
    while (index < candidates.length) {
      const torch = candidates[index];
      if (torch && !blocked.has(Math.floor(torch.y / TILE) * level.w + Math.floor(torch.x / TILE))) {
        torches.push(torch);
      }
      index += 6 + (torch ? hashPosition(torch.x, torch.y, 0x349ce531) % 4 : 6);
    }
  }
  return torches;
}

function drawCathedralWindowCones(
  ctx: CanvasRenderingContext2D,
  level: PaintedFloorLevel,
) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let y = 0; y < level.h - 1; y += 1) {
    for (let x = 0; x < level.w; x += 1) {
      if (
        level.tiles[y * level.w + x] !== 1 ||
        getPaintedWallLayer(level, x, y, false) !== "face" ||
        pickCathedralWallFaceVariant(x, y) !== "window"
      ) continue;
      const centerX = x * TILE * 2 + TILE;
      const topY = y * TILE * 2 + TILE * 2 - 2;
      const bottomY = topY + TILE * 3;
      const gradient = ctx.createLinearGradient(centerX, topY, centerX, bottomY);
      gradient.addColorStop(0, "rgba(176,124,255,0.20)");
      gradient.addColorStop(0.34, "rgba(154,104,238,0.12)");
      gradient.addColorStop(1, "rgba(122,84,214,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(centerX - 8, topY);
      ctx.lineTo(centerX + 8, topY);
      ctx.lineTo(centerX + 31, bottomY);
      ctx.lineTo(centerX - 31, bottomY);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawEdgeShadows(
  ctx: CanvasRenderingContext2D,
  level: PaintedFloorLevel,
  outdoor: boolean,
) {
  for (let y = 0; y < level.h; y += 1) {
    for (let x = 0; x < level.w; x += 1) {
      if (isPaintedWallTile(level, x, y, outdoor)) continue;
      const px = x * TILE * 2;
      const py = y * TILE * 2;
      if (isPaintedWallTile(level, x, y - 1, outdoor)) {
        const gradient = ctx.createLinearGradient(px, py, px, py + 20);
        gradient.addColorStop(0, "rgba(5,8,13,0.58)");
        gradient.addColorStop(1, "rgba(5,8,13,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(px, py, TILE * 2, 20);
      }
      if (isPaintedWallTile(level, x - 1, y, outdoor)) {
        const gradient = ctx.createLinearGradient(px, py, px + 8, py);
        gradient.addColorStop(0, "rgba(5,8,13,0.26)");
        gradient.addColorStop(1, "rgba(5,8,13,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(px, py, 8, TILE * 2);
      }
      if (isPaintedWallTile(level, x + 1, y, outdoor)) {
        const gradient = ctx.createLinearGradient(px + TILE * 2, py, px + TILE * 2 - 8, py);
        gradient.addColorStop(0, "rgba(5,8,13,0.26)");
        gradient.addColorStop(1, "rgba(5,8,13,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(px + TILE * 2 - 8, py, 8, TILE * 2);
      }
    }
  }
}

const BIOME_GRADES: Record<PaintedBiome, NonNullable<Theme["grade"]>> = {
  wilds: { rgb: [95, 142, 120], alpha: 0.33 },
  cathedral: { rgb: [74, 132, 150], alpha: 0.33 },
  crypt: { rgb: [105, 126, 164], alpha: 0.33 },
};

function applyBiomeGrade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  grade: NonNullable<Theme["grade"]>,
) {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = `rgba(${grade.rgb.join(",")},${grade.alpha})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function applyPaintedBiomeGradeToOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  biome: PaintedBiomeInput,
) {
  // Stairs, gates and runes keep the gentle biome grade even on floors with a
  // stronger colour of their own, so they stay readable.
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const { rgb, alpha } = BIOME_GRADES[paintedBiome(biome)];
  const factors = rgb.map((channel) => 1 - alpha + alpha * channel / 255);
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] === 0) continue;
    data[index] = Math.round(data[index]! * factors[0]!);
    data[index + 1] = Math.round(data[index + 1]! * factors[1]!);
    data[index + 2] = Math.round(data[index + 2]! * factors[2]!);
  }
  ctx.putImageData(image, 0, 0);
}

function createPaintedSurface(
  host: HTMLCanvasElement,
  level: PaintedFloorLevel,
  theme: Theme,
  fingerprint: string,
): PaintedSurface | null {
  const width = level.w * TILE * 2;
  const height = level.h * TILE * 2;
  try {
    const surface = createRenderSurface(host, width, height);
    const ctx = surface.context;
    const outdoor = Boolean(theme.outdoor);
    const biome = paintedBiome(theme.biome ?? outdoor);
    if (biome === "wilds") {
      const grass = getAsset("wilds_floor_grass");
      const details = getAsset("wilds_floor_flowers");
      const dirt = getAsset("wilds_path_dirt");
      const trees = getAsset("wilds_trees");
      if (!grass || !details || !dirt || !trees) return null;
      const pattern = ctx.createPattern(grass, "repeat");
      if (!pattern) return null;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
      paintDirtPatches(ctx, level, dirt, hashPosition(level.w, level.h, 0x6d2b));
      const sceneryAt = (x: number, y: number) => level.scenery?.[y * level.w + x] ?? 0;
      const isForest = (x: number, y: number) => isPaintedWallTile(level, x, y, true);
      const isWater = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < level.w && y < level.h && sceneryAt(x, y) === 1;
      paintUndergrowth(ctx, level, isForest);
      paintLake(ctx, level, isWater);
      for (let y = 0; y < level.h; y += 1) {
        for (let x = 0; x < level.w; x += 1) {
          if (isForest(x, y) || isWater(x, y)) continue;
          const flowerBed = sceneryAt(x, y) === 4;
          if (!flowerBed && pickWildsGroundVariant(x, y) !== "flowers") continue;
          drawGroundDetail(ctx, details, pickGroundDetail(x, y, flowerBed), x, y);
        }
      }
      drawForest(ctx, level, isForest, trees);
    } else {
      const floor = getAsset(biome === "cathedral" ? "cathedral_floor" : "crypt_floor");
      if (!floor) return null;
      const pattern = ctx.createPattern(floor, "repeat");
      if (!pattern) return null;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
      const rock = getAsset(biome === "cathedral" ? "cathedral_wall_top" : "crypt_wall_top");
      const rockPattern = rock ? ctx.createPattern(rock, "repeat") : null;
      if (!rockPattern) return null;
      for (let y = 0; y < level.h; y += 1) {
        for (let x = 0; x < level.w; x += 1) {
          const wallLayer = getPaintedWallLayer(level, x, y, false);
          if (wallLayer === "top") {
            ctx.fillStyle = rockPattern;
            ctx.fillRect(x * TILE * 2, y * TILE * 2, TILE * 2, TILE * 2);
          } else if (wallLayer) {
            const wall = getAsset(wallAssetName(biome, wallLayer, x, y));
            if (!wall) return null;
            ctx.drawImage(wall, x * TILE * 2, y * TILE * 2, TILE * 2, TILE * 2);
          }
        }
      }
      if (biome === "cathedral") {
        const runner = getAsset("cathedral_floor_runner");
        if (!runner) return null;
        const hasScenery = (kind: number) => (x: number, y: number) =>
          x >= 0 && y >= 0 && x < level.w && y < level.h &&
          level.scenery?.[y * level.w + x] === kind &&
          !isPaintedWallTile(level, x, y, false);
        const isCarpet = hasScenery(CATHEDRAL_SCENERY_RUNNER);
        for (let y = 0; y < level.h; y += 1) {
          for (let x = 0; x < level.w; x += 1) {
            if (isCarpet(x, y)) ctx.drawImage(runner, x * TILE * 2, y * TILE * 2, TILE * 2, TILE * 2);
          }
        }
        drawCarpetTrim(ctx, level, isCarpet);
        paintFlood(ctx, level, hasScenery(CATHEDRAL_SCENERY_WATER));
      }
      drawWallRims(
        ctx,
        level,
        (x, y) => getPaintedWallLayer(level, x, y, false),
        WALL_RIMS[biome],
      );
      if (biome === "cathedral") drawCathedralWindowCones(ctx, level);
    }
    // Trees cast their own shadows.
    if (!outdoor) drawEdgeShadows(ctx, level, outdoor);
    applyBiomeGrade(ctx, width, height, theme.grade ?? BIOME_GRADES[biome]);
    if (theme.decor) drawCryptFloorDecor(ctx, level, theme.decor);
    return {
      fingerprint,
      canvas: surface.canvas,
      torches: outdoor || level.bossRoom
        ? EMPTY_TORCHES
        : buildTorchList(level, biome),
    };
  } catch {
    return null;
  }
}

export function drawPaintedFloorBackground(
  backgroundCanvas: HTMLCanvasElement,
  gameCanvas: HTMLCanvasElement,
  level: PaintedFloorLevel,
  theme: Theme,
  cameraX: number,
  cameraY: number,
  enabled: boolean,
): readonly PaintedWallTorch[] | null {
  const hide = () => {
    backgroundCanvas.style.display = "none";
    delete backgroundCanvas.dataset.mapReady;
    delete backgroundCanvas.dataset.floorFingerprint;
    gameCanvas.style.backgroundColor = "";
    const state = backgroundCanvasStates.get(backgroundCanvas);
    if (state) state.lastFrame = null;
  };
  const biome = paintedBiome(theme.biome ?? Boolean(theme.outdoor));
  if (!enabled || !hasReadyImages(biome)) {
    hide();
    return null;
  }

  const fingerprint = `${floorLayerFingerprint(level, theme)}:painted-2x:${assetRevision}`;
  let cached = paintedSurfaces.get(backgroundCanvas);
  const worldWidth = level.w * TILE * 2;
  const worldHeight = level.h * TILE * 2;
  if (
    !cached ||
    cached.fingerprint !== fingerprint ||
    cached.canvas.width !== worldWidth ||
    cached.canvas.height !== worldHeight
  ) {
    cached = createPaintedSurface(backgroundCanvas, level, theme, fingerprint) ?? undefined;
    if (!cached) {
      hide();
      return null;
    }
    paintedSurfaces.set(backgroundCanvas, cached);
  }

  let canvasState = backgroundCanvasStates.get(backgroundCanvas);
  if (!canvasState) {
    const rect = gameCanvas.getBoundingClientRect();
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    canvasState = {
      cssWidth: rect.width,
      cssHeight: rect.height,
      dpr,
      pixelWidth: Math.max(1, Math.round(rect.width * dpr)),
      pixelHeight: Math.max(1, Math.round(rect.height * dpr)),
      lastFrame: null,
    };
    backgroundCanvasStates.set(backgroundCanvas, canvasState);
    if (typeof ResizeObserver !== "undefined") {
      canvasState.observer = new ResizeObserver(() => {
        const nextRect = gameCanvas.getBoundingClientRect();
        if (
          nextRect.width !== canvasState!.cssWidth ||
          nextRect.height !== canvasState!.cssHeight
        ) {
          canvasState!.cssWidth = nextRect.width;
          canvasState!.cssHeight = nextRect.height;
          canvasState!.lastFrame = null;
        }
      });
      canvasState.observer.observe(gameCanvas);
    } else if (typeof window !== "undefined") {
      canvasState.resizeHandler = () => {
        if (!gameCanvas.isConnected) {
          window.removeEventListener("resize", canvasState!.resizeHandler!);
          return;
        }
        const nextRect = gameCanvas.getBoundingClientRect();
        if (
          nextRect.width !== canvasState!.cssWidth ||
          nextRect.height !== canvasState!.cssHeight
        ) {
          canvasState!.cssWidth = nextRect.width;
          canvasState!.cssHeight = nextRect.height;
          canvasState!.lastFrame = null;
        }
      };
      window.addEventListener("resize", canvasState.resizeHandler);
    }
  }
  if (canvasState.cssWidth <= 0 || canvasState.cssHeight <= 0) {
    hide();
    return null;
  }
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  if (canvasState.dpr !== dpr) {
    canvasState.dpr = dpr;
    canvasState.lastFrame = null;
  }
  const pixelWidth = Math.max(1, Math.round(canvasState.cssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(canvasState.cssHeight * dpr));
  if (
    canvasState.pixelWidth !== pixelWidth ||
    canvasState.pixelHeight !== pixelHeight ||
    backgroundCanvas.width !== pixelWidth ||
    backgroundCanvas.height !== pixelHeight
  ) {
    canvasState.pixelWidth = pixelWidth;
    canvasState.pixelHeight = pixelHeight;
    backgroundCanvas.width = pixelWidth;
    backgroundCanvas.height = pixelHeight;
    canvasState.lastFrame = null;
  }
  const nextFrame: PaintedBackgroundFrameKey = {
    cameraX,
    cameraY,
    width: pixelWidth,
    height: pixelHeight,
    fingerprint,
  };
  if (!shouldRedrawPaintedBackground(canvasState.lastFrame, nextFrame)) {
    backgroundCanvas.style.display = "block";
    gameCanvas.style.backgroundColor = "transparent";
    return cached.torches;
  }
  const ctx = backgroundCanvas.getContext("2d");
  if (!ctx) {
    hide();
    return null;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    cached.canvas,
    cameraX * 2,
    cameraY * 2,
    getGameViewWidth() * 2,
    GBA_H * 2,
    0,
    0,
    pixelWidth,
    pixelHeight,
  );
  backgroundCanvas.style.display = "block";
  backgroundCanvas.dataset.mapReady = "true";
  backgroundCanvas.dataset.floorFingerprint = fingerprint;
  backgroundCanvas.dataset.biome = biome;
  gameCanvas.style.backgroundColor = "transparent";
  canvasState.lastFrame = nextFrame;
  return cached.torches;
}

export function shouldRedrawPaintedBackground(
  previous: PaintedBackgroundFrameKey | null,
  next: PaintedBackgroundFrameKey,
) {
  return !previous ||
    previous.cameraX !== next.cameraX ||
    previous.cameraY !== next.cameraY ||
    previous.width !== next.width ||
    previous.height !== next.height ||
    previous.fingerprint !== next.fingerprint;
}

export function hidePaintedFloorBackground(
  backgroundCanvas: HTMLCanvasElement,
  gameCanvas: HTMLCanvasElement,
) {
  backgroundCanvas.style.display = "none";
  delete backgroundCanvas.dataset.mapReady;
  delete backgroundCanvas.dataset.floorFingerprint;
  delete backgroundCanvas.dataset.biome;
  gameCanvas.style.backgroundColor = "";
}

type AtmosphereSprites = {
  torchGlow: HTMLCanvasElement;
  windowGlow: HTMLCanvasElement;
  cryptMist: HTMLCanvasElement;
  wildsMist: HTMLCanvasElement;
  cathedralMist: HTMLCanvasElement;
};

const atmosphereSprites = new WeakMap<HTMLCanvasElement, AtmosphereSprites>();
const MIST_PATCHES = [
  { x: 20, y: 38, phase: 0.3 },
  { x: 92, y: 72, phase: 1.7 },
  { x: 176, y: 45, phase: 3.1 },
  { x: 134, y: 124, phase: 4.6 },
] as const;

function makeMistSprite(host: HTMLCanvasElement, color: string) {
  const surface = createRenderSurface(host, 80, 36);
  const gradient = surface.context.createRadialGradient(40, 18, 1, 40, 18, 40);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.58, color.replace("0.12", "0.045"));
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  surface.context.fillStyle = gradient;
  surface.context.fillRect(0, 0, 80, 36);
  return surface.canvas;
}

function getAtmosphereSprites(host: HTMLCanvasElement) {
  let sprites = atmosphereSprites.get(host);
  if (sprites) return sprites;
  const glowSurface = createRenderSurface(host, 28, 28);
  const glow = glowSurface.context.createRadialGradient(14, 14, 1, 14, 14, 14);
  glow.addColorStop(0, "rgba(255,159,73,0.27)");
  glow.addColorStop(0.42, "rgba(228,106,39,0.13)");
  glow.addColorStop(1, "rgba(228,106,39,0)");
  glowSurface.context.fillStyle = glow;
  glowSurface.context.fillRect(0, 0, 28, 28);
  const windowGlowSurface = createRenderSurface(host, 40, 40);
  const windowGlow = windowGlowSurface.context.createRadialGradient(20, 20, 1, 20, 20, 20);
  windowGlow.addColorStop(0, "rgba(176,124,255,0.23)");
  windowGlow.addColorStop(0.48, "rgba(142,100,230,0.10)");
  windowGlow.addColorStop(1, "rgba(122,84,214,0)");
  windowGlowSurface.context.fillStyle = windowGlow;
  windowGlowSurface.context.fillRect(0, 0, 40, 40);
  sprites = {
    torchGlow: glowSurface.canvas,
    windowGlow: windowGlowSurface.canvas,
    cryptMist: makeMistSprite(host, "rgba(156,177,196,0.12)"),
    wildsMist: makeMistSprite(host, "rgba(124,177,149,0.12)"),
    cathedralMist: makeMistSprite(host, "rgba(100,165,178,0.10)"),
  };
  atmosphereSprites.set(host, sprites);
  return sprites;
}

function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor;
}

export function drawPaintedFloorAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  cameraX: number,
  cameraY: number,
  time: number,
  torches: readonly PaintedWallTorch[],
) {
  const sprites = getAtmosphereSprites(ctx.canvas);
  const biome = paintedBiome(theme.biome ?? Boolean(theme.outdoor));
  const mist = biome === "wilds"
    ? sprites.wildsMist
    : biome === "cathedral"
      ? sprites.cathedralMist
      : sprites.cryptMist;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.82;
  for (let i = 0; i < MIST_PATCHES.length; i += 1) {
    const patch = MIST_PATCHES[i];
    const viewWidth = getGameViewWidth();
    const x = positiveModulo(patch.x + Math.sin(time * 0.13 + patch.phase) * 12, viewWidth + 80) - 40;
    const y = patch.y + Math.sin(time * 0.09 + patch.phase) * 7;
    ctx.drawImage(mist, x, y, 80, 36);
  }
  ctx.restore();

  if (biome === "wilds") return;
  for (let i = 0; i < torches.length; i += 1) {
    const torch = torches[i];
    const x = snapToScenePixel(torch.x - cameraX);
    const y = snapToScenePixel(torch.y - cameraY);
    if (x < -18 || x > getGameViewWidth() + 18 || y < -18 || y > GBA_H + 18) continue;
    const flicker = 0.72 + Math.sin(time * 14 + torch.seed) * 0.12;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = flicker;
    if (torch.kind === "window") {
      ctx.drawImage(sprites.windowGlow, x - 20, y - 27);
      ctx.restore();
      continue;
    }
    ctx.drawImage(sprites.torchGlow, x - 14, y - 20);
    ctx.restore();
    if (torch.kind === "candle") {
      ctx.fillStyle = "#857357";
      ctx.fillRect(x - 2, y - 2, 4, 2);
      ctx.fillStyle = "#d8c89a";
      ctx.fillRect(x - 1, y - 5, 2, 4);
      ctx.fillStyle = Math.sin(time * 18 + torch.seed) > 0 ? "#fff0a8" : "#f2a85c";
      ctx.fillRect(x, y - 7 - ((Math.sin(time * 11 + torch.seed) + 1) | 0), 1, 2);
      continue;
    }
    ctx.fillStyle = "#55402e";
    ctx.fillRect(x - 2, y - 3, 4, 1);
    ctx.fillRect(x - 1, y - 2, 2, 3);
    ctx.fillStyle = "#c97838";
    ctx.fillRect(x - 1, y - 5, 2, 3);
    ctx.fillStyle = Math.sin(time * 18 + torch.seed) > 0 ? "#ffd27a" : "#f29945";
    ctx.fillRect(x, y - 6 - ((Math.sin(time * 11 + torch.seed) + 1) | 0), 1, 2);
  }
}
