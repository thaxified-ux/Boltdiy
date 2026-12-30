import type { SpriteDirection, SpriteItem } from "./types";
import {
  CHARACTER_CELL_HEIGHT,
  CHARACTER_CELL_WIDTH,
  drawCharacterCell,
  drawCharacterShadow,
  HERO_SHADOW_RADIUS_X,
  HERO_SHADOW_RADIUS_Y,
  HERO_SPRITE_SCALE,
} from "./characterSprites";
import {
  ARCANIST_SKILL_ANIMATION_DURATIONS,
  HERO_ANIMATION_FRAME_COUNTS,
  type HeroAnimation,
} from "./heroAnimations";
import { getTintedHeroLayer } from "./heroPaperDoll";
import { getWarriorHairSheet, whenWarriorHairSheetReady } from "./warriorSprites";
import { createWarriorLayerLoader } from "./warriorLayerLoader";

export type ArcanistAnimation = Extract<
  HeroAnimation,
  "idle" | "walk" | "attack" | "walk-attack" | "hurt" | "death" | "fireball" | "blink" | "grave-wave"
>;
export type ArcanistLook = "apprentice" | "adept" | "occultist" | "malakar";
export type ArcanistHeadLayer = { image: HTMLImageElement; frame: number; kind: "hair" | "helmet" };

export function resolveArcanistHeadLayer(
  helmetSheet: HTMLImageElement | null,
  hairSheet: HTMLImageElement | null,
  idleHairSheet: HTMLImageElement | null,
  frame: number,
): ArcanistHeadLayer | null {
  if (helmetSheet) return { image: helmetSheet, frame, kind: "helmet" };
  if (hairSheet) return { image: hairSheet, frame, kind: "hair" };
  return idleHairSheet ? { image: idleHairSheet, frame: 0, kind: "hair" } : null;
}

export const ARCANIST_ANIMATIONS: readonly ArcanistAnimation[] = [
  "idle", "walk", "attack", "walk-attack", "hurt", "death", "fireball", "blink", "grave-wave",
];
export const ARCANIST_LOOK_BY_RARITY: Readonly<Record<string, ArcanistLook>> = {
  common: "apprentice",
  magic: "adept",
  rare: "occultist",
  epic: "malakar",
  legendary: "malakar",
};

const rows: Record<SpriteDirection, number> = { down: 0, left: 1, right: 2, up: 3 };
const baseUrl = import.meta.env?.BASE_URL ?? "/";
const loader = createWarriorLayerLoader(
  () => typeof Image === "undefined" ? null : new Image(),
  baseUrl,
);
const animationFrames = (animation: ArcanistAnimation) =>
  HERO_ANIMATION_FRAME_COUNTS[animation];
const warriorHairAnimations = ["idle", "walk", "attack", "walk-attack", "hurt", "death"] as const;

function lookFor(item: SpriteItem | null | undefined, slot: SpriteItem["slot"]): ArcanistLook | null {
  if (!item || item.slot !== slot) return null;
  return ARCANIST_LOOK_BY_RARITY[item.rarity] ?? "apprentice";
}

export function getArcanistLayerFiles(input: {
  animation: ArcanistAnimation;
  weapon?: SpriteItem | null;
  armor?: SpriteItem | null;
  helmet?: SpriteItem | null;
}) {
  const { animation } = input;
  const staff = lookFor(input.weapon, "weapon");
  const robe = lookFor(input.armor, "armor");
  const helmet = lookFor(input.helmet, "helmet");
  return {
    body: `hero-animations/arcanist-${animation}.png`,
    staffBack: staff ? `hero-layers/weapon-staff-${staff}-back-${animation}.png` : null,
    robe: robe ? `hero-layers/armor-robe-${robe}-${animation}.png` : null,
    helmet: helmet ? `hero-layers/${getArcanistHeadLayerFilename(animation, input.helmet)}` : null,
    hair: `hero-layers/${getArcanistHeadLayerFilename(animation, null)}`,
    staffFront: staff ? `hero-layers/weapon-staff-${staff}-front-${animation}.png` : null,
  };
}

export function getArcanistLayerAssetFilename(filename: string): string {
  const folderPrefix = "hero-layers/";
  return filename.startsWith(folderPrefix) ? filename.slice(folderPrefix.length) : filename;
}

export function getArcanistHeadLayerFilename(
  animation: ArcanistAnimation,
  helmet?: SpriteItem | null,
) {
  const look = lookFor(helmet, "helmet");
  return look
    ? `helmet-arcanist-${look}-${animation}.png`
    : `hair-${animation}.png`;
}

function getAsset(
  folder: "hero-animations" | "hero-layers" | "effects" | "projectiles",
  filename: string,
  width: number,
  height: number,
) {
  return loader.get({ folder, filename, width, height });
}

function whenAssetReady(
  folder: "hero-animations" | "hero-layers" | "effects" | "projectiles",
  filename: string,
  width: number,
  height: number,
) {
  return loader.whenReady({ folder, filename, width, height });
}

const lastDrawnLayer = new Map<string, HTMLImageElement>();
function getLayerKeepingLastLook(
  slot: "staff-back" | "robe" | "headwear" | "staff-front",
  animation: ArcanistAnimation,
  filename: string | null,
  width = CHARACTER_CELL_WIDTH * animationFrames(animation),
  height = CHARACTER_CELL_HEIGHT * 4,
) {
  const cacheKey = `${slot}:${animation}`;
  const current = filename
    ? getAsset("hero-layers", getArcanistLayerAssetFilename(filename), width, height)
    : null;
  if (current) lastDrawnLayer.set(cacheKey, current);
  return current ?? lastDrawnLayer.get(cacheKey) ?? null;
}

function hairFilename(animation: ArcanistAnimation) {
  return warriorHairAnimations.includes(animation as typeof warriorHairAnimations[number])
    ? `hair-${animation}.png`
    : `hair-${animation}.png`;
}

export function getArcanistHeadLayer(
  animation: ArcanistAnimation,
  helmet?: SpriteItem | null,
  frame = 0,
): ArcanistHeadLayer | null {
  const helmetFilename = lookFor(helmet, "helmet")
    ? getArcanistHeadLayerFilename(animation, helmet)
    : null;
  const helmetSheet = helmetFilename
    ? getLayerKeepingLastLook("headwear", animation, helmetFilename)
    : null;

  const hair = warriorHairAnimations.includes(animation as typeof warriorHairAnimations[number])
    ? getWarriorHairSheet(animation as typeof warriorHairAnimations[number])
    : getAsset("hero-layers", hairFilename(animation), CHARACTER_CELL_WIDTH * animationFrames(animation), CHARACTER_CELL_HEIGHT * 4);
  const idleHair = getWarriorHairSheet("idle");
  return resolveArcanistHeadLayer(helmetSheet, hair, idleHair, frame);
}

export async function whenArcanistHeroLayersReady(
  weapon?: SpriteItem | null,
  armor?: SpriteItem | null,
  helmet?: SpriteItem | null,
): Promise<void> {
  if (typeof Image === "undefined") return;
  const required: Promise<HTMLImageElement | null>[] = [];
  for (const animation of ARCANIST_ANIMATIONS) {
    const files = getArcanistLayerFiles({ animation, weapon, armor, helmet });
    required.push(whenAssetReady(
      "hero-animations",
      `arcanist-${animation}.png`,
      CHARACTER_CELL_WIDTH * animationFrames(animation),
      CHARACTER_CELL_HEIGHT * 4,
    ));
    if (warriorHairAnimations.includes(animation as typeof warriorHairAnimations[number])) {
      required.push(whenWarriorHairSheetReady(animation as typeof warriorHairAnimations[number]));
    } else {
      required.push(whenAssetReady(
        "hero-layers",
        getArcanistLayerAssetFilename(files.hair),
        CHARACTER_CELL_WIDTH * animationFrames(animation),
        CHARACTER_CELL_HEIGHT * 4,
      ));
    }
    const requiredLayers = [
      ["staff-back", files.staffBack],
      ["robe", files.robe],
      ["headwear", files.helmet],
      ["staff-front", files.staffFront],
    ] as const;
    for (const [slot, filename] of requiredLayers) {
      if (!filename) continue;
      // Headwear is preloaded for all actions, but hair remains the visual fallback.
      const request = whenAssetReady(
        "hero-layers",
        filename.slice("hero-layers/".length),
        CHARACTER_CELL_WIDTH * animationFrames(animation),
        CHARACTER_CELL_HEIGHT * 4,
      );
      if (slot === "headwear") void request;
      else required.push(request);
    }
  }
  const effectSpecs = [
    ["arcane-orb-impact.png", 64, 64, 6],
    ["fireball-impact.png", 96, 96, 8],
    ["fireball-burn.png", 48, 64, 6],
    ["blink-vanish.png", 96, 96, 6],
    ["blink-appear.png", 96, 96, 6],
    ["grave-spike.png", 48, 72, 8],
  ] as const;
  for (const [filename, width, height, frames] of effectSpecs) {
    required.push(whenAssetReady("effects", filename, width * frames, height));
  }
  required.push(whenAssetReady("projectiles", "arcane-orb.png", 64 * 3, 28));
  required.push(whenAssetReady("projectiles", "fireball.png", 64 * 4, 32));
  const loaded = await Promise.all(required);
  if (loaded.some((image) => !image)) {
    throw new Error("Unable to load Arcanist art. Reload to retry.");
  }
}

export function preloadArcanistCoreArt() {
  return whenArcanistHeroLayersReady(null, null, null);
}

export async function whenArcanistIdlePreviewReady(
  armor: SpriteItem | null,
  helmet: SpriteItem | null,
): Promise<boolean> {
  const files = getArcanistLayerFiles({ animation: "idle", armor, helmet });
  const required = [
    whenAssetReady(
      "hero-animations",
      "arcanist-idle.png",
      CHARACTER_CELL_WIDTH * animationFrames("idle"),
      CHARACTER_CELL_HEIGHT * 4,
    ),
    ...(files.robe
      ? [
          whenAssetReady(
            "hero-layers",
            getArcanistLayerAssetFilename(files.robe),
            CHARACTER_CELL_WIDTH * animationFrames("idle"),
            CHARACTER_CELL_HEIGHT * 4,
          ),
        ]
      : []),
    ...(files.helmet
      ? [
          whenAssetReady(
            "hero-layers",
            getArcanistLayerAssetFilename(files.helmet),
            CHARACTER_CELL_WIDTH * animationFrames("idle"),
            CHARACTER_CELL_HEIGHT * 4,
          ),
        ]
      : []),
  ];
  const loaded = await Promise.all(required);
  return loaded.every(Boolean);
}

export function getArcanistBodySheet(animation: ArcanistAnimation) {
  return getAsset(
    "hero-animations",
    `arcanist-${animation}.png`,
    CHARACTER_CELL_WIDTH * animationFrames(animation),
    CHARACTER_CELL_HEIGHT * 4,
  );
}

export function drawArcanistHeroLayers(
  ctx: CanvasRenderingContext2D,
  input: {
    classId: string;
    direction: SpriteDirection;
    animation: ArcanistAnimation;
    frame: number;
    feetX: number;
    feetY: number;
    height: number;
    weapon?: SpriteItem | null;
    armor?: SpriteItem | null;
    helmet?: SpriteItem | null;
    alpha?: number;
    nightTint?: boolean;
    whiteFlash?: boolean;
  },
) {
  if (input.classId !== "arcanist") return false;
  const files = getArcanistLayerFiles(input);
  const body = getArcanistBodySheet(input.animation);
  const staffBack = getLayerKeepingLastLook("staff-back", input.animation, files.staffBack);
  const robe = getLayerKeepingLastLook("robe", input.animation, files.robe);
  const head = getArcanistHeadLayer(input.animation, input.helmet, input.frame);
  const staffFront = getLayerKeepingLastLook("staff-front", input.animation, files.staffFront);
  if (!body || !head) return true;

  const row = rows[input.direction];
  const drawLayer = (image: HTMLImageElement, item?: SpriteItem | null, shadow = false) => {
    drawCharacterCell(
      ctx,
      item ? getTintedHeroLayer(image, item.rarity) : image,
      row,
      input.frame,
      input.feetX,
      input.feetY,
      input.height,
      {
        alpha: input.alpha,
        nightTint: input.nightTint,
        whiteFlash: input.whiteFlash,
        imageSmoothing: false,
        ...(shadow ? { shadowRadiusX: HERO_SHADOW_RADIUS_X, shadowRadiusY: HERO_SHADOW_RADIUS_Y } : {}),
      },
    );
  };
  drawCharacterShadow(ctx, input.feetX, input.feetY, 5.5, 2.2);
  if (staffBack) drawLayer(staffBack, input.weapon);
  drawLayer(body);
  if (robe) drawLayer(robe, input.armor);
  drawLayer(head.image, head.kind === "helmet" ? input.helmet : null);
  if (staffFront) drawLayer(staffFront, input.weapon);
  return true;
}

export type ArcanistVisualEffect = {
  type: "orb-impact" | "fireball-impact" | "blink-vanish" | "blink-appear" | "grave-spike";
  x: number;
  y: number;
  elapsed: number;
  delay?: number;
  damage?: number;
  hitIds?: number[];
  tileX?: number;
  tileY?: number;
  triggered?: boolean;
};
export type ArcanistBurnState = {
  remaining: number;
  untilTick: number;
  ticksLeft: number;
  damage: number;
  animationTime: number;
};

const effectSpecs: Record<
  ArcanistVisualEffect["type"] | "fireball-burn",
  { file: string; width: number; height: number; frames: number; duration: number; anchor: [number, number] }
> = {
  "orb-impact": { file: "arcane-orb-impact.png", width: 64, height: 64, frames: 6, duration: 0.3, anchor: [32, 32] },
  "fireball-impact": { file: "fireball-impact.png", width: 96, height: 96, frames: 8, duration: 0.45, anchor: [48, 48] },
  "blink-vanish": { file: "blink-vanish.png", width: 96, height: 96, frames: 6, duration: 0.3, anchor: [48, 80] },
  "blink-appear": { file: "blink-appear.png", width: 96, height: 96, frames: 6, duration: 0.3, anchor: [48, 80] },
  "grave-spike": { file: "grave-spike.png", width: 48, height: 72, frames: 8, duration: 0.7, anchor: [24, 66] },
  "fireball-burn": { file: "fireball-burn.png", width: 48, height: 64, frames: 6, duration: 0.09, anchor: [24, 60] },
};

export function advanceArcanistVisualEffects(
  state: any,
  dt: number,
  onGraveSpike?: (effect: ArcanistVisualEffect) => void,
) {
  const effects = (state.arcanistEffects ??= []) as ArcanistVisualEffect[];
  for (const effect of effects) {
    const previous = effect.elapsed;
    effect.elapsed += dt;
    if (
      effect.type === "grave-spike" &&
      !effect.triggered &&
      previous <= (effect.delay ?? 0) &&
      effect.elapsed >= (effect.delay ?? 0)
    ) {
      effect.triggered = true;
      onGraveSpike?.(effect);
    }
  }
  state.arcanistEffects = effects.filter((effect) => {
    const spec = effectSpecs[effect.type];
    return effect.elapsed < (effect.delay ?? 0) + spec.duration;
  });
  for (const burn of Object.values(state.arcanistBurns ?? {}) as ArcanistBurnState[]) {
    burn.animationTime += dt;
  }
}

function drawEffect(
  ctx: CanvasRenderingContext2D,
  type: ArcanistVisualEffect["type"] | "fireball-burn",
  x: number,
  y: number,
  elapsed: number,
  cameraX: number,
  cameraY: number,
  scale: number,
  delay = 0,
) {
  const spec = effectSpecs[type];
  const localElapsed = elapsed - delay;
  if (localElapsed < 0) return;
  const image = getAsset("effects", spec.file, spec.width * spec.frames, spec.height);
  if (!image) return;
  const frame = Math.min(spec.frames - 1, Math.floor(localElapsed / spec.duration * spec.frames));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame * spec.width, 0, spec.width, spec.height,
    x - cameraX - spec.anchor[0] * scale,
    y - cameraY - spec.anchor[1] * scale,
    spec.width * scale, spec.height * scale,
  );
  ctx.restore();
}

export function drawArcanistWorldEffects(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
) {
  const scale = HERO_SPRITE_SCALE;
  for (const effect of (state.arcanistEffects ?? []) as ArcanistVisualEffect[]) {
    drawEffect(
      ctx,
      effect.type,
      effect.x,
      effect.y,
      effect.elapsed,
      cameraX,
      cameraY,
      scale,
      effect.delay ?? 0,
    );
  }
}

export function drawArcanistBurn(
  ctx: CanvasRenderingContext2D,
  enemy: { id: number; x: number; y: number },
  burns: Record<number, ArcanistBurnState> | undefined,
  cameraX: number,
  cameraY: number,
) {
  const burn = burns?.[enemy.id];
  if (!burn || burn.remaining <= 0) return;
  drawEffect(ctx, "fireball-burn", enemy.x, enemy.y, burn.animationTime, cameraX, cameraY, HERO_SPRITE_SCALE);
}

export function drawArcanistProjectile(
  ctx: CanvasRenderingContext2D,
  shot: {
    arcanistProjectile?: "orb" | "fireball";
    vx: number;
    vy: number;
    life?: number;
    maxLife?: number;
  },
  x: number,
  y: number,
) {
  const kind = shot.arcanistProjectile;
  if (!kind) return false;
  const filename = kind === "orb" ? "arcane-orb.png" : "fireball.png";
  const frames = kind === "orb" ? 3 : 4;
  const height = kind === "orb" ? 28 : 32;
  const image = getAsset("projectiles", filename, 64 * frames, height);
  if (!image) return true;
  const life = shot.life ?? shot.maxLife ?? 0;
  const elapsed = Math.max(0, (shot.maxLife ?? life) - life);
  const frame = Math.floor(elapsed / 0.06) % frames;
  const scale = HERO_SPRITE_SCALE *
    (kind === "fireball" ? 0.3 + 0.7 * Math.min(1, elapsed / 0.14) : 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(shot.vy, shot.vx));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame * 64, 0, 64, height,
    -(kind === "orb" ? 64 : 58) * scale,
    -height / 2 * scale,
    64 * scale, height * scale,
  );
  ctx.restore();
  return true;
}

export function getArcanistEquipmentLook(item?: SpriteItem | null): ArcanistLook | null {
  if (!item || !["weapon", "armor", "helmet"].includes(item.slot)) return null;
  return ARCANIST_LOOK_BY_RARITY[item.rarity] ?? "apprentice";
}

export function getArcanistFrames(animation: ArcanistAnimation): number {
  return HERO_ANIMATION_FRAME_COUNTS[animation];
}
