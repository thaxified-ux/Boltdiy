import type { PlayerClassId } from "../playerClasses";
import type { SpriteDirection, VillageNpcSpriteInput } from "./types";

export const CHARACTER_SPRITE_URL = `${import.meta.env?.BASE_URL ?? "/"}ashfen-characters.png`;
export const CHARACTER_CELL_WIDTH = 104;
export const CHARACTER_CELL_HEIGHT = 100;
// Character cells hold 4x4 source pixels per art pixel. A 25px cell gives each
// art pixel exactly one logical pixel, the same density as the monster sheets.
export const HERO_SPRITE_HEIGHT = 25;
export const HERO_SPRITE_SCALE = HERO_SPRITE_HEIGHT / CHARACTER_CELL_HEIGHT;
export const HERO_SHADOW_RADIUS_X = 7;
export const HERO_SHADOW_RADIUS_Y = 2.6;
export const VILLAGER_SPRITE_HEIGHT = 22.5;

export type CharacterCellOptions = {
  alpha?: number;
  nightTint?: boolean;
  whiteFlash?: boolean;
  shadowRadiusX?: number;
  shadowRadiusY?: number;
  imageSmoothing?: boolean;
};

const DIRECTION_ROW: Record<SpriteDirection, number> = {
  down: 0,
  left: 1,
  right: 2,
  up: 3,
};
const CLASS_ROW: Record<PlayerClassId, number> = {
  warrior: 0,
  ranger: 4,
  arcanist: 8,
};
const VILLAGER_COLUMN: Record<VillageNpcSpriteInput["id"], number> = {
  elder: 0,
  sister: 1,
  smith: 2,
  merchant: 3,
  ghost: 4,
  tomas: 5,
};

let characterSheet: HTMLImageElement | null = null;
let loadStarted = false;

export function getHeroSpriteRow(
  classId: PlayerClassId,
  direction: SpriteDirection,
): number {
  return CLASS_ROW[classId] + DIRECTION_ROW[direction];
}

export function getHeroWalkFrame(
  classId: PlayerClassId,
  walkedDistance: number,
  moving: boolean,
): number {
  if (!moving) return 1;
  const loopDistance = classId === "warrior" ? 56 : 46;
  const frameCount = 6;
  const frameDistance = loopDistance / frameCount;
  const distanceInLoop = ((walkedDistance % loopDistance) + loopDistance) % loopDistance;
  return Math.floor(distanceInLoop / frameDistance);
}

export function getVillagerSpriteCell(id: VillageNpcSpriteInput["id"]) {
  return { row: 12, column: VILLAGER_COLUMN[id] };
}

export function getCharacterSpriteLayer(
  villageBackgroundVisible: boolean,
  spriteSheetLoaded: boolean,
): "sharp-village" | "game-canvas" {
  return villageBackgroundVisible && spriteSheetLoaded
    ? "sharp-village"
    : "game-canvas";
}

export function getCharacterSpriteSheet(): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  if (!characterSheet) characterSheet = new Image();
  if (!loadStarted) {
    loadStarted = true;
    characterSheet.src = CHARACTER_SPRITE_URL;
  }
  return characterSheet.complete && characterSheet.naturalWidth > 0
    ? characterSheet
    : null;
}

export function preloadCharacterSpriteSheet(): Promise<boolean> {
  const image = getCharacterSpriteSheet();
  if (!image) {
    if (typeof Image === "undefined") return Promise.resolve(false);
    const pending = characterSheet!;
    return new Promise((resolve) => {
      pending.onload = () => resolve(true);
      pending.onerror = () => resolve(false);
    });
  }
  return Promise.resolve(true);
}

export function drawCharacterShadow(
  ctx: CanvasRenderingContext2D,
  feetX: number,
  feetY: number,
  radiusX: number,
  radiusY = 2.2,
): void {
  ctx.save();
  ctx.translate(feetX + 0.66, feetY + 0.6);
  ctx.scale(1, radiusY / radiusX);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radiusX);
  gradient.addColorStop(0, "rgba(0,0,0,0.8)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.6)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(-radiusX, -radiusX, radiusX * 2, radiusX * 2);
  ctx.restore();
}

export function drawCharacterCell(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  row: number,
  column: number,
  feetX: number,
  feetY: number,
  height: number,
  options: CharacterCellOptions = {},
): void {
  const width = height * CHARACTER_CELL_WIDTH / CHARACTER_CELL_HEIGHT;
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  if (options.shadowRadiusX !== undefined) {
    drawCharacterShadow(
      ctx,
      feetX,
      feetY,
      options.shadowRadiusX,
      options.shadowRadiusY ?? 2.2,
    );
  }

  ctx.filter = options.whiteFlash
    ? "brightness(0) invert(1)"
    : options.nightTint
      ? "brightness(0.84) saturate(0.92)"
      : "none";
  const imageSmoothing = options.imageSmoothing ?? true;
  ctx.imageSmoothingEnabled = imageSmoothing;
  ctx.imageSmoothingQuality = imageSmoothing ? "high" : "low";
  ctx.drawImage(
    image,
    column * CHARACTER_CELL_WIDTH,
    row * CHARACTER_CELL_HEIGHT,
    CHARACTER_CELL_WIDTH,
    CHARACTER_CELL_HEIGHT,
    feetX - width / 2,
    feetY - height * 0.96,
    width,
    height,
  );
  ctx.restore();
}


