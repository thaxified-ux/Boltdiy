import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { getHeroAnimationFilename, getHeroAnimationSheet, HERO_ANIMATION_FRAME_COUNTS } from "./heroAnimations";
import { getHeroArmorAnimationFilename } from "./heroPaperDoll";
import { getSkillIconUrl } from "../skillIcons";
import {
  getWarriorArmorLayerFilename,
  getWarriorHairLayerFilename,
  getWarriorHeadLayerFilename,
  getWarriorHelmetLook,
  getWarriorHelmetLayerFilename,
  getWarriorSwordLook,
  drawWarriorHeroLayers,
  getWarriorHairSheet,
  resolveWarriorHeadLayer,
  whenWarriorHeroLayersReady,
} from "./warriorSprites";
import { getBaseHeroHairSheet, whenBaseHeroHairReady, drawBaseHeroLayers } from "./baseHeroSprites";
import { createWarriorLayerLoader } from "./warriorLayerLoader";
import { PLAYER_CLASSES } from "../playerClasses";
import type { SpriteItem } from "./types";
import { WARRIOR_EFFECT_SHEETS, WARRIOR_SKILL_FRAMES } from "./warriorSkillData";

const PUBLIC = new URL("../../../public/", import.meta.url);
const LOOKS = ["iron", "bone", "dark", "gold"] as const;
const ANIMATIONS = [
  "idle",
  "walk",
  "attack",
  "walk-attack",
  "hurt",
  "death",
  "whirlwind",
  "charge",
  "soul-nova",
] as const;

function pngDimensions(path: URL) {
  const png = readFileSync(path);
  assert.equal(png.subarray(1, 4).toString(), "PNG", path.pathname);
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    alpha: png[25],
  };
}

test("Warrior body and sword animation sheets match their authored cell counts", () => {
  for (const animation of ANIMATIONS) {
    const filename = getHeroAnimationFilename("warrior", animation);
    assert.ok(filename, `${animation} should have a Warrior body sheet`);
    const body = pngDimensions(new URL(`hero-animations/${filename}`, PUBLIC));
    const expectedWidth = HERO_ANIMATION_FRAME_COUNTS[animation] * 104;
    assert.deepEqual(
      [body.width, body.height, body.alpha],
      [expectedWidth, 400, 6],
      `${filename} dimensions/alpha`,
    );

    for (const look of LOOKS) {
      for (const part of ["back", "front"] as const) {
        const layer = pngDimensions(
          new URL(
            `hero-layers/weapon-sword-${look}-${part}-${animation}.png`,
            PUBLIC,
          ),
        );
        assert.deepEqual(
          [layer.width, layer.height, layer.alpha],
          [expectedWidth, 400, 6],
          `${look}/${part}/${animation} dimensions/alpha`,
        );
      }
    }
  }
});

test("Warrior skill timing and effect cell metadata match the installed public JSON", () => {
  const publicFrames = readFileSync(
    new URL("effects/warrior-skill-frames.json", PUBLIC),
    "utf8",
  );
  const sourceFrames = readFileSync(
    new URL("./warrior-data/warrior-skill-frames.json", import.meta.url),
    "utf8",
  );
  assert.deepEqual(JSON.parse(publicFrames), JSON.parse(sourceFrames));

  const publicEffects = JSON.parse(
    readFileSync(new URL("effects/effects.json", PUBLIC), "utf8"),
  );
  const sourceEffects = JSON.parse(
    readFileSync(new URL("./warrior-data/effects.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(publicEffects, sourceEffects);
  assert.deepEqual(WARRIOR_SKILL_FRAMES.whirlwind.hit_frames, [5, 9, 13, 17]);
  assert.equal(WARRIOR_SKILL_FRAMES.charge.hit_frame, 9);
  assert.equal(WARRIOR_SKILL_FRAMES["soul-nova"].burst_frame, 8);

  const effectFiles = LOOKS.flatMap((look) => [
    { filename: `whirlwind-tornado-${look}-back.png`, effectName: "whirlwind-tornado" },
    { filename: `whirlwind-tornado-${look}-front.png`, effectName: "whirlwind-tornado" },
    { filename: `charge-speed-${look}.png`, effectName: "charge-speed" },
    { filename: `charge-impact-${look}.png`, effectName: "charge-impact" },
    { filename: `nova-gather-${look}.png`, effectName: "nova-gather" },
    { filename: `nova-burst-${look}.png`, effectName: "nova-burst" },
    { filename: `swing-${look}-attack.png`, effectName: "swing-attack" },
    { filename: `swing-${look}-walk-attack.png`, effectName: "swing-walk-attack" },
  ]);
  for (const { filename, effectName } of effectFiles) {
    const dimensions = pngDimensions(new URL(`effects/${filename}`, PUBLIC));
    const spec = WARRIOR_EFFECT_SHEETS[effectName!]!;
    const rows = typeof spec.rows === "number"
      ? spec.rows
      : spec.rows === "down,left,right,up"
        ? 4
        : 1;
    assert.deepEqual(
      [dimensions.width, dimensions.height, dimensions.alpha],
      [spec.frame[0] * spec.frames, spec.frame[1] * rows, 6],
      `${filename} dimensions/alpha`,
    );
  }
});

test("Warrior armor uses a dedicated matching sheet for every animation", () => {
  const armorLayers = [
    { id: "chain-mail", look: "armor-mail" },
    { id: "cloth", look: "armor-cloth" },
    { id: "iron-plate", look: "armor-iron-plate" },
    { id: "leather-vest", look: "armor-leather" },
  ] as const;
  const skillAnimations = new Set(["whirlwind", "charge", "soul-nova"]);

  for (const armor of armorLayers) {
    for (const animation of ANIMATIONS) {
      const suffix = skillAnimations.has(animation)
        ? animation
        : `warrior-${animation}`;
      const filename = `armor-${armor.id}-${suffix}.png`;
      assert.equal(
        getWarriorArmorLayerFilename(armor.look, animation),
        filename,
        `${armor.id}/${animation} should use its dedicated layer`,
      );
      const dimensions = pngDimensions(new URL(`hero-layers/${filename}`, PUBLIC));
      assert.deepEqual(
        [dimensions.width, dimensions.height],
        [HERO_ANIMATION_FRAME_COUNTS[animation] * 104, 400],
        filename,
      );
    }
  }

  assert.equal(getWarriorArmorLayerFilename("armor-cloth", "run"), null);
  assert.equal(getWarriorArmorLayerFilename("armor-cloth", "run-attack"), null);
  assert.equal(
    getHeroArmorAnimationFilename("armor-cloth", "walk", "sword"),
    "armor-cloth-walk-sword.png",
    "shared class armor lookup remains unchanged",
  );
  for (const skill of ["whirlwind", "charge", "soul-nova"] as const) {
    assert.equal(
      getHeroArmorAnimationFilename("armor-cloth", skill, "sword"),
      null,
      `${skill} must not fall back to idle/attack armor`,
    );
  }
});

test("Warrior helmets and fallback hair match every body animation cell", () => {
  const helmetLooks = [
    { id: "chain-mail", look: "chain-mail" },
    { id: "cloth", look: "cloth" },
    { id: "iron-plate", look: "iron-plate" },
    { id: "leather-vest", look: "leather-vest" },
  ] as const;

  for (const animation of ANIMATIONS) {
    const hairFilename = getWarriorHairLayerFilename(animation);
    assert.equal(hairFilename, `hair-${animation}.png`);
    const hair = pngDimensions(new URL(`hero-layers/${hairFilename}`, PUBLIC));
    assert.deepEqual(
      [hair.width, hair.height, hair.alpha],
      [HERO_ANIMATION_FRAME_COUNTS[animation] * 104, 400, 6],
      hairFilename,
    );

    for (const helmetLook of helmetLooks) {
      const filename = getWarriorHelmetLayerFilename(helmetLook.look, animation);
      assert.equal(filename, `helmet-${helmetLook.id}-${animation}.png`);
      const helmetSheet = pngDimensions(new URL(`hero-layers/${filename}`, PUBLIC));
      assert.deepEqual(
        [helmetSheet.width, helmetSheet.height, helmetSheet.alpha],
        [HERO_ANIMATION_FRAME_COUNTS[animation] * 104, 400, 6],
        filename,
      );
    }
  }
  assert.equal(getWarriorHelmetLayerFilename("cloth", "run"), null);
  assert.equal(getWarriorHairLayerFilename("run-attack"), null);
});

test("Warrior head art follows the HELMET item only and falls back to hair when unequipped", () => {
  const helmet = (base: string, name = base) => ({
    slot: "helmet" as const,
    base,
    name,
    rarity: "common" as const,
  });
  assert.equal(getWarriorHelmetLook(helmet("Cloth Hood")), "cloth");
  assert.equal(getWarriorHelmetLook(helmet("Leather Cap")), "leather-vest");
  assert.equal(getWarriorHelmetLook(helmet("Chain Coif")), "chain-mail");
  assert.equal(getWarriorHelmetLook(helmet("Iron Helm")), "iron-plate");
  assert.equal(
    getWarriorHelmetLook(helmet("Iron Helm", "Squire's Helm")),
    "iron-plate",
    "legacy saved helmets are mapped by their base",
  );
  assert.equal(getWarriorHelmetLook(helmet("Scout Hood")), "leather-vest");
  assert.equal(getWarriorHelmetLook({ ...helmet("Iron Plate"), slot: "armor" }), null);

  assert.equal(getWarriorHeadLayerFilename(null, "idle"), "hair-idle.png");
  assert.equal(
    getWarriorHeadLayerFilename(
      { slot: "armor", name: "Iron Plate", base: "Iron Plate", rarity: "rare" },
      "walk",
    ),
    "hair-walk.png",
    "equipped armor does not select the Warrior head layer",
  );
  assert.equal(
    getWarriorHeadLayerFilename(helmet("Chain Coif"), "attack"),
    "helmet-chain-mail-attack.png",
  );
  assert.equal(
    getWarriorHeadLayerFilename(helmet("Unknown Legacy Cap"), "idle"),
    "helmet-leather-vest-idle.png",
    "an unmapped equipped helmet resolves by keyword rather than becoming bald",
  );
});

test("unknown Warrior helmet names resolve by base/name keywords and finally rarity", () => {
  const helmet = (name: string, rarity: SpriteItem["rarity"] = "common", base = "Uncatalogued") =>
    ({ slot: "helmet" as const, name, base, rarity });
  for (const [keyword, look] of [
    ["hood", "cloth"], ["cowl", "cloth"], ["hat", "cloth"], ["wrap", "cloth"],
    ["cap", "leather-vest"], ["mask", "leather-vest"],
    ["coif", "chain-mail"], ["mail", "chain-mail"], ["scale", "chain-mail"],
    ["helm", "iron-plate"], ["helmet", "iron-plate"], ["crown", "iron-plate"],
    ["circlet", "iron-plate"], ["horned", "iron-plate"], ["great", "iron-plate"],
  ] as const) {
    assert.equal(getWarriorHelmetLook(helmet(`Ancient ${keyword} of Dawn`)), look);
    assert.equal(getWarriorHelmetLook(helmet("Uncatalogued", "legendary", `Lost ${keyword}`)), look);
  }
  for (const [rarity, look] of [
    ["common", "cloth"], ["magic", "leather-vest"], ["rare", "chain-mail"],
    ["epic", "iron-plate"], ["legendary", "iron-plate"],
  ] as const) {
    assert.equal(getWarriorHelmetLook(helmet("Nameless Relic", rarity)), look);
  }
  assert.equal(getWarriorHelmetLook(helmet("Odd Prefix Scout Hood of Might")), "cloth");
  assert.equal(getWarriorHelmetLook(helmet("Odd Prefix", "common", "Scout Hood")), "leather-vest");
  assert.equal(getWarriorHelmetLook(helmet("Sorcerer's Wraps", "legendary")), "cloth");
  assert.equal(getWarriorHelmetLook(helmet("Shattered Crown", "common")), "iron-plate");
});

test("loading action head layers reuse the same equipped idle helmet or idle hair", () => {
  const idle = {} as HTMLImageElement;
  const requests: string[] = [];
  const load = (filename: string) => {
    requests.push(filename);
    return filename.endsWith("-idle.png") ? idle : null;
  };
  assert.deepEqual(
    resolveWarriorHeadLayer(
      { slot: "helmet", name: "Mystic Relic", rarity: "rare" }, "whirlwind", 17, load,
    ),
    { image: idle, frame: 0 },
  );
  assert.deepEqual(requests, ["helmet-chain-mail-whirlwind.png", "helmet-chain-mail-idle.png"]);
  requests.length = 0;
  assert.deepEqual(resolveWarriorHeadLayer(null, "death", 6, load), { image: idle, frame: 0 });
  assert.deepEqual(requests, ["hair-death.png", "hair-idle.png"]);
});

test("shared layer loading retries transient failures three times with cache-busting URLs", async () => {
  const images: Array<{
    src: string; naturalWidth: number; naturalHeight: number;
    onload: (() => void) | null; onerror: (() => void) | null;
  }> = [];
  const scheduled: Array<() => void> = [];
  const loader = createWarriorLayerLoader(() => {
    const image = { src: "", naturalWidth: 0, naturalHeight: 0, onload: null, onerror: null };
    images.push(image);
    return image as unknown as HTMLImageElement;
  }, "/game/", (callback) => scheduled.push(callback));
  const spec = { folder: "hero-layers" as const, filename: "hair-idle.png", width: 1248, height: 400 };
  const pending = loader.whenReady(spec);
  images[0].onerror?.();
  assert.equal(loader.status(spec), "loading", "a transient error must not poison the cache");
  scheduled.shift()!();
  assert.match(images[1].src, /\?heroLayerRetry=1$/);
  images[1].naturalWidth = 1248;
  images[1].naturalHeight = 400;
  images[1].onload?.();
  assert.equal(await pending, images[1]);
  assert.equal(loader.get(spec), images[1]);
  assert.equal(images.length, 2, "successful retry is shared by all consumers");

  const failed = { ...spec, filename: "helmet-cloth-death.png", width: 728 };
  const exhausted = loader.whenReady(failed);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    images[images.length - 1].onerror?.();
    if (attempt < 3) scheduled.shift()!();
  }
  assert.equal(await exhausted, null);
  assert.equal(loader.status(failed), "missing");
  assert.equal(images.length, 6, "one original attempt plus three retries");
});

test("loaded Warrior/base renders always pair the body with the correct hair or helmet", async () => {
  const previousImage = globalThis.Image;
  class FakeImage {
    naturalWidth = 0;
    naturalHeight = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private url = "";
    set src(value: string) {
      this.url = value;
      const path = value.replace(/^\//, "").split("?")[0];
      try {
        const dimensions = pngDimensions(new URL(path, PUBLIC));
        this.naturalWidth = dimensions.width;
        this.naturalHeight = dimensions.height;
        queueMicrotask(() => this.onload?.());
      } catch {
        queueMicrotask(() => this.onerror?.());
      }
    }
    get src() { return this.url; }
  }
  globalThis.Image = FakeImage as unknown as typeof Image;
  try {
    const helmetNames = [...new Set(Object.values(PLAYER_CLASSES).flatMap((playerClass) =>
      [playerClass.gear.crypt.helmet, playerClass.gear.wilds.helmet].flat(),
    ))];
    const helmets: Array<SpriteItem | null> = [
      null,
      ...helmetNames.map((name) => ({ slot: "helmet" as const, name, base: name, rarity: "common" as const })),
      { slot: "helmet", name: "Vampiric Mystery Mask of Might", rarity: "rare" },
      { slot: "helmet", name: "Nameless Relic", rarity: "legendary" },
    ];
    const draws: unknown[][] = [];
    const ctx = {
      globalAlpha: 1,
      save() {}, restore() {}, translate() {}, scale() {}, fillRect() {},
      createRadialGradient() { return { addColorStop() {} }; },
      drawImage(...args: unknown[]) { draws.push(args); },
    } as unknown as CanvasRenderingContext2D;

    for (const helmet of helmets) {
      await whenWarriorHeroLayersReady(null, helmet);
      for (const animation of ANIMATIONS) {
        draws.length = 0;
        const body = getHeroAnimationSheet("warrior", animation)!;
        assert.equal(drawWarriorHeroLayers(ctx, {
          classId: "warrior", direction: "up", frame: 0,
          frameCount: HERO_ANIMATION_FRAME_COUNTS[animation], animation,
          skillElapsed: 0, feetX: 50, feetY: 80, height: 19.8,
          bodySheet: body, armor: null, weapon: null, helmet,
        }), true);
        const bodyIndex = draws.findIndex((draw) => draw[0] === body);
        const headIndex = draws.findIndex((draw) =>
          (draw[0] as FakeImage).src?.endsWith(getWarriorHeadLayerFilename(helmet, animation)!),
        );
        assert.ok(bodyIndex >= 0, `${animation}: body must draw`);
        assert.ok(headIndex > bodyIndex, `${helmet?.name ?? "hair"}/${animation}: head must draw after body`);
      }
    }
    for (const animation of ["idle", "walk", "hurt", "death"] as const) {
      await whenBaseHeroHairReady(animation);
      assert.equal(getBaseHeroHairSheet(animation), getWarriorHairSheet(animation), "one shared hair cache");
      const body = getHeroAnimationSheet("base", animation)!;
      draws.length = 0;
      drawBaseHeroLayers(ctx, {
        bodySheet: body, fallbackSheet: null, hairSheet: getBaseHeroHairSheet(animation),
        direction: "up", frame: 0, fallbackFrame: 1, feetX: 50, feetY: 80, height: 19.8,
      });
      assert.equal(draws.length, 2);
      assert.equal(draws[0][0], body);
      assert.equal(draws[1][0], getWarriorHairSheet(animation));
      assert.deepEqual(draws[0].slice(1), draws[1].slice(1), "base body/hair anchors and cells match");
      const baseBodyCell = draws[0].slice(1);
      const baseHairCell = draws[1].slice(1);
      draws.length = 0;
      const warriorBody = getHeroAnimationSheet("warrior", animation)!;
      drawWarriorHeroLayers(ctx, {
        classId: "warrior", direction: "up", frame: 0,
        frameCount: HERO_ANIMATION_FRAME_COUNTS[animation], animation,
        skillElapsed: 0, feetX: 50, feetY: 80, height: 19.8,
        bodySheet: warriorBody, armor: null, weapon: null, helmet: null,
      });
      assert.deepEqual(
        draws.find((draw) => draw[0] === warriorBody)?.slice(1),
        baseBodyCell,
        "choosing Warrior cannot change the body scale or feet anchor",
      );
      assert.deepEqual(
        draws.find((draw) => draw[0] === getWarriorHairSheet(animation))?.slice(1),
        baseHairCell,
        "choosing Warrior cannot change the hair scale or feet anchor",
      );
    }
  } finally {
    globalThis.Image = previousImage;
  }
});

test("Warrior icons are class-scoped and shared class icon mappings remain stable", () => {
  const shared = {
    whirlwind: getSkillIconUrl("whirlwind"),
    charge: getSkillIconUrl("charge"),
    soulNova: getSkillIconUrl("soulNova"),
  };
  assert.deepEqual(shared, {
    whirlwind: "/skill-icons/icon-skill-whirlwind.png",
    charge: "/skill-icons/icon-skill-charge.png",
    soulNova: "/skill-icons/icon-skill-soul-nova.png",
  });

  assert.equal(
    getSkillIconUrl("whirlwind", "warrior"),
    "/skill-icons/warrior/icon-skill-whirlwind-tornado.png",
  );
  assert.equal(
    getSkillIconUrl("charge", "warrior"),
    "/skill-icons/warrior/icon-skill-charge.png",
  );
  assert.equal(
    getSkillIconUrl("soulNova", "warrior"),
    "/skill-icons/warrior/icon-skill-soul-nova.png",
  );
  for (const path of [
    "skill-icons/warrior/icon-skill-whirlwind-tornado.png",
    "skill-icons/warrior/icon-skill-charge.png",
    "skill-icons/warrior/icon-skill-soul-nova.png",
  ]) {
    assert.equal(existsSync(new URL(path, PUBLIC)), true, `${path} installed`);
  }
});

test("known Warrior sword tiers map to the matching look; unknown items default to iron", () => {
  const item = (base: string, rarity: "common" | "magic" | "rare" | "epic" | "legendary") => ({
    slot: "weapon" as const,
    name: base,
    base,
    rarity,
  });
  assert.equal(getWarriorSwordLook(item("Iron Sword", "common")), "iron");
  assert.equal(getWarriorSwordLook(item("Iron Sword", "magic")), "bone");
  assert.equal(getWarriorSwordLook(item("Iron Sword", "rare")), "dark");
  assert.equal(getWarriorSwordLook(item("Iron Sword", "epic")), "gold");
  assert.equal(getWarriorSwordLook(item("Iron Sword", "legendary")), "gold");
  assert.equal(getWarriorSwordLook(item("Uncatalogued Axe", "legendary")), "iron");
});
