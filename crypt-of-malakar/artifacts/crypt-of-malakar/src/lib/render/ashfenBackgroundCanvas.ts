import {
  ASHFEN_PAINTED_VILLAGE_HEIGHT,
  ASHFEN_PAINTED_VILLAGE_WIDTH,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
} from "../ashfenWalkableVillage";
import { GBA_H, getGameViewWidth, snapToScenePixel } from "./constants";
import { getAshfenTopdownFullMap } from "./ashfenTopdownMap";
import { getAshfenVillagers } from "../ashfenWalkableVillage";
import {
  drawCharacterCell,
  getCharacterSpriteSheet,
  getVillagerSpriteCell,
  VILLAGER_SPRITE_HEIGHT,
} from "./characterSprites";
import { drawHero, getHeroSkillPose } from "./sprites";

export type RoundedSceneCamera = {
  cameraX: number;
  cameraY: number;
};

export function shouldShowAshfenMapBackground(
  state: any,
  screen: string,
  menuOpen: boolean,
) {
  return screen !== "title" &&
    !menuOpen &&
    state?.villageOpen === true &&
    state?.walkableVillage === true &&
    state?.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION &&
    !(typeof state?.villageArrivalT === "number" && state.villageArrivalT > 0) &&
    !state?.storyProgress?.currentScene;
}

export function getAshfenMapSourceRect(
  cameraX: number,
  cameraY: number,
  imageWidth: number,
  imageHeight: number,
) {
  const viewWidth = getGameViewWidth();
  const maxX = ASHFEN_PAINTED_VILLAGE_WIDTH - viewWidth;
  const maxY = ASHFEN_PAINTED_VILLAGE_HEIGHT - GBA_H;
  const worldX = Math.max(0, Math.min(maxX, cameraX));
  const worldY = Math.max(0, Math.min(maxY, cameraY));
  const scaleX = imageWidth / ASHFEN_PAINTED_VILLAGE_WIDTH;
  const scaleY = imageHeight / ASHFEN_PAINTED_VILLAGE_HEIGHT;
  let sx = worldX * scaleX;
  let sy = worldY * scaleY;
  let sw = viewWidth * scaleX;
  let sh = GBA_H * scaleY;
  const viewAspect = viewWidth / GBA_H;
  if (sw / sh > viewAspect) {
    const coveredWidth = sh * viewAspect;
    const centerX = sx + sw / 2;
    sw = coveredWidth;
    sx = Math.max(0, Math.min(imageWidth - sw, centerX - sw / 2));
  } else if (sw / sh < viewAspect) {
    const coveredHeight = sw / viewAspect;
    const centerY = sy + sh / 2;
    sh = coveredHeight;
    sy = Math.max(0, Math.min(imageHeight - sh, centerY - sh / 2));
  }
  return {
    sx,
    sy,
    sw,
    sh,
  };
}

export function hideAshfenMapBackground(
  backgroundCanvas: HTMLCanvasElement,
  gameCanvas: HTMLCanvasElement,
) {
  backgroundCanvas.style.display = "none";
  delete backgroundCanvas.dataset.cameraX;
  delete backgroundCanvas.dataset.cameraY;
  delete backgroundCanvas.dataset.mapReady;
  delete backgroundCanvas.dataset.charactersDrawn;
  delete backgroundCanvas.dataset.characterLayer;
  gameCanvas.style.backgroundColor = "";
}

function drawPaintedVillageCharacters(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  state: any,
  camera: RoundedSceneCamera,
  scaleX: number,
  scaleY: number,
  heroOpacity: number,
): void {
  const drawables: Array<{ y: number; draw: () => void }> = [];
  const version = state.walkableVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
  const time = Number(state.t ?? 0);
  for (const villager of getAshfenVillagers(version)) {
    if (villager.id === "ghost" && !state.ashfenQuests?.malakarDefeated) continue;
    const cell = getVillagerSpriteCell(villager.id);
    const width = VILLAGER_SPRITE_HEIGHT * 104 / 100;
    drawables.push({
      y: villager.y,
      draw: () =>
        drawCharacterCell(
          ctx,
          image,
          cell.row,
          cell.column,
          villager.x - camera.cameraX,
          villager.y - camera.cameraY,
          VILLAGER_SPRITE_HEIGHT,
          {
            alpha: villager.id === "ghost" ? 0.62 + 0.15 * Math.sin(time * 2.5) : 1,
            nightTint: true,
            shadowRadiusX: Math.max(5.5, width * 0.42),
            shadowRadiusY: 2.2,
          },
        ),
    });
  }

  const hero = state.hero;
  if (hero) {
    const classId = hero.classId ?? "warrior";
    const direction = hero.dir ?? "down";
    drawables.push({
      y: hero.y,
      draw: () => {
        const screenX = snapToScenePixel(hero.x - camera.cameraX);
        const screenY = snapToScenePixel(hero.y - camera.cameraY);
        const running = Boolean(
          hero.dashT > 0 ||
          (hero.bless?.id === "speed" && hero.bless?.t > 0) ||
          (
            hero.floorBlessingType === "swift" &&
            hero.floorBlessingDepth === state.depth
          ),
        );
        drawHero(
          ctx,
          screenX,
          screenY,
          hero.attacking > 0 && hero.attackDir
            ? hero.attackDir
            : direction,
          hero.step ?? 0,
          hero.attacking > 0,
          hero.hurtT ?? 0,
          hero.equip,
          hero.animT ?? time,
          heroOpacity,
          classId,
          hero.walkedDistance ?? 0,
          Boolean(hero.moving),
          true,
          true,
          {
            classChosen: Boolean(state.classChosen),
            running,
            dead: false,
            deathT: hero.deathT ?? 0,
            attackRemaining: hero.attacking ?? 0,
            ...getHeroSkillPose({ ...hero, classId }),
          },
        );
      },
    });
  }

  drawables.sort((a, b) => a.y - b.y);
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  for (const drawable of drawables) drawable.draw();
  ctx.restore();
}

export function drawAshfenMapBackground(
  backgroundCanvas: HTMLCanvasElement,
  gameCanvas: HTMLCanvasElement,
  state: any,
  camera: RoundedSceneCamera,
  screen: string,
  menuOpen: boolean,
  heroOpacity = 1,
) {
  const map = getAshfenTopdownFullMap().image;
  if (
    !map ||
    !shouldShowAshfenMapBackground(state, screen, menuOpen)
  ) {
    hideAshfenMapBackground(backgroundCanvas, gameCanvas);
    return false;
  }

  const rect = gameCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    hideAshfenMapBackground(backgroundCanvas, gameCanvas);
    return false;
  }

  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
  const pixelHeight = Math.max(1, Math.round(rect.height * dpr));
  if (backgroundCanvas.width !== pixelWidth || backgroundCanvas.height !== pixelHeight) {
    backgroundCanvas.width = pixelWidth;
    backgroundCanvas.height = pixelHeight;
  }

  const ctx = backgroundCanvas.getContext("2d");
  if (!ctx) {
    hideAshfenMapBackground(backgroundCanvas, gameCanvas);
    return false;
  }

  const source = getAshfenMapSourceRect(
    camera.cameraX,
    camera.cameraY,
    map.naturalWidth,
    map.naturalHeight,
  );
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    map,
    source.sx,
    source.sy,
    source.sw,
    source.sh,
    0,
    0,
    pixelWidth,
    pixelHeight,
  );
  const characterSheet = getCharacterSpriteSheet();
  if (characterSheet) {
    drawPaintedVillageCharacters(
      ctx,
      characterSheet,
      state,
      camera,
      pixelWidth / getGameViewWidth(),
      pixelHeight / GBA_H,
      heroOpacity,
    );
    backgroundCanvas.dataset.charactersDrawn = "true";
    backgroundCanvas.dataset.characterLayer = "sharp-village";
  } else {
    backgroundCanvas.dataset.charactersDrawn = "false";
    delete backgroundCanvas.dataset.characterLayer;
  }
  backgroundCanvas.style.display = "block";
  backgroundCanvas.dataset.cameraX = String(camera.cameraX);
  backgroundCanvas.dataset.cameraY = String(camera.cameraY);
  backgroundCanvas.dataset.mapReady = "true";
  backgroundCanvas.dataset.sourceImage = "ashfen-topdown-full.jpg";
  gameCanvas.style.backgroundColor = "transparent";
  return true;
}
