import {
  getRangerBowLook, RANGER_DURATIONS, RANGER_FRAMES,
  type RangerAction, type RangerBowLook,
} from "../render/rangerSprites";
import type { SpriteDirection } from "../render/types";
import { hasLegendaryEquipped } from "../legendaryItems";
import { windpiercerTargetCount } from "../legendaryEffects";

export type RangerCast = {
  animation: RangerAction; elapsed: number; fired: boolean; damage: number;
  direction: SpriteDirection; bowLook: RangerBowLook;
};
const angles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
export const RANGER_NOCK_OFFSETS = { down: [20, -37], up: [-27, -52], left: [-42, -41], right: [42, -41] } as const;
export function startRangerCast(hero: any, animation: RangerAction, damage: number): boolean {
  if (hero.classId !== "ranger" || hero.equip?.weapon?.slot !== "weapon" || hero.rangerCast) return false;
  hero.rangerCast = { animation, elapsed: 0, fired: false, damage, direction: hero.dir,
    bowLook: getRangerBowLook(hero.equip.weapon) } satisfies RangerCast;
  return true;
}
export function rangerCastBusy(hero: any) {
  return hero.classId === "ranger" && !!hero.rangerCast;
}
export function advanceRangerCombat(
  state: any, dt: number, move: (x: number, y: number) => void,
) {
  const hero = state.hero;
  if (hero.classId !== "ranger" || !hero.rangerCast) return;
  const cast = hero.rangerCast as RangerCast;
  if (hero.hp <= 0 || hero.hurtT > 0 || hero.equip?.weapon?.slot !== "weapon") {
    hero.rangerCast = null;
    return;
  }
  const duration = RANGER_DURATIONS[cast.animation];
  const before = cast.elapsed;
  cast.elapsed = Math.min(duration, before + dt);
  if (cast.animation === "roll") {
    const start = duration / 12;
    const end = duration * 10 / 12;
    const movingTime = Math.max(0, Math.min(cast.elapsed, end) - Math.max(before, start));
    if (movingTime > 0) {
      // Preserve the previous 79.2px roll distance over the authored 0.495s movement window.
      move(hero.x + Math.cos(angles[cast.direction]) * 160 * movingTime,
        hero.y + Math.sin(angles[cast.direction]) * 160 * movingTime);
      hero.hitProtectionT = Math.max(hero.hitProtectionT ?? 0, Math.max(0, end - cast.elapsed));
    }
  } else {
    cast.direction = hero.dir;
    cast.bowLook = getRangerBowLook(hero.equip.weapon);
    const animation = cast.animation === "attack" && hero.moving ? "walk-attack" : cast.animation;
    const hitFrame = animation === "attack" ? 5 : animation === "walk-attack" ? 3 : animation === "pierce" ? 9 : 6;
    if (!cast.fired && cast.elapsed >= hitFrame / RANGER_FRAMES[animation] * duration) {
      cast.fired = true;
      const offset = RANGER_NOCK_OFFSETS[cast.direction];
      for (const spread of cast.animation === "volley" ? [-0.22, 0, 0.22] : [0]) {
        const angle = angles[cast.direction] + spread;
        const speed = cast.animation === "attack" ? 290 : cast.animation === "pierce" ? 260 : 250;
        const windpiercer = hasLegendaryEquipped(hero.equip, "ranger", "Windpiercer");
        state.shots.push({
          id: state.lastId++, x: hero.x + offset[0] * 0.198, y: hero.y + offset[1] * 0.198,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          life: 1.2, dmg: cast.damage, color: "#82d77a", kind: "hero",
          rangerLook: cast.bowLook, rangerPierce: cast.animation === "pierce",
          ...(cast.animation !== "pierce"
            ? { pierceTargets: windpiercerTargetCount(1, windpiercer) }
            : {}),
          rangerHitIds: [],
        });
      }
    }
  }
  if (cast.elapsed >= duration) hero.rangerCast = null;
}
