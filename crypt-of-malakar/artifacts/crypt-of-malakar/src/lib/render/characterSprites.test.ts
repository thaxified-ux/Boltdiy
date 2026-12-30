import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  drawCharacterCell,
  getCharacterSpriteLayer,
  getHeroSpriteRow,
  getHeroWalkFrame,
  getVillagerSpriteCell,
} from "./characterSprites";
import {
  ARMOR_BASE_TO_LOOK,
  createHeroArmorAnimationLoader,
  drawHeroPaperDoll,
  getHeroArmorAnimationFilename,
  getArmorLayerLook,
  getHelmetLayerLook,
  getHeroLayerDrawOrder,
  HERO_LAYER_FILES,
  HELMET_BASE_TO_LOOK,
  isAnimatedArmorLayer,
  HERO_LAYER_RARITY_TINTS,
  type HeroLayerKey,
} from "./heroPaperDoll";
import { HERO_ANIMATION_FRAME_COUNTS, type HeroAnimation } from "./heroAnimations";
import { RANGER_ARMOR_LOOKS, RANGER_HOOD_LOOKS } from "./rangerSprites";
import { drawHeroWeapon, getHeroWeaponPose } from "./heroWeapon";
import { PLAYER_CLASSES, PLAYER_CLASS_IDS } from "../playerClasses";

test("hero rows map each class and facing to the supplied sheet", () => {
  assert.deepEqual(
    ["down", "left", "right", "up"].map((direction) =>
      getHeroSpriteRow("warrior", direction as "down" | "left" | "right" | "up"),
    ),
    [0, 1, 2, 3],
  );
  assert.deepEqual(
    ["down", "left", "right", "up"].map((direction) =>
      getHeroSpriteRow("ranger", direction as "down" | "left" | "right" | "up"),
    ),
    [4, 5, 6, 7],
  );
  assert.deepEqual(
    ["down", "left", "right", "up"].map((direction) =>
      getHeroSpriteRow("arcanist", direction as "down" | "left" | "right" | "up"),
    ),
    [8, 9, 10, 11],
  );
});

test("shared character atlas contains 12 hero rows and the preserved villager row", () => {
  const png = readFileSync(new URL("../../../public/ashfen-characters.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 624);
  assert.equal(png.readUInt32BE(20), 1300);
  assert.equal(png[25], 6, "the shared atlas keeps transparent RGBA cells");
});

test("shared CraftPix base body is a transparent 624x400 sheet with six frames per direction", () => {
  const png = readFileSync(
    new URL("../../../public/hero-layers/body.png", import.meta.url),
  );
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 624);
  assert.equal(png.readUInt32BE(20), 400);
  assert.equal(png[25], 6, "the body sheet has a transparent RGBA channel");
});

test("unarmed CraftPix shadow images retain their original transparent dimensions", () => {
  for (const [filename, width, height] of [
    ["shadow-single.png", 32, 16],
    ["shadow-death.png", 256, 32],
  ] as const) {
    const png = readFileSync(
      new URL(`../../../public/hero-layers/${filename}`, import.meta.url),
    );
    assert.equal(png.subarray(1, 4).toString(), "PNG", filename);
    assert.equal(png.readUInt32BE(16), width, filename);
    assert.equal(png.readUInt32BE(20), height, filename);
    assert.equal(png[25], 6, `${filename} must remain RGBA`);
  }
});

test("cloth, leather, mail, and Iron Plate action sheets use transparent 104px cells", () => {
  const looks = ["armor-cloth", "armor-leather", "armor-mail", "armor-iron-plate"] as const;
  const filenamePrefixes = {
    "armor-cloth": "armor-cloth",
    "armor-leather": "armor-leather-vest",
    "armor-mail": "armor-chain-mail",
    "armor-iron-plate": "armor-iron-plate",
  } as const;
  const animations = ["idle", "walk", "run", "hurt", "death"] as const;
  for (const look of looks) {
    for (const animation of animations) {
      const filename = getHeroArmorAnimationFilename(look, animation);
      if (!filename) throw new Error(`Missing unarmed armor filename for ${look}/${animation}`);
      assert.equal(
        filename,
        `${filenamePrefixes[look]}-${animation}.png`,
        `${look}/${animation} filename`,
      );
      const path = new URL(`../../../public/hero-layers/${filename}`, import.meta.url);
      assert.equal(existsSync(path), true, `${filename} should be installed`);
      const png = readFileSync(path);
      assert.equal(png.subarray(1, 4).toString(), "PNG", filename);
      assert.equal(
        png.readUInt32BE(16),
        HERO_ANIMATION_FRAME_COUNTS[animation] * 104,
        `${filename} frame width`,
      );
      assert.equal(png.readUInt32BE(20), 400, `${filename} direction rows`);
      assert.equal(png[25], 6, `${filename} must preserve transparency`);
    }
    const walk = readFileSync(
      new URL(
        `../../../public/hero-layers/${getHeroArmorAnimationFilename(look, "walk")}`,
        import.meta.url,
      ),
    );
    const defaultWalk = readFileSync(
      new URL(`../../../public/hero-layers/${HERO_LAYER_FILES[look]}`, import.meta.url),
    );
    assert.deepEqual(defaultWalk, walk, `${look}.png is the walk-sheet fallback`);
  }
});

test("sword-aligned cloth, leather, mail, and Iron Plate sheets match their body grids", () => {
  const looks = ["armor-cloth", "armor-leather", "armor-mail", "armor-iron-plate"] as const;
  const filenamePrefixes = {
    "armor-cloth": "armor-cloth",
    "armor-leather": "armor-leather-vest",
    "armor-mail": "armor-chain-mail",
    "armor-iron-plate": "armor-iron-plate",
  } as const;
  const animations = ["idle", "walk", "run", "hurt", "death"] as const;
  for (const look of looks) {
    for (const animation of animations) {
      const filename = getHeroArmorAnimationFilename(look, animation, "sword");
      if (!filename) throw new Error(`Missing sword armor filename for ${look}/${animation}`);
      assert.equal(filename, `${filenamePrefixes[look]}-${animation}-sword.png`);
      const png = readFileSync(
        new URL(`../../../public/hero-layers/${filename}`, import.meta.url),
      );
      assert.equal(png.subarray(1, 4).toString(), "PNG", filename);
      assert.equal(
        png.readUInt32BE(16),
        HERO_ANIMATION_FRAME_COUNTS[animation] * 104,
        `${filename} frame width`,
      );
      assert.equal(png.readUInt32BE(20), 400, `${filename} direction rows`);
      assert.equal(png[25], 6, `${filename} must preserve transparency`);
    }
  }
});

test("sword attack armor continues to use the existing sword-aligned attack sheets", () => {
  const filenamePrefixes = {
    "armor-cloth": "armor-cloth",
    "armor-leather": "armor-leather-vest",
    "armor-mail": "armor-chain-mail",
    "armor-iron-plate": "armor-iron-plate",
  } as const;
  for (const look of ["armor-cloth", "armor-leather", "armor-mail", "armor-iron-plate"] as const) {
    for (const [animation, suffix] of [
      ["attack", "attack"],
      ["walk-attack", "walkattack"],
      ["run-attack", "runattack"],
    ] as const) {
      const filename = getHeroArmorAnimationFilename(look, animation, "sword");
      assert.equal(filename, `${filenamePrefixes[look]}-${suffix}.png`);
      if (!filename) throw new Error(`Missing sword attack armor filename for ${look}/${animation}`);
      const png = readFileSync(
        new URL(`../../../public/hero-layers/${filename}`, import.meta.url),
      );
      assert.equal(
        png.readUInt32BE(16),
        HERO_ANIMATION_FRAME_COUNTS[animation] * 104,
        `${filename} frame width`,
      );
      assert.equal(png.readUInt32BE(20), 400, `${filename} direction rows`);
      assert.equal(png[25], 6, `${filename} must preserve transparency`);
      assert.equal(
        getHeroArmorAnimationFilename(look, animation, "unarmed"),
        null,
        "sword-aligned attack overlays must not be used by unarmed animation styles",
      );
    }
  }
  assert.equal(
    getHeroArmorAnimationFilename("armor-cloth", "idle", "unarmed"),
    "armor-cloth-idle.png",
  );
});

test("armor action loader validates per-animation dimensions and safely caches missing art", async () => {
  class TestImage {
    naturalWidth = 0;
    naturalHeight = 400;
    src = "";
    onload?: () => void;
    onerror?: () => void;
    constructor() { TestImage.instances.push(this); }
    static instances: TestImage[] = [];
  }

  const loader = createHeroArmorAnimationLoader(
    () => new TestImage() as unknown as HTMLImageElement,
    "/game/",
  );
  assert.equal(loader.get("armor-leather", "idle"), null);
  const idleImage = TestImage.instances[0];
  assert.equal(idleImage.src, "/game/hero-layers/armor-leather-vest-idle.png");
  idleImage.naturalWidth = 12 * 104;
  idleImage.onload!();
  assert.equal(await loader.whenReady("armor-leather", "idle"), idleImage);
  assert.equal(loader.status("armor-leather", "idle"), "loaded");

  assert.equal(getHeroArmorAnimationFilename("armor-mail", "walk-attack"), null);
  assert.equal(loader.get("armor-mail", "walk-attack"), null);
  assert.equal(loader.status("armor-mail", "walk-attack"), "not-requested");
  assert.equal(await loader.whenReady("armor-mail", "walk-attack"), null);
  assert.equal(loader.get("armor-mail", "walk-attack"), null);
});

test("sword armor loader falls back to the old animation sheet when aligned art is missing", async () => {
  class TestImage {
    naturalWidth = 0;
    naturalHeight = 400;
    src = "";
    onload?: () => void;
    onerror?: () => void;
    constructor() { TestImage.instances.push(this); }
    static instances: TestImage[] = [];
  }

  const loader = createHeroArmorAnimationLoader(
    () => new TestImage() as unknown as HTMLImageElement,
    "/game/",
  );
  assert.equal(loader.get("armor-cloth", "idle", "sword"), null);
  const swordAligned = TestImage.instances[0];
  assert.equal(
    swordAligned.src,
    "/game/hero-layers/armor-cloth-idle-sword.png",
  );
  swordAligned.onerror!();

  const legacy = TestImage.instances[1];
  assert.equal(legacy.src, "/game/hero-layers/armor-cloth-idle.png");
  legacy.naturalWidth = 12 * 104;
  legacy.onload!();
  assert.equal(
    await loader.whenReady("armor-cloth", "idle", "sword"),
    legacy as unknown as HTMLImageElement,
  );
  assert.equal(loader.status("armor-cloth", "idle", "sword"), "loaded");
  assert.equal(
    loader.get("armor-cloth", "idle", "sword"),
    legacy as unknown as HTMLImageElement,
  );
});

test("paper doll passes the selected animation style to its armor layer loader", () => {
  const body = {} as HTMLImageElement;
  const armorImage = {} as HTMLImageElement;
  const styleCalls: string[] = [];
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage() {},
  } as unknown as CanvasRenderingContext2D;
  const result = drawHeroPaperDoll(
    ctx,
    null,
    {
      classId: "warrior",
      direction: "down",
      frame: 2,
      animation: "walk",
      animationStyle: "sword",
      bodySheet: body,
      feetX: 52,
      feetY: 100,
      height: 100,
      armor: {
        uid: 1,
        slot: "armor",
        name: "Leather Vest",
        base: "Leather Vest",
        rarity: "common",
        atk: 0,
        def: 1,
        hp: 0,
      },
    },
    () => null,
    (_look, _animation, style) => {
      styleCalls.push(style ?? "unarmed");
      return armorImage;
    },
  );
  assert.equal(result, "layered");
  assert.deepEqual(styleCalls, ["sword"]);
});

test("obsolete per-class walk sheets are no longer present", () => {
  for (const path of [
    "../../../public/characters/villager/villager_walk.png",
    "../../../public/characters/ranger/ranger_walk.png",
    "../../../public/characters/arcanist/arcanist_walk.png",
  ]) {
    assert.equal(existsSync(new URL(path, import.meta.url)), false, path);
  }
});

test("hero cells can use crisp nearest-neighbor rendering without high smoothing", () => {
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage() {},
  } as unknown as CanvasRenderingContext2D;

  drawCharacterCell(ctx, {} as CanvasImageSource, 0, 0, 12, 15, 19.8, {
    imageSmoothing: false,
  });

  assert.equal(ctx.imageSmoothingEnabled, false);
  assert.equal(ctx.imageSmoothingQuality, "low");
});

test("walking frames advance by distance and stop on the standing cell", () => {
  assert.deepEqual(
    [0, 10, 19, 28, 38, 47].map((distance) =>
      getHeroWalkFrame("warrior", distance, true),
    ),
    [0, 1, 2, 3, 4, 5],
  );
  assert.equal(getHeroWalkFrame("warrior", 56, true), 0);
  assert.deepEqual(
    [0, 8, 16, 23, 31, 39].map((distance) =>
      getHeroWalkFrame("ranger", distance, true),
    ),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    [0, 8, 16, 23, 31, 39].map((distance) =>
      getHeroWalkFrame("arcanist", distance, true),
    ),
    [0, 1, 2, 3, 4, 5],
  );
  assert.ok(PLAYER_CLASS_IDS.every((classId) =>
    getHeroWalkFrame(classId, 42, false) === 1,
  ));
});

test("every class armor and helmet base has an explicit paper-doll look", () => {
  for (const classId of PLAYER_CLASS_IDS) {
    for (const area of ["crypt", "wilds"] as const) {
      for (const base of PLAYER_CLASSES[classId].gear[area].armor) {
        if (classId === "ranger") {
          assert.ok(Object.hasOwn(RANGER_ARMOR_LOOKS, base), `${area} Ranger armor ${base}`);
          continue;
        }
        assert.ok(Object.hasOwn(ARMOR_BASE_TO_LOOK, base.toLowerCase()), `${classId} ${area} armor ${base}`);
      }
      for (const base of PLAYER_CLASSES[classId].gear[area].helmet) {
        if (classId === "ranger") {
          assert.ok(Object.hasOwn(RANGER_HOOD_LOOKS, base), `${area} Ranger hood ${base}`);
          continue;
        }
        if (classId === "warrior") continue;
        assert.ok(Object.hasOwn(HELMET_BASE_TO_LOOK, base.toLowerCase()), `${classId} ${area} helmet ${base}`);
      }
    }
  }
  assert.equal(getArmorLayerLook("Unlisted Armor"), "armor-cloth");
  assert.equal(getArmorLayerLook("Cloth"), "armor-cloth");
  assert.equal(getHelmetLayerLook("Unlisted Helmet"), null);
});

test("paper-doll draw order is body, armor, helmet and skips unavailable optional layers", () => {
  const all = new Set<HeroLayerKey>([
    "body",
    "armor-plate",
    "helmet-helm",
  ]);
  assert.deepEqual(
    getHeroLayerDrawOrder(all, "Plate Mail", "Great Helm"),
    ["body", "armor-plate", "helmet-helm"],
  );
  assert.deepEqual(
    getHeroLayerDrawOrder(new Set<HeroLayerKey>(["body"]), "Plate Mail", "Great Helm"),
    ["body"],
  );
  assert.equal(getHeroLayerDrawOrder(new Set<HeroLayerKey>(), "Plate Mail", "Great Helm"), null);
});

test("missing paper-doll layers are skipped without throwing", () => {
  const body = {} as HTMLImageElement;
  const drawn: CanvasImageSource[] = [];
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage: (image: CanvasImageSource) => drawn.push(image),
  } as unknown as CanvasRenderingContext2D;
  const result = drawHeroPaperDoll(
    ctx,
    null,
    {
      classId: "warrior",
      direction: "down",
      frame: 1,
      feetX: 12,
      feetY: 20,
      height: 19.8,
      armor: { slot: "armor", name: "Plate Mail", rarity: "rare" },
      helmet: { slot: "helmet", name: "Great Helm", rarity: "epic" },
      options: { imageSmoothing: false },
    },
    (key) => key === "body" ? body : null,
  );
  assert.equal(result, "layered");
  assert.deepEqual(drawn, [body]);
});

test("missing body art uses the original class row and frame as fallback", () => {
  const fallback = {} as HTMLImageElement;
  const calls: unknown[][] = [];
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage: (...args: unknown[]) => calls.push(args),
  } as unknown as CanvasRenderingContext2D;
  const result = drawHeroPaperDoll(
    ctx,
    fallback,
    {
      classId: "arcanist",
      direction: "left",
      frame: 4,
      feetX: 30,
      feetY: 40,
      height: 19.8,
      options: { imageSmoothing: false },
    },
    () => null,
  );
  assert.equal(result, "fallback");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], fallback);
  assert.equal(calls[0][1], 4 * 104);
  assert.equal(calls[0][2], 9 * 100);
});

test("animation body sheets draw on their action frame while gear reuses the walk frame", () => {
  const body = {} as HTMLImageElement;
  const armor = {} as HTMLImageElement;
  const calls: unknown[][] = [];
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage: (...args: unknown[]) => calls.push(args),
  } as unknown as CanvasRenderingContext2D;

  const result = drawHeroPaperDoll(
    ctx,
    null,
    {
      classId: "warrior",
      direction: "right",
      frame: 7,
      fallbackFrame: 1,
      equipmentFrame: 3,
      bodySheet: body,
      feetX: 24,
      feetY: 40,
      height: 19.8,
      armor: { slot: "armor", name: "Plate Mail", rarity: "common" },
      options: { imageSmoothing: false },
    },
    (key) => key === "armor-plate" ? armor : null,
  );

  assert.equal(result, "layered");
  assert.deepEqual(
    calls.map(([image, sourceX, sourceY]) => [image, sourceX, sourceY]),
    [
      [body, 7 * 104, 2 * 100],
      [armor, 3 * 104, 2 * 100],
    ],
  );
});

test("matching armor animation cells follow the body frame in all four directions", () => {
  const body = {} as HTMLImageElement;
  const armorSheets = new Map<HeroAnimation, HTMLImageElement>();
  const animations = Object.keys(HERO_ANIMATION_FRAME_COUNTS) as HeroAnimation[];
  for (const animation of animations) {
    armorSheets.set(animation, {} as HTMLImageElement);
    for (const [row, direction] of (["down", "left", "right", "up"] as const).entries()) {
      const calls: unknown[][] = [];
      const ctx = {
        globalAlpha: 1,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
        filter: "none",
        save() {},
        restore() {},
        drawImage: (...args: unknown[]) => calls.push(args),
      } as unknown as CanvasRenderingContext2D;
      const frame = HERO_ANIMATION_FRAME_COUNTS[animation] - 1;

      const result = drawHeroPaperDoll(
        ctx,
        null,
        {
          classId: "warrior",
          direction,
          frame,
          equipmentFrame: 1,
          animation,
          bodySheet: body,
          feetX: 24,
          feetY: 40,
          height: 19.8,
          armor: { slot: "armor", name: "Leather Vest", base: "Leather Vest", rarity: "common" },
          options: { imageSmoothing: false },
        },
        () => null,
        (look, requestedAnimation) =>
          isAnimatedArmorLayer(look) && requestedAnimation === animation
            ? armorSheets.get(animation) ?? null
            : null,
      );

      assert.equal(result, "layered", `${animation} ${direction}`);
      assert.deepEqual(
        calls.map(([image, sourceX, sourceY]) => [image, sourceX, sourceY]),
        [
          [body, frame * 104, row * 100],
          [armorSheets.get(animation), frame * 104, row * 100],
        ],
        `${animation} ${direction} uses identical body and armor cells`,
      );
    }
  }
});

test("missing matching armor animation falls back to the walk layer and walk frame", () => {
  const body = {} as HTMLImageElement;
  const walkArmor = {} as HTMLImageElement;
  const calls: unknown[][] = [];
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    filter: "none",
    save() {},
    restore() {},
    drawImage: (...args: unknown[]) => calls.push(args),
  } as unknown as CanvasRenderingContext2D;

  drawHeroPaperDoll(
    ctx,
    null,
    {
      classId: "warrior",
      direction: "up",
      frame: 6,
      equipmentFrame: 3,
      animation: "attack",
      bodySheet: body,
      feetX: 24,
      feetY: 40,
      height: 19.8,
      armor: { slot: "armor", name: "Leather Vest", base: "Leather Vest", rarity: "common" },
      options: { imageSmoothing: false },
    },
    (key) => key === "armor-leather" ? walkArmor : null,
    () => null,
  );

  assert.deepEqual(
    calls.map(([image, sourceX, sourceY]) => [image, sourceX, sourceY]),
    [
      [body, 6 * 104, 3 * 100],
      [walkArmor, 3 * 104, 3 * 100],
    ],
  );
});

test("higher armor and helmet rarities have centralized subtle tint colors", () => {
  assert.deepEqual(Object.keys(HERO_LAYER_RARITY_TINTS).sort(), [
    "epic",
    "legendary",
    "magic",
    "rare",
  ]);
  assert.ok(Object.values(HERO_LAYER_RARITY_TINTS).every((tint) =>
    Boolean(tint?.color) && tint.alpha > 0 && tint.alpha <= 0.14,
  ));
});

test("villager cells use row 12 in the approved left-to-right order", () => {
  assert.deepEqual(
    ["elder", "sister", "smith", "merchant", "ghost", "tomas"].map((id) =>
      getVillagerSpriteCell(id as "elder" | "sister" | "smith" | "merchant" | "ghost" | "tomas"),
    ),
    [
      { row: 12, column: 0 },
      { row: 12, column: 1 },
      { row: 12, column: 2 },
      { row: 12, column: 3 },
      { row: 12, column: 4 },
      { row: 12, column: 5 },
    ],
  );
});

test("painted village characters use the sharp background while dungeon characters use game canvas", () => {
  assert.equal(getCharacterSpriteLayer(true, true), "sharp-village");
  assert.equal(getCharacterSpriteLayer(false, true), "game-canvas");
  assert.equal(getCharacterSpriteLayer(true, false), "game-canvas");
});

test("equipped weapon overlays follow the hero's facing with a consistent pixel size", () => {
  assert.deepEqual(getHeroWeaponPose("down"), {
    offsetX: 6, offsetY: -11, rotation: Math.PI / 2, size: 16,
  });
  assert.deepEqual(getHeroWeaponPose("left"), {
    offsetX: -9, offsetY: -13, rotation: Math.PI, size: 16,
  });
  assert.deepEqual(getHeroWeaponPose("right"), {
    offsetX: 9, offsetY: -13, rotation: 0, size: 16,
  });
  assert.deepEqual(getHeroWeaponPose("up"), {
    offsetX: -6, offsetY: -16, rotation: -Math.PI / 2, size: 16,
  });
});

test("the equipped weapon draws its item art and does nothing when the slot is empty", () => {
  const transforms: Array<[string, number, number?]> = [];
  const ctx = {
    globalAlpha: 1,
    filter: "none",
    save: () => transforms.push(["save", 0]),
    restore: () => transforms.push(["restore", 0]),
    translate: (x: number, y: number) => transforms.push(["translate", x, y]),
    rotate: (angle: number) => transforms.push(["rotate", angle]),
    fillRect: () => transforms.push(["pixel", 1]),
  } as unknown as CanvasRenderingContext2D;
  const weapon = { slot: "weapon" as const, rarity: "common" as const, name: "Squire Sword" };

  assert.equal(drawHeroWeapon(ctx, 50, 60, "down", weapon, "warrior"), true);
  assert.deepEqual(transforms.slice(0, 3), [
    ["save", 0],
    ["translate", 56, 49],
    ["rotate", Math.PI / 2],
  ]);
  assert.ok(transforms.some(([kind]) => kind === "pixel"));

  transforms.length = 0;
  assert.equal(drawHeroWeapon(ctx, 50, 60, "down", null, "warrior"), false);
  assert.deepEqual(transforms, []);
});

