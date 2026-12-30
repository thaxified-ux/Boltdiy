import { drawItemArt } from "../../components/itemIcons";
import type { PlayerClassId } from "../playerClasses";
import type { SpriteDirection, SpriteItem } from "./types";

export type HeroWeaponPose = {
  offsetX: number;
  offsetY: number;
  rotation: number;
  size: number;
};

const POSES: Record<SpriteDirection, HeroWeaponPose> = {
  down: { offsetX: 5, offsetY: -9, rotation: Math.PI / 2, size: 12 },
  left: { offsetX: -7, offsetY: -10, rotation: Math.PI, size: 12 },
  right: { offsetX: 7, offsetY: -10, rotation: 0, size: 12 },
  up: { offsetX: -5, offsetY: -13, rotation: -Math.PI / 2, size: 12 },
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
  ctx.translate(Math.round(feetX + pose.offsetX), Math.round(feetY + pose.offsetY));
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
