import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeAshfenQuestProgress } from "./ashfenVillage";
import {
  acceptSmithMaterialCommission,
  getSmithMaterialCommissionQuestEntries,
  getSmithMaterialCommissionStatuses,
  turnInSmithMaterialCommission,
} from "./materialCommissions";
import { getNextOfferedQuestId } from "./village/questPresentation";
import type { InventoryHero, InventoryItem } from "./inventory/types";

function makeHero(): InventoryHero {
  return {
    gold: 500,
    bag: [],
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
}

function material(uid: number, name: string, count: number): InventoryItem {
  return {
    uid,
    slot: "material",
    kind: "material",
    name,
    base: name,
    count,
    rarity: "common",
    atk: 0,
    def: 0,
    hp: 0,
  };
}

test("Crypt commission accepts collected materials and grants rare class gear on turn-in", () => {
  const hero = makeHero();
  hero.bag.push(material(1, "Bone Dust", 4), material(2, "Slime Gel", 3));
  const progress = acceptSmithMaterialCommission(
    normalizeAshfenQuestProgress(null),
    "smith-grave-salvage",
  );
  assert.ok(progress);
  assert.equal(
    getSmithMaterialCommissionStatuses(progress, { "Bone Dust": 4, "Slime Gel": 3 })[0]?.canTurnIn,
    true,
  );
  assert.equal(
    getSmithMaterialCommissionQuestEntries(progress, { "Bone Dust": 4, "Slime Gel": 3 })[0]?.complete,
    true,
  );

  const result = turnInSmithMaterialCommission({
    id: "smith-grave-salvage",
    progress,
    hero,
    depth: 2,
    classId: "ranger",
    random: () => 0.5,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.reward, "gear");
  assert.equal(result.item.rarity, "rare");
  assert.equal(result.item.classId, "ranger");
  assert.deepEqual(hero.bag, [result.item]);
  assert.deepEqual(result.progress.claimedMaterialCommissionIds, ["smith-grave-salvage"]);
});

test("commission turn-in leaves materials untouched when the rare reward cannot fit", () => {
  const hero = makeHero();
  hero.bag.push(material(1, "Bone Dust", 5), material(2, "Slime Gel", 4));
  while (hero.bag.length < 24) {
    hero.bag.push(material(100 + hero.bag.length, "Unused Part", 1));
  }
  const before = structuredClone(hero.bag);
  const progress = acceptSmithMaterialCommission(
    normalizeAshfenQuestProgress(null),
    "smith-grave-salvage",
  )!;
  const result = turnInSmithMaterialCommission({
    id: "smith-grave-salvage",
    progress,
    hero,
    depth: 2,
    classId: "warrior",
    random: () => 0.5,
  });
  assert.deepEqual(result, { ok: false, reason: "bag" });
  assert.deepEqual(hero.bag, before);
});

test("Wilds commission is staged, consumes its trophies, and unlocks the Warden's Charm recipe", () => {
  const progress = normalizeAshfenQuestProgress({
    wildsReached: true,
    claimedMaterialCommissionIds: ["smith-grave-salvage"],
  });
  const available = getSmithMaterialCommissionStatuses(progress, {})[1];
  assert.equal(available?.available, true);
  const accepted = acceptSmithMaterialCommission(progress, "smith-wilds-hunt");
  assert.ok(accepted);
  const hero = makeHero();
  hero.bag.push(
    material(1, "Goblin Tooth", 4),
    material(2, "Wolf Fang", 3),
    material(3, "Boar Tusk", 2),
    material(4, "Wisp Essence", 1),
  );
  const result = turnInSmithMaterialCommission({
    id: "smith-wilds-hunt",
    progress: accepted,
    hero,
    depth: 8,
    classId: "arcanist",
    random: () => 0.5,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.reward, "recipe");
  assert.deepEqual(result.progress.unlockedCraftingRecipeIds, ["warden-charm"]);
  assert.equal(hero.bag.length, 0);
});

test("Smith commissions appear in the ledger without being offered by Elder Maren", () => {
  const progress = acceptSmithMaterialCommission(
    normalizeAshfenQuestProgress(null),
    "smith-grave-salvage",
  )!;
  const entries = getSmithMaterialCommissionQuestEntries(progress, {});
  assert.equal(entries[0]?.offerNpc, "smith");
  assert.equal(
    getNextOfferedQuestId([
      { id: "smith-grave-salvage", complete: false, offerNpc: "smith" },
      { id: "tomas", complete: false },
    ]),
    "tomas",
  );
});
