import {
  ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  TILE_SIZE,
} from "./ashfenWalkableVillage";
type PixelContext = CanvasRenderingContext2D;

/** World-pixel y anchors used to depth-sort each complete scenery object. */
export const ASHFEN_BUILDING_DEPTHS = {
  elderHouse: 13 * TILE_SIZE,
  chapel: 7 * TILE_SIZE,
  bellTower: 7 * TILE_SIZE,
  smithy: 8 * TILE_SIZE,
  merchantCart: 22 * TILE_SIZE,
  well: 14 * TILE_SIZE,
  cryptGate: 24 * TILE_SIZE,
  cottages: 21 * TILE_SIZE,
  graveyard: 24 * TILE_SIZE,
  northWoods: 2 * TILE_SIZE,
  southWoods: 25 * TILE_SIZE,
} as const;

export const ASHFEN_LEGACY_BUILDING_DEPTHS = {
  elderHouse: 9 * TILE_SIZE,
  chapel: 6 * TILE_SIZE,
  bellTower: 8 * TILE_SIZE,
  smithy: 14 * TILE_SIZE,
  merchantCart: 22 * TILE_SIZE,
  well: 15 * TILE_SIZE,
  cryptGate: 24 * TILE_SIZE,
  borderWoods: 2 * TILE_SIZE,
  northWoods: 2 * TILE_SIZE,
  southWoods: 25 * TILE_SIZE,
} as const;

export type AshfenVillageObjectId =
  | "elderHouse"
  | "chapel"
  | "bellTower"
  | "smithy"
  | "merchantCart"
  | "well"
  | "cryptGate"
  | "borderWoods"
  | "cottages"
  | "graveyard";

export const ASHFEN_VILLAGE_OBJECTS: readonly AshfenVillageObjectId[] = [
  "borderWoods",
  "elderHouse",
  "chapel",
  "bellTower",
  "smithy",
  "cottages",
  "graveyard",
  "merchantCart",
  "well",
  "cryptGate",
];

export const ASHFEN_LEGACY_VILLAGE_OBJECTS: readonly AshfenVillageObjectId[] =
  ASHFEN_VILLAGE_OBJECTS.filter((id) => id !== "cottages" && id !== "graveyard");

function rect(ctx: PixelContext, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
}

function worldRect(
  ctx: PixelContext,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cameraX: number,
  cameraY: number,
) {
  rect(ctx, x - cameraX, y - cameraY, w, h, color);
}

function drawElderHouse(ctx: PixelContext, ox: number, oy: number) {
  rect(ctx, ox + 48, oy + 64, 128, 16, "#171911");
  rect(ctx, ox + 48, oy + 16, 128, 64, "#513522");
  rect(ctx, ox + 40, oy + 24, 144, 48, "#725033");
  rect(ctx, ox + 48, oy + 16, 128, 8, "#a47742");
  rect(ctx, ox + 56, oy + 8, 112, 8, "#8a5d34");
  rect(ctx, ox + 64, oy, 96, 8, "#69452a");
  rect(ctx, ox + 48, oy + 24, 8, 48, "#39271d");
  rect(ctx, ox + 176, oy + 24, 8, 48, "#39271d");
  rect(ctx, ox + 64, oy + 32, 24, 20, "#2a2118");
  rect(ctx, ox + 68, oy + 36, 16, 12, "#f3a849");
  rect(ctx, ox + 70, oy + 38, 12, 8, "#ffd77a");
  rect(ctx, ox + 76, oy + 36, 2, 12, "#80512c");
  rect(ctx, ox + 112, oy + 40, 32, 40, "#38251a");
  rect(ctx, ox + 120, oy + 48, 16, 32, "#6c4828");
  rect(ctx, ox + 124, oy + 52, 8, 28, "#201811");
  rect(ctx, ox + 152, oy + 28, 12, 8, "#a67a46");
  rect(ctx, ox + 96, oy + 80, 64, 8, "#8b663e");
  rect(ctx, ox + 104, oy + 88, 48, 8, "#543a25");
}

function drawChapel(ctx: PixelContext, ox: number, oy: number) {
  rect(ctx, ox + 224, oy + 80, 144, 12, "#171911");
  rect(ctx, ox + 232, oy + 32, 128, 52, "#77705a");
  rect(ctx, ox + 224, oy + 40, 144, 44, "#aaa083");
  rect(ctx, ox + 232, oy + 32, 128, 8, "#d1c49b");
  rect(ctx, ox + 240, oy + 24, 112, 8, "#8f7956");
  rect(ctx, ox + 248, oy + 16, 96, 8, "#6b5138");
  rect(ctx, ox + 256, oy + 8, 80, 8, "#493725");
  rect(ctx, ox + 280, oy + 52, 24, 32, "#34291e");
  rect(ctx, ox + 284, oy + 56, 16, 28, "#171712");
  rect(ctx, ox + 260, oy + 48, 12, 16, "#425354");
  rect(ctx, ox + 312, oy + 48, 12, 16, "#425354");
  rect(ctx, ox + 264, oy + 52, 4, 8, "#91b4a6");
  rect(ctx, ox + 316, oy + 52, 4, 8, "#91b4a6");
  rect(ctx, ox + 288, oy + 8, 8, 16, "#d5bd74");
  rect(ctx, ox + 284, oy + 12, 16, 4, "#d5bd74");
}

function drawBellTower(ctx: PixelContext, ox: number, oy: number) {
  rect(ctx, ox + 464, oy + 112, 96, 12, "#171911");
  rect(ctx, ox + 472, oy + 32, 80, 80, "#53493a");
  rect(ctx, ox + 464, oy + 40, 96, 72, "#76664b");
  rect(ctx, ox + 472, oy + 32, 80, 8, "#b39a68");
  rect(ctx, ox + 480, oy + 24, 64, 8, "#8c724d");
  rect(ctx, ox + 488, oy + 16, 48, 8, "#624a33");
  rect(ctx, ox + 496, oy + 8, 32, 8, "#4a3728");
  rect(ctx, ox + 480, oy + 48, 64, 4, "#332b23");
  rect(ctx, ox + 484, oy + 52, 56, 24, "#201c17");
  rect(ctx, ox + 496, oy + 56, 32, 4, "#b99b5e");
  rect(ctx, ox + 508, oy + 56, 8, 16, "#d7bc72");
  rect(ctx, ox + 488, oy + 88, 48, 24, "#31271e");
  rect(ctx, ox + 500, oy + 92, 24, 20, "#171512");
}

function drawForge(ctx: PixelContext, ox: number, oy: number, time: number) {
  rect(ctx, ox + 480, oy + 224, 112, 16, "#151710");
  rect(ctx, ox + 488, oy + 176, 104, 48, "#49301f");
  rect(ctx, ox + 480, oy + 184, 120, 40, "#69452b");
  rect(ctx, ox + 488, oy + 176, 104, 8, "#9a6535");
  rect(ctx, ox + 496, oy + 168, 88, 8, "#754a2b");
  rect(ctx, ox + 504, oy + 160, 72, 8, "#513522");
  rect(ctx, ox + 512, oy + 184, 40, 40, "#302019");
  rect(ctx, ox + 520, oy + 192, 24, 32, "#171411");
  const flicker = Math.sin(time * 11) * 2;
  rect(ctx, ox + 522, oy + 210 - flicker, 20, 8, "#e4672f");
  rect(ctx, ox + 526, oy + 202 - flicker, 12, 12, "#f2a53d");
  rect(ctx, ox + 530, oy + 198 - flicker, 4, 8, "#ffe08a");
  rect(ctx, ox + 560, oy + 188, 20, 16, "#b58c4e");
  rect(ctx, ox + 564, oy + 184, 12, 4, "#d8b867");
  rect(ctx, ox + 572, oy + 168, 8, 8, "#422c1d");
}

function drawMerchantCart(ctx: PixelContext, ox: number, oy: number, time: number) {
  rect(ctx, ox + 224, oy + 352, 88, 12, "#171911");
  rect(ctx, ox + 232, oy + 328, 80, 24, "#604126");
  rect(ctx, ox + 224, oy + 320, 96, 8, "#91643a");
  rect(ctx, ox + 232, oy + 312, 80, 8, "#76502f");
  rect(ctx, ox + 240, oy + 304, 64, 8, "#533922");
  rect(ctx, ox + 240, oy + 336, 64, 4, "#b18343");
  rect(ctx, ox + 240, oy + 344, 12, 12, "#2c2218");
  rect(ctx, ox + 288, oy + 344, 12, 12, "#2c2218");
  rect(ctx, ox + 244, oy + 346, 4, 4, "#a88756");
  rect(ctx, ox + 292, oy + 346, 4, 4, "#a88756");
  rect(ctx, ox + 264, oy + 328, 20, 24, "#302218");
  rect(ctx, ox + 268, oy + 332, 12, 20, "#17130f");
  const lantern = 0.82 + Math.sin(time * 4.5) * 0.12;
  ctx.globalAlpha = lantern;
  rect(ctx, ox + 306, oy + 324, 8, 12, "#f2bd4e");
  rect(ctx, ox + 308, oy + 326, 4, 8, "#fff0a0");
  ctx.globalAlpha = 1;
}

function drawWell(ctx: PixelContext, ox: number, oy: number) {
  rect(ctx, ox + 352, oy + 224, 48, 8, "#171911");
  rect(ctx, ox + 360, oy + 192, 32, 32, "#72674f");
  rect(ctx, ox + 356, oy + 196, 40, 24, "#998b6a");
  rect(ctx, ox + 364, oy + 200, 24, 16, "#293c3b");
  rect(ctx, ox + 368, oy + 204, 16, 8, "#60817a");
  rect(ctx, ox + 356, oy + 192, 40, 4, "#c4ae79");
  rect(ctx, ox + 360, oy + 184, 4, 12, "#5a422c");
  rect(ctx, ox + 388, oy + 184, 4, 12, "#5a422c");
  rect(ctx, ox + 360, oy + 184, 32, 4, "#765436");
  rect(ctx, ox + 372, oy + 176, 8, 8, "#c2a351");
}

function drawBorderWoods(
  ctx: PixelContext,
  cameraX: number,
  cameraY: number,
  version: number,
) {
  // Tree and fence crowns along the northern edge.
  for (let x = 0; x < 40; x += 3) {
    const wx = x * TILE_SIZE - cameraX;
    const wy = -cameraY;
    rect(ctx, wx + 3, wy + 8, 10, 20, "#34271c");
    rect(ctx, wx, wy + 4, 16, 13, "#17241b");
    rect(ctx, wx + 2, wy, 12, 12, "#263a27");
    rect(ctx, wx + 4, wy + 2, 7, 5, "#3a5231");
  }
  // Broken lower fence/hedgerow leaves the road and crypt approach readable.
  for (let x = 0; x < 40; x++) {
    const graveyardGap = version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION
      ? x >= 2 && x <= 4
      : x >= 2 && x <= 11;
    if (graveyardGap || (x >= 31 && x <= 38)) continue;
    const wx = x * TILE_SIZE - cameraX;
    const wy = 25 * TILE_SIZE - cameraY;
    rect(ctx, wx, wy + 3, 16, 4, "#513921");
    rect(ctx, wx + 2, wy, 3, 10, "#73502c");
    rect(ctx, wx + 11, wy, 3, 10, "#73502c");
    rect(ctx, wx + 3, wy + 1, 9, 2, "#9a7441");
  }
}

function drawCottages(ctx: PixelContext, cameraX: number, cameraY: number) {
  const cottage = (x: number, y: number, wall: string, roof: string, lit: boolean) => {
    worldRect(ctx, x + 4, y + 40, 72, 8, "#151710", cameraX, cameraY);
    worldRect(ctx, x + 8, y + 8, 64, 32, wall, cameraX, cameraY);
    worldRect(ctx, x + 4, y + 16, 72, 24, roof, cameraX, cameraY);
    worldRect(ctx, x + 8, y + 8, 64, 6, "#6f5540", cameraX, cameraY);
    worldRect(ctx, x + 16, y + 20, 12, 12, "#211b19", cameraX, cameraY);
    worldRect(ctx, x + 18, y + 22, 8, 8, lit ? "#d99543" : "#53616a", cameraX, cameraY);
    worldRect(ctx, x + 36, y + 28, 16, 12, "#35251d", cameraX, cameraY);
    worldRect(ctx, x + 40, y + 30, 8, 10, "#171411", cameraX, cameraY);
  };
  cottage(26 * TILE_SIZE, 17 * TILE_SIZE, "#594b3d", "#30282b", false);
  cottage(31 * TILE_SIZE, 17 * TILE_SIZE, "#62513c", "#392b27", true);
}

function drawGraveyard(ctx: PixelContext, cameraX: number, cameraY: number) {
  const stone = "#6c6a5e";
  const litStone = "#969181";
  // Low enclosing walls leave a two-tile opening from the village road.
  for (let x = 2; x <= 10; x += 1) {
    if (x === 5 || x === 6) continue;
    worldRect(ctx, x * TILE_SIZE, 18 * TILE_SIZE, TILE_SIZE, 4, "#494943", cameraX, cameraY);
    worldRect(ctx, x * TILE_SIZE + 2, 18 * TILE_SIZE - 2, 12, 3, stone, cameraX, cameraY);
  }
  for (let y = 18; y <= 24; y += 1) {
    for (const x of [2, 10]) {
      worldRect(ctx, x * TILE_SIZE, y * TILE_SIZE, 4, TILE_SIZE, "#494943", cameraX, cameraY);
      worldRect(ctx, x * TILE_SIZE - 2, y * TILE_SIZE + 2, 3, 12, stone, cameraX, cameraY);
    }
  }
  for (let x = 2; x <= 10; x += 1) {
    worldRect(ctx, x * TILE_SIZE, 24 * TILE_SIZE, TILE_SIZE, 4, "#494943", cameraX, cameraY);
  }
  const gravestone = (tx: number, ty: number, tint: string) => {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    worldRect(ctx, x + 4, y + 6, 8, 9, "#323331", cameraX, cameraY);
    worldRect(ctx, x + 5, y + 3, 6, 8, tint, cameraX, cameraY);
    worldRect(ctx, x + 7, y + 5, 2, 4, "#b6ae90", cameraX, cameraY);
  };
  gravestone(3, 20, litStone);
  gravestone(8, 20, stone);
  gravestone(3, 22, stone);
  gravestone(8, 22, litStone);
  // The chapel sits at the back of the yard with its door facing the path.
  worldRect(ctx, 4 * TILE_SIZE, 21 * TILE_SIZE + 4, 5 * TILE_SIZE, 3, "#252626", cameraX, cameraY);
  worldRect(ctx, 4 * TILE_SIZE + 4, 21 * TILE_SIZE, 5 * TILE_SIZE - 8, 12, "#777568", cameraX, cameraY);
  worldRect(ctx, 4 * TILE_SIZE + 8, 21 * TILE_SIZE - 4, 5 * TILE_SIZE - 16, 5, "#aaa083", cameraX, cameraY);
  worldRect(ctx, 5 * TILE_SIZE + 8, 21 * TILE_SIZE + 4, TILE_SIZE, 8, "#30271e", cameraX, cameraY);
  worldRect(ctx, 5 * TILE_SIZE + 11, 21 * TILE_SIZE + 5, 10, 7, "#171512", cameraX, cameraY);
  worldRect(ctx, 6 * TILE_SIZE + 6, 21 * TILE_SIZE + 1, 4, 6, "#d5bd74", cameraX, cameraY);
  worldRect(ctx, 6 * TILE_SIZE + 4, 21 * TILE_SIZE + 3, 8, 2, "#d5bd74", cameraX, cameraY);
}

function drawCryptGate(ctx: PixelContext, ox: number, oy: number) {
  rect(ctx, ox + 544, oy + 384, 80, 16, "#12130f");
  rect(ctx, ox + 544, oy + 336, 80, 48, "#302b27");
  rect(ctx, ox + 536, oy + 328, 96, 8, "#5f574a");
  rect(ctx, ox + 544, oy + 320, 80, 8, "#817158");
  rect(ctx, ox + 552, oy + 312, 64, 8, "#564a3c");
  rect(ctx, ox + 552, oy + 336, 8, 48, "#927b55");
  rect(ctx, ox + 608, oy + 336, 8, 48, "#927b55");
  rect(ctx, ox + 560, oy + 340, 4, 40, "#b39a67");
  rect(ctx, ox + 572, oy + 340, 4, 40, "#b39a67");
  rect(ctx, ox + 584, oy + 340, 4, 40, "#b39a67");
  rect(ctx, ox + 596, oy + 340, 4, 40, "#b39a67");
  rect(ctx, ox + 560, oy + 352, 40, 4, "#b39a67");
  rect(ctx, ox + 568, oy + 364, 8, 8, "#d7b755");
}

/** Draws one complete static object, suitable for y-sorting with actors. */
export function drawAshfenVillageObject(
  ctx: CanvasRenderingContext2D,
  objectId: AshfenVillageObjectId,
  cameraX: number,
  cameraY: number,
  time: number,
  version = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
) {
  ctx.imageSmoothingEnabled = false;
  const legacy = version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION;
  if (objectId === "borderWoods") {
    drawBorderWoods(ctx, cameraX, cameraY, version);
  } else if (objectId === "elderHouse") {
    drawElderHouse(
      ctx,
      (legacy ? 0 : 4 * TILE_SIZE) - cameraX,
      (legacy ? 4 : 7) * TILE_SIZE - cameraY,
    );
  } else if (objectId === "chapel") {
    drawChapel(
      ctx,
      (legacy ? 0 : -12 * TILE_SIZE) - cameraX,
      (legacy ? 2 : 1) * TILE_SIZE - cameraY,
    );
  } else if (objectId === "bellTower") {
    drawBellTower(
      ctx,
      (legacy ? 0 : -13 * TILE_SIZE) - cameraX,
      (legacy ? 2 * TILE_SIZE : -8) - cameraY,
    );
  } else if (objectId === "smithy") {
    drawForge(
      ctx,
      (legacy ? 0 : -TILE_SIZE) - cameraX,
      (legacy ? 0 : -7 * TILE_SIZE) - cameraY,
      time,
    );
  } else if (objectId === "merchantCart") {
    drawMerchantCart(
      ctx,
      (legacy ? 0 : -3 * TILE_SIZE) - cameraX,
      -cameraY,
      time,
    );
  } else if (objectId === "well") {
    drawWell(
      ctx,
      (legacy ? 0 : -4 * TILE_SIZE) - cameraX,
      (legacy ? 0 : -TILE_SIZE) - cameraY,
    );
    worldRect(ctx, 12 * TILE_SIZE + 4, 13 * TILE_SIZE + 12, 4, 2, "#b08a4a", cameraX, cameraY);
    worldRect(ctx, 26 * TILE_SIZE + 5, 15 * TILE_SIZE + 8, 3, 3, "#877246", cameraX, cameraY);
  } else if (objectId === "cottages" && !legacy) {
    drawCottages(ctx, cameraX, cameraY);
  } else if (objectId === "graveyard" && !legacy) {
    drawGraveyard(ctx, cameraX, cameraY);
  } else {
    drawCryptGate(ctx, -cameraX, -cameraY);
  }
}

/** Convenience pass for static scenery; use drawAshfenVillageObject for y-sorting. */
export function drawAshfenVillageBuildings(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  cameraY: number,
  time: number,
  version = ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
) {
  const objects = version === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION
    ? ASHFEN_LEGACY_VILLAGE_OBJECTS
    : ASHFEN_VILLAGE_OBJECTS;
  for (const objectId of objects) {
    drawAshfenVillageObject(ctx, objectId, cameraX, cameraY, time, version);
  }
}

