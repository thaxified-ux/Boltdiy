import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  drawItemSheetArt,
  drawPickupArt,
  getArmorItemIconSheet,
  getItemArtCell,
  getItemArtRevision,
  getPickupArtCell,
  hasItemSheetArt,
  ITEM_ART_CATALOG,
  whenItemArtReady,
} from "./itemArt";
import { PLAYER_CLASSES, PLAYER_CLASS_IDS, type ClassGearSlot } from "./playerClasses";
import {
  CLASS_BOOT_CATALOG,
  CLASS_GLOVE_CATALOG,
  CLASS_ACCESSORY_CATALOG,
  createConsumableItem,
  createWarriorStartingKit,
  createArcanistStartingKit,
  createRangerStartingKit,
  getStartingGearForRun,
} from "./inventory/itemGeneration";

test("all 108 catalog bases select their class, region, slot and tier cells", () => {
  let count = 0;
  for (const classId of PLAYER_CLASS_IDS) {
    for (const area of ["crypt", "wilds"] as const) {
      for (const [row, slot] of (["weapon", "armor", "helmet"] as ClassGearSlot[]).entries()) {
        ITEM_ART_CATALOG[classId][area][slot].forEach((base, column) => {
          const armorIcon = slot === "armor"
            ? getArmorItemIconSheet({ classId, slot, base, name: base })
            : null;
          const expected = armorIcon
            ? { sheet: armorIcon, row: 0, column: 0 }
            : { sheet: `${classId}-${area}`, row, column };
          assert.deepEqual(
            getItemArtCell({ classId, slot, base, name: `Ancient ${base}` }),
            expected,
          );
          assert.deepEqual(
            getItemArtCell({ classId, slot, name: `Vampiric ${base}` }),
            expected,
            "older items without base still resolve their art from their name",
          );
          count += 1;
        });
      }
    }
  }
  assert.equal(count, 108);
});

test("shared base names and starter gear use their matching armor and catalog art", () => {
  for (const base of ["Cloth Hood", "Chain Coif"]) {
    assert.equal(
      getItemArtCell({ classId: "warrior", slot: "helmet", base, name: base })?.sheet,
      "warrior-crypt",
      `${base} reuses the existing helmet icon art`,
    );
  }
  for (const classId of ["warrior", "ranger"] as const) {
    assert.equal(getItemArtCell({
      classId, slot: "armor", base: "Ranger Coat", name: "Ranger Coat",
    })?.sheet, "icon-armor-leather-vest");
  }
  for (const classId of PLAYER_CLASS_IDS) {
    const starting = getStartingGearForRun(classId, null);
    if (classId === "warrior") {
      assert.deepEqual(starting, { armor: null, helmet: null });
      assert.deepEqual(
        createWarriorStartingKit().map((item) => ({
          base: item.base,
          art: getItemArtCell(item)?.sheet,
        })),
        [
          { base: "Iron Sword", art: "iron-sword" },
          { base: "Cloth", art: "icon-armor-cloth" },
        ],
      );
      continue;
    }
    if (classId === "ranger") {
      assert.deepEqual(starting, { armor: null, helmet: null });
      assert.deepEqual(
        createRangerStartingKit().map((item) => ({
          base: item.base,
          art: getItemArtCell(item)?.sheet,
        })),
        [
          { base: "Worn Shortbow", art: "ranger-crypt" },
          { base: "Scout Leathers", art: "icon-armor-leather-vest" },
          { base: "Scout Hood", art: "ranger-crypt" },
        ],
      );
      continue;
    }
    assert.deepEqual(starting, { armor: null, helmet: null });
    const kit = createArcanistStartingKit();
    assert.ok(getItemArtCell(kit[0]!), "the Ash Wand uses existing Arcanist item art");
    assert.ok(getItemArtCell(kit[1]!), "the Apprentice Robe uses existing Arcanist item art");
    assert.equal(getItemArtCell(kit[2]!), null, "the Apprentice Hat may use the simple fallback icon");
  }
  assert.equal(getItemArtCell({ name: "Unknown Blade", slot: "weapon" }), null);
  assert.deepEqual(getItemArtCell({ name: "Rusty Dagger", slot: "weapon" }), {
    sheet: "warrior-crypt", row: 0, column: 0,
  });
  assert.deepEqual(getItemArtCell({
    classId: "warrior",
    slot: "weapon",
    base: "Short Sword",
    name: "Short Sword",
  }), { sheet: "warrior-recruit", row: 1, column: 2 });
  assert.deepEqual(getItemArtCell({
    classId: "warrior",
    slot: "weapon",
    base: "Iron Sword",
    name: "Iron Sword",
  }), { sheet: "iron-sword", row: 0, column: 0 });
});

test("class boots use the correct row and area columns in class-boots.png", () => {
  const classRows = { warrior: 0, ranger: 1, arcanist: 2 } as const;
  for (const boot of CLASS_BOOT_CATALOG) {
    const areaBoots = PLAYER_CLASSES[boot.classId].gear[boot.area].boots;
    const areaIndex = areaBoots.indexOf(boot.name);
    assert.notEqual(areaIndex, -1, `${boot.name} is in its class and region loot table`);
    const column = boot.area === "crypt" ? areaIndex : areaIndex + 2;
    const expected = {
      sheet: "class-boots",
      row: classRows[boot.classId],
      column,
    };
    assert.deepEqual(
      getItemArtCell({
        classId: boot.classId,
        slot: "boots",
        base: boot.name,
        name: `Ancient ${boot.name}`,
      }),
      expected,
      boot.name,
    );
    assert.deepEqual(
      getItemArtCell({
        classId: boot.classId,
        slot: "boots",
        name: `Vampiric ${boot.name}`,
      }),
      expected,
      `legacy name-only record resolves ${boot.name}`,
    );
  }
});

test("class gloves and class-only accessories use their assigned uploaded icon cells", () => {
  const classRows = { warrior: 0, ranger: 1, arcanist: 2 } as const;
  for (const glove of CLASS_GLOVE_CATALOG) {
    const expected = {
      sheet: "class-gloves",
      row: classRows[glove.classId],
      column: glove.area === "crypt" ? 0 : 1,
    };
    assert.deepEqual(
      getItemArtCell({
        classId: glove.classId,
        slot: "gloves",
        base: glove.name,
        name: `Ancient ${glove.name}`,
      }),
      expected,
      glove.name,
    );
  }
  for (const [index, accessory] of CLASS_ACCESSORY_CATALOG.entries()) {
    assert.deepEqual(
      getItemArtCell({
        classId: accessory.classId,
        slot: accessory.slot,
        base: accessory.name,
        name: `Ancient ${accessory.name}`,
      }),
      { sheet: "class-extras", row: 0, column: index },
      accessory.name,
    );
  }
  for (const [column, name] of [
    [0, "Ironskin Tonic"],
    [1, "Fury Brew"],
    [2, "Swiftstep Elixir"],
  ] as const) {
    assert.deepEqual(
      getItemArtCell(createConsumableItem(name)),
      { sheet: "class-extras", row: 1, column },
      name,
    );
  }
});

test("uploaded cloth, leather, and mail icons resolve from armor base names", () => {
  for (const base of [
    "Cloth", "Rags", "Apprentice Robe", "Ashen Wraps", "Mossweave Robe",
    "Wildwood Wraps", "Hide Wrap",
  ]) {
    assert.equal(
      getArmorItemIconSheet({ slot: "armor", base, name: `Ancient ${base}` }),
      "icon-armor-cloth",
    );
  }
  for (const base of [
    "Leather Vest", "Scout Leathers", "Worn Hide", "Trail Leathers",
    "Moss Hide", "Bark Vest", "Ranger Coat", "Crypt Stalker Vest",
    "Boneweave Tunic", "Thornstalker Vest", "Night Hunter Coat", "Stormcloak",
    "Gravewarden Leathers", "Worldroot Leathers", "Cryptweave Robe",
    "Stormcaller Robe", "Soulbound Vestment", "Sunfire Vestment",
  ]) {
    assert.equal(
      getArmorItemIconSheet({ slot: "armor", base, name: `Rare ${base}` }),
      "icon-armor-leather-vest",
    );
  }
  for (const base of ["Chain Mail", "Scale Armor", "Druid Mail"]) {
    assert.equal(
      getArmorItemIconSheet({ slot: "armor", base, name: base }),
      "icon-armor-chain-mail",
    );
  }
  assert.equal(
    getArmorItemIconSheet({ slot: "armor", base: "Plate Mail", name: "Plate Mail" }),
    null,
    "plate keeps its existing class-specific icon",
  );
  assert.equal(
    getArmorItemIconSheet({ slot: "armor", base: "Iron Plate", name: "Iron Plate" }),
    "icon-armor-iron-plate",
  );
});

test("pickup cells match health, mana, relic and gold upload order", () => {
  for (const [column, kind] of (["hp", "mp", "relic", "gold"] as const).entries()) {
    assert.deepEqual(getPickupArtCell(kind), { sheet: "pickups", row: 0, column });
  }
});

test("new Ranger hoods reuse the closest existing inventory icon art", () => {
  for (const [base, expected] of [
    ["Hunter Hood", "ranger-wilds"],
    ["Stalker Cowl", "ranger-crypt"],
    ["Warden Hood", "ranger-wilds"],
  ] as const) {
    assert.equal(
      getItemArtCell({ classId: "ranger", slot: "helmet", base, name: base })?.sheet,
      expected,
    );
  }
});

test("processed PNG sheets have the expected cell dimensions", () => {
  for (const sheet of [
    "warrior-crypt", "warrior-wilds", "ranger-crypt", "ranger-wilds",
    "arcanist-crypt", "arcanist-wilds", "pickups", "warrior-recruit", "class-boots",
    "class-gloves", "class-extras",
  ]) {
    const png = readFileSync(new URL(`../../public/items/${sheet}.png`, import.meta.url));
    const dimensions = sheet === "pickups"
      ? [128, 32]
      : sheet === "class-gloves"
        ? [64, 96]
        : sheet === "class-extras"
          ? [128, 64]
      : sheet === "warrior-recruit"
        ? [96, 64]
        : sheet === "class-boots"
          ? [128, 96]
        : [192, 96];
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(png.readUInt32BE(16), dimensions[0]);
    assert.equal(png.readUInt32BE(20), dimensions[1]);
    if (sheet === "warrior-recruit") {
      assert.equal(png[25], 6, "recruit icon cells need transparent backgrounds");
    }
    assert.ok(png.length < 40_000, "keep each runtime sheet small for phones");
  }
});

test("the guaranteed Iron Sword icon is a transparent 32px crop of its held sprite art", () => {
  const png = readFileSync(
    new URL("../../public/items/iron-sword.png", import.meta.url),
  );
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 32);
  assert.equal(png.readUInt32BE(20), 32);
  assert.equal(png[25], 6, "the sword icon keeps transparent padding");
});

test("uploaded armor icons are transparent 32px PNGs", () => {
  for (const sheet of [
    "icon-armor-cloth",
    "icon-armor-leather-vest",
    "icon-armor-chain-mail",
    "icon-armor-iron-plate",
  ]) {
    const png = readFileSync(
      new URL(`../../public/items/${sheet}.png`, import.meta.url),
    );
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(png.readUInt32BE(16), 32);
    assert.equal(png.readUInt32BE(20), 32);
    assert.equal(png[25], 6, "armor icon should preserve its alpha channel");
  }
});

test("loading falls back safely, invalidates cached art on success, and survives failure", async () => {
  const originalImage = globalThis.Image;
  class TestImage {
    static instances: TestImage[] = [];
    naturalWidth = 192;
    naturalHeight = 96;
    src = "";
    onload?: () => void;
    onerror?: () => void;
    constructor() { TestImage.instances.push(this); }
  }
  globalThis.Image = TestImage as unknown as typeof Image;
  try {
    const item = { name: "Iron Helm", slot: "helmet" as const, classId: "warrior" as const };
    const calls: unknown[][] = [];
    const ctx = {
      save() {}, restore() {}, imageSmoothingEnabled: true,
      drawImage(...args: unknown[]) { calls.push(args); },
    } as unknown as CanvasRenderingContext2D;
    const before = getItemArtRevision();
    assert.equal(drawItemSheetArt(ctx, item, 2, 3, 16), false);
    assert.equal(hasItemSheetArt(item), false);
    const image = TestImage.instances[0];
    assert.equal(image.src, "/items/warrior-crypt.png");
    const ready = whenItemArtReady(item);
    image.onload!();
    assert.equal(await ready, true);
    assert.equal(hasItemSheetArt(item), true);
    assert.equal(getItemArtRevision(), before + 1);
    assert.equal(drawItemSheetArt(ctx, item, 2, 3, 16), true);
    assert.deepEqual(calls[0].slice(1), [64, 64, 32, 32, 2, 3, 16, 16]);
    assert.equal(TestImage.instances.length, 1, "reuse the loaded image");
    assert.equal(ctx.imageSmoothingEnabled, false);

    assert.equal(drawPickupArt(ctx, "gold", 4, 5), false);
    TestImage.instances[1].onload!();
    assert.equal(drawPickupArt(ctx, "gold", 4, 5), true);
    assert.deepEqual(calls[1].slice(1), [96, 0, 32, 32, 4, 5, 16, 16]);

    const failed = whenItemArtReady({
      classId: "ranger", slot: "weapon", name: "Willow Bow",
    });
    TestImage.instances[2].onerror!();
    assert.equal(await failed, false);
    assert.equal(hasItemSheetArt({
      classId: "ranger", slot: "weapon", name: "Willow Bow",
    }), false);
  } finally {
    globalThis.Image = originalImage;
  }
});
