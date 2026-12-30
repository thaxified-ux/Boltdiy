import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AREA_DEFINITIONS,
  getAreaForDepth,
  getAreaStairsEliteKind,
  getBossForDepth,
  getAreaAccent,
  getAreaMusicTrack,
  getEnemyCombatDepth,
  getEnemySpawnWeights,
  getFinalDepthForLayout,
  getRelicPuzzleDepths,
  NEW_AREA_LAYOUT_VERSION,
  PURE_BOSS_FLOOR_LAYOUT_VERSION,
  TELEPORT_PIT_LAYOUT_VERSION,
  WILDS_RUNE_PUZZLE_LAYOUT_VERSION,
  shouldGenerateCryptRuneGate,
} from "./areaDefinitions";

test("each configured area spans four floors and places its boss floor last", () => {
  for (const area of AREA_DEFINITIONS) {
    assert.equal(area.lastDepth - area.firstDepth + 1, 4);
    assert.equal(area.bossDepth, area.lastDepth);
    assert.equal(area.bossDepth % 4, 0);
  }
  assert.deepEqual(
    AREA_DEFINITIONS.slice(0, 2).map(({ name, firstDepth, lastDepth, bossKind }) =>
      [name, firstDepth, lastDepth, bossKind]
    ),
    [
      ["CRYPT", 1, 4, "malakar"],
      ["WILDS", 5, 8, "thornlord"],
    ],
  );
});

test("new-layout area and boss lookup follows the four-floor structure", () => {
  assert.equal(getAreaForDepth(4)?.name, "CRYPT");
  assert.equal(getAreaForDepth(5)?.name, "WILDS");
  assert.equal(getAreaForDepth(8)?.bossKind, "thornlord");
  assert.equal(getBossForDepth(4), "malakar");
  assert.equal(getBossForDepth(8), "thornlord");
  assert.equal(getBossForDepth(9), null);
  assert.equal(getFinalDepthForLayout(NEW_AREA_LAYOUT_VERSION), 12);
  assert.equal(getAreaMusicTrack(1), "crypt-theme.mp3");
  assert.equal(getAreaMusicTrack(5), "crypt-theme.mp3");
  assert.notEqual(getAreaAccent(1), getAreaAccent(5));
  assert.equal(getAreaForDepth(12)?.bossDepth, 12);
  assert.equal(getAreaForDepth(16)?.bossDepth, 16);
  assert.equal(getAreaForDepth(9)?.name, "THE DROWNED CATHEDRAL");
  assert.equal(getAreaForDepth(9)?.theme, "cathedral");
  assert.equal(getAreaForDepth(12)?.name, "THE DROWNED CATHEDRAL");
  assert.equal(getBossForDepth(12), "reaper");
});

test("new enemy groups use the requested Crypt and Wilds tables", () => {
  const kinds = (depth: number) =>
    getEnemySpawnWeights(depth)!.map(({ kind }) => kind);
  assert.deepEqual(kinds(1), ["skeleton", "slime", "bat", "goblin"]);
  assert.deepEqual(kinds(3), ["skeleton", "slime", "bat", "goblin", "boneArcher"]);
  assert.deepEqual(kinds(4), kinds(3));
  assert.deepEqual(kinds(5), ["wolf", "wisp", "ogre", "boar"]);
  assert.deepEqual(kinds(6), kinds(5));
  assert.deepEqual(kinds(7), kinds(5));
  assert.deepEqual(kinds(8), kinds(5));
  assert.equal(getEnemySpawnWeights(5)!.find(({ kind }) => kind === "wolf")!.chance, 0.38);
  assert.equal(getEnemySpawnWeights(7)!.find(({ kind }) => kind === "boar")!.chance, 0.32);
  assert.deepEqual(
    getEnemySpawnWeights(9)!.map(({ kind }) => kind),
    ["knight", "advancedGoblin", "bat"],
  );
  assert.deepEqual(getEnemySpawnWeights(10), getEnemySpawnWeights(9));
  assert.notDeepEqual(getEnemySpawnWeights(11), getEnemySpawnWeights(9));
  assert.deepEqual(getEnemySpawnWeights(12), getEnemySpawnWeights(11));
  assert.equal(getEnemySpawnWeights(5)!.reduce((sum, item) => sum + item.chance, 0), 1);
  assert.equal(getEnemySpawnWeights(9)!.reduce((sum, item) => sum + item.chance, 0), 1);
  assert.equal(getAreaStairsEliteKind(8), null);
  assert.equal(getAreaStairsEliteKind(9), "eliteGoblin");
  assert.equal(getAreaStairsEliteKind(10), "warlock");
  assert.equal(getAreaStairsEliteKind(11), "eliteGoblin");
  assert.equal(getAreaStairsEliteKind(12), null);
  assert.equal(getAreaStairsEliteKind(9, 4), null);
});

test("the Wilds scale starts at old D6 and D8 stays below old D10", () => {
  assert.equal(getEnemyCombatDepth(5), 6);
  assert.equal(getEnemyCombatDepth(8), 9);
  assert.equal(getEnemyCombatDepth(9), 10);
  assert.equal(getEnemyCombatDepth(12), 13);
});

test("one guaranteed Crypt relic puzzle lies before the new D4 seal", () => {
  assert.ok(getRelicPuzzleDepths().some((depth) => depth >= 1 && depth < 4));
  assert.ok(getRelicPuzzleDepths().includes(2));
});

test("pure boss floors keep the D2 relic source but omit relic gates in the antechamber depth", () => {
  assert.equal(shouldGenerateCryptRuneGate(2, PURE_BOSS_FLOOR_LAYOUT_VERSION), true);
  assert.equal(shouldGenerateCryptRuneGate(4, PURE_BOSS_FLOOR_LAYOUT_VERSION), false);
  assert.ok(getRelicPuzzleDepths(PURE_BOSS_FLOOR_LAYOUT_VERSION).includes(2));
  assert.ok(!getRelicPuzzleDepths(PURE_BOSS_FLOOR_LAYOUT_VERSION).includes(4));
  assert.ok(!getRelicPuzzleDepths(PURE_BOSS_FLOOR_LAYOUT_VERSION).includes(8));
  assert.equal(shouldGenerateCryptRuneGate(4, 5), true, "the existing v5 layout remains unchanged");
});

test("the clue-based Wilds rune routes are new in v8 and stay out of saved v7 maps", () => {
  assert.equal(WILDS_RUNE_PUZZLE_LAYOUT_VERSION, TELEPORT_PIT_LAYOUT_VERSION + 1);
  assert.equal(shouldGenerateCryptRuneGate(5, WILDS_RUNE_PUZZLE_LAYOUT_VERSION), true);
  assert.equal(shouldGenerateCryptRuneGate(6, WILDS_RUNE_PUZZLE_LAYOUT_VERSION), true);
  assert.equal(shouldGenerateCryptRuneGate(7, WILDS_RUNE_PUZZLE_LAYOUT_VERSION), false);
  assert.equal(shouldGenerateCryptRuneGate(8, WILDS_RUNE_PUZZLE_LAYOUT_VERSION), false);
  assert.equal(shouldGenerateCryptRuneGate(5, TELEPORT_PIT_LAYOUT_VERSION), false);
  assert.equal(shouldGenerateCryptRuneGate(6, TELEPORT_PIT_LAYOUT_VERSION), false);
});

test("legacy catalog versions retain their old floors, boss placements, and pools", () => {
  assert.equal(getAreaForDepth(6, 4)?.name, "CRYPT");
  assert.equal(getAreaForDepth(7, 4)?.name, "WILDS");
  assert.equal(getBossForDepth(5, 4), "malakar");
  assert.equal(getBossForDepth(10, 4), "thornlord");
  assert.equal(getBossForDepth(6, 3), "malakar");
  assert.equal(getFinalDepthForLayout(4), 10);
  assert.equal(
    getEnemySpawnWeights(5, 4)!.find(({ kind }) => kind === "skeleton")!.chance,
    0.22,
  );
});
