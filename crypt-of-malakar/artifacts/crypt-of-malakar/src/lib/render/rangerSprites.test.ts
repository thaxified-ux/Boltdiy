import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import {
  RANGER_FRAMES, RANGER_ARMOR_LOOKS, RANGER_HOOD_LOOKS, RANGER_BOW_LOOKS,
  getRangerLayerFiles, getRangerArmorLook, getRangerHoodLook, getRangerBowLook,
  getRangerAnimationSelection, rangerHasBow, whenRangerLayersReady, drawRangerHeroLayers,
  createRangerSpriteLoader, resolveRangerHeadLayer,
} from "./rangerSprites";
import { PLAYER_CLASSES } from "../playerClasses";
import { rollItem, getStartingGearForRun } from "../inventory/itemGeneration";
import { applyDraggedItemDrop } from "../inventory/bagActions";
import type { SpriteItem } from "./types";
const PUBLIC = new URL("../../../public/", import.meta.url);
const gear = (slot: SpriteItem["slot"], name: string): SpriteItem => ({ slot, name, base: name, rarity: "common" });
const animations = Object.keys(RANGER_FRAMES) as (keyof typeof RANGER_FRAMES)[];
const dimensionCache = new Map<string, number[]>();
function dimensions(filename: string) {
  const cached = dimensionCache.get(filename);
  if (cached) return cached;
  const data = readFileSync(new URL(filename, PUBLIC));
  const result = [data.readUInt32BE(16), data.readUInt32BE(20)];
  dimensionCache.set(filename, result);
  return result;
}
test("every Ranger body/bow/armor/hood sheet has the exact authored four-direction grid", () => {
  for (const bow of [false, true]) {
    for (const animation of bow ? animations : ["idle", "walk", "hurt", "death"] as const) {
      for (const [armorName, armorLook] of Object.entries(RANGER_ARMOR_LOOKS)) {
        assert.equal(getRangerArmorLook(gear("armor", armorName)), armorLook);
        for (const hoodName of Object.keys(RANGER_HOOD_LOOKS)) {
          for (const bowName of ["Worn Shortbow", "Bone Recurve", "Gravepiercer", "Nightstalker Bow"]) {
            const files = getRangerLayerFiles({
              bow, animation, bowLook: getRangerBowLook(gear("weapon", bowName)),
              armor: gear("armor", armorName), helmet: gear("helmet", hoodName),
            });
            for (const filename of Object.values(files)) if (filename) {
              assert.deepEqual(dimensions(filename), [RANGER_FRAMES[animation] * 104, 400], filename);
            }
          }
        }
      }
    }
  }
  for (const filename of readdirSync(new URL("projectiles/", PUBLIC))) {
    if (filename.startsWith("arrow")) assert.deepEqual(dimensions(`projectiles/${filename}`), [
      filename.includes("pierce") ? 192 : 64, 28,
    ]);
  }
});
test("Ranger bow selection uses the equipped slot, never the name; naked base is excluded", () => {
  assert.equal(rangerHasBow(true, "ranger", gear("weapon", "Gravepiercer")), true);
  assert.equal(rangerHasBow(true, "ranger", gear("weapon", "Legacy Iron Sword")), true);
  assert.equal(rangerHasBow(false, "ranger", gear("weapon", "Bow")), false);
  assert.equal(rangerHasBow(true, "warrior", gear("weapon", "Bow")), false);
  for (const [name, look] of Object.entries(RANGER_BOW_LOOKS)) assert.equal(getRangerBowLook(gear("weapon", name)), look);
  assert.equal(getRangerBowLook(gear("weapon", "Odd Prefix")), "wood");
});
test("hood is selected only from HELMET and death removes bow layers", () => {
  const base = { animation: "roll" as const, bow: true, bowLook: "gold" as const,
    armor: gear("armor", "Gravewarden Leathers"), helmet: null };
  assert.equal(getRangerLayerFiles(base).hood, null);
  assert.equal(getRangerHoodLook(null), null);
  assert.equal(getRangerLayerFiles({ ...base, helmet: gear("helmet", "Scout Hood") }).hood,
    "hero-layers/hood-ranger-scout-bow-roll.png");
  const death = getRangerLayerFiles({ ...base, animation: "death", helmet: gear("helmet", "Hunter Hood") });
  assert.equal(death.body, "hero-animations/ranger/unarmed-death.png");
  assert.equal(death.back, null);
  assert.equal(death.front, null);
  assert.equal(death.armor, "hero-layers/armor-ranger-warden-death.png");
  assert.equal(death.hood, "hero-layers/hood-ranger-hunter-death.png");
});
test("Ranger hair sheets are selected for every unarmed and bow animation", () => {
  for (const bow of [false, true]) {
    for (const animation of bow ? animations : ["idle", "walk", "hurt", "death"] as const) {
      assert.equal(
        getRangerLayerFiles({ animation, bow }).hair,
        `hero-layers/hair-ranger-${bow && animation !== "death" ? "bow-" : ""}${animation}.png`,
      );
    }
  }
});
test("Ranger uses hair when unhooded or while an equipped hood is still loading", () => {
  const hair = {} as HTMLImageElement;
  const unhooded = getRangerLayerFiles({ animation: "idle", bow: false });
  assert.deepEqual(
    resolveRangerHeadLayer(unhooded, "idle", (filename) => filename === unhooded.hair ? hair : null),
    { filename: unhooded.hair, image: hair },
  );
  const hooded = getRangerLayerFiles({
    animation: "walk", bow: true, helmet: gear("helmet", "Scout Hood"),
  });
  assert.deepEqual(
    resolveRangerHeadLayer(hooded, "walk", (filename) => filename === hooded.hair ? hair : null),
    { filename: hooded.hair, image: hair },
  );
});
test("idle uses all twelve frames in all directions at .15s and moving never selects running", () => {
  for (const direction of ["up", "down", "left", "right"] as const) {
    const input = { direction, weapon: gear("weapon", "Sunpiercer"), moving: false,
      walkedDistance: 0, animationTime: 1.51, hurtT: 0 };
    assert.equal(getRangerAnimationSelection(input).frame, 10);
    assert.equal(getRangerAnimationSelection(input).frameCount, 12);
    assert.equal(getRangerAnimationSelection({ ...input, moving: true }).animation, "walk");
    assert.equal(getRangerAnimationSelection({ ...input, weapon: null, cast: { animation: "pierce", elapsed: 0.5 } }).animation, "idle");
    for (const animation of ["pierce", "roll", "volley"] as const) {
      assert.equal(getRangerAnimationSelection({ ...input, cast: { animation, elapsed: 0.3 } }).animation, animation);
    }
  }
});
test("Ranger hoods drop in both areas, scale stats, retain class restrictions, and aren't granted to old saves", () => {
  for (const [tier, name] of PLAYER_CLASSES.ranger.gear.crypt.helmet.entries()) {
    const depth = [1, 3, 4, 4][tier];
    let calls = 0;
    const item = rollItem(depth, () => calls++ === 0 ? 0.5 : 0, "ranger", tier === 3 ? "rare" : "common");
    assert.equal(item.slot, "helmet");
    assert.equal(item.classId, "ranger");
    assert.ok(PLAYER_CLASSES.ranger.gear.crypt.helmet.includes(item.base!));
    assert.ok(item.def > 0 && item.hp > 0);
    assert.ok(getRangerHoodLook(gear("helmet", name)));
    assert.equal(item.base, name, "all four tiers can actually be generated");
    const hero = { gold: 0, bag: [item], equip: { weapon: null, armor: null, helmet: null } };
    assert.equal(applyDraggedItemDrop(hero, { from: "bag", item }, "helmet", 0, item.uid, 24).kind, "changed");
    assert.equal((hero.equip.helmet as typeof item | null)?.uid, item.uid);
    assert.equal(applyDraggedItemDrop(hero, { from: "helmet", item }, "bag", 0, item.uid, 24).kind, "changed");
    assert.equal(hero.equip.helmet, null);
    assert.equal(applyDraggedItemDrop(hero, { from: "bag", item }, "sell", 0, item.uid, 24).kind, "changed");
    assert.ok(hero.gold > 0);
    assert.equal(hero.bag.length, 0);
  }
  const old = getStartingGearForRun("ranger", { armor: null, helmet: null });
  assert.equal(old.helmet, null);
});
test("loaded Ranger rendering keeps all armor/hood combinations aligned in every direction/action", async () => {
  const previousImage = globalThis.Image;
  class FakeImage {
    naturalWidth = 0; naturalHeight = 0;
    onload: (() => void) | null = null; onerror: (() => void) | null = null;
    private url = "";
    set src(value: string) {
      this.url = value;
      try {
        [this.naturalWidth, this.naturalHeight] = dimensions(value.replace(/^\//, "").split("?")[0]);
        queueMicrotask(() => this.onload?.());
      } catch { queueMicrotask(() => this.onerror?.()); }
    }
    get src() { return this.url; }
  }
  globalThis.Image = FakeImage as unknown as typeof Image;
  try {
    const calls: unknown[][] = [];
    const ctx = { save() {}, restore() {}, translate() {}, scale() {}, fillRect() {},
      createRadialGradient() { return { addColorStop() {} }; },
      drawImage(...args: unknown[]) { calls.push(args); } } as unknown as CanvasRenderingContext2D;
    for (const armorName of ["Scout Leathers", "Boneweave Tunic", "Crypt Stalker Vest", "Gravewarden Leathers"]) {
      for (const hoodName of ["Scout Hood", "Hunter Hood", "Stalker Cowl", "Warden Hood"]) {
        const equip = { weapon: gear("weapon", "Nightstalker Bow"), armor: gear("armor", armorName), helmet: gear("helmet", hoodName) };
        await whenRangerLayersReady(equip);
        for (const direction of ["up", "down", "left", "right"] as const) for (const animation of animations) {
          calls.length = 0;
          drawRangerHeroLayers(ctx, { ...equip, classChosen: true, classId: "ranger",
            animation, direction, frame: RANGER_FRAMES[animation] - 1, feetX: 50, feetY: 80, height: 19.8 });
          const files = getRangerLayerFiles({ ...equip, bow: true, bowLook: "gold", animation });
          const drawn = calls.map((call) => (call[0] as FakeImage).src.replace(/^\//, ""));
          const head = files.hood && drawn.includes(files.hood) ? files.hood : files.hair;
          assert.deepEqual(
            drawn,
            [files.back, files.body, files.armor, head, files.front].filter(Boolean),
          );
          for (const call of calls) assert.deepEqual(call.slice(1), calls[0].slice(1), "same cell and draw rectangle");
        }
      }
    }
    for (const weapon of [null, gear("weapon", "Worn Shortbow")]) {
      const unequipped = { weapon, armor: null, helmet: null };
      await whenRangerLayersReady(unequipped);
      const drawAnimations = weapon ? animations : ["idle", "walk", "hurt", "death"] as const;
      for (const animation of drawAnimations) {
        for (const direction of ["down", "left", "right", "up"] as const) {
          calls.length = 0;
          assert.equal(drawRangerHeroLayers(ctx, {
            ...unequipped, classChosen: true, classId: "ranger", animation,
            direction, frame: 0, feetX: 50, feetY: 80, height: 19.8,
          }), true);
          const files = getRangerLayerFiles({
            animation, bow: Boolean(weapon), bowLook: "wood",
          });
          assert.deepEqual(
            calls.map((call) => (call[0] as FakeImage).src.replace(/^\//, "")),
            [files.back, files.body, files.armor, files.hair, files.front].filter(Boolean),
            `unhooded Ranger head remains present for ${animation} facing ${direction}`,
          );
        }
      }
    }
  } finally { globalThis.Image = previousImage; }
});
test("Ranger loader rejects invalid cell grids and retries failed network loads", async () => {
  const images: any[] = []; const retries: Array<() => void> = [];
  const loader = createRangerSpriteLoader(() => {
    const image = { naturalWidth: 0, naturalHeight: 0, src: "", onload: null, onerror: null };
    images.push(image); return image as unknown as HTMLImageElement;
  }, "/", (callback) => retries.push(callback));
  const spec = { filename: "hero-layers/hood-ranger-scout-idle.png", width: 1248, height: 400 };
  const pending = loader.whenReady(spec);
  images[0].onerror(); retries.shift()!();
  assert.match(images[1].src, /rangerRetry=1/);
  images[1].naturalWidth = 1248; images[1].naturalHeight = 400; images[1].onload();
  assert.equal(await pending, images[1]);
  assert.equal(loader.get(spec), images[1]);
  const invalid = loader.whenReady({ ...spec, filename: "bad.png" });
  images[2].naturalWidth = 416; images[2].naturalHeight = 400; images[2].onload();
  assert.equal(await invalid, null);
});
