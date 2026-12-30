import type { PlayerClassId } from "../playerClasses";
import type { SpriteDirection, SpriteItem, SpriteRarity } from "./types";
import {
  CHARACTER_CELL_HEIGHT,
  CHARACTER_CELL_WIDTH,
  drawCharacterCell,
  getHeroSpriteRow,
} from "./characterSprites";
import {
  HERO_ANIMATION_FRAME_COUNTS,
  type HeroAnimation,
  type HeroAnimationStyle,
} from "./heroAnimations";

export type HeroLayerKey =
  | "body"
  | "armor-cloth"
  | "armor-leather"
  | "armor-mail"
  | "armor-plate"
  | "armor-iron-plate"
  | "helmet-hood"
  | "helmet-cap"
  | "helmet-helm"
  | "helmet-crown";

export const HERO_LAYER_FILES: Record<HeroLayerKey, string> = {
  body: "body.png",
  "armor-cloth": "armor-cloth.png",
  "armor-leather": "armor-leather-vest.png",
  "armor-mail": "armor-chain-mail.png",
  "armor-plate": "armor-plate.png",
  "armor-iron-plate": "armor-iron-plate.png",
  "helmet-hood": "helmet-hood.png",
  "helmet-cap": "helmet-cap.png",
  "helmet-helm": "helmet-helm.png",
  "helmet-crown": "helmet-crown.png",
};

const normalizeBase = (base: string) => base.trim().toLowerCase();

export const ARMOR_BASE_TO_LOOK: Record<string, HeroLayerKey> = {
  "cloth": "armor-cloth",
  "rags": "armor-cloth",
  "apprentice robe": "armor-cloth",
  "ashen wraps": "armor-cloth",
  "mossweave robe": "armor-cloth",
  "wildwood wraps": "armor-cloth",
  "hide wrap": "armor-cloth",

  "leather vest": "armor-leather",
  "scout leathers": "armor-leather",
  "worn hide": "armor-leather",
  "trail leathers": "armor-leather",
  "moss hide": "armor-leather",
  "bark vest": "armor-leather",
  "ranger coat": "armor-leather",
  "crypt stalker vest": "armor-leather",
  "boneweave tunic": "armor-leather",
  "thornstalker vest": "armor-leather",
  "night hunter coat": "armor-leather",
  "stormcloak": "armor-leather",
  "gravewarden leathers": "armor-leather",
  "worldroot leathers": "armor-leather",
  "cryptweave robe": "armor-leather",
  "stormcaller robe": "armor-leather",
  "soulbound vestment": "armor-leather",
  "sunfire vestment": "armor-leather",

  "chain mail": "armor-mail",
  "scale armor": "armor-mail",
  "druid mail": "armor-mail",
  "gravecaller robe": "armor-mail",
  "thornweave robe": "armor-mail",

  "plate mail": "armor-plate",
  "crypt plate": "armor-plate",
  "warden plate": "armor-plate",
  "titan hide": "armor-plate",
  "malakar's mantle": "armor-plate",
  "worldroot mantle": "armor-plate",
  "iron plate": "armor-iron-plate",
};

export const HELMET_BASE_TO_LOOK: Record<string, HeroLayerKey> = {
  "hood": "helmet-hood",
  "fur hood": "helmet-hood",
  "scout hood": "helmet-hood",
  "worn cowl": "helmet-hood",
  "dust cowl": "helmet-hood",
  "apprentice hood": "helmet-hood",
  "apprentice hat": "helmet-hood",
  "moss cowl": "helmet-hood",
  "wildwood hood": "helmet-hood",
  "bone hood": "helmet-hood",
  "moss hood": "helmet-hood",
  "gravecaller hood": "helmet-hood",
  "thornweave hood": "helmet-hood",
  "crypt ranger hood": "helmet-hood",
  "worldroot hood": "helmet-hood",
  "hawkeye cowl": "helmet-hood",

  "leather cap": "helmet-cap",
  "ranger cap": "helmet-cap",
  "trail cap": "helmet-cap",
  "nightwatch cap": "helmet-cap",
  "stalker mask": "helmet-cap",
  "thornstalker mask": "helmet-cap",

  "iron helm": "helmet-helm",
  "great helm": "helmet-helm",
  "horned helm": "helmet-helm",
  "warden helm": "helmet-helm",
  "antler helm": "helmet-helm",
  "thorn great helm": "helmet-helm",
  "bone circlet": "helmet-helm",
  "storm circlet": "helmet-helm",

  "crypt crown": "helmet-crown",
  "worldroot crown": "helmet-crown",
  "soulseer crown": "helmet-crown",
  "sunfire crown": "helmet-crown",
  "malakar's crown": "helmet-crown",
};

export const HERO_LAYER_RARITY_TINTS: Partial<
  Record<Exclude<SpriteRarity, "common">, { color: string; alpha: number }>
> = {
  magic: { color: "#8d78ff", alpha: 0.11 },
  rare: { color: "#55bdff", alpha: 0.12 },
  epic: { color: "#dc70ff", alpha: 0.13 },
  legendary: { color: "#ffc04d", alpha: 0.14 },
};

export function getArmorLayerLook(base?: string | null): HeroLayerKey {
  return base ? ARMOR_BASE_TO_LOOK[normalizeBase(base)] ?? "armor-cloth" : "armor-cloth";
}

export function getHelmetLayerLook(base?: string | null): HeroLayerKey | null {
  return base ? HELMET_BASE_TO_LOOK[normalizeBase(base)] ?? null : null;
}

export function getHeroLayerDrawOrder(
  available: ReadonlySet<HeroLayerKey>,
  armorBase?: string | null,
  helmetBase?: string | null,
): HeroLayerKey[] | null {
  if (!available.has("body")) return null;
  const order: HeroLayerKey[] = ["body"];
  if (armorBase) {
    const armorLook = getArmorLayerLook(armorBase);
    if (available.has(armorLook)) order.push(armorLook);
  }
  const helmetLook = getHelmetLayerLook(helmetBase);
  if (helmetLook && available.has(helmetLook)) order.push(helmetLook);
  return order;
}

type LayerLoadState = "loading" | "loaded" | "missing";
type LayerEntry = {
  image: HTMLImageElement | null;
  state: LayerLoadState;
  ready: Promise<HTMLImageElement | null>;
  settle: (image: HTMLImageElement | null) => void;
};

const layerEntries = new Map<HeroLayerKey, LayerEntry>();
const tintedLayerCache = new WeakMap<
  HTMLImageElement,
  Partial<Record<SpriteRarity, HTMLCanvasElement>>
>();
const assetBase = import.meta.env?.BASE_URL ?? "/";

function getOrStartLayerLoad(key: HeroLayerKey): LayerEntry | null {
  if (typeof Image === "undefined") return null;
  const existing = layerEntries.get(key);
  if (existing) return existing;

  let entry: LayerEntry | null = null;
  try {
    const image = new Image();
    let settle!: (loadedImage: HTMLImageElement | null) => void;
    const ready = new Promise<HTMLImageElement | null>((resolve) => {
      settle = resolve;
    });
    entry = { image, state: "loading", ready, settle };
    layerEntries.set(key, entry);
    image.onload = () => {
      entry!.state = image.naturalWidth === 624 && image.naturalHeight === 400
        ? "loaded"
        : "missing";
      entry!.settle(entry!.state === "loaded" ? image : null);
    };
    image.onerror = () => {
      entry!.state = "missing";
      entry!.settle(null);
    };
    image.src = `${assetBase}hero-layers/${HERO_LAYER_FILES[key]}`;
    return entry;
  } catch {
    if (entry) {
      entry.state = "missing";
      entry.settle(null);
    }
    return entry;
  }
}

export type AnimatedArmorLayer = Extract<
  HeroLayerKey,
  "armor-cloth" | "armor-leather" | "armor-mail" | "armor-iron-plate"
>;

const armorAnimationFilenamePrefix: Record<AnimatedArmorLayer, string> = {
  "armor-cloth": "armor-cloth",
  "armor-leather": "armor-leather-vest",
  "armor-mail": "armor-chain-mail",
  "armor-iron-plate": "armor-iron-plate",
};

export function isAnimatedArmorLayer(
  key: HeroLayerKey,
): key is AnimatedArmorLayer {
  return key === "armor-cloth" ||
    key === "armor-leather" ||
    key === "armor-mail" ||
    key === "armor-iron-plate";
}

const armorAnimationSuffix: Partial<Record<HeroAnimation, string>> = {
  idle: "idle",
  walk: "walk",
  run: "run",
  hurt: "hurt",
  death: "death",
  attack: "attack",
  "walk-attack": "walkattack",
  "run-attack": "runattack",
};

const swordAlignedArmorAnimations = new Set<HeroAnimation>([
  "idle",
  "walk",
  "run",
  "hurt",
  "death",
]);
const swordOnlyArmorAnimations = new Set<HeroAnimation>([
  "attack",
  "walk-attack",
  "run-attack",
]);

export function getHeroArmorAnimationFilename(
  look: AnimatedArmorLayer,
  animation: HeroAnimation,
  style: HeroAnimationStyle = "unarmed",
): string | null {
  const suffix = armorAnimationSuffix[animation];
  if (!suffix) return null;
  if (style !== "sword" && swordOnlyArmorAnimations.has(animation)) return null;
  const swordAligned =
    style === "sword" && swordAlignedArmorAnimations.has(animation);
  return `${armorAnimationFilenamePrefix[look]}-${suffix}${swordAligned ? "-sword" : ""}.png`;
}

export function createHeroArmorAnimationLoader(
  createImage: () => HTMLImageElement | null,
  baseUrl: string,
) {
  const entries = new Map<string, LayerEntry>();

  function ensure(
    look: AnimatedArmorLayer,
    animation: HeroAnimation,
    style: HeroAnimationStyle = "unarmed",
  ): LayerEntry | null {
    const filename = getHeroArmorAnimationFilename(look, animation, style);
    if (!filename) return null;
    const key = `${look}:${filename}`;
    const existing = entries.get(key);
    if (existing) return existing;

    let settle!: (image: HTMLImageElement | null) => void;
    const ready = new Promise<HTMLImageElement | null>((resolve) => {
      settle = resolve;
    });
    const entry: LayerEntry = {
      image: null,
      state: "loading",
      ready,
      settle,
    };
    entries.set(key, entry);
    const fallbackStyle =
      style === "sword" && swordAlignedArmorAnimations.has(animation)
        ? "unarmed"
        : null;
    let settled = false;

    const completeEntry = (image: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      entry!.image = image;
      entry!.state = image ? "loaded" : "missing";
      entry!.settle(image);
    };

    const useFallback = () => {
      if (!fallbackStyle) {
        completeEntry(null);
        return;
      }
      const fallback = ensure(look, animation, fallbackStyle);
      if (!fallback || fallback.state === "missing") {
        completeEntry(null);
      } else if (fallback.state === "loaded") {
        completeEntry(fallback.image);
      } else {
        void fallback.ready.then(completeEntry);
      }
    };

    try {
      const image = createImage();
      if (!image) {
        useFallback();
        return entry;
      }
      entry.image = image;
      image.onload = () => {
        const expectedWidth =
          HERO_ANIMATION_FRAME_COUNTS[animation] * CHARACTER_CELL_WIDTH;
        if (
          image.naturalWidth === expectedWidth &&
          image.naturalHeight === CHARACTER_CELL_HEIGHT * 4
        ) completeEntry(image);
        else useFallback();
      };
      image.onerror = useFallback;
      image.src = `${baseUrl}hero-layers/${filename}`;
    } catch {
      useFallback();
    }
    return entry;
  }

  return {
    get(
      look: AnimatedArmorLayer,
      animation: HeroAnimation,
      style: HeroAnimationStyle = "unarmed",
    ) {
      const entry = ensure(look, animation, style);
      return entry?.state === "loaded" ? entry.image : null;
    },
    whenReady(
      look: AnimatedArmorLayer,
      animation: HeroAnimation,
      style: HeroAnimationStyle = "unarmed",
    ) {
      const entry = ensure(look, animation, style);
      if (!entry) return Promise.resolve(null);
      if (entry.state === "loaded") return Promise.resolve(entry.image);
      if (entry.state === "missing") return Promise.resolve(null);
      return entry.ready;
    },
    status(
      look: AnimatedArmorLayer,
      animation: HeroAnimation,
      style: HeroAnimationStyle = "unarmed",
    ) {
      const filename = getHeroArmorAnimationFilename(look, animation, style);
      return entries.get(`${look}:${filename}`)?.state ?? "not-requested";
    },
  };
}

const heroArmorAnimationLoader = createHeroArmorAnimationLoader(
  () => (typeof Image === "undefined" ? null : new Image()),
  assetBase,
);

export function getHeroArmorAnimationSheet(
  look: AnimatedArmorLayer,
  animation: HeroAnimation,
  style: HeroAnimationStyle = "unarmed",
): HTMLImageElement | null {
  return heroArmorAnimationLoader.get(look, animation, style);
}

export function whenHeroArmorAnimationReady(
  look: AnimatedArmorLayer,
  animation: HeroAnimation,
  style: HeroAnimationStyle = "unarmed",
): Promise<HTMLImageElement | null> {
  return heroArmorAnimationLoader.whenReady(look, animation, style);
}

export function getHeroLayerSheet(key: HeroLayerKey): HTMLImageElement | null {
  const entry = getOrStartLayerLoad(key);
  return entry?.state === "loaded" ? entry.image : null;
}

export function whenHeroLayerReady(
  key: HeroLayerKey,
): Promise<HTMLImageElement | null> {
  const entry = getOrStartLayerLoad(key);
  if (!entry) return Promise.resolve(null);
  if (entry.state === "loaded") return Promise.resolve(entry.image);
  if (entry.state === "missing") return Promise.resolve(null);
  return entry.ready;
}

function getTintedLayer(
  image: HTMLImageElement,
  rarity: SpriteRarity,
): CanvasImageSource {
  const tint = rarity === "common" ? undefined : HERO_LAYER_RARITY_TINTS[rarity];
  if (!tint || typeof document === "undefined") return image;
  const cached = tintedLayerCache.get(image)?.[rarity];
  if (cached) return cached;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return image;
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = tint.alpha;
    ctx.fillStyle = tint.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    const cache = tintedLayerCache.get(image) ?? {};
    cache[rarity] = canvas;
    tintedLayerCache.set(image, cache);
    return canvas;
  } catch {
    return image;
  }
}

export function getTintedHeroLayer(
  image: HTMLImageElement,
  rarity: SpriteRarity,
): CanvasImageSource {
  return getTintedLayer(image, rarity);
}

type HeroLayerDrawOptions = {
  alpha?: number;
  nightTint?: boolean;
  whiteFlash?: boolean;
  shadowRadiusX?: number;
  shadowRadiusY?: number;
  imageSmoothing?: boolean;
};

export function drawHeroPaperDoll(
  ctx: CanvasRenderingContext2D,
  fallbackSheet: HTMLImageElement | null,
  input: {
    classId: PlayerClassId;
    direction: SpriteDirection;
    frame: number;
    fallbackFrame?: number;
    equipmentFrame?: number;
    animation?: HeroAnimation;
    animationStyle?: HeroAnimationStyle;
    bodySheet?: HTMLImageElement | null;
    feetX: number;
    feetY: number;
    height: number;
    armor?: SpriteItem | null;
    helmet?: SpriteItem | null;
    options?: HeroLayerDrawOptions;
  },
  loadLayer: (key: HeroLayerKey) => HTMLImageElement | null = getHeroLayerSheet,
  loadArmorAnimation: (
    look: AnimatedArmorLayer,
    animation: HeroAnimation,
    style: HeroAnimationStyle,
  ) => HTMLImageElement | null = getHeroArmorAnimationSheet,
): "layered" | "fallback" | "none" {
  const baseBody = input.bodySheet ?? loadLayer("body");
  if (!baseBody) {
    if (!fallbackSheet) return "none";
    drawCharacterCell(
      ctx,
      fallbackSheet,
      getHeroSpriteRow(input.classId, input.direction),
      input.fallbackFrame ?? input.frame,
      input.feetX,
      input.feetY,
      input.height,
      input.options,
    );
    return "fallback";
  }

  const available = new Map<HeroLayerKey, HTMLImageElement>([["body", baseBody]]);
  const armorBase = input.armor?.base ?? input.armor?.name;
  const helmetBase = input.helmet?.base ?? input.helmet?.name;
  const armorLook = input.armor ? getArmorLayerLook(armorBase) : null;
  const animatedArmor =
    armorLook &&
    input.animation &&
    isAnimatedArmorLayer(armorLook)
      ? loadArmorAnimation(
          armorLook,
          input.animation,
          input.animationStyle ?? "unarmed",
        )
      : null;
  if (input.armor) {
    const look = armorLook!;
    const sheet = animatedArmor ?? loadLayer(look);
    if (sheet) available.set(look, sheet);
  }
  const helmetLook = getHelmetLayerLook(helmetBase);
  if (input.helmet && helmetLook) {
    const sheet = loadLayer(helmetLook);
    if (sheet) available.set(helmetLook, sheet);
  }
  const order = getHeroLayerDrawOrder(
    new Set(available.keys()),
    armorBase ?? null,
    helmetBase ?? null,
  );
  if (!order) return "none";

  const row = { down: 0, left: 1, right: 2, up: 3 }[input.direction];
  for (const key of order) {
    const sheet = available.get(key);
    if (!sheet) continue;
    const usesAnimatedArmor = key === armorLook && animatedArmor !== null;
    const equipmentRarity = key.startsWith("armor-")
      ? input.armor?.rarity ?? "common"
      : key.startsWith("helmet-")
        ? input.helmet?.rarity ?? "common"
        : "common";
    const image = key === "body" ? sheet : getTintedLayer(sheet, equipmentRarity);
    const { alpha, nightTint, whiteFlash, imageSmoothing } = input.options ?? {};
    drawCharacterCell(
      ctx,
      image,
      row,
      key === "body" || usesAnimatedArmor
        ? input.frame
        : input.equipmentFrame ?? input.frame,
      input.feetX,
      input.feetY,
      input.height,
      {
        alpha,
        nightTint,
        whiteFlash,
        imageSmoothing,
        ...(key === "body"
          ? {
              shadowRadiusX: input.options?.shadowRadiusX,
              shadowRadiusY: input.options?.shadowRadiusY,
            }
          : {}),
      },
    );
  }
  return "layered";
}
