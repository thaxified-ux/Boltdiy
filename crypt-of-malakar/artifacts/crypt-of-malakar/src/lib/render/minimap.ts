import {
  GATE_CLOSED,
  GATE_SWITCH,
  GATE_SWITCH_USED,
  RUNE_EYE,
  RUNE_MOON,
  RUNE_SUN,
} from "../dungeonGates";
import { getMinimapSize } from "../minimap";
import { STAIRS_UP } from "../floorHistory";
import { ELITE_COLOR, GBA_W, getGameViewWidth, PAL, TILE } from "./constants";
import {
  createRenderSurface,
  minimapLayerFingerprint,
} from "./cache";
import { getGuiAsset } from "../guiAssets";

type MinimapSurface = {
  fingerprint: string;
  canvas: HTMLCanvasElement;
};

const minimapSurfaces = new WeakMap<HTMLCanvasElement, MinimapSurface>();

export function getMinimapPlacement(
  columns: number,
  rows: number,
  landscapeOverride?: boolean,
) {
  const viewWidth = getGameViewWidth();
  const landscape = landscapeOverride ?? viewWidth > GBA_W;
  const { scale, width, height } = getMinimapSize(
    columns,
    rows,
    landscape ? 40 : 36,
    landscape ? 24 : 26,
  );
  const contentWidth = landscape ? 40 : width;
  const contentHeight = landscape ? 24 : height;
  const x = landscape
    ? viewWidth - 3 - (contentWidth + 4) + 2
    : viewWidth - contentWidth - 5;
  const y = 5;
  return {
    scale,
    width: contentWidth,
    height: contentHeight,
    x,
    y,
    frame: {
      x: x - 2,
      y: y - 2,
      width: contentWidth + 4,
      height: contentHeight + 4,
    },
  };
}

export type MinimapRenderPlacement = {
  landscape?: boolean;
  localCanvas?: boolean;
};

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  state: any,
  isBossRoomSealed: (state: any) => boolean,
  placementOptions: MinimapRenderPlacement = {},
) {
  const lv = state.level;
  const explored: Uint8Array | undefined = state.explored;
  if (!explored || explored.length !== lv.w * lv.h) return;
  const landscape = placementOptions.landscape ?? getGameViewWidth() > GBA_W;
  const basePlacement = getMinimapPlacement(lv.w, lv.h, landscape);
  const minimapSize = getMinimapSize(
    lv.w,
    lv.h,
    landscape ? 40 : 36,
    landscape ? 24 : 26,
  );
  const contentWidth = landscape ? 40 : minimapSize.width;
  const contentHeight = landscape ? 24 : minimapSize.height;
  const localCanvas = Boolean(placementOptions.localCanvas);
  const {
    scale: sc,
    width: mw,
    height: mh,
    x: ox,
    y: oy,
    frame,
  } = localCanvas
    ? {
        scale: minimapSize.scale,
        width: contentWidth,
        height: contentHeight,
        x: 2,
        y: 2,
        frame: {
          x: 0,
          y: 0,
          width: contentWidth + 4,
          height: contentHeight + 4,
        },
      }
    : landscape
      ? {
          scale: minimapSize.scale,
          width: contentWidth,
          height: contentHeight,
          x: GBA_W - 3 - (contentWidth + 4) + 2,
          y: 5,
          frame: {
            x: GBA_W - 3 - (contentWidth + 4),
            y: 3,
            width: contentWidth + 4,
            height: contentHeight + 4,
          },
        }
      : basePlacement;
  ctx.globalAlpha = 0.8;

  const bezel = getGuiAsset("minimap-bezel-9slice.png");
  if (bezel) {
    ctx.imageSmoothingEnabled = false;
    drawNineSlice(ctx, bezel, frame.x, frame.y, frame.width, frame.height, 2);
  }

  const fingerprint = minimapLayerFingerprint(
    lv,
    explored,
    isBossRoomSealed(state),
  );
  let surface = minimapSurfaces.get(ctx.canvas);
  if (
    !surface ||
    surface.fingerprint !== fingerprint ||
    surface.canvas.width !== mw ||
    surface.canvas.height !== mh
  ) {
    const created = createRenderSurface(ctx.canvas, mw, mh);
    for (let y = 0; y < lv.h; y += 1) {
      for (let x = 0; x < lv.w; x += 1) {
        const i = y * lv.w + x;
        if (!explored[i]) continue;
        const t = lv.tiles[i];
        if (t === 1) created.context.fillStyle = "rgba(70,58,44,0.9)";
        else if (t === 2) created.context.fillStyle = PAL.gold;
        else if (t === STAIRS_UP) created.context.fillStyle = "#9fcfff";
        else if (t === GATE_CLOSED) created.context.fillStyle = "#f2c75c";
        else if (t === GATE_SWITCH) created.context.fillStyle = "#75d5ad";
        else if (t === GATE_SWITCH_USED) created.context.fillStyle = "#59816b";
        else if (t === RUNE_SUN) created.context.fillStyle = "#ffd86a";
        else if (t === RUNE_EYE) created.context.fillStyle = "#8de5df";
        else if (t === RUNE_MOON) created.context.fillStyle = "#c7a0ff";
        else created.context.fillStyle = "rgba(150,132,104,0.85)";
        created.context.fillRect(
          Math.floor(x * sc),
          Math.floor(y * sc),
          1,
          1,
        );
      }
    }

    // Render exits last so compressed terrain cannot overwrite their markers.
    created.context.fillStyle = PAL.gold;
    for (let i = 0; i < lv.tiles.length; i += 1) {
      if (lv.tiles[i] !== 2 || !explored[i]) continue;
      const x = Math.min(mw - 2, Math.floor((i % lv.w) * sc));
      const y = Math.min(mh - 2, Math.floor(Math.floor(i / lv.w) * sc));
      created.context.fillRect(x, y, 2, 2);
    }
    surface = { fingerprint, canvas: created.canvas };
    minimapSurfaces.set(ctx.canvas, surface);
  }
  ctx.drawImage(surface.canvas, ox, oy);

  // enemies (only in explored tiles)
  for (const e of state.enemies) {
    if (e.boss && isBossRoomSealed(state)) continue;
    const ex = Math.floor(e.x / TILE);
    const ey = Math.floor(e.y / TILE);
    if (ex < 0 || ey < 0 || ex >= lv.w || ey >= lv.h) continue;
    if (!explored[ey * lv.w + ex]) continue;
    ctx.fillStyle = e.elite ? (ELITE_COLOR[e.elite] ?? PAL.hp) : PAL.hp;
    ctx.fillRect(ox + Math.floor(ex * sc), oy + Math.floor(ey * sc), 1, 1);
  }

  // hero blip (blinks)
  if (Math.floor(state.t * 4) % 2 === 0) {
    const hx = Math.floor(state.hero.x / TILE);
    const hy = Math.floor(state.hero.y / TILE);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(
      ox + Math.min(mw - 2, Math.floor(hx * sc)),
      oy + Math.min(mh - 2, Math.floor(hy * sc)),
      2,
      2,
    );
  }
  ctx.globalAlpha = 1;
}

function drawNineSlice(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  border: number,
) {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  const middleSourceWidth = sourceWidth - border * 2;
  const middleSourceHeight = sourceHeight - border * 2;
  const middleWidth = Math.max(0, width - border * 2);
  const middleHeight = Math.max(0, height - border * 2);
  const sx = [0, border, sourceWidth - border];
  const sy = [0, border, sourceHeight - border];
  const sw = [border, middleSourceWidth, border];
  const sh = [border, middleSourceHeight, border];
  const dx = [x, x + border, x + width - border];
  const dy = [y, y + border, y + height - border];
  const dw = [border, middleWidth, border];
  const dh = [border, middleHeight, border];
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      ctx.drawImage(
        image,
        sx[column], sy[row], sw[column], sh[row],
        dx[column], dy[row], dw[column], dh[row],
      );
    }
  }
}
