import type { Theme } from "./types";

export type RenderCacheLevel = {
  w: number;
  h: number;
  tiles: ArrayLike<number>;
  scenery?: ArrayLike<number>;
  gates?: Array<{
    gateIndex: number;
    orientation?: string;
    open?: boolean;
    progress?: number;
    runeIndices?: number[];
  }>;
  bossRoomStyle?: string;
  bossRoom?: { x: number; y: number; w: number; h: number };
  teleportPit?: {
    x: number;
    y: number;
    width: number;
    height: number;
    style: string;
    destinationDepth: number;
    open: boolean;
    requiresRelic: boolean;
  };
};

function hashValue(hash: number, value: number) {
  return Math.imul(hash ^ (value | 0), 16777619) >>> 0;
}

function hashArray(hash: number, values?: ArrayLike<number>) {
  if (!values) return hashValue(hash, -1);
  let result = hashValue(hash, values.length);
  for (let i = 0; i < values.length; i += 1) result = hashValue(result, values[i]);
  return result;
}

export function floorLayerFingerprint(level: RenderCacheLevel, theme: Theme) {
  let hash = hashValue(2166136261, level.w);
  hash = hashValue(hash, level.h);
  hash = hashArray(hash, level.tiles);
  hash = hashArray(hash, level.scenery);
  for (const gate of level.gates ?? []) {
    hash = hashValue(hash, gate.gateIndex);
    hash = hashValue(hash, gate.open ? 1 : 0);
    hash = hashValue(hash, gate.progress ?? 0);
    hash = hashValue(hash, gate.orientation === "horizontal" ? 1 : 0);
    hash = hashArray(hash, gate.runeIndices);
  }
  for (const value of [
    level.bossRoomStyle ?? "",
    level.bossRoom?.x ?? -1,
    level.bossRoom?.y ?? -1,
    level.bossRoom?.w ?? -1,
    level.bossRoom?.h ?? -1,
    level.teleportPit?.x ?? -1,
    level.teleportPit?.y ?? -1,
    level.teleportPit?.width ?? -1,
    level.teleportPit?.height ?? -1,
    level.teleportPit?.style ?? "",
    level.teleportPit?.destinationDepth ?? -1,
    level.teleportPit?.open ? 1 : 0,
    level.teleportPit?.requiresRelic ? 1 : 0,
  ]) {
    if (typeof value === "number") hash = hashValue(hash, value);
    else for (let i = 0; i < value.length; i += 1) hash = hashValue(hash, value.charCodeAt(i));
  }
  const palette = [
    theme.name,
    theme.bg,
    theme.floor1,
    theme.floor2,
    theme.floorHi,
    theme.wallLit,
    theme.wallDark,
    theme.wallTop,
    theme.crack,
    theme.glow,
    theme.mote,
    theme.accent ?? "",
    theme.outdoor ? "outdoor" : "indoor",
    theme.grade ? `${theme.grade.rgb.join(",")}@${theme.grade.alpha}` : "",
    theme.decor ?? "",
  ].join("|");
  for (let i = 0; i < palette.length; i += 1) hash = hashValue(hash, palette.charCodeAt(i));
  return `${level.w}x${level.h}:${hash.toString(36)}`;
}

export function minimapLayerFingerprint(
  level: RenderCacheLevel,
  explored: ArrayLike<number>,
  bossRoomSealed: boolean,
) {
  let hash = hashValue(2166136261, level.w);
  hash = hashValue(hash, level.h);
  hash = hashArray(hash, level.tiles);
  hash = hashArray(hash, explored);
  hash = hashValue(hash, bossRoomSealed ? 1 : 0);
  return `${level.w}x${level.h}:${hash.toString(36)}`;
}

export function isAnimatedFloorTile(kind: number, outdoor: boolean) {
  return kind === 2 || kind === 4 || kind === 5 || kind === 7 ||
    kind === 8 || kind === 10 || (kind === 3 && !outdoor);
}

export function createRenderSurface(
  host: HTMLCanvasElement,
  width: number,
  height: number,
) {
  const surface = host.ownerDocument.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const context = surface.getContext("2d");
  if (!context) throw new Error("Unable to create offscreen render surface");
  context.imageSmoothingEnabled = false;
  return { canvas: surface, context };
}
