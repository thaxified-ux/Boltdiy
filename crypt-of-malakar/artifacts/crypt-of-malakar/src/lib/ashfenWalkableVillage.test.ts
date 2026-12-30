import test from "node:test";
import assert from "node:assert/strict";
import {
  ASHFEN_LANDMARKS,
  ASHFEN_VILLAGE_GATE,
  ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS,
  ASHFEN_PAINTED_VILLAGE_HEIGHT,
  ASHFEN_PAINTED_VILLAGE_WIDTH,
  ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
  ASHFEN_PAINTED_VILLAGE_TILE_WIDTH,
  ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION,
  ASHFEN_FIRST_ARRIVAL_POSITION,
  ASHFEN_VILLAGE_HEIGHT,
  ASHFEN_VILLAGE_SPAWN,
  ASHFEN_VILLAGE_WIDTH,
  ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  ASHFEN_VILLAGERS,
  ASHFEN_VILLAGE_COBBLESTONE,
  TILE_SIZE,
  createAshfenVillageLevel,
  findNearbyAshfenTarget,
  getAshfenLandmarkDialogue,
  getAshfenTargetAction,
  getAshfenVillageResume,
  getAshfenVillageSpawn,
  getAshfenVillagers,
  isAshfenVillagePositionBlocked,
  isWalkableVillageSave,
} from "./ashfenWalkableVillage";
import {
  getAshfenMapSourceRect,
  shouldShowAshfenMapBackground,
} from "./render/ashfenBackgroundCanvas";
import { ASHFEN_HUB_SAVE_VERSION, restoreAshfenHubSave } from "./ashfenVillage";
import { processStairTile } from "./progression/stairInteraction";
import { resolveVillageAction } from "./village/villageRuntime";

test("painted Ashfen uses the exact 384 x 258 world and arrival spawn", () => {
  const level = createAshfenVillageLevel();
  assert.deepEqual([level.w, level.h], [
    ASHFEN_PAINTED_VILLAGE_TILE_WIDTH,
    ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
  ]);
  assert.equal(level.tiles.length, level.w * level.h);
  assert.deepEqual(ASHFEN_FIRST_ARRIVAL_POSITION, { x: 192, y: 220.8 });
  assert.deepEqual([ASHFEN_PAINTED_VILLAGE_WIDTH, ASHFEN_PAINTED_VILLAGE_HEIGHT], [384, 258]);
  assert.ok(level.tiles.every((tile) => tile === 0));
  assert.equal(isAshfenVillagePositionBlocked(
    ASHFEN_FIRST_ARRIVAL_POSITION.x,
    ASHFEN_FIRST_ARRIVAL_POSITION.y,
    ASHFEN_VILLAGERS,
    false,
  ), false);
});

test("painted map collision uses the requested 8-by-4 foot box and exact solid rectangles", () => {
  const level = createAshfenVillageLevel();
  assert.equal(ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS.length, 51);
  assert.deepEqual(ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS[19], [321, 126.7, 31.7, 34.6]);
  assert.deepEqual(ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS[24], [31.3, 226.6, 49.3, 7.7]);
  assert.deepEqual(ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS[25], [95.2, 226.6, 39.2, 7.7]);
  for (const rectangle of [
    [304.3, 151.7, 15.4, 13.4], [241, 169, 20.2, 23], [217.9, 204.5, 11.5, 8.6],
    [364.8, 147.8, 7.7, 10.6], [352.3, 161.3, 8.6, 9.6], [360.6, 175.7, 7.3, 8.6],
    [363.8, 201.6, 11.5, 11.5], [367.7, 78.7, 7.7, 11.5], [370.6, 103.7, 7.7, 7.7],
    [12.5, 91.8, 7.3, 11.5], [28.8, 90.2, 6.7, 17.3], [21.5, 55.1, 5.8, 7.3],
    [13.4, 177.6, 7.7, 9.6], [9, 208.9, 6.9, 6.1], [118.5, 196.8, 6.3, 8.6],
  ]) {
    assert.ok(
      ASHFEN_PAINTED_VILLAGE_COLLISION_RECTS.some((candidate) =>
        candidate.every((value, index) => value === rectangle[index]),
      ),
      `missing collision rectangle ${rectangle.join(",")}`,
    );
  }
  assert.deepEqual(
    ASHFEN_VILLAGERS.find(({ id }) => id === "merchant"),
    { id: "merchant", x: 312, y: 169.9, direction: "up", collisionRadius: 5 },
  );
  assert.equal(isAshfenVillagePositionBlocked(50, 50, ASHFEN_VILLAGERS, false), true);
  assert.equal(isAshfenVillagePositionBlocked(88, 230.5, ASHFEN_VILLAGERS, false), false);
  assert.equal(isAshfenVillagePositionBlocked(0, 100, ASHFEN_VILLAGERS, false), true);
  assert.equal(isAshfenVillagePositionBlocked(383, 200, ASHFEN_VILLAGERS, false), true);
  assert.equal(isAshfenVillagePositionBlocked(192, 258.1, ASHFEN_VILLAGERS, false), true);
  const elder = ASHFEN_VILLAGERS.find(({ id }) => id === "elder")!;
  assert.equal(isAshfenVillagePositionBlocked(elder.x, elder.y, ASHFEN_VILLAGERS, false), true);
  const ghost = ASHFEN_VILLAGERS.find(({ id }) => id === "ghost")!;
  assert.equal(isAshfenVillagePositionBlocked(ghost.x, ghost.y, ASHFEN_VILLAGERS, false), false);
  assert.equal(isAshfenVillagePositionBlocked(ghost.x, ghost.y, ASHFEN_VILLAGERS, true), true);
});

test("full-resolution village background follows the rounded 240 x 160 camera and stays out of menus", () => {
  const source = getAshfenMapSourceRect(23, 31, 2528, 1696);
  assert.ok(Math.abs(source.sx + source.sw / 2 - (23 + 120) * (2528 / 384)) < 1e-9);
  assert.ok(Math.abs(source.sy - 31 * (1696 / 258)) < 1e-9);
  assert.ok(Math.abs(source.sh - 160 * (1696 / 258)) < 1e-9);
  assert.ok(Math.abs(source.sw / source.sh - 240 / 160) < 1e-9);
  const edge = getAshfenMapSourceRect(999, 999, 2528, 1696);
  assert.ok(edge.sx + edge.sw <= 2528);
  assert.ok(Math.abs(edge.sy - 98 * (1696 / 258)) < 1e-9);

  const state = {
    villageOpen: true,
    walkableVillage: true,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    villageArrivalT: 0,
  };
  assert.equal(shouldShowAshfenMapBackground(state, "play", false), true);
  assert.equal(shouldShowAshfenMapBackground(state, "play", true), false);
  assert.equal(shouldShowAshfenMapBackground(state, "title", false), false);
  assert.equal(shouldShowAshfenMapBackground({ ...state, villageArrivalT: 1 }, "play", false), false);
  assert.equal(shouldShowAshfenMapBackground({
    ...state,
    storyProgress: { currentScene: { id: "intro" } },
  }, "play", false), false);
  assert.equal(shouldShowAshfenMapBackground({
    ...state,
    walkableVillageVersion: ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION,
  }, "play", false), false);
});

test("villagers and landmarks have larger interaction zones and people outrank the forge", () => {
  const elder = ASHFEN_VILLAGERS.find(({ id }) => id === "elder")!;
  const ghost = ASHFEN_VILLAGERS.find(({ id }) => id === "ghost")!;
  assert.equal(findNearbyAshfenTarget(elder.x, elder.y, false), "elder");
  assert.equal(findNearbyAshfenTarget(0, 0, false), null);
  assert.notEqual(findNearbyAshfenTarget(ghost.x, ghost.y, false), "ghost");
  assert.equal(findNearbyAshfenTarget(ghost.x, ghost.y, true), "ghost");
  assert.equal(findNearbyAshfenTarget(192, 75.8, false), "bellTower");
  assert.equal(findNearbyAshfenTarget(192, 91.8, false), "bellTower");
  assert.equal(findNearbyAshfenTarget(192, 100.8, false), "bellTower");
  assert.equal(findNearbyAshfenTarget(192, 100.81, false), null);
  assert.equal(findNearbyAshfenTarget(278.4, 76.8, false), "smith");
  assert.equal(getAshfenTargetAction("smith"), "TALK");
  assert.equal(getAshfenTargetAction("bellTower"), "ENTER");
  assert.equal(getAshfenTargetAction("northernPass"), "READ");
});

test("the grave chapel opens as the Drowned Cathedral entrance after Elder Maren's briefing", () => {
  assert.match(
    getAshfenLandmarkDialogue("graveChapel", { thornlordDefeated: true })?.text ?? "",
    /Speak with Elder Maren/,
  );
  assert.match(
    getAshfenLandmarkDialogue("graveChapel", {
      thornlordDefeated: true,
      cathedralBriefingHeard: true,
    })?.text ?? "",
    /Drowned Cathedral begins below/,
  );
  assert.match(
    getAshfenLandmarkDialogue("lakeAshmere", { thornlordDefeated: true })?.text ?? "",
    /east road leads to Bellwater/,
  );

  const state: any = {
    villageOpen: true,
    walkableVillage: true,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    hero: { x: 107.5, y: 190.1 },
    ashfenQuests: { thornlordDefeated: true, cathedralBriefingHeard: false },
  };
  assert.equal(resolveVillageAction(state).kind, "landmark-dialogue");
  state.villageConversationOpen = false;

  state.ashfenQuests.cathedralBriefingHeard = true;
  assert.deepEqual(resolveVillageAction(state), { kind: "crypt-prompt" });
  assert.equal(state.villagePromptOpen, true);
});

test("new-layout arrival can walk to every villager, door, sign and tower", () => {
  const step = 1;
  const startX = Math.round(ASHFEN_FIRST_ARRIVAL_POSITION.x / step) * step;
  const startY = Math.round(ASHFEN_FIRST_ARRIVAL_POSITION.y / step) * step;
  const queue: Array<[number, number]> = [[startX, startY]];
  const seen = new Set([`${startX},${startY}`]);
  const targets = [
    ...ASHFEN_VILLAGERS.map(({ id, x, y }) => ({ id, x, y })),
    ...ASHFEN_LANDMARKS.map(({ id, x, y }) => ({ id, x, y })),
  ];
  let cursor = 0;
  while (cursor < queue.length) {
    const [x, y] = queue[cursor++];
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx * step;
      const ny = y + dy * step;
      const key = `${nx},${ny}`;
      if (seen.has(key) || isAshfenVillagePositionBlocked(nx, ny, ASHFEN_VILLAGERS, true)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  for (const target of targets) {
    const canInteract = [...seen].some((key) => {
      const [x, y] = key.split(",").map(Number);
      return Math.hypot(x - target.x, y - target.y) <= 25 &&
        findNearbyAshfenTarget(x, y, true) === target.id;
    });
    assert.ok(canInteract, `unreachable or shadowed target: ${target.id}`);
  }
});

test("walkable village saves are versioned separately so marker-era saves stay legacy", () => {
  const previousVillageSave = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    villageOpen: true,
  };
  assert.equal(restoreAshfenHubSave(previousVillageSave).enabled, true);
  assert.equal(isWalkableVillageSave(previousVillageSave), false);
  assert.equal(isWalkableVillageSave({ ...previousVillageSave, walkableVillageVersion: 1 }), true);
  assert.equal(isWalkableVillageSave({ ...previousVillageSave, walkableVillageVersion: 2 }), true);
  assert.equal(isWalkableVillageSave({ ...previousVillageSave, walkableVillageVersion: 3 }), true);
  assert.equal(isWalkableVillageSave(null), false);
});

test("older walkable-village saves retain generation helpers but resume on the painted map", () => {
  const level = createAshfenVillageLevel(ASHFEN_LEGACY_VILLAGE_SAVE_VERSION);
  const legacyVillagers = getAshfenVillagers(ASHFEN_LEGACY_VILLAGE_SAVE_VERSION);
  const elder = legacyVillagers.find(({ id }) => id === "elder")!;
  assert.deepEqual(level.spawn, getAshfenVillageSpawn(ASHFEN_LEGACY_VILLAGE_SAVE_VERSION));
  assert.deepEqual(level.spawn, { x: 14, y: 9 });
  assert.equal(level.tiles[13 * level.w + 20], 0);
  assert.deepEqual({ x: elder.x, y: elder.y }, { x: 7 * TILE_SIZE + 8, y: 11 * TILE_SIZE + 8 });
  assert.equal(findNearbyAshfenTarget(
    elder.x,
    elder.y,
    false,
    undefined,
    ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
  ), "elder");
  assert.equal(createAshfenVillageLevel(ASHFEN_PREVIOUS_VILLAGE_SAVE_VERSION).w, ASHFEN_VILLAGE_WIDTH);
  assert.deepEqual(getAshfenVillageResume(2, { x: 608, y: 360 }).position, {
    x: ASHFEN_FIRST_ARRIVAL_POSITION.x,
    y: ASHFEN_FIRST_ARRIVAL_POSITION.y,
  });
  assert.deepEqual(getAshfenVillageResume(3, { x: 300, y: 240 }).position, { x: 300, y: 240 });
});

test("bell tower opens the crypt flow; doors and signs produce their exact READ dialogue", () => {
  const stateFor = (x: number, y: number, progress: Record<string, boolean> = {}) => ({
    villageOpen: true,
    walkableVillage: true,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    hero: { x, y },
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: progress,
    mapCatalogVersion: 8,
    villageConversationOpen: false,
    villagePromptOpen: false,
  });
  const tower = resolveVillageAction(stateFor(192, 75.8));
  assert.deepEqual(tower, { kind: "crypt-prompt" });
  for (const landmark of ASHFEN_LANDMARKS.filter(
    ({ id }) => id !== "bellTower" && id !== "craftingBench",
  )) {
    const action = resolveVillageAction(stateFor(landmark.x + (landmark.id === "forge" ? 15 : 0), landmark.y));
    assert.deepEqual(action, {
      kind: "landmark-dialogue",
      targetId: landmark.id,
      speaker: landmark.speaker,
      text: landmark.text,
    });
  }
  const benchState = stateFor(290, 94);
  assert.deepEqual(resolveVillageAction(benchState), { kind: "crafting" });
  assert.equal(benchState.villageService, "crafting");
  assert.deepEqual(
    getAshfenLandmarkDialogue("tomasCottage", { tomasFound: true })?.text,
    "Tomas's cottage. He's home now, resting.",
  );
  assert.deepEqual(
    getAshfenLandmarkDialogue("wildsSign", { malakarDefeated: true })?.text,
    "THE WILDS. The thorns stir, but the road stays sealed. Ask the Warden's Ghost by the well.",
  );
});

test("nearby people win over the forge and its prompt requires a close approach", () => {
  assert.equal(findNearbyAshfenTarget(277.8, 75.3, false), "smith");
  const forge = ASHFEN_LANDMARKS.find((landmark) => landmark.id === "forge")!;
  assert.equal(findNearbyAshfenTarget(forge.x, forge.y, false), "smith");
  assert.equal(findNearbyAshfenTarget(forge.x + 15, forge.y, false), "forge");
  assert.notEqual(findNearbyAshfenTarget(forge.x + 16, forge.y, false), "forge");
});

test("cobblestone streets cannot trigger the dungeon portal or stair transition", () => {
  const result = processStairTile(
    {
      depth: 1,
      mapCatalogVersion: 7,
      bossStage: "normal",
      bossAlive: false,
      travelArrivalIndex: -1,
      msgT: 0,
      completed: false,
    },
    ASHFEN_VILLAGE_COBBLESTONE,
    {
      stairsUp: 20,
      villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
      finalDepthForMapCatalog: () => 8,
      getBossForDepth: () => null,
      isWild: () => false,
      travelToFloor: () => assert.fail("cobblestone must not travel"),
      returnFromBossToVillage: () => assert.fail("cobblestone must not enter a village return"),
      random: () => 0.5,
    },
  );
  assert.deepEqual(result, { kind: "none" });
});
