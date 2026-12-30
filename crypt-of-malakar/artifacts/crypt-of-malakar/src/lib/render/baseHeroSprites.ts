import {
  drawCharacterCell,
  type CharacterCellOptions,
} from "./characterSprites";
import {
  whenHeroAnimationReady,
  type HeroAnimation,
} from "./heroAnimations";
import {
  getWarriorHairSheet,
  whenWarriorHairSheetReady,
  whenLegacyBaseHairReady,
} from "./warriorSprites";
import type { SpriteDirection } from "./types";

export type BaseHeroAnimation = Extract<
  HeroAnimation,
  "idle" | "walk" | "hurt" | "death"
>;

const BASE_HAIR_ANIMATIONS: readonly BaseHeroAnimation[] = [
  "idle",
  "walk",
  "hurt",
  "death",
];
const BASE_DIRECTION_ROW: Record<SpriteDirection, number> = {
  down: 0,
  left: 1,
  right: 2,
  up: 3,
};

export function getBaseHeroHairSheet(
  animation: BaseHeroAnimation,
): HTMLImageElement | null {
  return getWarriorHairSheet(animation);
}

export function whenBaseHeroHairReady(
  animation: BaseHeroAnimation,
): Promise<HTMLImageElement | null> {
  return Promise.all([
    whenWarriorHairSheetReady(animation),
    whenLegacyBaseHairReady(animation),
    whenHeroAnimationReady("base", animation),
  ]).then(([hair, legacyHair, body]) => hair && legacyHair && body ? hair : null);
}

export function drawBaseHeroLayers(
  ctx: CanvasRenderingContext2D,
  input: {
    bodySheet: HTMLImageElement | null;
    fallbackSheet: HTMLImageElement | null;
    hairSheet: HTMLImageElement | null;
    direction: SpriteDirection;
    frame: number;
    fallbackFrame: number;
    feetX: number;
    feetY: number;
    height: number;
    options?: CharacterCellOptions;
  },
): boolean {
  const body = input.bodySheet ?? input.fallbackSheet;
  if (!body) return false;
  const head = input.hairSheet ?? getBaseHeroHairSheet("idle");
  // Never expose a bare head if the initial preload has not completed.
  if (!head) return true;

  const row = BASE_DIRECTION_ROW[input.direction];
  const column = input.bodySheet ? input.frame : input.fallbackFrame;
  drawCharacterCell(
    ctx,
    body,
    row,
    column,
    input.feetX,
    input.feetY,
    input.height,
    input.options,
  );
  {
    const { shadowRadiusX: _shadowRadiusX, shadowRadiusY: _shadowRadiusY, ...hairOptions } =
      input.options ?? {};
    drawCharacterCell(
      ctx,
      head,
      row,
      input.hairSheet ? column : 0,
      input.feetX,
      input.feetY,
      input.height,
      hairOptions,
    );
  }
  return true;
}

export function isBaseHeroAnimation(
  animation: HeroAnimation,
): animation is BaseHeroAnimation {
  return BASE_HAIR_ANIMATIONS.includes(animation as BaseHeroAnimation);
}
