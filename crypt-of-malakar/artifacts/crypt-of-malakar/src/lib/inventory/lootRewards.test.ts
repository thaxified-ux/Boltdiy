import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createEnemyKillRewards,
  createFirstKillIronSwordDrop,
  shouldDropFirstKillIronSword,
} from "./lootRewards";
import type { InventoryItem } from "./types";

const createItem = (
  depth: number,
  _random: () => number,
  _classId: "warrior" | "ranger" | "arcanist",
  rarity: InventoryItem["rarity"],
): InventoryItem => ({
  uid: depth * 100,
  slot: "weapon",
  name: `${rarity} weapon`,
  rarity,
  atk: 1,
  def: 0,
  hp: 0,
});

test("the first-kill reward is a guaranteed common Iron Sword item drop", () => {
  const drop = createFirstKillIronSwordDrop(41, 12, 18, () => 0.5);
  assert.equal(drop.id, 41);
  assert.equal(drop.kind, "item");
  assert.equal(drop.x, 12);
  assert.equal(drop.y, 18);
  assert.equal(drop.bob, 3);
  assert.deepEqual(
    {
      slot: drop.item?.slot,
      name: drop.item?.name,
      base: drop.item?.base,
      rarity: drop.item?.rarity,
      atk: drop.item?.atk,
    },
    {
      slot: "weapon",
      name: "Iron Sword",
      base: "Iron Sword",
      rarity: "common",
      atk: 2,
    },
  );
});

test("the Warrior's blacksmith sword prevents a duplicate first-kill sword", () => {
  const starterSword: InventoryItem = {
    uid: 2,
    slot: "weapon",
    name: "Iron Sword",
    base: "Iron Sword",
    rarity: "common",
    atk: 2,
    def: 0,
    hp: 0,
  };
  assert.equal(shouldDropFirstKillIronSword({
    alreadyClaimed: false,
    classId: "warrior",
    weapon: null,
    bag: [starterSword],
  }), false);
  assert.equal(shouldDropFirstKillIronSword({
    alreadyClaimed: false,
    classId: "warrior",
    weapon: starterSword,
    bag: [],
  }), false);
  assert.equal(shouldDropFirstKillIronSword({
    alreadyClaimed: false,
    classId: "warrior",
    weapon: null,
    bag: [],
  }), true);
  assert.equal(shouldDropFirstKillIronSword({
    alreadyClaimed: false,
    classId: "ranger",
    weapon: starterSword,
    bag: [],
  }), true);
  assert.equal(shouldDropFirstKillIronSword({
    alreadyClaimed: true,
    classId: "warrior",
    weapon: null,
    bag: [],
  }), false);
});

test("kill reward pipeline creates guaranteed rare champion gear and resets pity", () => {
  const order: string[] = [];
  const result = createEnemyKillRewards({
    nextId: 10,
    x: 40,
    y: 50,
    gold: 12,
    goldBonus: 0,
    depth: 5,
    guaranteedGearDepth: 6,
    classId: "ranger",
    gearPity: 18,
    champion: true,
    random: () => 0.99,
    onChampion: () => order.push("champion-effects"),
    createItem: (depth, random, classId, rarity) => {
      order.push(`item-${rarity}`);
      return createItem(depth, random, classId, rarity);
    },
  });
  assert.deepEqual(order, ["champion-effects", "item-rare"]);
  assert.equal(result.gearPity, 0);
  assert.equal(result.loot[0].kind, "gold");
  assert.equal(result.loot[0].amount, 12);
  assert.equal(result.loot[1].kind, "item");
  assert.equal(result.loot[1].item?.rarity, "rare");
  assert.equal(result.loot[1].item?.uid, 600);
  assert.equal(result.nextId, 12);
});

test("ordinary kill misses advance pity; a boss kill resets pity without an extra gear roll", () => {
  const normal = createEnemyKillRewards({
    nextId: 1,
    x: 0,
    y: 0,
    gold: 8,
    goldBonus: 0,
    depth: 1,
    classId: "warrior",
    gearPity: 3,
    random: () => 0.99,
  });
  assert.equal(normal.gearPity, 4);
  assert.deepEqual(normal.loot.map(({ kind }) => kind), ["gold"]);

  let itemRolls = 0;
  const boss = createEnemyKillRewards({
    nextId: 4,
    x: 0,
    y: 0,
    gold: 500,
    goldBonus: 0,
    depth: 4,
    classId: "warrior",
    gearPity: 12,
    boss: true,
    random: () => 0.99,
    createItem: () => {
      itemRolls += 1;
      throw new Error("boss gear is delivered through its guaranteed chest");
    },
  });
  assert.equal(boss.gearPity, 0);
  assert.deepEqual(boss.loot.map(({ kind }) => kind), ["gold"]);
  assert.equal(itemRolls, 0);
});

test("the Reaper drops an eligible class legendary without changing other boss odds", () => {
  const result = createEnemyKillRewards({
    nextId: 1,
    x: 8,
    y: 9,
    gold: 200,
    goldBonus: 0,
    depth: 12,
    classId: "arcanist",
    gearPity: 0,
    boss: true,
    enemyKind: "reaper",
    random: () => 0.99,
  });
  assert.ok(result.loot.some((drop) =>
    drop.kind === "item" && drop.item?.rarity === "legendary" &&
    drop.item.classId === "arcanist",
  ));
});
