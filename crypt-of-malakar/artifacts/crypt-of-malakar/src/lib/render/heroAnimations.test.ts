import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  createHeroAnimationLoader,
  getHeroAnimationFilename,
  getHeroAnimationFrameCount,
  getHeroAnimationSelection,
  getHeroAnimationLoadStatus,
  hasCraftPixSwordEquipped,
  HERO_ANIMATION_DURATIONS,
  HERO_ANIMATION_FRAME_COUNTS,
  WARRIOR_IDLE_FRAME_SECONDS,
  WARRIOR_ATTACK_HIT_AT_SECONDS,
} from "./heroAnimations";
import {
  drawBaseHeroLayers,
} from "./baseHeroSprites";
import { createWarriorLayerLoader } from "./warriorLayerLoader";
import { createHeroAnimationShadowLoader } from "./heroAnimationShadows";

const animationAssets: Record<string, number> = {
  "base-idle.png": 12,
  "base-walk.png": 6,
  "base-hurt.png": 5,
  "base-death.png": 7,
  "unarmed-idle.png": 12,
  "unarmed-walk.png": 6,
  "unarmed-run.png": 8,
  "unarmed-hurt.png": 5,
  "unarmed-death.png": 7,
  "sword-idle.png": 12,
  "sword-walk.png": 6,
  "sword-run.png": 8,
  "sword-hurt.png": 5,
  "sword-death.png": 7,
  "sword-attack.png": 8,
  "sword-walk-attack.png": 6,
  "sword-run-attack.png": 8,
  "warrior-idle.png": 12,
  "warrior-walk.png": 6,
  "warrior-attack.png": 8,
  "warrior-walk-attack.png": 6,
  "warrior-hurt.png": 5,
  "warrior-death.png": 7,
  "warrior-whirlwind.png": 20,
  "warrior-charge.png": 12,
  "warrior-soul-nova.png": 14,
  "arcanist-idle.png": 12,
  "arcanist-walk.png": 6,
  "arcanist-attack.png": 8,
  "arcanist-walk-attack.png": 6,
  "arcanist-hurt.png": 5,
  "arcanist-death.png": 7,
  "arcanist-fireball.png": 10,
  "arcanist-blink.png": 8,
  "arcanist-grave-wave.png": 14,
  "bow-idle.png": 12,
  "bow-walk.png": 6,
  "bow-attack.png": 8,
  "bow-walk-attack.png": 6,
  "bow-pierce.png": 12,
  "bow-roll.png": 12,
  "bow-volley.png": 10,
  "bow-hurt.png": 5,
};

const state = (
  overrides: Partial<Parameters<typeof getHeroAnimationSelection>[0]> = {},
) => ({
  classId: "warrior" as const,
  classChosen: true,
  weapon: {
    slot: "weapon" as const,
    rarity: "common" as const,
    name: "Short Sword",
    base: "Short Sword",
  },
  moving: false,
  running: false,
  attacking: false,
  attackRemaining: HERO_ANIMATION_DURATIONS.attack,
  hurtT: 0,
  dead: false,
  deathT: 0,
  walkedDistance: 0,
  animationTime: 0,
  ...overrides,
});

test("CraftPix animation outputs have exact per-action frame grids and alpha", () => {
  const paths = readdirSync(
    new URL("../../../public/hero-animations", import.meta.url),
  ).filter((filename) => filename.endsWith(".png")).sort();
  assert.deepEqual(paths, Object.keys(animationAssets).sort());

  for (const [filename, frameCount] of Object.entries(animationAssets)) {
    const png = readFileSync(
      new URL(`../../../public/hero-animations/${filename}`, import.meta.url),
    );
    assert.equal(png.subarray(1, 4).toString(), "PNG", filename);
    assert.equal(png.readUInt32BE(16), frameCount * 104, filename);
    assert.equal(png.readUInt32BE(20), 400, filename);
    assert.equal(png[25], 6, `${filename} must keep a transparent RGBA channel`);
  }
});

test("Warrior sheets are class-scoped while Ranger and Arcanist keep their existing sets", () => {
  assert.deepEqual(
    getHeroAnimationSelection(state({ animationTime: 0.4 })),
    {
      style: "warrior",
      animation: "idle",
      frame: 2,
      frameCount: 12,
      equipmentFrame: 1,
    },
  );
  assert.equal(WARRIOR_IDLE_FRAME_SECONDS, 0.15);
  assert.equal(HERO_ANIMATION_DURATIONS.idleFrameSeconds, 0.1);
  assert.equal(
    getHeroAnimationSelection(
      state({ classId: "ranger", animationTime: 0.4 }),
    ).frame,
    4,
    "non-Warrior idle animation timing stays unchanged",
  );
  assert.equal(
    getHeroAnimationSelection(state({ classChosen: false, moving: true })).style,
    "base",
  );
  assert.equal(
    getHeroAnimationSelection(state({ weapon: null })).style,
    "warrior",
    "the Warrior body sheet is independent of whether a sword is equipped",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({
        weapon: {
          slot: "weapon",
          rarity: "common",
          name: "Worn Shortbow",
          base: "Worn Shortbow",
        },
      }),
    ).style,
    "warrior",
    "the Warrior's separate sword layer does not depend on weapon body art",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({
        classId: "ranger",
        weapon: {
          slot: "weapon",
          rarity: "common",
          name: "Short Sword",
          base: "Short Sword",
        },
      }),
    ).style,
    "sword",
    "an equipped sword selects the CraftPix sword set for every class",
  );
  assert.equal(
    hasCraftPixSwordEquipped({
      slot: "weapon",
      rarity: "common",
      name: "Tempered Longsword",
    }),
    true,
    "compound sword names still select the sword set",
  );
  assert.equal(
    hasCraftPixSwordEquipped({
      slot: "weapon",
      rarity: "common",
      name: "Dagger",
    }),
    false,
    "non-sword Warrior weapons do not show a baked-in sword",
  );
  assert.equal(
    getHeroAnimationSelection(state({ classChosen: false, moving: true })).animation,
    "walk",
  );
  const baseIdle = getHeroAnimationSelection(
    state({
      classId: "ranger",
      classChosen: false,
      direction: "up",
      animationTime: 0.45,
      running: true,
    }),
  );
  assert.deepEqual(
    {
      style: baseIdle.style,
      animation: baseIdle.animation,
      frame: baseIdle.frame,
      frameCount: baseIdle.frameCount,
    },
    { style: "base", animation: "idle", frame: 3, frameCount: 12 },
    "the class-less base uses its still 12-frame idle at 0.15 seconds per frame",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({
        classChosen: false,
        moving: true,
        running: true,
      }),
    ).animation,
    "walk",
    "the class-less character never selects a running sheet",
  );
  for (const animation of ["idle", "walk", "hurt", "death"] as const) {
    assert.equal(
      getHeroAnimationFilename("base", animation),
      getHeroAnimationFilename("warrior", animation),
      "base and Warrior share the exact same body art",
    );
  }
  for (const animation of ["run", "attack", "walk-attack", "whirlwind", "charge", "soul-nova"] as const) {
    assert.equal(getHeroAnimationFilename("base", animation), null);
  }
  assert.equal(getHeroAnimationFrameCount("idle", "up", "base"), 12);
  for (const classId of ["warrior", "ranger", "arcanist"] as const) {
    assert.notEqual(
      getHeroAnimationSelection(
        state({ classId, classChosen: true }),
      ).style,
      "base",
      `${classId} keeps its class-selected animation path`,
    );
  }
  assert.equal(
    getHeroAnimationFrameCount("idle", "up", "unarmed"),
    4,
    "existing class animation frame behavior is preserved",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ classChosen: false, attacking: true }),
    ).animation,
    "idle",
    "the plain pre-class body has no unarmed attack sheet",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ weapon: null, attacking: true }),
    ).animation,
    "attack",
    "an eligible unarmed hero selects the punch action while its sheet is unavailable",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ direction: "up", animationTime: 1.1 }),
    ).frame < 12,
    true,
    "the Warrior idle sheet provides all twelve frames in every direction",
  );
  assert.equal(getHeroAnimationFrameCount("idle", "up"), 4);
  assert.equal(getHeroAnimationFrameCount("idle", "up", "warrior"), 12);
  assert.equal(getHeroAnimationFrameCount("idle", "down"), 12);
  assert.equal(
    getHeroAnimationSelection(state({ moving: true, running: true })).animation,
    "walk",
    "the Warrior has no running animation",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ moving: true, walkedDistance: 28 }),
    ).equipmentFrame,
    3,
    "equipment uses the current six-frame walk pose",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ classId: "ranger", moving: true, attacking: true }),
    ).animation,
    "walk",
    "Ranger keeps the existing attack look instead of receiving sword swings",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ classId: "ranger", moving: true }),
    ).style,
    "sword",
    "the equipped sword, not class alone, selects the CraftPix sword set",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ classId: "arcanist", moving: false, attacking: true }),
    ).animation,
    "attack",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ classId: "arcanist", moving: true, attacking: true }),
    ).animation,
    "walk-attack",
  );
  assert.equal(getHeroAnimationFrameCount("idle", "up", "arcanist"), 12);
  assert.deepEqual(
    ["fireball", "blink", "grave-wave"].map((animation) =>
      getHeroAnimationFilename("arcanist", animation as "fireball" | "blink" | "grave-wave")),
    ["arcanist-fireball.png", "arcanist-blink.png", "arcanist-grave-wave.png"],
  );
});

test("base body and hair sheets have matching four-direction frame grids", () => {
  const hairFiles = readdirSync(
    new URL("../../../public/hero-layers", import.meta.url),
  ).filter((filename) => filename.startsWith("hair-base-")).sort();
  assert.deepEqual(
    hairFiles,
    ["hair-base-death.png", "hair-base-hurt.png", "hair-base-idle.png", "hair-base-walk.png"],
  );
  const hairFrames: Record<string, number> = {
    "hair-base-idle.png": 12,
    "hair-base-walk.png": 6,
    "hair-base-hurt.png": 5,
    "hair-base-death.png": 7,
  };
  for (const [filename, frames] of Object.entries(hairFrames)) {
    const png = readFileSync(
      new URL(`../../../public/hero-layers/${filename}`, import.meta.url),
    );
    assert.equal(png.subarray(1, 4).toString(), "PNG", filename);
    assert.equal(png.readUInt32BE(16), frames * 104, filename);
    assert.equal(png.readUInt32BE(20), 400, filename);
  }
});

test("base drawing layers body before hair using the same up-facing frame", () => {
  const draws: unknown[][] = [];
  const ctx = {
    globalAlpha: 1,
    filter: "none",
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    save() {},
    restore() {},
    drawImage(...args: unknown[]) {
      draws.push(args);
    },
  } as unknown as CanvasRenderingContext2D;
  const body = {} as HTMLImageElement;
  const hair = {} as HTMLImageElement;
  assert.equal(
    drawBaseHeroLayers(ctx, {
      bodySheet: body,
      fallbackSheet: null,
      hairSheet: hair,
      direction: "up",
      frame: 5,
      fallbackFrame: 1,
      feetX: 50,
      feetY: 80,
      height: 19.8,
    }),
    true,
  );
  assert.equal(draws.length, 2);
  assert.equal(draws[0][0], body);
  assert.equal(draws[1][0], hair);
  for (const draw of draws) {
    assert.equal(draw[1], 5 * 104, "both layers use frame five");
    assert.equal(draw[2], 3 * 100, "both layers use the up-facing row");
  }
});

test("Warrior attack variants follow movement state and hit timing reaches mid-swing", () => {
  assert.equal(
    getHeroAnimationSelection(state({ attacking: true })).animation,
    "attack",
  );
  assert.equal(
    getHeroAnimationSelection(state({ moving: true, attacking: true })).animation,
    "walk-attack",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ moving: true, running: true, attacking: true }),
    ).animation,
    "walk-attack",
  );
  assert.equal(
    WARRIOR_ATTACK_HIT_AT_SECONDS,
    HERO_ANIMATION_DURATIONS.attack / 2,
  );
  assert.equal(
    getHeroAnimationSelection(
      state({
        attacking: true,
        attackRemaining:
          HERO_ANIMATION_DURATIONS.attack - WARRIOR_ATTACK_HIT_AT_SECONDS,
      }),
    ).frame,
    4,
  );
  assert.equal(
    getHeroAnimationFilename("unarmed", "attack"),
    null,
    "only sword sheets contain an attack animation",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ weapon: null, attacking: true }),
    ).animation,
    "attack",
    "an empty weapon slot selects the unarmed attack action",
  );
});

test("hurt and death interrupt movement, and death holds the final frame", () => {
  assert.equal(
    getHeroAnimationSelection(
      state({ moving: true, hurtT: HERO_ANIMATION_DURATIONS.hurt }),
    ).animation,
    "hurt",
  );
  assert.equal(
    getHeroAnimationSelection(
      state({ moving: true, hurtT: HERO_ANIMATION_DURATIONS.hurt * 0.2 }),
    ).frame,
    4,
  );
  const finalDeath = getHeroAnimationSelection(
    state({
      classId: "ranger",
      dead: true,
      moving: true,
      deathT: HERO_ANIMATION_DURATIONS.death * 2,
    }),
  );
  assert.equal(finalDeath.style, "sword");
  assert.equal(finalDeath.animation, "death");
  assert.equal(finalDeath.frame, HERO_ANIMATION_FRAME_COUNTS.death - 1);
});

test("lazy animation loader records valid sheets and skips missing files without throwing", async () => {
  const created: Array<{
    naturalWidth: number;
    naturalHeight: number;
    src: string;
    onload: ((event: Event) => void) | null;
    onerror: ((event: Event) => void) | null;
  }> = [];
  const loader = createHeroAnimationLoader(() => {
    const image = {
      naturalWidth: 0,
      naturalHeight: 0,
      src: "",
      onload: null,
      onerror: null,
    };
    created.push(image);
    return image as unknown as HTMLImageElement;
  }, "/game/");

  const pendingValid = loader.whenReady("unarmed", "idle");
  assert.equal(loader.status("unarmed", "idle"), "loading");
  assert.equal(created[0].src, "/game/hero-animations/unarmed-idle.png");
  created[0].naturalWidth = 12 * 104;
  created[0].naturalHeight = 400;
  created[0].onload?.(new Event("load"));
  assert.equal(await pendingValid, created[0]);
  assert.equal(loader.status("unarmed", "idle"), "loaded");

  const pendingMissing = loader.whenReady("sword", "run-attack");
  assert.equal(loader.status("sword", "run-attack"), "loading");
  created[1].onerror?.(new Event("error"));
  assert.equal(await pendingMissing, null);
  assert.equal(loader.status("sword", "run-attack"), "missing");

  const missingImageLoader = createHeroAnimationLoader(() => null, "/");
  assert.doesNotThrow(() => missingImageLoader.get("sword", "hurt"));
  assert.equal(missingImageLoader.status("sword", "hurt"), "missing");
  assert.equal(getHeroAnimationLoadStatus("unarmed", "idle"), "not-requested");
});

test("shared Warrior/base hair loader validates animation-matched layers", async () => {
  const created: Array<{
    naturalWidth: number;
    naturalHeight: number;
    src: string;
    onload: ((event: Event) => void) | null;
    onerror: ((event: Event) => void) | null;
  }> = [];
  const loader = createWarriorLayerLoader(() => {
    const image = {
      naturalWidth: 0,
      naturalHeight: 0,
      src: "",
      onload: null,
      onerror: null,
    };
    created.push(image);
    return image as unknown as HTMLImageElement;
  }, "/game/");

  const walk = { folder: "hero-layers" as const, filename: "hair-walk.png", width: 6 * 104, height: 400 };
  const pending = loader.whenReady(walk);
  assert.equal(created[0].src, "/game/hero-layers/hair-walk.png");
  created[0].naturalWidth = 6 * 104;
  created[0].naturalHeight = 400;
  created[0].onload?.(new Event("load"));
  assert.equal(await pending, created[0]);

  const invalid = loader.whenReady({
    folder: "hero-layers", filename: "hair-idle.png", width: 12 * 104, height: 400,
  });
  created[1].naturalWidth = 4 * 104;
  created[1].naturalHeight = 400;
  created[1].onload?.(new Event("load"));
  assert.equal(await invalid, null, "invalid dimensions do not draw a misaligned hair layer");
});

test("unarmed attack art remains absent until a real punch sheet is supplied", () => {
  assert.equal(getHeroAnimationFilename("unarmed", "attack"), null);
  assert.equal(
    HERO_ANIMATION_FRAME_COUNTS.attack,
    8,
    "the animation contract is ready for the 8-frame punch sheet",
  );
});

test("CraftPix shadow loader checks dimensions and records missing images safely", async () => {
  const created: Array<{
    naturalWidth: number;
    naturalHeight: number;
    src: string;
    onload: (() => void) | null;
    onerror: (() => void) | null;
  }> = [];
  const loader = createHeroAnimationShadowLoader(() => {
    const image = {
      naturalWidth: 0,
      naturalHeight: 0,
      src: "",
      onload: null,
      onerror: null,
    };
    created.push(image);
    return image as unknown as HTMLImageElement;
  }, "/game/");
  const pending = loader.whenReady("single");
  assert.equal(created[0].src, "/game/hero-layers/shadow-single.png");
  created[0].naturalWidth = 32;
  created[0].naturalHeight = 16;
  created[0].onload?.();
  assert.equal(await pending, created[0]);
  assert.equal(loader.status("single"), "loaded");

  const missing = loader.whenReady("death");
  assert.equal(created[1].src, "/game/hero-layers/shadow-death.png");
  created[1].onerror?.();
  assert.equal(await missing, null);
  assert.equal(loader.status("death"), "missing");
});
