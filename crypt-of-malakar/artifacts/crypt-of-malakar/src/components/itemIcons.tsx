import { useEffect, useRef } from "react";
import {
  drawItemSheetArt,
  hasItemSheetArt,
  whenItemArtReady,
} from "../lib/itemArt";
import type { PlayerClassId } from "../lib/playerClasses";
import type { ItemSlot } from "../lib/inventory/types";

/* Uploaded pixel-art icons with the original procedural art as a loading fallback. */

export type IconItem = {
  slot: ItemSlot;
  kind?: "material" | "consumable";
  rarity: "common" | "magic" | "rare" | "epic" | "legendary";
  name: string;
  base?: string;
  classId?: PlayerClassId;
};

const RARITY_METAL: Record<IconItem["rarity"], [string, string, string]> = {
  // [dark, mid, light]
  common: ["#5a5f66", "#9aa2ab", "#d7dde3"],
  magic: ["#2c4a86", "#5a8bd6", "#bcd8ff"],
  rare: ["#8a6a12", "#e0b330", "#fff0a8"],
  epic: ["#5a2b8a", "#9d5cff", "#e6c9ff"],
  legendary: ["#8e3d16", "#ff8a42", "#ffe0bd"],
};
const WOOD = ["#3b2413", "#6b4a2a", "#8a6335"];
const LEATHER = ["#3a2616", "#7a5230", "#a97a45"];

export function artKeyFor(it: IconItem): string {
  const src = (it.base ?? it.name).toLowerCase();
  if (it.kind === "material" || it.slot === "material") return "material";
  const table: [string, string][] = [
    ["apprentice hat", "wizardhat"],
    ["chain coif", "helm"],
    ["hood", "hood"],
    ["cap", "cap"],
    ["great helm", "greathelm"],
    ["horned helm", "horned"],
    ["antler helm", "horned"],
    ["crown", "crown"],
    ["helm", "helm"],
    ["spear", "spear"],
    ["glaive", "glaive"],
    ["hammer", "hammer"],
    ["hide wrap", "hide"],
    ["titan hide", "hide"],
    ["bark", "bark"],
    ["ranger coat", "ranger"],
    ["druid mail", "scale"],
    ["warden plate", "plate"],
    ["great sword", "greatsword"],
    ["apprentice robe", "rags"],
    ["falchion", "falchion"],
    ["dagger", "dagger"],
    ["short sword", "sword"],
    ["axe", "axe"],
    ["mace", "mace"],
    ["crypt plate", "cryptplate"],
    ["plate mail", "plate"],
    ["scale armor", "scale"],
    ["chain mail", "chain"],
    ["leather vest", "leather"],
    ["rags", "rags"],
  ];
  for (const [needle, key] of table) if (src.includes(needle)) return key;
  return it.slot === "weapon" ? "sword" : it.slot === "helmet" ? "cap" : "leather";

}

/** Draws a 16x16 icon into ctx with top-left at (ox, oy), each pixel `s` units. */
export function drawItemArt(
  ctx: CanvasRenderingContext2D,
  it: IconItem,
  ox = 0,
  oy = 0,
  s = 1,
) {
  if (drawItemSheetArt(ctx, it, ox, oy, 16 * s)) return;
  const [md, mm, ml] = RARITY_METAL[it.rarity];
  const key = artKeyFor(it);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(ox + x * s, oy + y * s, w * s, h * s);
  };
  const blade = (x: number, y: number, w: number, h: number) => {
    px(x, y, w, h, mm);
    px(x, y, 1, h, md);
    px(x + w - 1, y, 1, h, ml);
  };
  const hilt = (cx: number, y: number, half: number) => {
    px(cx - half, y, half * 2, 1, WOOD[2]);
    px(cx - half, y, half * 2, 1, it.rarity === "common" ? WOOD[2] : ml);
    px(cx - 1, y + 1, 2, 4, WOOD[1]);
    px(cx - 1, y + 5, 2, 1, WOOD[2]);
  };

  switch (key) {
    case "dagger": {
      px(8, 3, 1, 6, ml);
      blade(6, 4, 3, 5);
      px(7, 2, 1, 2, ml);
      hilt(7, 9, 2);
      break;
    }
    case "sword": {
      blade(7, 2, 3, 8);
      px(8, 1, 1, 1, ml);
      hilt(8, 10, 3);
      break;
    }
    case "greatsword": {
      blade(6, 1, 5, 9);
      px(8, 0, 1, 1, ml);
      px(4, 10, 9, 1, ml);
      px(7, 11, 3, 4, WOOD[1]);
      px(6, 15, 5, 1, ml);
      break;
    }
    case "falchion": {
      // curved wide blade
      px(6, 2, 3, 2, mm);
      px(7, 4, 4, 2, mm);
      px(8, 6, 4, 2, mm);
      px(8, 8, 3, 2, mm);
      px(6, 2, 1, 2, md);
      px(7, 4, 1, 2, md);
      px(8, 6, 1, 4, md);
      px(10, 4, 1, 4, ml);
      hilt(7, 10, 3);
      break;
    }
    case "axe": {
      px(7, 2, 2, 13, WOOD[1]);
      px(7, 2, 1, 13, WOOD[0]);
      px(9, 2, 4, 6, mm);
      px(12, 3, 1, 4, ml);
      px(9, 2, 4, 1, md);
      px(5, 3, 2, 4, md);
      px(5, 4, 2, 2, mm);
      break;
    }
    case "mace": {
      px(7, 6, 2, 9, WOOD[1]);
      px(7, 6, 1, 9, WOOD[0]);
      px(6, 2, 4, 4, mm);
      px(6, 2, 4, 1, md);
      px(9, 3, 1, 3, ml);
      px(5, 3, 1, 2, mm);
      px(10, 3, 1, 2, mm);
      px(7, 1, 2, 1, mm);
      px(7, 6, 2, 1, ml);
      break;
    }
    case "spear": {
      px(7, 5, 2, 11, WOOD[1]);
      px(7, 5, 1, 11, WOOD[0]);
      px(7, 1, 2, 4, mm);
      px(8, 1, 1, 4, ml);
      px(8, 0, 1, 1, ml);
      px(6, 3, 1, 2, md);
      px(9, 3, 1, 2, md);
      px(6, 5, 4, 1, ml);
      break;
    }
    case "glaive": {
      px(7, 7, 2, 9, WOOD[1]);
      px(7, 7, 1, 9, WOOD[0]);
      px(8, 1, 3, 2, mm);
      px(9, 3, 3, 2, mm);
      px(9, 5, 2, 2, mm);
      px(11, 2, 1, 3, ml);
      px(8, 1, 1, 2, md);
      px(6, 6, 5, 1, ml);
      px(5, 7, 2, 1, md);
      break;
    }
    case "hammer": {
      px(7, 6, 2, 10, WOOD[1]);
      px(7, 6, 1, 10, WOOD[0]);
      px(4, 2, 8, 5, mm);
      px(4, 2, 8, 1, md);
      px(4, 6, 8, 1, md);
      px(10, 3, 2, 3, ml);
      px(5, 3, 1, 3, ml);
      px(6, 7, 4, 1, ml);
      break;
    }
    // ---- helmets -----------------------------------------------
    case "hood": {
      const c = LEATHER;
      px(4, 3, 8, 8, c[1]);
      px(4, 3, 8, 1, c[2]);
      px(3, 5, 1, 5, c[0]);
      px(12, 5, 1, 5, c[0]);
      px(4, 10, 8, 1, c[0]);
      px(5, 6, 6, 4, "#120c07"); // face shadow
      px(6, 7, 1, 1, mm);
      px(9, 7, 1, 1, mm);
      px(4, 11, 3, 2, c[0]);
      px(9, 11, 3, 2, c[0]);
      break;
    }
    case "cap": {
      const c = LEATHER;
      px(4, 4, 8, 5, c[1]);
      px(4, 4, 8, 1, c[2]);
      px(3, 8, 10, 2, c[0]); // brim
      px(3, 8, 10, 1, c[2]);
      px(5, 5, 2, 1, c[2]);
      px(11, 5, 1, 3, c[0]);
      break;
    }
    case "wizardhat": {
      px(7, 1, 2, 2, mm);
      px(6, 3, 3, 2, mm);
      px(5, 5, 5, 2, mm);
      px(4, 7, 7, 2, mm);
      px(3, 9, 10, 1, md);
      px(2, 10, 12, 2, mm);
      px(2, 10, 12, 1, ml);
      px(7, 5, 2, 1, "#d8c7ff");
      break;
    }
    case "helm": {
      px(4, 3, 8, 7, mm);
      px(4, 3, 8, 1, ml);
      px(4, 9, 8, 1, md);
      px(3, 5, 1, 4, md);
      px(12, 5, 1, 4, ml);
      px(5, 6, 6, 2, "#0e0a06"); // visor slit
      px(7, 3, 2, 5, ml); // nasal ridge
      px(4, 10, 8, 1, md);
      break;
    }
    case "greathelm": {
      px(3, 2, 10, 10, mm);
      px(3, 2, 10, 1, ml);
      px(3, 2, 1, 10, md);
      px(12, 2, 1, 10, ml);
      px(4, 6, 8, 1, "#0e0a06");
      px(4, 8, 8, 1, "#0e0a06");
      px(7, 4, 2, 7, md); // center seam
      px(3, 11, 10, 1, md);
      px(6, 13, 4, 1, md);
      break;
    }
    case "horned": {
      px(4, 4, 8, 7, mm);
      px(4, 4, 8, 1, ml);
      px(5, 7, 6, 2, "#0e0a06");
      px(7, 4, 2, 4, ml);
      px(4, 11, 8, 1, md);
      // horns
      px(2, 2, 2, 3, "#e8e0cc");
      px(1, 0, 2, 3, "#cfc3a6");
      px(12, 2, 2, 3, "#e8e0cc");
      px(13, 0, 2, 3, "#cfc3a6");
      break;
    }
    case "crown": {
      px(3, 7, 10, 4, mm);
      px(3, 7, 10, 1, ml);
      px(3, 10, 10, 1, md);
      // spikes
      px(3, 3, 2, 4, mm);
      px(7, 2, 2, 5, mm);
      px(11, 3, 2, 4, mm);
      px(4, 3, 1, 4, ml);
      px(8, 2, 1, 5, ml);
      px(12, 3, 1, 4, ml);
      // gems
      px(3, 2, 2, 2, "#e0405a");
      px(7, 1, 2, 2, "#5ad0ff");
      px(11, 2, 2, 2, "#7ce06a");
      px(5, 8, 1, 1, "#fff0a8");
      px(10, 8, 1, 1, "#fff0a8");
      break;
    }
    case "material": {
      px(4, 5, 8, 7, mm);
      px(6, 3, 4, 2, ml);
      px(6, 12, 4, 2, md);
      px(7, 7, 2, 3, "#fff0a8");
      px(11, 8, 2, 1, ml);
      break;
    }
    // ---- armor -------------------------------------------------
    default: {
      const MOSS: [string, string, string] = ["#22381f", "#456b34", "#7fa855"];
      const BARK: [string, string, string] = ["#2e2116", "#5c4327", "#8a6a3c"];
      const body =
        key === "rags" || key === "leather" || key === "ranger"
          ? LEATHER
          : key === "hide"
            ? MOSS
            : key === "bark"
              ? BARK
              : ([md, mm, ml] as [string, string, string]);

      // torso silhouette
      px(4, 3, 8, 10, body[1]);
      px(2, 4, 2, 5, body[1]); // left shoulder/sleeve
      px(12, 4, 2, 5, body[1]);
      px(4, 3, 8, 1, body[2]);
      px(4, 12, 8, 1, body[0]);
      px(2, 4, 1, 5, body[0]);
      px(13, 4, 1, 5, body[2]);
      // neck opening
      px(7, 3, 2, 2, "#1a120b");

      if (key === "rags") {
        px(5, 11, 1, 3, body[0]);
        px(8, 11, 1, 4, body[0]);
        px(10, 11, 1, 2, body[0]);
        px(6, 6, 2, 1, "#1a120b");
      } else if (key === "leather") {
        px(4, 7, 8, 1, body[0]);
        px(7, 7, 2, 1, mm);
        px(5, 5, 1, 1, body[2]);
        px(10, 9, 1, 1, body[2]);
      } else if (key === "hide") {
        px(4, 6, 8, 1, body[0]);
        px(5, 8, 2, 2, body[2]);
        px(9, 5, 2, 2, body[2]);
        px(6, 11, 2, 2, body[0]);
        px(10, 11, 1, 2, body[0]);
      } else if (key === "bark") {
        for (let y = 4; y < 12; y += 3) px(4, y, 8, 1, body[0]);
        px(6, 5, 1, 6, body[2]);
        px(9, 5, 1, 6, body[2]);
      } else if (key === "ranger") {
        px(4, 7, 8, 1, body[0]);
        px(7, 4, 2, 8, "#2f4a2a");
        px(5, 6, 1, 1, "#7fa855");
        px(10, 9, 1, 1, "#7fa855");
        px(6, 3, 4, 1, "#2f4a2a");
      } else if (key === "chain") {

        for (let y = 4; y < 12; y += 2)
          for (let x = 4; x < 12; x += 2) px(x + ((y / 2) % 2), y, 1, 1, body[2]);
      } else if (key === "scale") {
        for (let y = 5; y < 12; y += 2)
          for (let x = 4; x < 12; x += 2) {
            px(x + ((y % 4 === 1 ? 0 : 1)), y, 2, 1, body[2]);
            px(x + ((y % 4 === 1 ? 0 : 1)), y + 1, 2, 1, body[0]);
          }
      } else if (key === "plate") {
        px(4, 6, 8, 1, body[0]);
        px(7, 4, 2, 8, body[2]);
        px(5, 8, 2, 3, body[2]);
        px(9, 8, 2, 3, body[2]);
      } else {
        // cryptplate — ornate, skull emblem
        px(4, 6, 8, 1, body[0]);
        px(7, 4, 2, 8, body[2]);
        px(6, 7, 4, 4, "#e8e0cc");
        px(7, 8, 1, 1, "#1a120b");
        px(9, 8, 1, 1, "#1a120b");
        px(7, 10, 3, 1, "#1a120b");
        px(3, 3, 1, 1, "#e0b330");
        px(12, 3, 1, 1, "#e0b330");
      }
      break;
    }
  }

}

const INVENTORY_ICON_SIZE = 32;
const INVENTORY_ICON_MARGIN = 3;

function drawInventoryItemIcon(
  ctx: CanvasRenderingContext2D,
  item: IconItem,
  tint?: string,
) {
  const source = document.createElement("canvas");
  const sourceSize = hasItemSheetArt(item) ? 32 : 16;
  source.width = sourceSize;
  source.height = sourceSize;
  const sourceCtx = source.getContext("2d");
  if (!sourceCtx) return;

  sourceCtx.imageSmoothingEnabled = false;
  drawItemArt(sourceCtx, item, 0, 0, sourceSize / 16);

  const pixels = sourceCtx.getImageData(0, 0, source.width, source.height).data;
  let left = source.width;
  let top = source.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (pixels[(y * source.width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) return;

  const artWidth = right - left + 1;
  const artHeight = bottom - top + 1;
  const maxArtSize = INVENTORY_ICON_SIZE - INVENTORY_ICON_MARGIN * 2;
  const scale = Math.min(maxArtSize / artWidth, maxArtSize / artHeight);
  const drawWidth = Math.min(
    maxArtSize,
    Math.max(Math.round(artWidth * scale), item.slot === "weapon" ? 16 : 1),
  );
  const drawHeight = Math.max(1, Math.round(artHeight * scale));
  const x = Math.floor((INVENTORY_ICON_SIZE - drawWidth) / 2);
  const y = Math.floor((INVENTORY_ICON_SIZE - drawHeight) / 2);

  const sprite = document.createElement("canvas");
  sprite.width = INVENTORY_ICON_SIZE;
  sprite.height = INVENTORY_ICON_SIZE;
  const spriteCtx = sprite.getContext("2d");
  if (!spriteCtx) return;
  spriteCtx.imageSmoothingEnabled = false;
  spriteCtx.drawImage(
    source,
    left,
    top,
    artWidth,
    artHeight,
    x,
    y,
    drawWidth,
    drawHeight,
  );

  const outline = document.createElement("canvas");
  outline.width = INVENTORY_ICON_SIZE;
  outline.height = INVENTORY_ICON_SIZE;
  const outlineCtx = outline.getContext("2d");
  if (!outlineCtx) return;
  outlineCtx.imageSmoothingEnabled = false;
  for (const [offsetX, offsetY] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    outlineCtx.drawImage(sprite, offsetX, offsetY);
  }
  outlineCtx.globalCompositeOperation = "source-in";
  outlineCtx.fillStyle = "#100a05";
  outlineCtx.fillRect(0, 0, INVENTORY_ICON_SIZE, INVENTORY_ICON_SIZE);

  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, INVENTORY_ICON_SIZE, INVENTORY_ICON_SIZE);
  ctx.drawImage(outline, 0, 0);
  ctx.drawImage(sprite, 0, 0);
  if (tint) {
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, INVENTORY_ICON_SIZE, INVENTORY_ICON_SIZE);
    ctx.restore();
  }
}

export function ItemIcon({
  item,
  size = 32,
  className = "",
  tint,
}: {
  item: IconItem;
  size?: number;
  className?: string;
  tint?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    drawInventoryItemIcon(ctx, item, tint);
    let active = true;
    void whenItemArtReady(item).then((loaded) => {
      if (active && loaded) drawInventoryItemIcon(ctx, item, tint);
    });
    return () => { active = false; };
  }, [item.name, item.rarity, item.slot, item.base, item.classId, tint]);
  return (
    <canvas
      ref={ref}
      width={INVENTORY_ICON_SIZE}
      height={INVENTORY_ICON_SIZE}
      className={className}
      style={{
        width: size,
        height: size,
        imageRendering: "pixelated",
        display: "block",
      }}
    />
  );
}
