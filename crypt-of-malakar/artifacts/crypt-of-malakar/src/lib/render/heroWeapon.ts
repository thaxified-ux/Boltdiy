import { drawItemArt } from "../../components/itemIcons";
import type { PlayerClassId } from "../playerClasses";
import { snapToScenePixel } from "./constants";
import type { SpriteDirection, SpriteItem } from "./types";

export type HeroWeaponPose = {
  offsetX: number;
  offsetY: number;
  rotation: number;
  size: number;
};

const POSES: Record<SpriteDirection, HeroWeaponPose> = {
  down: { offsetX: 6, offsetY: -11, rotation: Math.PI / 2, size: 16 },
  left: { offsetX: -9, offsetY: -13, rotation: Math.PI, size: 16 },
  right: { offsetX: 9, offsetY: -13, rotation: 0, size: 16 },
  up: { offsetX: -6, offsetY: -16, rotation: -Math.PI / 2, size: 16 },
};

export function getHeroWeaponPose(direction: SpriteDirection): HeroWeaponPose {
  return POSES[direction];
}

/** Draws the equipped weapon using the same pixel-art sheet as the bag and loot icons. */
export function drawHeroWeapon(
  ctx: CanvasRenderingContext2D,
  feetX: number,
  feetY: number,
  direction: SpriteDirection,
  weapon: SpriteItem | null | undefined,
  classId: PlayerClassId,
  options: { alpha?: number; nightTint?: boolean; whiteFlash?: boolean } = {},
): boolean {
  if (!weapon || weapon.slot !== "weapon") return false;
  const pose = getHeroWeaponPose(direction);
  ctx.save();
  ctx.globalAlpha *= options.alpha ?? 1;
  ctx.filter = options.whiteFlash
    ? "brightness(0) invert(1)"
    : options.nightTint
      ? "brightness(0.84) saturate(0.92)"
      : "none";
  ctx.translate(snapToScenePixel(feetX + pose.offsetX), snapToScenePixel(feetY + pose.offsetY));
  ctx.rotate(pose.rotation);
  drawItemArt(
    ctx,
    {
      slot: "weapon",
      rarity: weapon.rarity,
      name: weapon.name,
      base: weapon.base,
      classId,
    },
    -pose.size / 2,
    -pose.size / 2,
    pose.size / 16,
  );
  ctx.restore();
  return true;
}
