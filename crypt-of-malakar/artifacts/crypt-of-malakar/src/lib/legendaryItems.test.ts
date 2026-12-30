import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { getItemArtCell } from "./itemArt";
import { applyDraggedItemDrop } from "./inventory/bagActions";
import { createLegendaryItem } from "./inventory/itemGeneration";
import { createEnemyKillRewards } from "./inventory/lootRewards";
import { LEGENDARY_ITEMS, getLegendaryDefinition, legendaryOwned } from "./legendaryItems";
import type { InventoryHero } from "./inventory/types";

const makeRewards = (
  overrides: Partial<Parameters<typeof createEnemyKillRewards>[0]> = {},
) => createEnemyKillRewards({
  id: 1,
  x: 28,
  y: 44,
  gold: 0,
  goldBonus: 0,
  depth: 8,
  guaranteedGearDepth: 5,
  classId: "warrior",
  mapCatalogVersion: 8,
  gearPity: 0,
  boss: true,
  champion: false,
  smallSlime: false,
  enemyKind: "malakar",
  random: () => 0,
  ...overrides,
});

test("the six unique items have fixed class-locked stats and dedicated 64x96 icon art", () => {
  assert.equal(LEGENDARY_ITEMS.length, 6);
  const png = readFileSync(resolve("public/items/legendaries.png"));
  assert.equal(png.readUInt32BE(16), 64);
  assert.equal(png.readUInt32BE(20), 96);
  const expectedStats = {
    "Malakar's Edge": { atk: 14, def: 0, hp: 0, mp: 0, critChance: 0 },
    "Bulwark of the Fallen": { atk: 0, def: 10, hp: 30, mp: 0, critChance: 0 },
    Windpiercer: { atk: 11, def: 0, hp: 0, mp: 0, critChance: 0.08 },
    "Duskwatcher Cloak": { atk: 0, def: 7, hp: 20, mp: 0, critChance: 0 },
    "Staff of Hollow Star": { atk: 13, def: 0, hp: 0, mp: 20, critChance: 0 },
    "Robes of Eventide": { atk: 0, def: 6, hp: 40, mp: 0, critChance: 0 },
  };
  const expectedClasses = {
    "Malakar's Edge": "warrior",
    "Bulwark of the Fallen": "warrior",
    Windpiercer: "ranger",
    "Duskwatcher Cloak": "ranger",
    "Staff of Hollow Star": "arcanist",
    "Robes of Eventide": "arcanist",
  } as const;
  for (const definition of LEGENDARY_ITEMS) {
    const item = createLegendaryItem(definition.name);
    assert.equal(item.rarity, "legendary");
    assert.equal(item.classId, definition.classId);
    assert.equal(item.classId, expectedClasses[definition.name as keyof typeof expectedClasses]);
    assert.equal(getLegendaryDefinition(item)?.name, definition.name);
    assert.equal(item.atk, definition.atk);
    assert.equal(item.def, definition.def);
    assert.equal(item.hp, definition.hp);
    assert.equal(item.mp ?? 0, definition.mp ?? 0);
    assert.equal(item.critChance ?? 0, definition.critChance ?? 0);
    assert.deepEqual(expectedStats[definition.name as keyof typeof expectedStats], {
      atk: definition.atk,
      def: definition.def,
      hp: definition.hp,
      mp: definition.mp ?? 0,
      critChance: definition.critChance ?? 0,
    });
    assert.ok(definition.effect.length > 0);
    const iconCell = getItemArtCell(item);
    assert.equal(iconCell?.sheet, "legendaries");
    assert.equal(
      iconCell?.row,
      definition.classId === "warrior" ? 0 : definition.classId === "ranger" ? 1 : 2,
    );
    assert.equal(iconCell?.column, definition.slot === "weapon" ? 0 : 1);
  }
});

test("bosses drop one of the killer class's unowned legendaries, never for ordinary kills", () => {
  const thornlord = makeRewards({ classId: "ranger", enemyKind: "thornlord" });
  const drop = thornlord.loot.find(
    (entry) => entry.item?.rarity === "legendary",
  )?.item;
  assert.ok(drop);
  assert.equal(drop?.classId, "ranger");

  const ordinary = makeRewards({
    boss: false,
    champion: false,
    enemyKind: "goblin",
  });
  const ordinaryLegendary = ordinary.loot.find(
    (entry) => entry.item?.rarity === "legendary" &&
      LEGENDARY_ITEMS.some((item) => item.name === entry.item?.name),
  );
  assert.equal(ordinaryLegendary, undefined);
});

test("boss legendary drops are eight percent and do not repeat an item already owned", () => {
  const atThreshold = makeRewards({ random: () => 0.08 });
  assert.equal(
    atThreshold.loot.some((entry) =>
      entry.item && LEGENDARY_ITEMS.some((item) => item.name === entry.item.name),
    ),
    false,
  );

  const ownedNames = LEGENDARY_ITEMS
    .filter((item) => item.classId === "warrior")
    .map((item) => item.name);
  const allOwned = makeRewards({
    ownedLegendaryNames: ownedNames,
  });
  assert.equal(
    allOwned.loot.some((entry) =>
      entry.item && LEGENDARY_ITEMS.some((item) => item.name === entry.item.name),
    ),
    false,
  );
});

test("a legendary cannot be equipped by a different class, and ownership checks are class-specific", () => {
  const item = createLegendaryItem("Windpiercer");
  const hero = {
    gold: 0,
    bag: [item],
    equip: {
      weapon: null,
      armor: null,
      helmet: null,
      amulet: null,
      ring: null,
      boots: null,
      gloves: null,
    },
  } as unknown as InventoryHero;
  const result = applyDraggedItemDrop(
    hero,
    { item, from: "bag" },
    "weapon",
    0,
    item.uid,
    24,
    "warrior",
  );
  assert.equal(result.kind, "class-locked");
  assert.equal(hero.bag[0]?.uid, item.uid);
  assert.equal(legendaryOwned([item], "ranger", "Windpiercer"), true);
  assert.equal(legendaryOwned([item], "warrior", "Windpiercer"), false);
});
