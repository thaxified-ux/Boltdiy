import assert from "node:assert/strict";
import { test } from "node:test";
import { restoreRelicProgress, spendRelicAtMalakarGate } from "./ancientRelics";

test("new games have no relics and a sealed Malakar encounter", () => {
  assert.deepEqual(restoreRelicProgress(null), {
    ancientRelics: 0, malakarGateOpen: false,
  });
});

test("legacy chamber claims become keys once, without counting unrelated or duplicate depths", () => {
  assert.deepEqual(restoreRelicProgress({
    depth: 4, claimedPuzzleRewards: [2, 2, 4, 9],
  }), { ancientRelics: 2, malakarGateOpen: false });
  assert.equal(
    restoreRelicProgress({ depth: 5, claimedPuzzleRewards: [5] }).ancientRelics,
    1,
    "the current D5 puzzle reward remains a key on old-format saves",
  );
  assert.equal(restoreRelicProgress({ depth: 3 }).ancientRelics, 0);
});

test("the new catalog counts its D2/D4 puzzle rewards and preserves the D4 seal route", () => {
  assert.deepEqual(
    restoreRelicProgress({
      depth: 3,
      mapCatalogVersion: 5,
      claimedPuzzleRewards: [2, 2, 4, 5],
    }, 5),
    { ancientRelics: 2, malakarGateOpen: false },
  );
  assert.equal(
    restoreRelicProgress({ depth: 5, mapCatalogVersion: 5 }, 5).malakarGateOpen,
    true,
  );
  assert.equal(
    restoreRelicProgress({ depth: 4, mapCatalogVersion: 5 }, 5).malakarGateOpen,
    false,
  );
});

test("v8 Wilds rune chests restore their claimed relic rewards without changing v7", () => {
  assert.deepEqual(
    restoreRelicProgress({
      depth: 6,
      mapCatalogVersion: 8,
      claimedPuzzleRewards: [2, 4, 5, 6, 7],
    }, 8),
    { ancientRelics: 3, malakarGateOpen: true },
  );
  assert.deepEqual(
    restoreRelicProgress({
      depth: 6,
      mapCatalogVersion: 7,
      claimedPuzzleRewards: [2, 5, 6],
    }, 7),
    { ancientRelics: 1, malakarGateOpen: true },
  );
});

test("legacy encounters and cleared crypt routes stay accessible", () => {
  for (const save of [{ depth: 6 }, { depth: 9 }, { depth: 2, deepestDepth: 8 }]) {
    assert.equal(restoreRelicProgress(save).malakarGateOpen, true);
  }
  assert.equal(restoreRelicProgress({
    depth: 6, ancientRelics: 1, malakarGateOpen: false,
  }).malakarGateOpen, false);
});

test("opening spends exactly one key and never refunds spent keys on Continue", () => {
  const progress = restoreRelicProgress({
    depth: 6, ancientRelics: 2, malakarGateOpen: false,
  });
  assert.equal(spendRelicAtMalakarGate(progress), true);
  assert.deepEqual(progress, { ancientRelics: 1, malakarGateOpen: true });
  assert.equal(spendRelicAtMalakarGate(progress), false);
  assert.deepEqual(restoreRelicProgress({
    depth: 6, ...progress, claimedPuzzleRewards: [2, 4],
  }), progress);
  assert.equal(restoreRelicProgress({
    depth: 6, ancientRelics: 0, malakarGateOpen: true, claimedPuzzleRewards: [2],
  }).ancientRelics, 0);
});

test("no key cannot open the seal; malformed balances do not mint keys", () => {
  const progress = { ancientRelics: 0, malakarGateOpen: false };
  assert.equal(spendRelicAtMalakarGate(progress), false);
  assert.deepEqual(progress, { ancientRelics: 0, malakarGateOpen: false });
  for (const ancientRelics of [-1, 1.5, Infinity, NaN]) {
    assert.equal(restoreRelicProgress({ depth: 2, ancientRelics }).ancientRelics, 0);
  }
});
