import assert from "node:assert/strict";
import { test } from "node:test";
import { BAG_CAPACITY } from "../gearComparison";
import {
  canReceiveVillageQuestReward,
  grantVillageQuestInventoryReward,
} from "./questRewards";
import type { InventoryHero } from "./types";

const hero = (): InventoryHero => ({
  gold: 0,
  bag: [],
  equip: { weapon: null, armor: null, helmet: null },
});

test("village quest gold and rare gear rewards are granted to inventory without auto-equipping", () => {
  const player = hero();
  const gold = grantVillageQuestInventoryReward({
    hero: player,
    questId: "tomas",
    depth: 1,
    classId: "warrior",
    random: () => 0,
  });
  assert.deepEqual(gold, { kind: "gold", amount: 150 });
  assert.equal(player.gold, 150);

  const gear = grantVillageQuestInventoryReward({
    hero: player,
    questId: "archers",
    depth: 1,
    classId: "warrior",
    random: () => 0,
  });
  assert.equal(gear?.kind, "gear");
  if (gear?.kind !== "gear") return;
  assert.equal(gear.item.rarity, "rare");
  assert.deepEqual(player.equip, { weapon: null, armor: null, helmet: null });
  assert.deepEqual(player.bag, [gear.item]);
});

test("the mixed Wilds hunt grants its 200 gold reward", () => {
  const player = hero();
  const reward = grantVillageQuestInventoryReward({
    hero: player,
    questId: "wilds-hunt",
    depth: 5,
    classId: "warrior",
  });
  assert.deepEqual(reward, { kind: "gold", amount: 200 });
  assert.equal(player.gold, 200);
});

test("rare quest gear requires bag space before the quest is claimed", () => {
  const player = hero();
  player.bag = Array.from({ length: BAG_CAPACITY }, (_, uid) => ({
    uid,
    slot: "weapon" as const,
    name: `Gear ${uid}`,
    rarity: "common" as const,
    atk: 0,
    def: 0,
    hp: 0,
  }));
  assert.equal(canReceiveVillageQuestReward(player, "archers"), false);
  assert.deepEqual(grantVillageQuestInventoryReward({
    hero: player,
    questId: "archers",
    depth: 1,
    classId: "warrior",
  }), { kind: "bag-full" });
  assert.equal(player.bag.length, BAG_CAPACITY);
});
