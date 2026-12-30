import { setCanvasUiFont } from "./uiText";
import { drawItemArt, type IconItem } from "../../components/itemIcons";
import { drawPickupArt, getItemArtRevision } from "../itemArt";
import {
  GATE_CLOSED,
  GATE_OPEN,
  GATE_SWITCH,
  GATE_SWITCH_USED,
  RUNE_EYE,
  RUNE_MOON,
  RUNE_SUN,
  type GateControl,
} from "../dungeonGates";
import { getBossForDepth } from "../areaDefinitions";
import { ASHFEN_HUB_SAVE_VERSION, normalizeAshfenQuestProgress } from "../ashfenVillage";
import { STAIRS_UP, type FloorLevel } from "../floorHistory";
import {
  BOSS_CHEST_CLOSED,
  BOSS_CHEST_OPEN,
  GBA_H,
  getGameViewWidth,
  PAL,
  TILE,
  snapToScenePixel,
} from "./constants";
import type { Theme } from "./types";
import { createRenderSurface } from "./cache";
import { ASHFEN_VILLAGE_COBBLESTONE } from "../ashfenWalkableVillage";
import { drawTomasCharacter } from "./sprites";
import {
  drawChestProp,
  drawGateProp,
  drawMerchantProp,
  drawShrineProp,
  drawStairsProp,
  type PropPass,
} from "./propArt";
import { RARITY_COLOR } from "../rarityColors";
import type { Rarity } from "../inventory/types";

const itemIconCanvases = new WeakMap<object, {
  signature: string;
  canvas: HTMLCanvasElement;
}>();

function drawCachedItemIcon(
  ctx: CanvasRenderingContext2D,
  item: IconItem,
  x: number,
  y: number,
) {
  const signature = `${item.slot}|${item.rarity}|${item.name}|${item.base ?? ""}|${item.classId ?? ""}|${getItemArtRevision()}`;
  let cached = itemIconCanvases.get(item);
  if (!cached || cached.signature !== signature) {
    const surface = createRenderSurface(ctx.canvas, 16, 16);
    drawItemArt(surface.context, item, 0, 0, 1);
    cached = { signature, canvas: surface.canvas };
    itemIconCanvases.set(item, cached);
  }
  ctx.drawImage(cached.canvas, x, y);
}

export type WorldObjectLevel = Pick<FloorLevel, "w" | "h" | "tiles"> & {
  gates: Array<{
    gateIndex: number;
    orientation: GateControl["orientation"];
    open: boolean;
    runeIndices: number[];
    progress: number;
    runeClueIndices?: number[];
    runeClueRead?: boolean[];
  }>;
  scenery: Uint8Array;
};

export type BossRoomObjectOptions = {
  isBossRoomSealed: (state: any) => boolean;
  getBossRoomGatePosition: (level: any) => { x: number; y: number };
  paintedFloor?: boolean;
};

type WorldTileDrawPass = PropPass;

/** Detailed props for the painted floors; false when the tile has none. */
function drawPaintedProp(
  ctx: CanvasRenderingContext2D,
  kind: number,
  x: number,
  y: number,
  time: number,
  pass: PropPass,
) {
  if (kind === 2 || kind === STAIRS_UP) {
    drawStairsProp(ctx, x, y, kind === STAIRS_UP, time, pass);
  } else if (kind === 5 || kind === 6) {
    drawShrineProp(ctx, x, y, kind === 6, time, pass);
  } else if (kind === 7) {
    drawMerchantProp(ctx, x, y, time, pass);
  } else if (kind === 8 || kind === 9 || kind === BOSS_CHEST_CLOSED || kind === BOSS_CHEST_OPEN) {
    drawChestProp(
      ctx,
      x,
      y,
      kind === 9 || kind === BOSS_CHEST_OPEN,
      kind === BOSS_CHEST_CLOSED || kind === BOSS_CHEST_OPEN,
      time,
      pass,
    );
  } else {
    return false;
  }
  return true;
}

function gradeObjectColor(color: string, outdoor: boolean) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const tint = outdoor ? [95, 142, 120] : [105, 126, 164];
  const channels = [1, 3, 5].map((offset, index) => {
    const original = Number.parseInt(color.slice(offset, offset + 2), 16);
    const factor = 1 - 0.33 + 0.33 * tint[index]! / 255;
    return Math.round(original * factor).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

export function drawWorldTileArt(
  ctx: CanvasRenderingContext2D,
  tx: number,
  kind: number,
  px0: number,
  py0: number,
  hash: number,
  th: Theme,
  t = 0,
  paintedFloor = false,
  pass: WorldTileDrawPass = "all",
) {
  const drawBase = pass !== "effects";
  const drawEffects = pass !== "base";
  // Painted floor mode supplies the wall/floor plate underneath these existing
  // objects, so retain the object art and omit only its former flat tile base.
  if (paintedFloor && kind === 1) return;
  if (!drawBase && !drawEffects) return;
  if (paintedFloor && drawPaintedProp(ctx, kind, px0, py0, t, pass)) return;
  if (kind === 1 && th.outdoor) {
    if (!drawBase) return;
    // Consistent scalloped treetops form readable forest borders.
    ctx.fillStyle = th.floor2;
    ctx.fillRect(px0, py0, TILE, TILE);
    ctx.fillStyle = th.wallDark;
    ctx.fillRect(px0 + 3, py0 + 13, 10, 2);
    ctx.fillRect(px0 + 7, py0 + 10, 3, 6);
    ctx.fillRect(px0 + 2, py0 + 3, 12, 9);
    ctx.fillRect(px0 + 4, py0 + 1, 8, 12);
    ctx.fillStyle = th.wallLit;
    ctx.fillRect(px0 + 3, py0 + 3, 10, 7);
    ctx.fillRect(px0 + 5, py0 + 2, 6, 10);
    ctx.fillStyle = th.wallTop;
    ctx.fillRect(px0 + 5, py0 + 2, 6, 3);
    ctx.fillRect(px0 + 3, py0 + 5, 3, 2);
    ctx.fillRect(px0 + 8, py0 + 6, 4, 2);
    ctx.fillStyle = th.floorHi;
    ctx.fillRect(px0 + 6, py0 + 3, 3, 1);
  } else if (kind === 1) {
    // wall
    ctx.fillStyle = th.wallDark;
    ctx.fillRect(px0, py0, TILE, TILE);
    ctx.fillStyle = th.wallLit;
    ctx.fillRect(px0, py0, TILE, 4);
    ctx.fillStyle = th.wallTop;
    ctx.fillRect(px0, py0, TILE, 2);
    // brick lines
    ctx.fillStyle = th.crack;
    ctx.fillRect(px0, py0 + 7, TILE, 1);
    ctx.fillRect(px0 + (hash & 1 ? 5 : 10), py0 + 8, 1, 4);
    ctx.fillRect(px0, py0 + 12, TILE, 1);
    ctx.fillRect(px0 + (hash & 2 ? 3 : 12), py0 + 13, 1, 3);
  } else if (
    kind === 0 ||
    kind === 3 ||
    (kind === ASHFEN_VILLAGE_COBBLESTONE && th.outdoor) ||
    kind === GATE_CLOSED ||
    kind === GATE_OPEN ||
    kind === GATE_SWITCH ||
    kind === GATE_SWITCH_USED ||
    kind === RUNE_SUN ||
    kind === RUNE_EYE ||
    kind === RUNE_MOON
  ) {
    if (drawBase && !paintedFloor) {
      ctx.fillStyle = th.floor1;
      ctx.fillRect(px0, py0, TILE, TILE);
      // subtle speckles
      ctx.fillStyle = th.floorHi;
      ctx.fillRect(px0 + ((hash * 3) % 14), py0 + ((hash * 5) % 14), 1, 1);
      ctx.fillRect(px0 + ((hash * 7) % 14) + 1, py0 + ((hash * 11) % 14), 1, 1);
    }
    if (drawBase && kind === ASHFEN_VILLAGE_COBBLESTONE && th.outdoor) {
      // Ashfen's new cross-streets use a subdued, tiled cobblestone surface.
      ctx.fillStyle = "#55504a";
      ctx.fillRect(px0, py0, TILE, TILE);
      ctx.fillStyle = "#71695b";
      ctx.fillRect(px0 + 1, py0 + 1, 6, 5);
      ctx.fillRect(px0 + 9, py0 + 2, 6, 5);
      ctx.fillRect(px0 + 3, py0 + 9, 5, 6);
      ctx.fillRect(px0 + 10, py0 + 9, 5, 6);
      ctx.fillStyle = "#393732";
      ctx.fillRect(px0, py0 + 7, TILE, 1);
      ctx.fillRect(px0 + 8, py0, 1, 7);
      ctx.fillRect(px0 + 7, py0 + 8, 1, 8);
      ctx.fillRect(px0, py0 + 8, 7, 1);
    } else if (drawBase && kind === 3 && th.outdoor && !paintedFloor) {
      // grass tufts + flowers
      ctx.fillStyle = th.floorHi;
      ctx.fillRect(px0 + 3, py0 + 9, 1, 3);
      ctx.fillRect(px0 + 5, py0 + 8, 1, 4);
      ctx.fillRect(px0 + 10, py0 + 10, 1, 3);
      ctx.fillStyle = hash & 1 ? "#e8d24a" : "#d95c8a";
      ctx.fillRect(px0 + 9 + (hash & 1), py0 + 6, 2, 2);
    } else if (kind === 3 && !th.outdoor) {
      // biome-flavoured floor detail with a slow glow pulse
      if (drawEffects) {
        const pulse = 0.35 + 0.35 * Math.sin(t * 2.2 + (hash + tx) * 1.7);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = `rgba(${th.glow},1)`;
        if (paintedFloor) {
          // A glowing sigil cut into the paving.
          for (const [dx, dy, width, height] of [
            [7.5, 4, 1, 8], [4, 7.5, 8, 1], [6, 6, 1, 1], [9, 6, 1, 1], [6, 9, 1, 1], [9, 9, 1, 1],
          ]) ctx.fillRect(px0 + dx!, py0 + dy!, width!, height!);
        } else {
          ctx.fillRect(px0 + 5, py0 + 6, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
      if (drawBase && !paintedFloor) {
        ctx.fillStyle = th.crack;
        ctx.fillRect(px0 + 3, py0 + 11, 8, 1);
      }
    }
    if (drawBase && (kind === GATE_SWITCH || kind === GATE_SWITCH_USED)) {
      const activated = kind === GATE_SWITCH_USED;
      ctx.fillStyle = activated ? "#315d47" : "#5b4429";
      ctx.fillRect(px0 + 3, py0 + 9, 10, 5);
      ctx.fillStyle = activated ? "#72c497" : "#d2a54c";
      ctx.fillRect(px0 + 4, py0 + 8, 8, 2);
      ctx.fillRect(px0 + 7, py0 + 5, 2, 4);
      ctx.fillRect(px0 + 9, py0 + 4, 3, 2);
      ctx.fillStyle = activated ? "#a5e4b8" : "#f8d879";
      ctx.fillRect(px0 + 10, py0 + 3, 2, 2);
    }
  } else if (kind === 5 || kind === 6) {
    // shrine (5 = active, 6 = already used)
    if (drawBase && !paintedFloor) {
      ctx.fillStyle = th.floor2;
      ctx.fillRect(px0, py0, TILE, TILE);
    }
    const cxs = px0 + 8;
    const spent = kind === 6;
    const pulse = spent ? 0 : 0.5 + 0.5 * Math.sin(t * 2.5);
    if (drawEffects && !spent) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      const g = ctx.createRadialGradient(cxs, py0 + 7, 1, cxs, py0 + 7, 11 + pulse * 3);
      g.addColorStop(0, "rgba(150,230,255,0.8)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(px0 - 6, py0 - 6, TILE + 12, TILE + 12);
      ctx.restore();
    }
    if (drawBase) {
      // stone basin
      ctx.fillStyle = spent ? "#3a3a3e" : "#6d6f7a";
      ctx.fillRect(px0 + 3, py0 + 9, 10, 5);
      ctx.fillStyle = spent ? "#2a2a2e" : "#4a4c56";
      ctx.fillRect(px0 + 4, py0 + 13, 8, 2);
      ctx.fillStyle = spent ? "#33353c" : "#8a8d99";
      ctx.fillRect(px0 + 5, py0 + 4, 6, 6);
    }
    if (drawEffects && !spent) {
      ctx.fillStyle = "#9fe8ff";
      ctx.globalAlpha = 0.6 + 0.4 * pulse;
      ctx.fillRect(px0 + 6, py0 + 3 - pulse, 4, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px0 + 7, py0 + 4 - pulse, 2, 2);
      ctx.globalAlpha = 1;
    }
  } else if (
    kind === 8 || kind === 9 ||
    kind === BOSS_CHEST_CLOSED || kind === BOSS_CHEST_OPEN
  ) {
    // 8/9 are ordinary chests; 10/11 mark the boss's epic-reward chest.
    if (drawBase && !paintedFloor) {
      ctx.fillStyle = th.floor2;
      ctx.fillRect(px0, py0, TILE, TILE);
    }
    const bossChest = kind === BOSS_CHEST_CLOSED || kind === BOSS_CHEST_OPEN;
    const open = kind === 9 || kind === BOSS_CHEST_OPEN;
    if (drawEffects && !open) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      const p = 0.5 + 0.5 * Math.sin(t * 3);
      const g = ctx.createRadialGradient(px0 + 8, py0 + 9, 1, px0 + 8, py0 + 9, 9 + p * 2);
      g.addColorStop(0, "rgba(255,214,102,0.45)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(px0 - 4, py0 - 4, TILE + 8, TILE + 8);
      ctx.restore();
    }
    if (drawBase) {
      ctx.fillStyle = "#5a3a1c";
      ctx.fillRect(px0 + 2, py0 + 8, 12, 6);
      ctx.fillStyle = "#8a5a2c";
      ctx.fillRect(px0 + 3, py0 + 9, 10, 4);
      if (open) {
        ctx.fillStyle = "#1a120b";
        ctx.fillRect(px0 + 3, py0 + 7, 10, 2);
        ctx.fillStyle = "#5a3a1c";
        ctx.fillRect(px0 + 2, py0 + 3, 12, 4);
      } else {
        ctx.fillStyle = "#6b4424";
        ctx.fillRect(px0 + 2, py0 + 5, 12, 4);
        ctx.fillStyle = "#e0b330";
        ctx.fillRect(px0 + 2, py0 + 8, 12, 1);
        ctx.fillRect(px0 + 7, py0 + 7, 2, 3);
      }
    }
    if (drawBase && bossChest) {
      ctx.fillStyle = "#ffdf75";
      ctx.fillRect(px0 + 1, py0 + 4, 1, 10);
      ctx.fillRect(px0 + 14, py0 + 4, 1, 10);
      ctx.fillRect(px0 + 4, py0 + 3, 8, 1);
    }
  } else if (kind === 7) {
    // wandering merchant stall
    if (drawBase && !paintedFloor) {
      ctx.fillStyle = th.floor2;
      ctx.fillRect(px0, py0, TILE, TILE);
    }
    const bob = Math.sin(t * 2.4) * 1;
    if (drawEffects) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      const gl = ctx.createRadialGradient(px0 + 8, py0 + 8, 1, px0 + 8, py0 + 8, 11);
      gl.addColorStop(0, "rgba(255,214,102,0.35)");
      gl.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gl;
      ctx.fillRect(px0 - 4, py0 - 4, TILE + 8, TILE + 8);
      ctx.restore();
      // The hooded merchant keeps his existing idle bob on the live layer.
      ctx.fillStyle = "#4b3b6b";
      ctx.fillRect(px0 + 5, py0 + 5 + bob, 6, 6);
      ctx.fillStyle = "#2a2140";
      ctx.fillRect(px0 + 6, py0 + 6 + bob, 4, 2);
      ctx.fillStyle = "#ffd666";
      ctx.fillRect(px0 + 7, py0 + 7 + bob, 1, 1);
      ctx.fillRect(px0 + 9, py0 + 7 + bob, 1, 1);
    }
    if (drawBase) {
      // awning and counter
      ctx.fillStyle = "#8a2f3a";
      ctx.fillRect(px0 + 1, py0 + 1, 14, 3);
      ctx.fillStyle = "#e8d24a";
      for (let i = 0; i < 4; i++) ctx.fillRect(px0 + 2 + i * 4, py0 + 1, 2, 3);
      ctx.fillStyle = "#6b4a2a";
      ctx.fillRect(px0 + 2, py0 + 12, 12, 3);
      ctx.fillStyle = "#ffd666";
      ctx.fillRect(px0 + 3, py0 + 11, 2, 1);
      ctx.fillRect(px0 + 11, py0 + 11, 2, 1);
    }
  } else if (kind === 4) {
    if (!drawEffects) return;
    // portal to the next world
    if (!paintedFloor) {
      ctx.fillStyle = th.outdoor ? th.floor2 : PAL.stairs;
      ctx.fillRect(px0, py0, TILE, TILE);
    }
    const cxp = px0 + 8;
    const cyp = py0 + 8;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    const g = ctx.createRadialGradient(cxp, cyp, 1, cxp, cyp, 12 + pulse * 3);
    g.addColorStop(0, "rgba(200,150,255,0.95)");
    g.addColorStop(0.5, "rgba(120,60,220,0.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px0 - 6, py0 - 6, TILE + 12, TILE + 12);
    // swirling ring
    ctx.strokeStyle = "#e2c6ff";
    ctx.globalAlpha = 0.7 + 0.3 * pulse;
    ctx.beginPath();
    ctx.arc(cxp, cyp, 5 + pulse, t * 5, t * 5 + 4.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cxp, cyp, 2.5 + pulse * 0.5, -t * 7, -t * 7 + 3.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.fillRect(cxp - 1, cyp - 1 + Math.sin(t * 4) * 2, 2, 2);
  } else if (kind === 2 || kind === STAIRS_UP) {
    const upstairs = kind === STAIRS_UP;
    if (drawBase) {
      // Painted floors omit flat bases for most props, but stairs need an
      // opaque landing so the steps read as a solid object over the texture.
      ctx.fillStyle = paintedFloor ? th.floor2 : PAL.stairs;
      ctx.fillRect(px0, py0, TILE, TILE);
    }
    if (drawBase) {
      ctx.fillStyle = th.wallTop;
      for (let i = 0; i < 4; i++) {
        const step = upstairs ? 3 - i : i;
        ctx.fillRect(px0 + 2 + step, py0 + 2 + i * 3, TILE - 4 - step * 2, 2);
      }
    }
    if (drawEffects) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      const gp = 0.25 + 0.25 * Math.sin(t * 4);
      ctx.globalAlpha = gp;
      ctx.fillStyle = `rgba(${th.glow},1)`;
      ctx.fillRect(px0 + 2, py0 + 2, TILE - 4, TILE - 4);
      ctx.restore();
    }
    if (drawBase) {
      ctx.fillStyle = upstairs ? "#9fcfff" : PAL.gold;
      const arrowY = upstairs ? py0 + 3 : py0 + 10;
      ctx.fillRect(px0 + 7, upstairs ? arrowY + 1 : arrowY - 2, 2, 4);
      ctx.fillRect(px0 + 5, upstairs ? arrowY + 2 : arrowY, 6, 1);
      ctx.fillRect(px0 + 6, upstairs ? arrowY + 1 : arrowY + 1, 4, 1);
    }
  }
}

export function drawCryptGate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  orientation: GateControl["orientation"],
  open: boolean,
  t: number,
  paintedFloor = false,
) {
  const horizontal = orientation === "horizontal";
  if (paintedFloor) {
    ctx.save();
    drawGateProp(ctx, x, y, horizontal, open, t);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.fillStyle = "#291d18";
  ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
  ctx.fillStyle = "#9b7139";
  if (horizontal) {
    ctx.fillRect(x + 1, y + 1, TILE - 2, 2);
    ctx.fillRect(x + 1, y + TILE - 3, TILE - 2, 2);
  } else {
    ctx.fillRect(x + 1, y + 1, 2, TILE - 2);
    ctx.fillRect(x + TILE - 3, y + 1, 2, TILE - 2);
  }
  ctx.fillStyle = "#d8bd78";
  if (open) {
    // The raised portcullis remains visible above the clear walking lane.
    if (horizontal) {
      ctx.fillRect(x + 3, y + 3, TILE - 6, 2);
      ctx.fillRect(x + 4, y + 6, 2, 3);
      ctx.fillRect(x + 8, y + 6, 2, 3);
      ctx.fillRect(x + 12, y + 6, 1, 3);
    } else {
      ctx.fillRect(x + 3, y + 3, 2, TILE - 6);
      ctx.fillRect(x + 6, y + 4, 3, 2);
      ctx.fillRect(x + 6, y + 8, 3, 2);
      ctx.fillRect(x + 6, y + 12, 3, 1);
    }
  } else {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2);
    if (horizontal) {
      for (let barX = x + 4; barX <= x + 12; barX += 4) {
        ctx.fillRect(barX, y + 3, 2, TILE - 6);
      }
      ctx.fillRect(x + 2, y + 7, TILE - 4, 2);
    } else {
      for (let barY = y + 4; barY <= y + 12; barY += 4) {
        ctx.fillRect(x + 3, barY, TILE - 6, 2);
      }
      ctx.fillRect(x + 7, y + 2, 2, TILE - 4);
    }
    ctx.fillStyle = "#ffd86a";
    ctx.fillRect(x + 7, y + 7, 2, 2);
  }
  ctx.restore();
}

export function drawCryptRune(
  ctx: CanvasRenderingContext2D,
  kind: number,
  x: number,
  y: number,
  t: number,
  activated: boolean,
  paintedFloor = false,
) {
  const color =
    kind === RUNE_SUN ? "#ffd86a" : kind === RUNE_EYE ? "#8de5df" : "#c7a0ff";
  const shade = (value: string) => paintedFloor ? gradeObjectColor(value, false) : value;
  const pulse = activated ? 1 : 0.72 + 0.28 * Math.sin(t * 3);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = shade(activated ? "#f5efd2" : "#332b3b");
  ctx.fillRect(x + 3, y + 3, 10, 10);
  ctx.fillStyle = shade(color);
  ctx.fillRect(x + 4, y + 4, 8, 8);
  ctx.fillStyle = shade("#28202a");
  if (kind === RUNE_SUN) {
    ctx.fillRect(x + 7, y + 5, 2, 6);
    ctx.fillRect(x + 5, y + 7, 6, 2);
  } else if (kind === RUNE_EYE) {
    ctx.fillRect(x + 5, y + 7, 6, 2);
    ctx.fillRect(x + 7, y + 6, 2, 4);
  } else {
    ctx.fillRect(x + 7, y + 5, 2, 6);
    ctx.fillRect(x + 5, y + 9, 6, 2);
    ctx.fillRect(x + 5, y + 5, 2, 2);
  }
  ctx.restore();
}

export function drawRuneInscription(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  read = false,
  paintedFloor = false,
) {
  const shade = (value: string) => paintedFloor ? gradeObjectColor(value, false) : value;
  ctx.save();
  ctx.fillStyle = shade("#17131a");
  ctx.fillRect(x + 2, y + 3, 12, 11);
  ctx.fillStyle = shade(read ? "#77716c" : "#8a7852");
  ctx.fillRect(x + 3, y + 2, 10, 11);
  ctx.fillStyle = shade("#29242b");
  ctx.fillRect(x + 4, y + 3, 8, 9);
  ctx.fillStyle = shade(read ? "#b7aa8b" : "#dfc27a");
  ctx.fillRect(x + 5, y + 4, 6, 1);
  ctx.fillRect(x + 5, y + 7, 6, 1);
  ctx.fillRect(x + 5, y + 10, 4, 1);
  if (!read) {
    ctx.globalAlpha = 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(time * 2.5));
    ctx.fillStyle = shade("#9fe8cf");
    ctx.fillRect(x + 2, y + 2, 12, 12);
  }
  ctx.restore();
}

export function drawBossRoomGate(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
  theme: Theme,
  options: BossRoomObjectOptions,
) {
  if (!options.isBossRoomSealed(state)) return;
  const gatePosition = options.getBossRoomGatePosition(state.level);
  drawCryptGate(
    ctx,
    gatePosition.x * TILE - cameraX,
    gatePosition.y * TILE - cameraY,
    "vertical",
    false,
    time,
    Boolean(options.paintedFloor),
  );
  ctx.save();
  ctx.fillStyle = theme.accent ?? "#9fffe2";
  setCanvasUiFont(ctx, 4);
  ctx.textAlign = "left";
  const gateLabel = getBossForDepth(state.depth, state.mapCatalogVersion) === "thornlord"
    ? "THORNLORD"
    : "MALAKAR";
  const rawLabelX = gatePosition.x * TILE - cameraX - 10;
  const labelX = Math.max(
    1,
    Math.min(getGameViewWidth() - ctx.measureText(gateLabel).width - 1, rawLabelX),
  );
  ctx.fillText(gateLabel, labelX, gatePosition.y * TILE - cameraY - 5);
  ctx.restore();
}

function drawLootGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  radius: number,
  strength: number,
) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, `${color}00`);
  ctx.globalAlpha = strength;
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

export function drawLoot(ctx: CanvasRenderingContext2D, loot: any, time = 0) {
  const bob = Math.sin(loot.bob) * 1.5;
  const cx = loot.x;
  const cy = loot.y + bob;
  if (loot.kind === "gold") {
    const pulse = 0.3 + 0.12 * Math.sin(time * 6 + loot.bob);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(cx - 4, cy + 5, 8, 2);
    drawLootGlow(ctx, cx, cy, PAL.gold, 11, pulse + 0.15);
    if (drawPickupArt(ctx, "gold", cx - 8, cy - 8)) return;
    ctx.fillStyle = "#5a3a08";
    ctx.fillRect(cx - 6, cy - 5, 12, 10);
    ctx.fillStyle = PAL.goldDark;
    ctx.fillRect(cx - 5, cy - 4, 10, 8);
    ctx.fillStyle = PAL.gold;
    ctx.fillRect(cx - 4, cy - 3, 8, 6);
    ctx.fillStyle = "#fff8c0";
    ctx.fillRect(cx - 2, cy - 3, 3, 2);
    ctx.fillRect(cx + 5, cy - 6, 2, 2);
  } else if (loot.kind === "item" && loot.item) {
    const col = RARITY_COLOR[loot.item.rarity as Rarity];
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(cx - 5, cy + 5, 10, 2);
    // pulsing rarity glow
    const p = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4 + loot.bob));
    drawLootGlow(ctx, cx, cy, col, 15, Math.min(1, p + 0.3));
    drawCachedItemIcon(
      ctx,
      loot.item as IconItem,
      snapToScenePixel(cx) - 8,
      snapToScenePixel(cy) - 8,
    );
    // sparkle
    if (loot.item.rarity !== "common" && Math.floor(time * 8 + loot.bob) % 5 === 0) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx + 3, cy - 6, 1, 1);
      ctx.fillRect(cx - 4, cy + 2, 1, 1);
    }
  } else if (loot.kind === "relic") {
    const pulse = 0.45 + 0.3 * Math.sin(time * 6 + loot.bob);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(cx - 5, cy + 6, 10, 2);
    drawLootGlow(ctx, cx, cy, "#75f0d0", 14, pulse + 0.1);
    if (drawPickupArt(ctx, "relic", cx - 8, cy - 8)) return;
    ctx.fillStyle = "#146b70";
    ctx.fillRect(cx - 5, cy - 7, 10, 14);
    ctx.fillStyle = "#9fffe2";
    ctx.fillRect(cx - 3, cy - 5, 6, 10);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 1, cy - 4, 2, 4);
  } else if (loot.kind === "seal") {
    const pulse = 0.55 + 0.3 * Math.sin(time * 5 + loot.bob);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(cx - 6, cy + 6, 12, 2);
    drawLootGlow(ctx, cx, cy, "#75dce4", 14, pulse);
    ctx.fillStyle = "#17333c";
    ctx.fillRect(cx - 5, cy - 7, 10, 14);
    ctx.fillStyle = "#9cf4ed";
    ctx.fillRect(cx - 2, cy - 5, 4, 10);
    ctx.fillRect(cx - 5, cy - 2, 10, 3);
    ctx.fillStyle = "#f2e2a3";
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  } else {
    const color = loot.kind === "hp" ? PAL.potionRed : PAL.potionBlue;
    const pulse = 0.28 + 0.12 * Math.sin(time * 5 + loot.bob);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(cx - 4, cy + 5, 8, 2);
    drawLootGlow(ctx, cx, cy, color, 11, pulse + 0.15);
    if (drawPickupArt(ctx, loot.kind === "hp" ? "hp" : "mp", cx - 8, cy - 8)) return;
    ctx.fillStyle = PAL.heroSteelDark;
    ctx.fillRect(cx - 2, cy - 6, 4, 2);
    ctx.fillStyle = color;
    ctx.fillRect(cx - 4, cy - 4, 8, 9);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(cx - 2, cy - 3, 2, 4);
  }
}

export function drawLootAndTomas(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
) {
  const viewWidth = getGameViewWidth();
  for (const loot of state.loot) {
    const screenX = loot.x - cameraX;
    const screenY = loot.y - cameraY;
    if (screenX < -20 || screenX > viewWidth + 20 || screenY < -20 || screenY > GBA_H + 20) continue;
    drawLoot(ctx, { ...loot, x: loot.x - cameraX, y: loot.y - cameraY }, time);
  }
  const tomas = state.tomasPositions?.[String(state.depth)] as
    | { x: number; y: number }
    | null
    | undefined;
  if (
    tomas &&
    state.villageHubVersion === ASHFEN_HUB_SAVE_VERSION &&
    !normalizeAshfenQuestProgress(state.ashfenQuests).tomasFound &&
    tomas.x * TILE + TILE / 2 - cameraX >= -12 &&
    tomas.x * TILE + TILE / 2 - cameraX <= viewWidth + 12 &&
    tomas.y * TILE + TILE / 2 - cameraY >= -12 &&
    tomas.y * TILE + TILE / 2 - cameraY <= GBA_H + 12
  ) {
    const tx = tomas.x * TILE + TILE / 2 - cameraX;
    const ty = tomas.y * TILE + TILE / 2 - cameraY;
    if (!drawTomasCharacter(ctx, tx, ty)) {
      ctx.fillStyle = "rgba(0,0,0,.42)";
      ctx.fillRect(snapToScenePixel(tx - 5), snapToScenePixel(ty + 5), 10, 2);
      ctx.fillStyle = "#42694a";
      ctx.fillRect(snapToScenePixel(tx - 4), snapToScenePixel(ty - 5), 8, 10);
      ctx.fillStyle = "#d6b889";
      ctx.fillRect(snapToScenePixel(tx - 3), snapToScenePixel(ty - 9), 6, 5);
      ctx.fillStyle = "#283a32";
      ctx.fillRect(snapToScenePixel(tx - 3), snapToScenePixel(ty - 10), 6, 2);
      ctx.fillStyle = "#90d59a";
      ctx.fillRect(snapToScenePixel(tx + 3), snapToScenePixel(ty - 8), 1, 1);
    }
    if (state.nearbyTomas) {
      const bob = Math.sin(time * 6) * 1.5;
      ctx.fillStyle = "rgba(0,0,0,.62)";
      ctx.fillRect(snapToScenePixel(tx - 4), snapToScenePixel(ty - 20 + bob), 8, 10);
      setCanvasUiFont(ctx, 4);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f6d64e";
      ctx.fillText("!", snapToScenePixel(tx), snapToScenePixel(ty - 13 + bob));
      ctx.textAlign = "left";
    }
  }
}

