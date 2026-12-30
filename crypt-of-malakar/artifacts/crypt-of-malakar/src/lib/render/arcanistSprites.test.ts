import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  ARCANIST_ANIMATIONS,
  ARCANIST_LOOK_BY_RARITY,
  getArcanistEquipmentLook,
  getArcanistHeadLayerFilename,
  getArcanistLayerAssetFilename,
  getArcanistLayerFiles,
  getArcanistFrames,
  resolveArcanistHeadLayer,
} from "./arcanistSprites";

const publicRoot = resolve(process.cwd(), "public");
const gear = (slot: "weapon" | "armor" | "helmet", rarity: string, name = "Unfamiliar item") =>
  ({ slot, rarity, name, base: name }) as any;

function assertPngSize(path: string, width: number, height: number) {
  const png = readFileSync(resolve(publicRoot, path));
  assert.equal(png.subarray(1, 4).toString(), "PNG", path);
  assert.equal(png.readUInt32BE(16), width, path);
  assert.equal(png.readUInt32BE(20), height, path);
  assert.equal(png[25], 6, `${path} keeps RGBA transparency`);
}

test("Arcanist independently selects staff, robe, headwear, and hair looks", () => {
  assert.deepEqual(ARCANIST_LOOK_BY_RARITY, {
    common: "apprentice",
    magic: "adept",
    rare: "occultist",
    epic: "malakar",
    legendary: "malakar",
  });
  assert.equal(getArcanistEquipmentLook(gear("weapon", "rare")), "occultist");
  assert.equal(getArcanistEquipmentLook(gear("armor", "epic")), "malakar");
  assert.equal(getArcanistEquipmentLook(gear("helmet", "magic")), "adept");
  assert.equal(getArcanistEquipmentLook(gear("helmet", "unusual")), "apprentice");

  const files = getArcanistLayerFiles({
    animation: "walk-attack",
    weapon: gear("weapon", "rare"),
    armor: gear("armor", "magic"),
    helmet: gear("helmet", "epic"),
  });
  assert.deepEqual(files, {
    body: "hero-animations/arcanist-walk-attack.png",
    staffBack: "hero-layers/weapon-staff-occultist-back-walk-attack.png",
    robe: "hero-layers/armor-robe-adept-walk-attack.png",
    helmet: "hero-layers/helmet-arcanist-malakar-walk-attack.png",
    hair: "hero-layers/hair-walk-attack.png",
    staffFront: "hero-layers/weapon-staff-occultist-front-walk-attack.png",
  });
  assert.equal(
    getArcanistLayerAssetFilename(files.staffBack!),
    "weapon-staff-occultist-back-walk-attack.png",
  );
  assert.equal(
    getArcanistLayerAssetFilename(files.robe!),
    "armor-robe-adept-walk-attack.png",
  );
  assert.equal(
    getArcanistLayerAssetFilename(files.staffFront!),
    "weapon-staff-occultist-front-walk-attack.png",
  );
  assert.equal(getArcanistLayerAssetFilename("weapon-staff-apprentice-back-idle.png"), "weapon-staff-apprentice-back-idle.png");
  assert.equal(getArcanistHeadLayerFilename("fireball", null), "hair-fireball.png");
  assert.equal(
    getArcanistHeadLayerFilename("grave-wave", gear("helmet", "legendary", "Unknown Crown")),
    "helmet-arcanist-malakar-grave-wave.png",
  );
  assert.equal(
    getArcanistLayerFiles({ animation: "idle" }).hair,
    "hero-layers/hair-idle.png",
  );
});

test("an unavailable Arcanist helmet falls back to current hair, then idle hair", () => {
  const helmet = {} as HTMLImageElement;
  const currentHair = {} as HTMLImageElement;
  const idleHair = {} as HTMLImageElement;
  assert.deepEqual(
    resolveArcanistHeadLayer(null, currentHair, idleHair, 4),
    { image: currentHair, frame: 4, kind: "hair" },
  );
  assert.deepEqual(
    resolveArcanistHeadLayer(helmet, currentHair, idleHair, 4),
    { image: helmet, frame: 4, kind: "helmet" },
  );
  assert.deepEqual(
    resolveArcanistHeadLayer(null, null, idleHair, 4),
    { image: idleHair, frame: 0, kind: "hair" },
  );
});

test("all nine Arcanist bodies and gear sheets use the 104x100 four-row grid", () => {
  for (const animation of ARCANIST_ANIMATIONS) {
    const frames = getArcanistFrames(animation);
    assertPngSize(`hero-animations/arcanist-${animation}.png`, frames * 104, 400);
  }
  const layerFiles = readdirSync(resolve(publicRoot, "hero-layers")).filter((name) =>
    name.startsWith("weapon-staff-") ||
    name.startsWith("armor-robe-") ||
    name.startsWith("helmet-arcanist-") ||
    ["hair-fireball.png", "hair-blink.png", "hair-grave-wave.png"].includes(name),
  );
  assert.ok(layerFiles.length > 120, "staff, robe, and head layers cover each look and action");
  const animations = [...ARCANIST_ANIMATIONS].sort((a, b) => b.length - a.length);
  for (const filename of layerFiles) {
    const animation = animations.find((candidate) => filename.endsWith(`-${candidate}.png`));
    assert.ok(animation, `animation suffix is present on ${filename}`);
    assertPngSize(`hero-layers/${filename}`, getArcanistFrames(animation!) * 104, 400);
  }
});

test("Arcanist effects and projectile cells match their animation specifications", () => {
  const effects: Array<[string, number, number]> = [
    ["arcane-orb-impact.png", 64 * 6, 64],
    ["fireball-impact.png", 96 * 8, 96],
    ["fireball-burn.png", 48 * 6, 64],
    ["blink-vanish.png", 96 * 6, 96],
    ["blink-appear.png", 96 * 6, 96],
    ["grave-spike.png", 48 * 8, 72],
  ];
  for (const [filename, width, height] of effects) {
    assertPngSize(`effects/${filename}`, width, height);
  }
  assertPngSize("projectiles/arcane-orb.png", 64 * 3, 28);
  assertPngSize("projectiles/fireball.png", 64 * 4, 32);
});
