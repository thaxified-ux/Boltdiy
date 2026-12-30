export const GBA_W = 240;
export const DEFAULT_GAME_VIEW_HEIGHT = 160;
export let GBA_H = DEFAULT_GAME_VIEW_HEIGHT;

let activeGameViewWidth = GBA_W;

export function getGameViewWidth() {
  return activeGameViewWidth;
}

export function setGameViewWidth(width: number) {
  activeGameViewWidth = Math.max(GBA_W, Math.min(400, Math.round(width)));
}

export function setGameViewHeight(height: number) {
  GBA_H = Math.max(DEFAULT_GAME_VIEW_HEIGHT, Math.min(512, Math.round(height)));
}

/** Device pixels the scene buffer spends on each logical game pixel. */
let sceneRenderScale = 1;
export const MAX_SCENE_RENDER_SCALE = 4;

export function getSceneRenderScale() {
  return sceneRenderScale;
}

export function setSceneRenderScale(scale: number) {
  sceneRenderScale = Math.max(1, Math.min(MAX_SCENE_RENDER_SCALE, Math.round(scale)));
}

/** The smallest whole scale that covers the screen, so text and sprites stay sharp. */
export function pickSceneRenderScale(cssWidth: number, devicePixelRatio: number) {
  const wanted = Math.ceil((cssWidth * devicePixelRatio) / activeGameViewWidth - 0.05);
  return Math.max(1, Math.min(MAX_SCENE_RENDER_SCALE, Number.isFinite(wanted) ? wanted : 1));
}

/** Rounds a logical coordinate to the nearest pixel the scene can really show. */
export function snapToScenePixel(value: number) {
  return Math.round(value * sceneRenderScale) / sceneRenderScale;
}

export const TILE = 16;
export const BOSS_CHEST_CLOSED = 10;
export const BOSS_CHEST_OPEN = 11;

export const PAL = {
  bg: "#1a120b",
  floor1: "#3b2a1a",
  floor2: "#2d2013",
  floorHi: "#4a3520",
  wallLit: "#6b4a2a",
  wallDark: "#2a1a0f",
  wallTop: "#8a6238",
  crack: "#1b1109",
  blood: "#a11a1a",
  bloodDark: "#5b0e0e",
  gold: "#f5c542",
  goldDark: "#b8860b",
  bone: "#e8dcc0",
  boneDark: "#8a7d5f",
  hero: "#d94a2a",
  heroDark: "#7a1e10",
  heroSkin: "#f2c9a0",
  heroSteel: "#c8ccd6",
  heroSteelDark: "#5c6570",
  mana: "#4a7fd6",
  hp: "#d43a2a",
  hpDark: "#5a0e0e",
  xp: "#e8dcc0",
  ui: "#0d0805",
  uiBorder: "#8a6238",
  uiText: "#f0e2b6",
  potionRed: "#d43a2a",
  potionBlue: "#4a7fd6",
  stairs: "#151015",
};

export const ELITE_COLOR: Record<string, string> = {
  SAVAGE: "#ff5a3c",
  SWIFT: "#5ad0ff",
  ARMORED: "#cfd6de",
  CURSED: "#b06cff",
};
