import type { PlayerClassId } from "../playerClasses";
import type { SpriteDirection, SpriteItem } from "./types";
import {
  CHARACTER_CELL_HEIGHT,
  CHARACTER_CELL_WIDTH,
  drawCharacterCell,
  drawCharacterShadow,
  HERO_SHADOW_RADIUS_X,
  HERO_SHADOW_RADIUS_Y,
} from "./characterSprites";
import {
  getTintedHeroLayer,
  getArmorLayerLook,
  type AnimatedArmorLayer,
  isAnimatedArmorLayer,
} from "./heroPaperDoll";
import {
  HERO_ANIMATION_FRAME_COUNTS,
  whenHeroAnimationReady,
  type HeroAnimation,
} from "./heroAnimations";
import { WARRIOR_EFFECT_SHEETS, WARRIOR_SKILL_FRAMES } from "./warriorSkillData";
import { createWarriorLayerLoader } from "./warriorLayerLoader";

export type WarriorSwordLook = "iron" | "bone" | "dark" | "gold";
export type WarriorHelmetLook =
  | "cloth"
  | "leather-vest"
  | "chain-mail"
  | "iron-plate";
type SwordPart = "back" | "front";
type WarriorSkillAnimation = Extract<
  HeroAnimation,
  "whirlwind" | "charge" | "soul-nova"
>;
type WarriorAnimation = Exclude<HeroAnimation, "run" | "run-attack">;

type WarriorDrawInput = {
  classId: PlayerClassId;
  direction: SpriteDirection;
  frame: number;
  frameCount: number;
  animation: HeroAnimation;
  skillElapsed: number;
  feetX: number;
  feetY: number;
  height: number;
  bodySheet: HTMLImageElement | null;
  weapon?: SpriteItem | null;
  armor?: SpriteItem | null;
  helmet?: SpriteItem | null;
  alpha?: number;
  nightTint?: boolean;
  whiteFlash?: boolean;
};

type EffectSpec = {
  frame: [number, number];
  frames: number;
  anchor_feet: [number, number];
  rows?: number | string;
};

const SWORD_LOOK_BY_NAME: Readonly<Record<string, WarriorSwordLook>> = {
  "iron sword": "iron",
  "bone sword": "bone",
  "dark sword": "dark",
  "gold sword": "gold",
  "bone blade": "bone",
  "dark blade": "dark",
  "gold blade": "gold",
};

const LOOK_BY_RARITY: Readonly<Record<SpriteItem["rarity"], WarriorSwordLook>> = {
  common: "iron",
  magic: "bone",
  rare: "dark",
  epic: "gold",
  legendary: "gold",
};

const WARRIOR_ARMOR_FILE_ID: Readonly<Record<AnimatedArmorLayer, string>> = {
  "armor-cloth": "cloth",
  "armor-leather": "leather-vest",
  "armor-mail": "chain-mail",
  "armor-iron-plate": "iron-plate",
};
const WARRIOR_HELMET_LOOK_BY_NAME: Readonly<Record<string, WarriorHelmetLook>> = {
  "cloth hood": "cloth",
  "hood": "cloth",
  "apprentice hood": "cloth",
  "apprentice hat": "cloth",
  "fur hood": "cloth",
  "worn cowl": "cloth",
  "dust cowl": "cloth",
  "moss cowl": "cloth",
  "wildwood hood": "cloth",
  "bone hood": "cloth",
  "moss hood": "cloth",
  "gravecaller hood": "cloth",
  "thornweave hood": "cloth",
  "crypt ranger hood": "cloth",
  "worldroot hood": "cloth",
  "hawkeye cowl": "leather-vest",
  "leather hood": "leather-vest",
  "scout hood": "leather-vest",
  "leather cap": "leather-vest",
  "ranger cap": "leather-vest",
  "trail cap": "leather-vest",
  "nightwatch cap": "leather-vest",
  "stalker mask": "leather-vest",
  "thornstalker mask": "leather-vest",
  "chain coif": "chain-mail",
  "chain mail": "chain-mail",
  "scale armor": "chain-mail",
  "iron helm": "iron-plate",
  "iron helmet": "iron-plate",
  "squire's helm": "iron-plate",
  "great helm": "iron-plate",
  "horned helm": "iron-plate",
  "warden helm": "iron-plate",
  "antler helm": "iron-plate",
  "thorn great helm": "iron-plate",
  "bone circlet": "iron-plate",
  "storm circlet": "iron-plate",
  "crypt crown": "iron-plate",
  "worldroot crown": "iron-plate",
  "soulseer crown": "iron-plate",
  "sunfire crown": "iron-plate",
  "malakar's crown": "iron-plate",
};
const WARRIOR_ANIMATIONS: readonly WarriorAnimation[] = [
  "idle",
  "walk",
  "attack",
  "walk-attack",
  "hurt",
  "death",
  "whirlwind",
  "charge",
  "soul-nova",
];

const EFFECTS = WARRIOR_EFFECT_SHEETS as Record<string, EffectSpec>;
const EFFECTS_BY_SKILL = WARRIOR_SKILL_FRAMES;

const DIR_ROW: Record<SpriteDirection, number> = {
  down: 0,
  left: 1,
  right: 2,
  up: 3,
};
const assetBase = import.meta.env?.BASE_URL ?? "/";
const layerLoader = createWarriorLayerLoader(
  () => typeof Image === "undefined" ? null : new Image(),
  assetBase,
);

export function getWarriorSwordLook(
  weapon?: SpriteItem | null,
): WarriorSwordLook {
  if (!weapon || weapon.slot !== "weapon") return "iron";
  const name = weapon.name.trim().toLowerCase();
  const base = (weapon.base ?? weapon.name).trim().toLowerCase();
  const exactLook = SWORD_LOOK_BY_NAME[name] ?? SWORD_LOOK_BY_NAME[base];
  if (!exactLook) return "iron";

  // The current Warrior base is Iron Sword; rarity distinguishes its four
  // generated tiers while unknown future weapons safely remain iron.
  if (base === "iron sword") return LOOK_BY_RARITY[weapon.rarity];
  return exactLook;
}

export function getWarriorHelmetLook(
  helmet?: SpriteItem | null,
): WarriorHelmetLook | null {
  if (!helmet || helmet.slot !== "helmet") return null;
  for (const value of [helmet.base, helmet.name]) {
    const normalized = value?.trim().toLowerCase();
    if (normalized && WARRIOR_HELMET_LOOK_BY_NAME[normalized]) {
      return WARRIOR_HELMET_LOOK_BY_NAME[normalized]!;
    }
  }
  const names = [helmet.base, helmet.name].filter(Boolean).join(" ").toLowerCase();
  if (/hood|cowl|wrap|\bhats?\b/.test(names)) return "cloth";
  if (/cap|mask/.test(names)) return "leather-vest";
  if (/coif|mail|scale/.test(names)) return "chain-mail";
  if (/helm|crown|circlet|horned|great/.test(names)) return "iron-plate";
  return ({
    common: "cloth",
    magic: "leather-vest",
    rare: "chain-mail",
    epic: "iron-plate",
    legendary: "iron-plate",
  } as const)[helmet.rarity] ?? "cloth";
}

function getSheet(
  folder: "hero-layers" | "effects",
  filename: string,
  cellWidth: number,
  cellHeight: number,
  frames: number,
  rows = 1,
): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  return layerLoader.get({
    folder, filename, width: cellWidth * frames, height: cellHeight * rows,
  });
}

function whenSheetReady(
  folder: "hero-layers" | "effects",
  filename: string,
  cellWidth: number,
  cellHeight: number,
  frames: number,
  rows = 1,
): Promise<HTMLImageElement | null> {
  if (typeof Image === "undefined") return Promise.resolve(null);
  return layerLoader.whenReady({
    folder, filename, width: cellWidth * frames, height: cellHeight * rows,
  });
}

function getSwordSheet(
  look: WarriorSwordLook,
  part: SwordPart,
  animation: HeroAnimation,
): HTMLImageElement | null {
  const frames = HERO_ANIMATION_FRAME_COUNTS[animation];
  return getSheet(
    "hero-layers",
    `weapon-sword-${look}-${part}-${animation}.png`,
    CHARACTER_CELL_WIDTH,
    CHARACTER_CELL_HEIGHT,
    frames,
    4,
  );
}

function isWarriorAnimation(
  animation: HeroAnimation,
): animation is WarriorAnimation {
  return animation !== "run" && animation !== "run-attack";
}

function isWarriorSkillAnimation(
  animation: WarriorAnimation,
): animation is WarriorSkillAnimation {
  return animation === "whirlwind" ||
    animation === "charge" ||
    animation === "soul-nova";
}

export function getWarriorArmorLayerFilename(
  armorLook: AnimatedArmorLayer,
  animation: HeroAnimation,
): string | null {
  if (!isWarriorAnimation(animation)) return null;
  const animationSuffix = isWarriorSkillAnimation(animation)
    ? animation
    : `warrior-${animation}`;
  return `armor-${WARRIOR_ARMOR_FILE_ID[armorLook]}-${animationSuffix}.png`;
}

function getWarriorArmorSheet(
  armorLook: AnimatedArmorLayer,
  animation: WarriorAnimation,
): HTMLImageElement | null {
  const filename = getWarriorArmorLayerFilename(armorLook, animation);
  if (!filename) return null;
  return getSheet(
    "hero-layers",
    filename,
    CHARACTER_CELL_WIDTH,
    CHARACTER_CELL_HEIGHT,
    HERO_ANIMATION_FRAME_COUNTS[animation],
    4,
  );
}

export function getWarriorHelmetLayerFilename(
  look: WarriorHelmetLook,
  animation: HeroAnimation,
): string | null {
  if (!isWarriorAnimation(animation)) return null;
  return `helmet-${look}-${animation}.png`;
}

export function getWarriorHeadLayerFilename(
  helmet: SpriteItem | null | undefined,
  animation: HeroAnimation,
): string | null {
  if (helmet?.slot !== "helmet") return getWarriorHairLayerFilename(animation);
  const look = getWarriorHelmetLook(helmet);
  return look ? getWarriorHelmetLayerFilename(look, animation) : null;
}

export function getWarriorHairLayerFilename(
  animation: HeroAnimation,
): string | null {
  if (!isWarriorAnimation(animation)) return null;
  return `hair-${animation}.png`;
}

function getWarriorHelmetSheet(
  look: WarriorHelmetLook,
  animation: WarriorAnimation,
): HTMLImageElement | null {
  const filename = getWarriorHelmetLayerFilename(look, animation);
  if (!filename) return null;
  return getSheet(
    "hero-layers",
    filename,
    CHARACTER_CELL_WIDTH,
    CHARACTER_CELL_HEIGHT,
    HERO_ANIMATION_FRAME_COUNTS[animation],
    4,
  );
}

function whenWarriorArmorSheetReady(
  armorLook: AnimatedArmorLayer,
  animation: WarriorAnimation,
): Promise<HTMLImageElement | null> {
  const filename = getWarriorArmorLayerFilename(armorLook, animation);
  return filename
    ? whenSheetReady(
        "hero-layers",
        filename,
        CHARACTER_CELL_WIDTH,
        CHARACTER_CELL_HEIGHT,
        HERO_ANIMATION_FRAME_COUNTS[animation],
        4,
      )
    : Promise.resolve(null);
}

function whenWarriorHelmetSheetReady(
  look: WarriorHelmetLook,
  animation: WarriorAnimation,
): Promise<HTMLImageElement | null> {
  const filename = getWarriorHelmetLayerFilename(look, animation);
  return filename
    ? whenSheetReady(
        "hero-layers",
        filename,
        CHARACTER_CELL_WIDTH,
        CHARACTER_CELL_HEIGHT,
        HERO_ANIMATION_FRAME_COUNTS[animation],
        4,
      )
    : Promise.resolve(null);
}

export function whenWarriorHairSheetReady(
  animation: WarriorAnimation,
): Promise<HTMLImageElement | null> {
  const filename = getWarriorHairLayerFilename(animation);
  return filename
    ? whenSheetReady(
        "hero-layers",
        filename,
        CHARACTER_CELL_WIDTH,
        CHARACTER_CELL_HEIGHT,
        HERO_ANIMATION_FRAME_COUNTS[animation],
        4,
      )
    : Promise.resolve(null);
}

export function getWarriorHairSheet(
  animation: WarriorAnimation,
): HTMLImageElement | null {
  const filename = getWarriorHairLayerFilename(animation);
  if (!filename) return null;
  return getSheet(
    "hero-layers",
    filename,
    CHARACTER_CELL_WIDTH,
    CHARACTER_CELL_HEIGHT,
    HERO_ANIMATION_FRAME_COUNTS[animation],
    4,
  );
}

function preloadWarriorLayers(
  armor: SpriteItem | null | undefined,
  helmet: SpriteItem | null | undefined,
) {
  for (const animation of WARRIOR_ANIMATIONS) {
    getWarriorHairSheet(animation);
    if (armor?.slot === "armor") {
      const armorLook = getArmorLayerLook(armor.base ?? armor.name);
      if (isAnimatedArmorLayer(armorLook)) {
        getWarriorArmorSheet(armorLook, animation);
      }
    }
    const helmetLook = getWarriorHelmetLook(helmet);
    if (helmetLook) getWarriorHelmetSheet(helmetLook, animation);
  }
}

export function whenWarriorHeroLayersReady(
  armor: SpriteItem | null | undefined,
  helmet: SpriteItem | null | undefined,
  animation?: HeroAnimation,
): Promise<void> {
  const animations = animation && isWarriorAnimation(animation)
    ? [animation] : WARRIOR_ANIMATIONS;
  const ready = WARRIOR_ANIMATIONS.flatMap((action) => [
    whenWarriorHairSheetReady(action),
    whenHeroAnimationReady("warrior", action),
  ]);
  for (const action of animations) {
    if (armor?.slot === "armor") {
      const armorLook = getArmorLayerLook(armor.base ?? armor.name);
      if (isAnimatedArmorLayer(armorLook)) {
        ready.push(whenWarriorArmorSheetReady(armorLook, action));
      }
    }
    const helmetLook = getWarriorHelmetLook(helmet);
    if (helmetLook) ready.push(whenWarriorHelmetSheetReady(helmetLook, action));
  }
  return Promise.all(ready).then((sheets) => {
    if (sheets.some((sheet) => !sheet)) {
      throw new Error("Unable to load Warrior/base hero art. Reload to retry.");
    }
  });
}

// Kept only for the explicitly requested legacy preloads; never used for drawing.
export function whenLegacyBaseHairReady(animation: "idle" | "walk" | "hurt" | "death") {
  return whenSheetReady(
    "hero-layers", `hair-base-${animation}.png`,
    CHARACTER_CELL_WIDTH, CHARACTER_CELL_HEIGHT,
    HERO_ANIMATION_FRAME_COUNTS[animation], 4,
  );
}

export function resolveWarriorHeadLayer(
  helmet: SpriteItem | null | undefined,
  animation: HeroAnimation,
  frame: number,
  load: (filename: string, animation: WarriorAnimation) => HTMLImageElement | null =
    (filename, action) => getSheet(
      "hero-layers", filename, CHARACTER_CELL_WIDTH, CHARACTER_CELL_HEIGHT,
      HERO_ANIMATION_FRAME_COUNTS[action], 4,
    ),
): { image: HTMLImageElement; frame: number } | null {
  if (!isWarriorAnimation(animation)) return null;
  const filename = getWarriorHeadLayerFilename(helmet, animation);
  const current = filename ? load(filename, animation) : null;
  if (current) return { image: current, frame };
  const idleFilename = getWarriorHeadLayerFilename(helmet, "idle");
  const idle = idleFilename ? load(idleFilename, "idle") : null;
  return idle ? { image: idle, frame: 0 } : null;
}

function getEffectSheet(
  effectName: string,
  look: WarriorSwordLook,
  part?: SwordPart,
): { image: HTMLImageElement; spec: EffectSpec; rows: number } | null {
  const spec = EFFECTS[effectName];
  if (!spec) return null;
  const rows = typeof spec.rows === "number"
    ? spec.rows
    : spec.rows === "down,left,right,up"
      ? 4
      : 1;
  const filename = effectName === "whirlwind-tornado"
    ? `${effectName}-${look}-${part ?? "back"}.png`
    : effectName.startsWith("swing-")
      ? `swing-${look}-${effectName.slice("swing-".length)}.png`
      : `${effectName}-${look}.png`;
  const image = getSheet(
    "effects",
    filename,
    spec.frame[0],
    spec.frame[1],
    spec.frames,
    rows,
  );
  return image ? { image, spec, rows } : null;
}

function drawEffectFrame(
  ctx: CanvasRenderingContext2D,
  effectName: string,
  look: WarriorSwordLook,
  frame: number,
  row: number,
  feetX: number,
  feetY: number,
  scale: number,
  alpha: number,
  part?: SwordPart,
): boolean {
  const sheet = getEffectSheet(effectName, look, part);
  if (!sheet) return false;
  const { spec, image } = sheet;
  const safeFrame = ((frame % spec.frames) + spec.frames) % spec.frames;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    safeFrame * spec.frame[0],
    row * spec.frame[1],
    spec.frame[0],
    spec.frame[1],
    feetX - spec.anchor_feet[0] * scale,
    feetY - spec.anchor_feet[1] * scale,
    spec.frame[0] * scale,
    spec.frame[1] * scale,
  );
  ctx.restore();
  return true;
}

function drawSwordCell(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | null,
  row: number,
  frame: number,
  input: WarriorDrawInput,
  options: { drawShadow?: boolean } = {},
) {
  if (!sheet) return;
  drawCharacterCell(
    ctx,
    sheet,
    row,
    frame,
    input.feetX,
    input.feetY,
    input.height,
    {
      alpha: input.alpha,
      nightTint: input.nightTint,
      whiteFlash: input.whiteFlash,
      imageSmoothing: false,
      ...(options.drawShadow ? { shadowRadiusX: HERO_SHADOW_RADIUS_X, shadowRadiusY: HERO_SHADOW_RADIUS_Y } : {}),
    },
  );
}

function drawArmorAndHelmet(
  ctx: CanvasRenderingContext2D,
  input: WarriorDrawInput,
  row: number,
  head: { image: HTMLImageElement; frame: number },
) {
  const armorBase = input.armor?.base ?? input.armor?.name;
  const hasArmor = input.armor?.slot === "armor";
  const armorLook = hasArmor ? getArmorLayerLook(armorBase) : null;
  let armorSheet: HTMLImageElement | null = null;
  if (
    armorLook &&
    isAnimatedArmorLayer(armorLook) &&
    isWarriorAnimation(input.animation)
  ) {
    armorSheet = getWarriorArmorSheet(armorLook, input.animation);
  }
  const armorFrame = armorSheet ? input.frame : 0;
  if (!armorSheet && armorLook && isAnimatedArmorLayer(armorLook)) {
    armorSheet = getWarriorArmorSheet(armorLook, "idle");
  }

  if (armorSheet && hasArmor && input.armor && armorLook) {
    drawCharacterCell(
      ctx,
      getTintedHeroLayer(armorSheet, input.armor.rarity),
      row,
      armorFrame,
      input.feetX,
      input.feetY,
      input.height,
      {
        alpha: input.alpha,
        nightTint: input.nightTint,
        whiteFlash: input.whiteFlash,
        imageSmoothing: false,
      },
    );
  }

  drawCharacterCell(
    ctx,
    head.image,
    row,
    head.frame,
    input.feetX,
    input.feetY,
    input.height,
    {
      alpha: input.alpha,
      nightTint: input.nightTint,
      whiteFlash: input.whiteFlash,
      imageSmoothing: false,
    },
  );
}

function drawWarriorSkillLayers(
  ctx: CanvasRenderingContext2D,
  input: WarriorDrawInput,
  look: WarriorSwordLook,
  row: number,
) {
  const scale = input.height / CHARACTER_CELL_HEIGHT;
  if (input.animation === "whirlwind") {
    const frame = input.frame;
    const alpha = frame <= 0 || frame >= 19
      ? 0
      : frame === 1 || frame === 18
        ? 0.375
        : frame === 17
          ? 0.56
          : 0.75;
    drawEffectFrame(
      ctx,
      "whirlwind-tornado",
      look,
      frame % 8,
      0,
      input.feetX,
      input.feetY,
      scale,
      alpha,
      "back",
    );
  } else if (input.animation === "charge") {
    const elapsed = input.skillElapsed;
    const frameTime = EFFECTS_BY_SKILL.charge.seconds /
      EFFECTS_BY_SKILL.charge.frames;
    const moveStart = 3 * frameTime;
    const moveEnd = 9 * frameTime;
    if (elapsed >= moveStart && elapsed < moveEnd) {
      drawEffectFrame(
        ctx,
        "charge-speed",
        look,
        Math.floor(elapsed / 0.04),
        row,
        input.feetX,
        input.feetY,
        scale,
        0.8,
      );
    }
  } else if (input.animation === "soul-nova") {
    const elapsed = input.skillElapsed;
    const frameTime = EFFECTS_BY_SKILL["soul-nova"].seconds /
      EFFECTS_BY_SKILL["soul-nova"].frames;
    const gatherStart = 2 * frameTime;
    const gatherEnd = 7 * frameTime;
    if (elapsed >= gatherStart && elapsed < gatherEnd) {
      const fade = Math.min(1, Math.max(0, (elapsed - gatherStart) / (2 * frameTime)));
      drawEffectFrame(
        ctx,
        "nova-gather",
        look,
        Math.floor((elapsed - gatherStart) / 0.05),
        0,
        input.feetX,
        input.feetY,
        scale,
        fade,
      );
    }
  }
}

function drawWarriorSkillFrontEffects(
  ctx: CanvasRenderingContext2D,
  input: WarriorDrawInput,
  look: WarriorSwordLook,
  row: number,
) {
  const scale = input.height / CHARACTER_CELL_HEIGHT;
  if (input.animation === "whirlwind") {
    const frame = input.frame;
    const alpha = frame <= 0 || frame >= 19
      ? 0
      : frame === 1 || frame === 18
        ? 0.375
        : frame === 17
          ? 0.56
          : 0.75;
    drawEffectFrame(
      ctx,
      "whirlwind-tornado",
      look,
      frame % 8,
      0,
      input.feetX,
      input.feetY,
      scale,
      alpha,
      "front",
    );
  } else if (input.animation === "charge") {
    const hitTime =
      (EFFECTS_BY_SKILL.charge.hit_frame * EFFECTS_BY_SKILL.charge.seconds) /
      EFFECTS_BY_SKILL.charge.frames;
    const frameTime =
      (EFFECTS_BY_SKILL.charge.seconds / EFFECTS_BY_SKILL.charge.frames) * 0.55;
    const impactElapsed = input.skillElapsed - hitTime;
    if (impactElapsed >= 0 && impactElapsed < 6 * frameTime) {
      drawEffectFrame(
        ctx,
        "charge-impact",
        look,
        Math.floor(impactElapsed / frameTime),
        row,
        input.feetX,
        input.feetY,
        scale,
        1,
      );
    }
  } else if (input.animation === "soul-nova") {
    const burstStart =
      (EFFECTS_BY_SKILL["soul-nova"].burst_frame *
        EFFECTS_BY_SKILL["soul-nova"].seconds) /
      EFFECTS_BY_SKILL["soul-nova"].frames;
    const frameTime =
      (EFFECTS_BY_SKILL["soul-nova"].seconds /
        EFFECTS_BY_SKILL["soul-nova"].frames) * 0.62;
    const burstElapsed = input.skillElapsed - burstStart;
    if (burstElapsed >= 0 && burstElapsed < 10 * frameTime) {
      drawEffectFrame(
        ctx,
        "nova-burst",
        look,
        Math.floor(burstElapsed / frameTime),
        0,
        input.feetX,
        input.feetY,
        scale,
        1,
      );
    }
  }
}

function drawWarriorAttackSwing(
  ctx: CanvasRenderingContext2D,
  input: WarriorDrawInput,
  look: WarriorSwordLook,
  row: number,
): void {
  const effectName = input.animation === "attack"
    ? "swing-attack"
    : input.animation === "walk-attack"
      ? "swing-walk-attack"
      : null;
  if (!effectName) return;
  drawEffectFrame(
    ctx,
    effectName,
    look,
    input.frame,
    row,
    input.feetX,
    input.feetY,
    input.height / CHARACTER_CELL_HEIGHT,
    input.alpha ?? 1,
  );
}

export function drawWarriorHeroLayers(
  ctx: CanvasRenderingContext2D,
  input: WarriorDrawInput,
): boolean {
  if (input.classId !== "warrior" || !input.bodySheet) return false;
  preloadWarriorLayers(input.armor, input.helmet);
  const head = resolveWarriorHeadLayer(input.helmet, input.animation, input.frame);
  // The render gate normally prevents this; never publish a bald body during a load.
  if (!head) return true;
  const row = DIR_ROW[input.direction];
  const look = getWarriorSwordLook(input.weapon);
  const hasWeapon = Boolean(input.weapon && input.weapon.slot === "weapon");
  const backSword = hasWeapon
    ? getSwordSheet(look, "back", input.animation)
    : null;
  const frontSword = hasWeapon
    ? getSwordSheet(look, "front", input.animation)
    : null;

  drawCharacterShadow(ctx, input.feetX, input.feetY, 5.5, 2.2);
  drawWarriorSkillLayers(ctx, input, look, row);
  drawSwordCell(ctx, backSword, row, input.frame, input);
  drawCharacterCell(
    ctx,
    input.bodySheet,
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
    },
  );
  drawArmorAndHelmet(ctx, input, row, head);
  drawSwordCell(ctx, frontSword, row, input.frame, input);
  drawWarriorAttackSwing(ctx, input, look, row);
  drawWarriorSkillFrontEffects(ctx, input, look, row);

  return true;
}

