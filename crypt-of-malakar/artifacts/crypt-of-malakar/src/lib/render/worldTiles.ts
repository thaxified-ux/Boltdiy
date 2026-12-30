import { GATE_CLOSED, type GateControl } from "../dungeonGates";
import { GBA_H, getGameViewWidth, TILE } from "./constants";
import type { Theme } from "./types";
import { STAIRS_UP, type FloorLevel } from "../floorHistory";
import { drawStaticBossRoomDecor, drawStaticTeleportPit } from "./bossRoomDecor";
import {
  createRenderSurface,
  floorLayerFingerprint,
  isAnimatedFloorTile,
} from "./cache";
import {
  drawBossRoomGate,
  drawCryptGate,
  drawCryptRune,
  drawRuneInscription,
  drawWorldTileArt,
  type BossRoomObjectOptions,
  type WorldObjectLevel,
} from "./objects";
import {
  ASHFEN_TOPDOWN_MAP_HEIGHT,
  ASHFEN_TOPDOWN_MAP_WIDTH,
  getAshfenTopdownFullMap,
  getAshfenTopdownMap,
} from "./ashfenTopdownMap";
import { ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION } from "../ashfenWalkableVillage";
import { applyPaintedBiomeGradeToOverlay } from "./paintedFloorBackground";
import { drawFenceProp, drawSignProp } from "./propArt";

type WorldTileLevel = WorldObjectLevel;

type WorldTileState = {
  level: WorldTileLevel;
  depth: number;
  mapCatalogVersion: number;
  bossRoom?: unknown;
  villageOpen?: boolean;
  walkableVillage?: boolean;
  walkableVillageVersion?: number;
};

type WorldTileRenderOptions = BossRoomObjectOptions & {
  paintedFloor?: boolean;
};

type FloorSurface = {
  fingerprint: string;
  canvas: HTMLCanvasElement;
};

const floorSurfaces = new WeakMap<HTMLCanvasElement, FloorSurface>();

function isSolid(lv: WorldTileLevel, tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h) return true;
  const tile = lv.tiles[ty * lv.w + tx];
  return tile === 1 || tile === GATE_CLOSED;
}

export { isSolid as isSolidWorldTile };

const TERRAIN_ART = {
  grassShadow: "#639e50",
};

const FOREST_ART = {
  water: "#479cbd", deep: "#3684a6", ripple: "#9bdde3", bank: "#d2db9a",
  wood: "#8d6651", woodLight: "#dfc28b", woodDark: "#574d47",
  stem: "#548e56", petal: "#f5e7ab", pink: "#e78ca5", center: "#cc9f55",
};

/** Slow glints and the odd spreading ring, kept clear of the curved shore. */
function drawLakeRipples(
  ctx: CanvasRenderingContext2D,
  lv: WorldTileLevel,
  x: number,
  y: number,
  sx: number,
  sy: number,
  t: number,
) {
  const water = (nx: number, ny: number) =>
    nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && lv.scenery[ny * lv.w + nx] === 1;
  const left = water(x - 1, y) ? 1 : 8;
  const right = water(x + 1, y) ? 15 : 8;
  const top = water(x, y - 1) ? 2 : 9;
  const bottom = water(x, y + 1) ? 14 : 8;
  const seed = (x * 37 + y * 61) % 17;
  for (let index = 0; index < 2; index += 1) {
    const phase = (t * 0.22 + seed / 17 + index * 0.5) % 1;
    const glintY = 4 + ((seed * 5 + index * 7) % 9);
    if (glintY < top || glintY > bottom) continue;
    const start = Math.max(left, 1 + ((seed * 3 + index * 6) % 8) + phase * 4);
    const width = Math.min(right - start, 1 + Math.sin(phase * Math.PI) * 5);
    if (width < 1) continue;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.6;
    ctx.fillStyle = "#bfe8e2";
    ctx.fillRect(sx + start, sy + glintY, width, 0.5);
  }
  if (seed < 3 && water(x - 1, y) && water(x + 1, y) && water(x, y - 1) && water(x, y + 1)) {
    const ring = (t * 0.35 + seed * 0.3) % 1;
    ctx.globalAlpha = (1 - ring) * 0.5;
    ctx.strokeStyle = "#d5f3ec";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.ellipse(sx + 8, sy + 8, 1 + ring * 7, 0.6 + ring * 3.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawForestScenery(
  ctx: CanvasRenderingContext2D,
  lv: WorldTileLevel,
  x: number,
  y: number,
  sx: number,
  sy: number,
  t: number,
  paintedFloor = false,
  pass: "all" | "base" | "effects" = "all",
) {
  const kind = lv.scenery[y * lv.w + x];
  const rect = (dx: number, dy: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(sx + dx, sy + dy, w, h);
  };
  if (paintedFloor) {
    // Lakes and flowers already belong to the painted ground.
    if (kind === 1 && pass !== "base") drawLakeRipples(ctx, lv, x, y, sx, sy, t);
    else if (kind === 2 && pass !== "effects") drawFenceProp(ctx, sx, sy);
    else if (kind === 3 && pass !== "effects") drawSignProp(ctx, sx, sy);
    return;
  }
  if (kind === 1) {
    const waterAt = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && lv.scenery[ny * lv.w + nx] === 1;
    if (pass !== "effects") {
      rect(0, 0, 16, 16, FOREST_ART.water);
      rect(2, 7, 10, 6, FOREST_ART.deep);
      if (!waterAt(x, y - 1)) rect(0, 0, 16, 2, FOREST_ART.bank);
      if (!waterAt(x, y + 1)) rect(0, 14, 16, 2, FOREST_ART.bank);
      if (!waterAt(x - 1, y)) rect(0, 0, 2, 16, FOREST_ART.bank);
      if (!waterAt(x + 1, y)) rect(14, 0, 2, 16, FOREST_ART.bank);
    }
    if (pass !== "base") {
      const offset = Math.floor(t * 2 + x + y) % 3;
      rect(3 + offset, 4, 5, 1, FOREST_ART.ripple);
      rect(9 - offset, 12, 4, 1, FOREST_ART.ripple);
    }
  } else if (kind === 2) {
    rect(0, 7, 16, 3, FOREST_ART.woodDark); rect(0, 6, 16, 2, FOREST_ART.woodLight);
    rect(0, 12, 16, 2, FOREST_ART.wood);
    for (const dx of [2, 12]) {
      rect(dx, 3, 3, 13, FOREST_ART.wood); rect(dx, 3, 2, 2, FOREST_ART.woodLight);
    }
  } else if (kind === 3) {
    rect(7, 8, 3, 8, FOREST_ART.woodDark); rect(7, 8, 1, 7, FOREST_ART.woodLight);
    rect(2, 2, 13, 8, FOREST_ART.woodDark); rect(3, 3, 11, 5, FOREST_ART.woodLight);
    rect(5, 5, 6, 1, FOREST_ART.wood); rect(10, 4, 1, 3, FOREST_ART.wood);
  } else if (kind === 4) {
    for (const [dx, dy] of [[3, 4], [10, 8], [5, 12]]) {
      rect(dx, dy, 1, 3, FOREST_ART.stem);
      const petal = (x + y) % 2 ? FOREST_ART.pink : FOREST_ART.petal;
      rect(dx - 1, dy - 2, 3, 1, petal); rect(dx, dy - 3, 1, 3, petal);
      rect(dx, dy - 2, 1, 1, FOREST_ART.center);
    }
  }
}

function drawTerrainEdges(
  ctx: CanvasRenderingContext2D,
  lv: WorldTileLevel,
  x: number,
  y: number,
  sx: number,
  sy: number,
  th: Theme,
) {
  const kind = lv.tiles[y * lv.w + x];
  const floor = kind === 0 || kind === 3;
  if (th.outdoor && floor) {
    ctx.fillStyle = TERRAIN_ART.grassShadow;
    const offset = (x * 7 + y * 3) % 8;
    ctx.fillRect(sx + 3 + offset, sy + 9, 1, 2);
    ctx.fillRect(sx + 2 + offset, sy + 8, 1, 1);
    ctx.fillRect(sx + 4 + offset, sy + 8, 1, 1);
  }
  if (!th.outdoor && floor) {
    // Continuous stone ledges and a cast shadow clarify room boundaries.
    if (isSolid(lv, x, y - 1)) {
      ctx.fillStyle = th.wallDark;
      ctx.fillRect(sx, sy, TILE, 3);
      ctx.fillStyle = th.wallTop;
      ctx.fillRect(sx, sy, TILE, 1);
    }
    ctx.fillStyle = th.crack;
    if (isSolid(lv, x - 1, y)) ctx.fillRect(sx, sy, 2, TILE);
    if (isSolid(lv, x + 1, y)) ctx.fillRect(sx + 14, sy, 2, TILE);
    if (isSolid(lv, x, y + 1)) ctx.fillRect(sx, sy + 14, TILE, 2);
  }
}

function drawStaticFloorLayer(
  ctx: CanvasRenderingContext2D,
  lv: WorldTileLevel,
  theme: Theme,
  paintedFloor = false,
) {
  for (let y = 0; y < lv.h; y += 1) {
    for (let x = 0; x < lv.w; x += 1) {
      const index = y * lv.w + x;
      const kind = lv.tiles[index];
      const decoration = theme.outdoor ? lv.scenery[index] : 0;
      const visualKind = decoration > 0 && decoration < 4 ? 0 : kind;
      const animated = isAnimatedFloorTile(visualKind, Boolean(theme.outdoor)) ||
        visualKind === STAIRS_UP;
      if (paintedFloor || !animated) {
        const sx = x * TILE;
        const sy = y * TILE;
        if (paintedFloor ? visualKind !== 1 : true) {
          drawWorldTileArt(
            ctx,
            x,
            visualKind,
            sx,
            sy,
            (x * 31 + y * 17) & 7,
            theme,
            0,
            paintedFloor,
            paintedFloor ? "base" : "all",
          );
        }
        if (!paintedFloor) drawTerrainEdges(ctx, lv, x, y, sx, sy, theme);
      }
      if (theme.outdoor && (paintedFloor || decoration !== 1)) {
        drawForestScenery(
          ctx,
          lv,
          x,
          y,
          x * TILE,
          y * TILE,
          0,
          paintedFloor,
          paintedFloor ? "base" : "all",
        );
      }
    }
  }
  drawStaticBossRoomDecor(ctx, lv as FloorLevel);
  drawStaticTeleportPit(ctx, (lv as FloorLevel).teleportPit);
}

export function drawWorldTiles(
  ctx: CanvasRenderingContext2D,
  state: WorldTileState,
  cameraX: number,
  cameraY: number,
  time: number,
  theme: Theme,
  options: WorldTileRenderOptions,
) {
  const lv: WorldTileLevel = state.level;
  const paintedAshfen = Boolean(
    state.villageOpen &&
    state.walkableVillage &&
    state.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  );
  const paintedFloor = Boolean(options.paintedFloor && !state.villageOpen && !paintedAshfen);
  const topdownMap = paintedAshfen ? getAshfenTopdownMap() : null;
  if (paintedAshfen && getAshfenTopdownFullMap().image) return;
  const worldWidth = paintedAshfen ? ASHFEN_TOPDOWN_MAP_WIDTH : lv.w * TILE;
  const worldHeight = paintedAshfen ? ASHFEN_TOPDOWN_MAP_HEIGHT : lv.h * TILE;
  // Painted floors carry two pixels per world pixel, so their props do too.
  const detail = paintedFloor ? 2 : 1;
  const surfaceWidth = worldWidth * detail;
  const surfaceHeight = worldHeight * detail;
  const fingerprint = `${floorLayerFingerprint(lv, theme)}${
    paintedAshfen ? `:ashfen:${topdownMap?.revision ?? 0}` : ""
  }${paintedFloor ? ":painted-floor-overlay" : ""}`;
  let floorSurface = floorSurfaces.get(ctx.canvas);
  if (
    !floorSurface ||
    floorSurface.fingerprint !== fingerprint ||
    floorSurface.canvas.width !== surfaceWidth ||
    floorSurface.canvas.height !== surfaceHeight
  ) {
    const surface = createRenderSurface(ctx.canvas, surfaceWidth, surfaceHeight);
    if (paintedAshfen) {
      surface.context.fillStyle = theme.bg;
      surface.context.fillRect(0, 0, worldWidth, worldHeight);
      surface.context.imageSmoothingEnabled = false;
      if (topdownMap?.image) {
        surface.context.drawImage(topdownMap.image, 0, 0, worldWidth, worldHeight);
      }
    } else {
      if (paintedFloor) surface.context.setTransform(detail, 0, 0, detail, 0, 0);
      drawStaticFloorLayer(surface.context, lv, theme, paintedFloor);
      if (paintedFloor) {
        applyPaintedBiomeGradeToOverlay(
          surface.context,
          surfaceWidth,
          surfaceHeight,
          theme.biome ?? Boolean(theme.outdoor),
        );
      }
    }
    floorSurface = { fingerprint, canvas: surface.canvas };
    floorSurfaces.set(ctx.canvas, floorSurface);
  }
  if (paintedFloor) {
    ctx.drawImage(floorSurface.canvas, -cameraX, -cameraY, worldWidth, worldHeight);
  } else {
    ctx.drawImage(floorSurface.canvas, -cameraX, -cameraY);
  }

  if (paintedAshfen) return;
  const t0x = Math.max(0, Math.floor(cameraX / TILE));
  const t0y = Math.max(0, Math.floor(cameraY / TILE));
  const t1x = Math.min(lv.w, Math.ceil((cameraX + getGameViewWidth()) / TILE));
  const t1y = Math.min(lv.h, Math.ceil((cameraY + GBA_H) / TILE));
  for (let y = t0y; y < t1y; y++) {
    for (let x = t0x; x < t1x; x++) {
      const kind = lv.tiles[y * lv.w + x];
      const decoration = theme.outdoor ? lv.scenery[y * lv.w + x] : 0;
      // Signs and fences replace solid tree art; their collision stays unchanged.
      const visualKind = decoration > 0 && decoration < 4 ? 0 : kind;
      const screenX = x * TILE - cameraX;
      const screenY = y * TILE - cameraY;
      if (isAnimatedFloorTile(visualKind, Boolean(theme.outdoor)) || visualKind === STAIRS_UP) {
        drawWorldTileArt(
          ctx,
          x,
          visualKind,
          screenX,
          screenY,
          (x * 31 + y * 17) & 7,
          theme,
          time,
          paintedFloor,
          paintedFloor ? "effects" : "all",
        );
        if (!paintedFloor) drawTerrainEdges(ctx, lv, x, y, screenX, screenY, theme);
      }
      for (const runeGate of lv.gates) {
        const runeOrderIndex = runeGate.runeIndices.indexOf(y * lv.w + x);
        if (runeOrderIndex >= 0) {
          drawCryptRune(
            ctx,
            kind,
            screenX,
            screenY,
            time,
            runeOrderIndex < runeGate.progress,
            paintedFloor,
          );
          break;
        }
        const clueIndex = runeGate.runeClueIndices?.indexOf(y * lv.w + x) ?? -1;
        if (clueIndex >= 0) {
          drawRuneInscription(
            ctx,
            screenX,
            screenY,
            time,
            runeGate.runeClueRead?.[clueIndex] === true,
            paintedFloor,
          );
          break;
        }
      }
      if (theme.outdoor && decoration === 1) {
        drawForestScenery(
          ctx,
          lv,
          x,
          y,
          screenX,
          screenY,
          time,
          paintedFloor,
          paintedFloor ? "effects" : "all",
        );
      }
    }
  }
  for (const gate of lv.gates) {
    const gateX = gate.gateIndex % lv.w;
    const gateY = Math.floor(gate.gateIndex / lv.w);
    if (gateX < t0x - 1 || gateX >= t1x + 1 || gateY < t0y - 1 || gateY >= t1y + 1) continue;
    drawCryptGate(
      ctx,
      gateX * TILE - cameraX,
      gateY * TILE - cameraY,
      gate.orientation,
      gate.open,
      time,
      paintedFloor,
    );
  }
  drawBossRoomGate(ctx, state, cameraX, cameraY, time, theme, {
    ...options,
    paintedFloor,
  });
}

