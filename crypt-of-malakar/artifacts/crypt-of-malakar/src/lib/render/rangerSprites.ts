import {
  drawCharacterCell,
  HERO_SHADOW_RADIUS_X,
  HERO_SHADOW_RADIUS_Y,
  HERO_SPRITE_SCALE,
} from "./characterSprites";
import type { SpriteDirection, SpriteItem } from "./types";

export const RANGER_FRAMES = {
  idle: 12, walk: 6, attack: 8, "walk-attack": 6,
  pierce: 12, roll: 12, volley: 10, hurt: 5, death: 7,
} as const;
export type RangerAnimation = keyof typeof RANGER_FRAMES;
export type RangerAction = "attack" | "pierce" | "roll" | "volley";
export type RangerLook = "scout" | "hunter" | "stalker" | "warden";
export type RangerBowLook = "wood" | "bone" | "ebony" | "gold";
export const RANGER_DURATIONS = { attack: 0.36, pierce: 0.66, roll: 0.66, volley: 0.55 } as const;
export const RANGER_BOW_LOOKS: Readonly<Record<string, RangerBowLook>> = {
  "Worn Shortbow": "wood", "Crypt Longbow": "wood", "Willow Bow": "wood", "Wild Longbow": "wood",
  "Bone Recurve": "bone", "Hunter's Bow": "bone", "Briar Recurve": "bone", "Stormstring Bow": "bone",
  Gravepiercer: "ebony", Sunpiercer: "ebony", "Nightstalker Bow": "gold", "Worldroot Bow": "gold",
};
export const RANGER_ARMOR_LOOKS: Readonly<Record<string, RangerLook>> = {
  "Scout Leathers": "scout", "Worn Hide": "scout", "Trail Leathers": "scout", "Moss Hide": "scout",
  "Boneweave Tunic": "hunter", "Night Hunter Coat": "hunter", "Ranger Coat": "hunter", "Thornstalker Vest": "hunter",
  "Crypt Stalker Vest": "stalker", Stormcloak: "stalker",
  "Gravewarden Leathers": "warden", "Worldroot Leathers": "warden",
  Cloth: "scout", "Leather Vest": "hunter", "Chain Mail": "stalker", "Iron Plate": "warden",
};
export const RANGER_HOOD_LOOKS: Readonly<Record<string, RangerLook>> = {
  "Scout Hood": "scout", "Hunter Hood": "hunter", "Stalker Cowl": "stalker", "Warden Hood": "warden",
  "Ranger Hood": "hunter", "Tracker Hood": "hunter", "Hawkeye Cowl": "stalker", "Worldroot Hood": "warden",
};
const rows = { down: 0, left: 1, right: 2, up: 3 } as const;
const actions = Object.keys(RANGER_FRAMES) as RangerAnimation[];
const unarmedActions: RangerAnimation[] = ["idle", "walk", "hurt", "death"];
const baseUrl = import.meta.env?.BASE_URL ?? "/";
type Spec = { filename: string; width: number; height: number };

export function createRangerSpriteLoader(
  createImage: () => HTMLImageElement | null,
  base = baseUrl,
  schedule: (callback: () => void, delay: number) => unknown =
    (callback, delay) => setTimeout(callback, delay),
) {
  const cache = new Map<string, { image: HTMLImageElement | null; ready: Promise<HTMLImageElement | null> }>();
  function entry(spec: Spec) {
    const found = cache.get(spec.filename);
    if (found) return found;
    let resolve!: (image: HTMLImageElement | null) => void;
    const result = { image: null as HTMLImageElement | null,
      ready: new Promise<HTMLImageElement | null>((done) => { resolve = done; }) };
    cache.set(spec.filename, result);
    function attempt(retry: number) {
      let done = false;
      const fail = () => {
        if (done) return;
        done = true;
        if (retry < 3) schedule(() => attempt(retry + 1), 150 * (retry + 1));
        else resolve(null);
      };
      try {
        const image = createImage();
        if (!image) { fail(); return; }
        image.onload = () => {
          if (done) return;
          done = true;
          if (image.naturalWidth === spec.width && image.naturalHeight === spec.height) {
            result.image = image;
          }
          resolve(result.image);
        };
        image.onerror = fail;
        image.src = `${base}${spec.filename}${retry ? `?rangerRetry=${retry}` : ""}`;
      } catch { fail(); }
    }
    attempt(0);
    return result;
  }
  return {
    get: (spec: Spec) => entry(spec).image,
    whenReady: (spec: Spec) => entry(spec).ready,
  };
}
const loader = createRangerSpriteLoader(() => typeof Image === "undefined" ? null : new Image());
const spec = (filename: string, animation: RangerAnimation): Spec =>
  ({ filename, width: RANGER_FRAMES[animation] * 104, height: 400 });

function mapped<T extends string>(item: SpriteItem, table: Readonly<Record<string, T>>): T | null {
  for (const name of [item.base, item.name]) {
    const match = Object.entries(table).find(([key]) => key.toLowerCase() === name?.trim().toLowerCase());
    if (match) return match[1];
  }
  return null;
}
export function getRangerBowLook(item?: SpriteItem | null): RangerBowLook {
  return item ? mapped(item, RANGER_BOW_LOOKS) ?? "wood" : "wood";
}
export function getRangerArmorLook(item?: SpriteItem | null): RangerLook | null {
  if (item?.slot !== "armor") return null;
  return mapped(item, RANGER_ARMOR_LOOKS) ?? "scout";
}
export function getRangerHoodLook(item?: SpriteItem | null): RangerLook | null {
  if (item?.slot !== "helmet") return null;
  return mapped(item, RANGER_HOOD_LOOKS) ??
    (/warden|gold|crown|worldroot/i.test(`${item.base} ${item.name}`) ? "warden" :
      /stalker|coif|hawkeye|mail/i.test(`${item.base} ${item.name}`) ? "stalker" :
        /hunter|cap|fur|tracker/i.test(`${item.base} ${item.name}`) ? "hunter" :
          ({ common: "scout", magic: "hunter", rare: "stalker", epic: "warden", legendary: "warden" } as const)[item.rarity]);
}
export function rangerHasBow(classChosen: boolean, classId: string, weapon?: SpriteItem | null) {
  return classChosen && classId === "ranger" && weapon?.slot === "weapon";
}
export function getRangerLayerFiles(input: {
  animation: RangerAnimation; bow: boolean; bowLook?: RangerBowLook;
  armor?: SpriteItem | null; helmet?: SpriteItem | null;
}) {
  const { animation } = input;
  const bow = input.bow && animation !== "death";
  const armor = getRangerArmorLook(input.armor);
  const hood = getRangerHoodLook(input.helmet);
  const suffix = input.bowLook && input.bowLook !== "wood" ? `-${input.bowLook}` : "";
  return {
    back: bow ? `hero-layers/bow-back-${animation}${suffix}.png` : null,
    body: bow ? `hero-animations/bow-${animation}.png` : `hero-animations/ranger/unarmed-${animation}.png`,
    armor: armor ? `hero-layers/armor-ranger-${armor}-${bow ? "bow-" : ""}${animation}.png` : null,
    hood: hood ? `hero-layers/hood-ranger-${hood}-${bow ? "bow-" : ""}${animation}.png` : null,
    hair: `hero-layers/hair-ranger-${bow ? "bow-" : ""}${animation}.png`,
    front: bow ? `hero-layers/bow-front-${animation}${suffix}.png` : null,
  };
}
export function resolveRangerHeadLayer(
  files: { hood: string | null; hair: string },
  animation: RangerAnimation,
  load: (filename: string, animation: RangerAnimation) => HTMLImageElement | null =
    (filename, action) => loader.get(spec(filename, action)),
): { filename: string; image: HTMLImageElement } | null {
  if (files.hood) {
    const hood = load(files.hood, animation);
    if (hood) return { filename: files.hood, image: hood };
  }
  const hair = load(files.hair, animation);
  return hair ? { filename: files.hair, image: hair } : null;
}
export type RangerSelectionInput = {
  direction: SpriteDirection; weapon?: SpriteItem | null; moving: boolean;
  walkedDistance: number; animationTime: number; hurtT: number; dead?: boolean; deathT?: number;
  cast?: { animation: RangerAction; elapsed: number } | null;
};
export function getRangerAnimationSelection(input: RangerSelectionInput) {
  const bow = input.weapon?.slot === "weapon";
  const action = bow ? input.cast?.animation : undefined;
  const animation: RangerAnimation = input.dead ? "death" : input.hurtT > 0 ? "hurt" :
    action ? action === "attack" && input.moving ? "walk-attack" : action : input.moving ? "walk" : "idle";
  const frames = RANGER_FRAMES[animation];
  let frame: number;
  if (animation === "idle") frame = Math.floor(Math.max(0, input.animationTime) / 0.15) % 12;
  else if (animation === "walk") frame = Math.floor(Math.max(0, input.walkedDistance) % 56 / (56 / 6));
  else {
    const duration = animation === "death" ? 0.63 : animation === "hurt" ? 0.3 :
      animation === "walk-attack" ? 0.36 : RANGER_DURATIONS[animation as RangerAction];
    const elapsed = animation === "death" ? input.deathT ?? 0 :
      animation === "hurt" ? 0.3 - input.hurtT : input.cast?.elapsed ?? 0;
    frame = Math.max(0, Math.min(frames - 1, Math.floor(elapsed / duration * frames)));
  }
  return { style: bow ? "bow" as const : "ranger-unarmed" as const, animation, frame, frameCount: frames };
}
export async function whenRangerLayersReady(equip: {
  weapon?: SpriteItem | null; armor?: SpriteItem | null; helmet?: SpriteItem | null;
}) {
  if (typeof Image === "undefined") return;
  const requiredRequests = new Map<string, Spec>();
  for (const bow of [false, true]) {
    for (const animation of bow ? actions : unarmedActions) {
      const files = getRangerLayerFiles({ animation, bow, bowLook: getRangerBowLook(equip.weapon), ...equip });
      for (const [layer, filename] of Object.entries(files)) {
        if (!filename) continue;
        const request = spec(filename, animation);
        if (layer === "hood") {
          // Hoods load opportunistically; hair remains the ready fallback.
          void loader.whenReady(request);
        } else {
          requiredRequests.set(filename, request);
        }
      }
    }
  }
  for (const pierce of [false, true]) {
    const projectile = rangerProjectileSpec(getRangerBowLook(equip.weapon), pierce);
    requiredRequests.set(projectile.filename, projectile);
  }
  const loaded = await Promise.all([...requiredRequests.values()].map(loader.whenReady));
  if (loaded.some((image) => !image)) throw new Error("Unable to load Ranger art. Reload to retry.");
}
export function drawRangerHeroLayers(ctx: CanvasRenderingContext2D, input: {
  classId: string; classChosen: boolean; direction: SpriteDirection; animation: RangerAnimation; frame: number;
  feetX: number; feetY: number; height: number;
  weapon?: SpriteItem | null; armor?: SpriteItem | null; helmet?: SpriteItem | null;
  alpha?: number; nightTint?: boolean; whiteFlash?: boolean;
}) {
  if (!input.classChosen || input.classId !== "ranger") return false;
  const files = getRangerLayerFiles({ ...input, bow: rangerHasBow(input.classChosen, input.classId, input.weapon),
    bowLook: getRangerBowLook(input.weapon) });
  const load = (filename: string) => loader.get(spec(filename, input.animation));
  const back = files.back ? load(files.back) : null;
  const body = load(files.body);
  const armor = files.armor ? load(files.armor) : null;
  const hair = load(files.hair);
  const front = files.front ? load(files.front) : null;
  const head = resolveRangerHeadLayer(files, input.animation, load);
  // Hold the whole hero for required layers, never for the optional hood.
  if ((files.back && !back) || !body || (files.armor && !armor) || !hair ||
      (files.front && !front) || !head) return true;
  const layers = [back, body, armor, head.image, front];
  layers.forEach((image, i) => {
    if (!image) return;
    drawCharacterCell(ctx, image, rows[input.direction], input.frame,
      input.feetX, input.feetY, input.height, {
        alpha: input.alpha, nightTint: input.nightTint, whiteFlash: input.whiteFlash,
        imageSmoothing: false, ...(i === 0 || (!files.back && i === 1) ? { shadowRadiusX: HERO_SHADOW_RADIUS_X, shadowRadiusY: HERO_SHADOW_RADIUS_Y } : {}),
      });
  });
  return true;
}
function rangerProjectileSpec(look: RangerBowLook, pierce: boolean): Spec {
  return { filename: `projectiles/arrow${pierce ? "-pierce" : ""}${look === "wood" ? "" : `-${look}`}.png`,
    width: pierce ? 192 : 64, height: 28 };
}
export function drawRangerProjectile(ctx: CanvasRenderingContext2D, shot: {
  rangerLook?: RangerBowLook; rangerPierce?: boolean; vx: number; vy: number; life?: number;
}, x: number, y: number) {
  if (!shot.rangerLook) return false;
  const image = loader.get(rangerProjectileSpec(shot.rangerLook, !!shot.rangerPierce));
  if (!image) return true;
  const frame = shot.rangerPierce ? Math.floor(Math.max(0, 1.2 - (shot.life ?? 1.2)) / 0.06) % 3 : 0;
  const scale = HERO_SPRITE_SCALE;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(shot.vy, shot.vx));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame * 64, 0, 64, 28, -64 * scale, -14 * scale, 64 * scale, 28 * scale);
  ctx.restore();
  return true;
}
