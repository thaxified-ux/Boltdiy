import type { PlayerClassId } from "../playerClasses";
import { getHeroWalkFrame } from "./characterSprites";
import type { SpriteDirection, SpriteItem } from "./types";
import { WARRIOR_SKILL_FRAMES } from "./warriorSkillData";

export type HeroAnimationStyle = "base" | "unarmed" | "sword" | "warrior" | "arcanist";
export type HeroAnimation =
  | "idle"
  | "walk"
  | "run"
  | "hurt"
  | "death"
  | "attack"
  | "walk-attack"
  | "run-attack"
  | "whirlwind"
  | "charge"
  | "soul-nova"
  | "fireball"
  | "blink"
  | "grave-wave";
export type HeroAnimationPart = "body";

export const HERO_ANIMATION_FRAME_COUNTS: Record<HeroAnimation, number> = {
  idle: 12,
  walk: 6,
  run: 8,
  hurt: 5,
  death: 7,
  attack: 8,
  "walk-attack": 6,
  "run-attack": 8,
  whirlwind: WARRIOR_SKILL_FRAMES.whirlwind.frames,
  charge: WARRIOR_SKILL_FRAMES.charge.frames,
  "soul-nova": WARRIOR_SKILL_FRAMES["soul-nova"].frames,
  fireball: 10,
  blink: 8,
  "grave-wave": 14,
};

/** How long the death screen takes to close in once the hero has fallen. */
export const DEATH_SCREEN_FADE_SECONDS = 0.7;

export const HERO_ANIMATION_DURATIONS = {
  idleFrameSeconds: 0.1,
  hurt: 0.3,
  death: 0.63,
  attack: 0.36,
} as const;
export const WARRIOR_IDLE_FRAME_SECONDS = 0.15;
export const BASE_IDLE_FRAME_SECONDS = 0.15;
export const ARCANIST_IDLE_FRAME_SECONDS = 0.15;
export const ARCANIST_SKILL_ANIMATION_DURATIONS = {
  fireball: 0.6,
  blink: 0.5,
  "grave-wave": 0.85,
} as const;
export const WARRIOR_SKILL_ANIMATION_DURATIONS = {
  whirlwind: WARRIOR_SKILL_FRAMES.whirlwind.seconds,
  charge: WARRIOR_SKILL_FRAMES.charge.seconds,
  "soul-nova": WARRIOR_SKILL_FRAMES["soul-nova"].seconds,
} as const;

export const WARRIOR_ATTACK_HIT_AT_SECONDS =
  HERO_ANIMATION_DURATIONS.attack / 2;

const assetFiles: Record<HeroAnimationStyle, Record<HeroAnimation, string | null>> = {
  base: {
    idle: "warrior-idle.png",
    walk: "warrior-walk.png",
    run: null,
    hurt: "warrior-hurt.png",
    death: "warrior-death.png",
    attack: null,
    "walk-attack": null,
    "run-attack": null,
    whirlwind: null,
    charge: null,
    "soul-nova": null,
    fireball: null,
    blink: null,
    "grave-wave": null,
  },
  unarmed: {
    idle: "unarmed-idle.png",
    walk: "unarmed-walk.png",
    run: "unarmed-run.png",
    hurt: "unarmed-hurt.png",
    death: "unarmed-death.png",
    attack: null,
    "walk-attack": null,
    "run-attack": null,
    whirlwind: null,
    charge: null,
    "soul-nova": null,
    fireball: null,
    blink: null,
    "grave-wave": null,
  },
  sword: {
    idle: "sword-idle.png",
    walk: "sword-walk.png",
    run: "sword-run.png",
    hurt: "sword-hurt.png",
    death: "sword-death.png",
    attack: "sword-attack.png",
    "walk-attack": "sword-walk-attack.png",
    "run-attack": "sword-run-attack.png",
    whirlwind: null,
    charge: null,
    "soul-nova": null,
    fireball: null,
    blink: null,
    "grave-wave": null,
  },
  warrior: {
    idle: "warrior-idle.png",
    walk: "warrior-walk.png",
    run: null,
    hurt: "warrior-hurt.png",
    death: "warrior-death.png",
    attack: "warrior-attack.png",
    "walk-attack": "warrior-walk-attack.png",
    "run-attack": null,
    whirlwind: "warrior-whirlwind.png",
    charge: "warrior-charge.png",
    "soul-nova": "warrior-soul-nova.png",
    fireball: null,
    blink: null,
    "grave-wave": null,
  },
  arcanist: {
    idle: "arcanist-idle.png",
    walk: "arcanist-walk.png",
    run: null,
    hurt: "arcanist-hurt.png",
    death: "arcanist-death.png",
    attack: "arcanist-attack.png",
    "walk-attack": "arcanist-walk-attack.png",
    "run-attack": null,
    whirlwind: null,
    charge: null,
    "soul-nova": null,
    fireball: "arcanist-fireball.png",
    blink: "arcanist-blink.png",
    "grave-wave": "arcanist-grave-wave.png",
  },
};

export type HeroAnimationSelectionInput = {
  classId: PlayerClassId;
  direction?: SpriteDirection;
  classChosen: boolean;
  weapon?: SpriteItem | null;
  moving: boolean;
  running: boolean;
  attacking: boolean;
  attackRemaining: number;
  skillAnimation?: "whirlwind" | "charge" | "soul-nova" | "fireball" | "blink" | "grave-wave";
  skillElapsed?: number;
  hurtT: number;
  dead: boolean;
  deathT: number;
  walkedDistance: number;
  animationTime: number;
};

export type HeroAnimationSelection = {
  style: HeroAnimationStyle;
  animation: HeroAnimation;
  frame: number;
  frameCount: number;
  equipmentFrame: number;
};

export function getHeroAnimationFrameCount(
  animation: HeroAnimation,
  direction: SpriteDirection = "down",
  style: HeroAnimationStyle = "unarmed",
): number {
  // The shared/unarmed CraftPix set authored only four idle poses for up.
  return style !== "warrior" &&
    style !== "base" &&
    style !== "arcanist" &&
    animation === "idle" &&
    direction === "up"
    ? 4
    : HERO_ANIMATION_FRAME_COUNTS[animation];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function hasCraftPixSwordEquipped(
  weapon: SpriteItem | null | undefined,
): boolean {
  if (!weapon || weapon.slot !== "weapon") return false;
  const base = (weapon.base ?? weapon.name).trim().toLowerCase();
  return /\b(?:[a-z]*sword|falchion)\b/.test(base);
}

export function getHeroAnimationSelection(
  input: HeroAnimationSelectionInput,
): HeroAnimationSelection {
  const style: HeroAnimationStyle =
    !input.classChosen
      ? "base"
      : input.classId === "warrior"
      ? "warrior"
      : input.classId === "arcanist"
        ? "arcanist"
      : hasCraftPixSwordEquipped(input.weapon)
        ? "sword"
        : "unarmed";
  const animation: HeroAnimation = input.dead
    ? "death"
    : input.hurtT > 0
      ? "hurt"
      : style === "warrior" && input.skillAnimation
        ? input.skillAnimation
      : style === "warrior" &&
          input.attacking
        ? input.moving
            ? "walk-attack"
            : "attack"
        : style === "arcanist" && input.skillAnimation
          ? input.skillAnimation
        : style === "arcanist" && input.attacking
          ? input.moving
            ? "walk-attack"
            : "attack"
        : input.classChosen && !input.weapon && input.attacking
          ? "attack"
        : input.moving
          ? input.running && style !== "warrior" && style !== "base"
            ? "run"
            : "walk"
          : "idle";
  const frameCount = getHeroAnimationFrameCount(
    animation,
    input.direction,
    style,
  );
  let frame = 0;

  if (
    style === "warrior" &&
    (animation === "whirlwind" ||
      animation === "charge" ||
      animation === "soul-nova")
  ) {
    const duration = WARRIOR_SKILL_ANIMATION_DURATIONS[animation];
    frame = Math.min(
      frameCount - 1,
      Math.floor((Math.max(0, input.skillElapsed ?? 0) / duration) * frameCount),
    );
  } else if (
    style === "arcanist" &&
    (animation === "fireball" || animation === "blink" || animation === "grave-wave")
  ) {
    const duration = ARCANIST_SKILL_ANIMATION_DURATIONS[animation];
    frame = Math.min(
      frameCount - 1,
      Math.floor((Math.max(0, input.skillElapsed ?? 0) / duration) * frameCount),
    );
  } else if (animation === "idle") {
    const frameSeconds = style === "warrior"
      ? WARRIOR_IDLE_FRAME_SECONDS
      : style === "base"
        ? BASE_IDLE_FRAME_SECONDS
        : style === "arcanist"
          ? ARCANIST_IDLE_FRAME_SECONDS
        : HERO_ANIMATION_DURATIONS.idleFrameSeconds;
    frame = Math.floor(
      Math.max(0, input.animationTime) /
        frameSeconds,
    ) % frameCount;
  } else if (animation === "walk") {
    frame = getHeroWalkFrame(input.classId, input.walkedDistance, true);
  } else if (animation === "run") {
    const distanceInCycle = Math.max(0, input.walkedDistance) % 56;
    frame = Math.floor(distanceInCycle / (56 / frameCount));
  } else if (animation === "hurt") {
    const progress = clamp01(
      (HERO_ANIMATION_DURATIONS.hurt - input.hurtT) /
        HERO_ANIMATION_DURATIONS.hurt,
    );
    frame = Math.min(frameCount - 1, Math.floor(progress * frameCount));
  } else if (animation === "death") {
    frame = Math.min(
      frameCount - 1,
      Math.floor(Math.max(0, input.deathT) / (HERO_ANIMATION_DURATIONS.death / frameCount)),
    );
  } else if (["attack", "walk-attack", "run-attack"].includes(animation)) {
    const progress = clamp01(
      (HERO_ANIMATION_DURATIONS.attack - Math.max(0, input.attackRemaining)) /
        HERO_ANIMATION_DURATIONS.attack,
    );
    frame = Math.min(frameCount - 1, Math.floor(progress * frameCount));
  }

  return {
    style,
    animation,
    frame,
    frameCount,
    equipmentFrame: getHeroWalkFrame(
      input.classId,
      input.walkedDistance,
      input.moving,
    ),
  };
}

export function getHeroAnimationFilename(
  style: HeroAnimationStyle,
  animation: HeroAnimation,
): string | null {
  return assetFiles[style][animation];
}

type LoadState = "loading" | "loaded" | "missing";
type AnimationEntry = {
  image: HTMLImageElement | null;
  state: LoadState;
  ready: Promise<HTMLImageElement | null>;
  settle: (image: HTMLImageElement | null) => void;
};

export type HeroAnimationLoader = ReturnType<typeof createHeroAnimationLoader>;

export function createHeroAnimationLoader(
  createImage: () => HTMLImageElement | null,
  baseUrl: string,
) {
  const entries = new Map<string, AnimationEntry>();

  function ensure(
    style: HeroAnimationStyle,
    animation: HeroAnimation,
  ): AnimationEntry | null {
    const filename = getHeroAnimationFilename(style, animation);
    if (!filename) return null;
    const key = `${style}:${animation}`;
    const existing = entries.get(key);
    if (existing) return existing;

    let settle!: (image: HTMLImageElement | null) => void;
    const ready = new Promise<HTMLImageElement | null>((resolve) => {
      settle = resolve;
    });
    const entry: AnimationEntry = {
      image: null,
      state: "loading",
      ready,
      settle,
    };
    entries.set(key, entry);

    try {
      const image = createImage();
      if (!image) {
        entry.state = "missing";
        entry.settle(null);
        return entry;
      }
      entry.image = image;
      image.onload = () => {
        const expectedWidth =
          HERO_ANIMATION_FRAME_COUNTS[animation] * 104;
        entry.state =
          image.naturalWidth === expectedWidth && image.naturalHeight === 400
            ? "loaded"
            : "missing";
        entry.settle(entry.state === "loaded" ? image : null);
      };
      image.onerror = () => {
        entry.state = "missing";
        entry.settle(null);
      };
      image.src = `${baseUrl}hero-animations/${filename}`;
    } catch {
      entry.state = "missing";
      entry.settle(null);
    }
    return entry;
  }

  return {
    get(style: HeroAnimationStyle, animation: HeroAnimation) {
      const entry = ensure(style, animation);
      return entry?.state === "loaded" ? entry.image : null;
    },
    whenReady(style: HeroAnimationStyle, animation: HeroAnimation) {
      const entry = ensure(style, animation);
      if (!entry) return Promise.resolve(null);
      if (entry.state === "loaded") return Promise.resolve(entry.image);
      if (entry.state === "missing") return Promise.resolve(null);
      return entry.ready;
    },
    status(style: HeroAnimationStyle, animation: HeroAnimation) {
      const entry = entries.get(`${style}:${animation}`);
      return entry?.state ?? "not-requested";
    },
  };
}

const assetBase = import.meta.env?.BASE_URL ?? "/";
const heroAnimationLoader = createHeroAnimationLoader(
  () => (typeof Image === "undefined" ? null : new Image()),
  assetBase,
);

export function getHeroAnimationSheet(
  style: HeroAnimationStyle,
  animation: HeroAnimation,
): HTMLImageElement | null {
  return heroAnimationLoader.get(style, animation);
}

export function whenHeroAnimationReady(
  style: HeroAnimationStyle,
  animation: HeroAnimation,
): Promise<HTMLImageElement | null> {
  return heroAnimationLoader.whenReady(style, animation);
}

export function getHeroAnimationLoadStatus(
  style: HeroAnimationStyle,
  animation: HeroAnimation,
): string {
  return heroAnimationLoader.status(style, animation);
}
