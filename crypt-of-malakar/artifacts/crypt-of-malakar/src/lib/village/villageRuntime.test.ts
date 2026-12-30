import assert from "node:assert/strict";
import { test } from "node:test";
import { getAshfenArrivalGuide } from "./villageRuntime";
import { getVillageOverlayMode, paginateDialogueText } from "./dialoguePages";
import { getNextOfferedQuestId, isQuestMarkedDone } from "./questPresentation";
import {
  ASHFEN_HUB_SAVE_VERSION,
  EMPTY_ASHFEN_QUEST_PROGRESS,
  restoreAshfenHubSave,
  resolveVillageGate,
} from "../ashfenVillage";
import { TELEPORT_PIT_LAYOUT_VERSION } from "../areaDefinitions";
import {
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  getAshfenLandmarkDialogue,
  getAshfenVillagers,
  isAshfenVillagePositionBlocked,
} from "../ashfenWalkableVillage";
import {
  cancelAshfenSouthRoadPrompt,
  claimVillageQuestReward,
  completeTomasDialogue,
  ensureTomasSpawn,
  getAshfenSouthRoadDestination,
  getAshfenSouthRoadPromptText,
  getAshfenStoryGuideTarget,
  isNearTomas,
  openAshfenSouthRoadPrompt,
  openVillageMerchantState,
  recordVillageQuestEvent,
  recordStoryNpcConversation,
  recordVillageWildsMonsterKill,
  returnFromBossToVillage,
  resolveVillageAction,
  resolveVillageGateState,
  tickVillageRuntime,
  tryCompleteTomasEncounter,
  villageDialogueNext,
} from "./villageRuntime";

test("long village dialogue is paginated at word boundaries", () => {
  const text = "The bells rang again last night. The seal grows weaker every hour. Bring me a relic from the crypt, child, before it breaks on its own.";
  const pages = paginateDialogueText(text, 55);
  assert.ok(pages.length > 1);
  assert.equal(pages.join(" "), text);
  assert.ok(pages.every((page) => page.length <= 55));
});

test("the village story guide points to the next required person or landmark", () => {
  const village: any = {
    villageOpen: true,
    walkableVillage: true,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  };
  assert.equal(getAshfenStoryGuideTarget(village)?.id, "elder");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
  })?.id, "smith");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
  })?.id, "bellTower");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: { malakarDefeated: true },
  })?.id, "ghost");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: { malakarDefeated: true, wildsBriefingHeard: true },
  })?.id, "wildsSign");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: { thornlordDefeated: true },
  })?.id, "elder");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: { thornlordDefeated: true, cathedralBriefingHeard: true },
  })?.id, "graveChapel");
  assert.equal(getAshfenStoryGuideTarget({
    ...village,
    elderSpokenTo: true,
    classChosen: true,
    ashfenQuests: { reaperDefeated: true },
  }), null);
  assert.equal(getAshfenStoryGuideTarget({ ...village, villageOpen: false }), null);
});

test("the village ledger replaces dialogue instead of overlapping it", () => {
  assert.equal(getVillageOverlayMode(true, false), "dialogue");
  assert.equal(getVillageOverlayMode(true, true), "quest-log");
  assert.equal(getVillageOverlayMode(false, true), "quest-log");
  assert.equal(getVillageOverlayMode(false, false), "none");
});

test("claimed quests are always presented as completed", () => {
  assert.equal(isQuestMarkedDone({ complete: true, claimed: true }), true);
  assert.equal(isQuestMarkedDone({ complete: false, claimed: true }), false);
  assert.equal(isQuestMarkedDone({ complete: true, claimed: false }), true);
  assert.equal(isQuestMarkedDone({ complete: false, claimed: false }), false);
});

test("the Elder offers the first incomplete quest, or only opens the ledger when none remain", () => {
  assert.equal(getNextOfferedQuestId([
    { id: "relic", complete: true },
    { id: "seal", complete: false },
    { id: "wilds", complete: false },
  ]), "seal");
  assert.equal(getNextOfferedQuestId([
    { id: "relic", complete: true },
    { id: "seal", complete: true },
  ]), null);
  assert.equal(
    getNextOfferedQuestId([
      { id: "seal", complete: false },
      { id: "wilds", complete: false },
    ], "seal"),
    null,
    "an accepted active quest should not be offered again when returning from the ledger",
  );
  assert.equal(
    getNextOfferedQuestId([
      { id: "seal", complete: true },
      { id: "wilds", complete: false },
    ], "seal"),
    "wilds",
  );
  assert.equal(
    getNextOfferedQuestId([
      { id: "seal", complete: false },
      { id: "wilds", complete: false },
    ], null, ["seal"]),
    null,
    "saved accepted quests should remain active after a reload",
  );
});

test("village quest events are recorded only for hub-version runs", () => {
  const oldRun = { villageHubVersion: 0, savePending: false };
  recordVillageQuestEvent(oldRun, "malakar");
  assert.equal(oldRun.savePending, false);

  const run = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    savePending: false,
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  recordVillageQuestEvent(run, "malakar");
  assert.equal(run.ashfenQuests.malakarDefeated, true);
  assert.equal(run.savePending, true);
});

test("mixed Wilds kills update the hunt only in the current Ashfen quest save", () => {
  const oldRun: any = {
    villageHubVersion: 0,
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  assert.equal(recordVillageWildsMonsterKill(oldRun, "boar"), false);
  assert.equal(oldRun.ashfenQuests.wildsMonstersKilled, 0);

  const run: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    savePending: false,
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  for (const kind of ["boar", "wolf", "wisp", "ogre", "wolf"]) {
    recordVillageWildsMonsterKill(run, kind);
  }
  assert.equal(run.ashfenQuests.wildsMonstersKilled, 5);
  assert.equal(run.savePending, true);
});

test("Tomas gets one stable valid spawn on eligible Crypt floors", () => {
  const state = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    depth: 2,
    seed: 17,
    level: {
      w: 20,
      h: 16,
      tiles: new Uint8Array(20 * 16),
      spawn: { x: 2, y: 2 },
      stairs: { x: 18, y: 14 },
    },
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  ensureTomasSpawn(state);
  const first = state.tomasPositions["2"];
  assert.ok(first);
  ensureTomasSpawn(state);
  assert.deepEqual(state.tomasPositions["2"], first);
});

test("legacy Tomas proximity retains the existing auto-discovery behavior", () => {
  const state: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    depth: 1,
    hero: { x: 40, y: 56 },
    tomasPositions: { "1": { x: 2, y: 3 } },
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  assert.equal(tryCompleteTomasEncounter(state, 16), true);
  assert.equal(state.ashfenQuests.tomasFound, true);
  assert.equal(state.msg, "Tomas: The bells rang by themselves. I heard them from the crypt road.");
  assert.equal(tryCompleteTomasEncounter(state, 16), false);
});

test("new-layout Tomas waits for a nearby action-button conversation to complete", () => {
  const state: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    mapCatalogVersion: 7,
    depth: 2,
    hero: { x: 40, y: 56 },
    tomasPositions: { "2": { x: 2, y: 3 } },
    nearbyTomas: true,
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  assert.equal(tryCompleteTomasEncounter(state, 16), false);
  assert.equal(isNearTomas(state, 16), true);
  state.tomasDialogueOpen = true;
  assert.equal(completeTomasDialogue(state), true);
  assert.equal(state.ashfenQuests.tomasFound, true);
  assert.equal(state.tomasDialogueOpen, false);
  assert.equal(completeTomasDialogue(state), false);
});

test("village action starts dialogue only when near a visible villager", () => {
  const state = {
    villageOpen: true,
    walkableVillage: true,
    walkableVillageVersion: 3,
    hero: { x: 30, y: 30 },
    ashfenQuests: structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
  };
  assert.deepEqual(resolveVillageAction(state), { kind: "none" });
  state.hero.x = 134.4;
  state.hero.y = 99.8;
  assert.deepEqual(resolveVillageAction(state), {
    kind: "talk",
    marker: "elder",
    speaker: "ELDER MAREN",
    text: "The bells rang again last night. The seal grows weaker every hour. Child — bring me a relic from the crypt before the seal breaks on its own.",
  });
});

test("village tick advances arrival time and latches one action per press", () => {
  const state: any = {
    hero: { x: 30, y: 30 },
    msgT: 2,
    villageArrivalT: 0.2,
    villageActionLatch: false,
  };
  const first = tickVillageRuntime(state, 0.1, true);
  assert.equal(first.arrivalWasActive, true);
  assert.equal(first.actionRequested, true);
  assert.equal(first.arrivalEnded, false);
  assert.equal(state.msgT, 1.9);
  const held = tickVillageRuntime(state, 0.2, true);
  assert.equal(held.arrivalEnded, true);
  assert.equal(held.actionRequested, false);
  const released = tickVillageRuntime(state, 0, false);
  assert.equal(released.actionRequested, false);
  const nextPress = tickVillageRuntime(state, 0, true);
  assert.equal(nextPress.actionRequested, true);
});

test("village dialogue routes to the existing service actions", () => {
  assert.equal(villageDialogueNext("elder", false), "open-quest-log");
  assert.equal(villageDialogueNext("smith", false), "smith");
  assert.equal(villageDialogueNext("sister", false), "sister");
  assert.equal(villageDialogueNext("merchant", false), "merchant");
  assert.equal(villageDialogueNext("crypt", false), "crypt");
});

test("village gate sends the starting visit to D1 and the post-Malakar visit to D5", () => {
  const travel: number[] = [];
  const start = {
    villageOpen: true,
    villageNextDepth: null,
    villageVictoryPending: false,
    villagePromptOpen: true,
    villageConversationOpen: true,
    villageService: null,
    depth: 1,
    level: { w: 10, spawn: { x: 2, y: 3 } },
    hero: { x: 0, y: 0 },
  };
  assert.deepEqual(resolveVillageGateState(start, 16, (_state, depth) => travel.push(depth)), {
    kind: "entered",
    depth: 1,
  });
  const afterMalakar: any = {
    ...start,
    villageOpen: true,
    villageNextDepth: 5,
    depth: 4,
    ashfenQuests: { malakarDefeated: true },
  };
  assert.equal(resolveVillageGateState(afterMalakar, 16, (_state, depth) => travel.push(depth)).kind, "blocked");
  afterMalakar.ashfenQuests.wildsBriefingHeard = true;
  resolveVillageGateState(afterMalakar, 16, (_state, depth) => travel.push(depth));
  assert.deepEqual(travel, [1, 5]);
});

test("a post-Thornlord hub visit routes to D9 instead of the old victory state", () => {
  const state: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    mapCatalogVersion: 7,
    villageOpen: true,
    walkableVillage: true,
    villageNextDepth: null,
    villageVictoryPending: true,
    villagePromptOpen: true,
    depth: 8,
    hero: { x: 10, y: 10 },
    ashfenQuests: {
      ...structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
      malakarDefeated: true,
      thornlordDefeated: true,
    },
  };
  const traveled: number[] = [];
  assert.deepEqual(resolveVillageGateState(state, 16, (_current, depth) => traveled.push(depth)), {
    kind: "blocked",
  });
  assert.deepEqual(traveled, []);
  state.ashfenQuests.cathedralBriefingHeard = true;
  const route = resolveVillageGateState(state, 16, (_current, depth) => traveled.push(depth));
  assert.deepEqual(route, { kind: "entered", depth: 9 });
  assert.deepEqual(traveled, [9]);
  assert.equal(state.villageVictoryPending, false);
});

test("the Warden's Ghost and Elder are the required story handoffs, not optional services", () => {
  const afterMalakar = makeSouthRoadState();
  assert.equal(getAshfenSouthRoadDestination(afterMalakar), null);
  assert.equal(
    getAshfenArrivalGuide(afterMalakar),
    "NEXT: SPEAK WITH THE WARDEN'S GHOST AT THE WELL.",
  );
  afterMalakar.ashfenQuests.wildsBriefingHeard = true;
  assert.equal(getAshfenSouthRoadDestination(afterMalakar), 5);
  assert.equal(
    getAshfenArrivalGuide(afterMalakar),
    "NEXT: WALK SOUTH TO ENTER THE WILDS (D5).",
  );

  const afterThornlord = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    villageOpen: true,
    villageNextDepth: 9,
    villageVictoryPending: false,
    villagePromptOpen: false,
    depth: 8,
    hero: { x: 10, y: 10 },
    ashfenQuests: { thornlordDefeated: true },
  };
  assert.equal(
    getAshfenArrivalGuide(afterThornlord),
    "NEXT: TALK TO ELDER MAREN. BELLWATER IS EAST.",
  );
});

test("only the story-critical Ghost and Elder conversations unlock progression", () => {
  const state: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    ashfenQuests: { malakarDefeated: true, thornlordDefeated: true },
  };
  assert.equal(recordStoryNpcConversation(state, "sister"), false);
  assert.equal(recordStoryNpcConversation(state, "ghost"), true);
  assert.equal(state.ashfenQuests.wildsBriefingHeard, true);
  assert.equal(recordStoryNpcConversation(state, "ghost"), false);
  assert.equal(recordStoryNpcConversation(state, "elder"), true);
  assert.equal(state.ashfenQuests.cathedralBriefingHeard, true);
});

test("village merchant stock is initialized once and quest rewards persist their progress", () => {
  let rolls = 0;
  const state: any = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    depth: 1,
    mapCatalogVersion: 6,
    hero: { classId: "warrior" },
  };
  assert.equal(openVillageMerchantState(state, () => { rolls += 1; return ["stock"]; }), true);
  assert.deepEqual(state.shop, { stock: ["stock"] });
  openVillageMerchantState(state, () => { rolls += 1; return ["new"]; });
  assert.equal(rolls, 1);

  state.ashfenQuests = {
    ...structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS),
    tomasFound: true,
  };
  const result = claimVillageQuestReward(state, "tomas", {
    canReceive: () => true,
    grantInventory: () => ({ kind: "gold" }),
    random: () => 0.5,
  });
  assert.deepEqual(result, { kind: "gold" });
  assert.equal(state.ashfenQuests.claimed.tomas, true);
});

test("boss return routes into Ashfen and prepares the walkable arrival state", () => {
  const stages: string[] = [];
  const state: any = {
    depth: 4,
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    ashfenQuests: { malakarDefeated: true, thornlordDefeated: false },
    hero: { x: 0, y: 0 },
    cam: { x: 0, y: 0 },
    enemies: [{}],
    shots: [{}],
    loot: [{}],
    villageArrivalT: 0,
    villageConversationOpen: true,
  };
  const result = returnFromBossToVillage(state, "malakar", true, {
    storeFloorSnapshot: (_state, stage) => stages.push(stage),
    createVillageLevel: () => ({ w: 40, h: 26 }),
    spawn: { x: 14, y: 9 },
    tileSize: 16,
    viewWidth: 240,
    viewHeight: 160,
  });
  assert.deepEqual(stages, ["arena"]);
  assert.deepEqual(result, { kind: "walkable" });
  assert.equal(state.villageNextDepth, 5);
  assert.equal(state.villageArrivalT, 3);
  assert.equal(
    getAshfenArrivalGuide(state),
    "NEXT: SPEAK WITH THE WARDEN'S GHOST AT THE WELL.",
  );
  state.ashfenQuests.wildsBriefingHeard = true;
  assert.equal(
    getAshfenArrivalGuide(state),
    "NEXT: WALK SOUTH TO ENTER THE WILDS (D5).",
  );
  assert.deepEqual(state.hero, { x: 232, y: 152 });
  assert.equal(state.enemies.length, 0);
  assert.equal(state.explored.length, 40 * 26);
});

function makeSouthRoadState({
  malakarDefeated = true,
  wildsBriefingHeard = false,
  thornlordDefeated = false,
  cathedralBriefingHeard = false,
  nextDepth = 5,
  y = 252,
}: {
  malakarDefeated?: boolean;
  wildsBriefingHeard?: boolean;
  thornlordDefeated?: boolean;
  cathedralBriefingHeard?: boolean;
  nextDepth?: number | null;
  y?: number;
} = {}) {
  return {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    villageOpen: true,
    walkableVillage: true,
    villageNextDepth: nextDepth,
    villageVictoryPending: false,
    villagePromptOpen: false,
    villageConversationOpen: false,
    villageActionLatch: false,
    villageBlessingPending: true,
    ashfenQuests: {
      malakarDefeated,
      wildsBriefingHeard,
      thornlordDefeated,
      cathedralBriefingHeard,
    },
    depth: 4,
    hero: { x: 192, y },
    level: { spawn: { x: 1, y: 1 }, w: 24, h: 17 },
  };
}

test("south road opens only after Malakar and before Thornlord for a Wilds destination", () => {
  assert.equal(
    getAshfenSouthRoadDestination(makeSouthRoadState({ malakarDefeated: false })),
    null,
  );
  assert.equal(getAshfenSouthRoadDestination(makeSouthRoadState()), null,
    "the Warden's Ghost briefing is required after Malakar");
  for (const depth of [5, 6, 7, 8]) {
    assert.equal(
      getAshfenSouthRoadDestination(makeSouthRoadState({
        nextDepth: depth,
        wildsBriefingHeard: true,
      })),
      depth,
    );
  }
  assert.equal(getAshfenSouthRoadDestination(makeSouthRoadState({
    nextDepth: 4, wildsBriefingHeard: true,
  })), null);
  assert.equal(getAshfenSouthRoadDestination(makeSouthRoadState({
    nextDepth: 9, wildsBriefingHeard: true,
  })), null);
  assert.equal(
    getAshfenSouthRoadDestination(makeSouthRoadState({
      thornlordDefeated: true,
      nextDepth: 8,
      wildsBriefingHeard: true,
    })),
    null,
  );
});

test("south barrier collision is removed only during the open story window", () => {
  const villagers = getAshfenVillagers(ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION);
  assert.equal(isAshfenVillagePositionBlocked(192, 256, villagers, true), true);
  assert.equal(
    isAshfenVillagePositionBlocked(
      192, 256, villagers, true, undefined, ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION, true,
    ),
    false,
  );
  assert.equal(isAshfenVillagePositionBlocked(192, 256, villagers, true), true);
});

test("walking below y=253 opens the prompt and Up/cancel returns the hero safely", () => {
  const state = makeSouthRoadState({ y: 253, wildsBriefingHeard: true });
  assert.equal(openAshfenSouthRoadPrompt(state), null);
  state.hero.y = 253.01;
  assert.equal(openAshfenSouthRoadPrompt(state), 5);
  assert.equal(state.villagePromptOpen, true);
  assert.equal(state.villageConversationOpen, true);
  assert.equal(cancelAshfenSouthRoadPrompt(state), true);
  assert.equal(state.hero.y, 247.7);
  assert.equal(state.villagePromptOpen, false);
  assert.equal(state.villageConversationOpen, false);
});

test("south-road confirmation follows the bell-tower floor and preserves its blessing", () => {
  const state = makeSouthRoadState({ nextDepth: 7, y: 254, wildsBriefingHeard: true });
  openAshfenSouthRoadPrompt(state);
  const destination = getAshfenSouthRoadDestination(state);
  assert.equal(
    getAshfenSouthRoadPromptText(state),
    "Travel south into the Wilds (D7)? ATK: go · ▲: stay",
  );
  const bellTowerRoute = resolveVillageGate(state.villageNextDepth, state.villageVictoryPending);
  const traveled: number[] = [];
  const result = resolveVillageGateState(state, 16, (current, depth) => {
    traveled.push(depth);
    current.depth = depth;
  });
  assert.equal(destination, 7);
  assert.equal(bellTowerRoute.kind, "floor");
  assert.equal(result.kind, "entered");
  assert.deepEqual(traveled, [bellTowerRoute.depth]);
  assert.equal(state.hero.floorBlessingDepth, 7);
  assert.equal(state.villageBlessingPending, false);
});

test("Wilds sign text follows the blocked, open, and post-Thornlord states", () => {
  assert.equal(
    getAshfenLandmarkDialogue("wildsSign", {})?.text,
    "THE WILDS. Thorns and a fallen oak block the south road. Opens after Malakar.",
  );
  assert.equal(
    getAshfenLandmarkDialogue("wildsSign", { malakarDefeated: true, southRoadOpen: true })?.text,
    "THE WILDS. The thorns have pulled back. The south road is open: keep walking south to travel into the Wilds.",
  );
  assert.equal(
    getAshfenLandmarkDialogue("wildsSign", {
      malakarDefeated: true,
      wildsBriefingHeard: false,
    })?.text,
    "THE WILDS. The thorns stir, but the road stays sealed. Ask the Warden's Ghost by the well.",
  );
  assert.equal(
    getAshfenLandmarkDialogue("wildsSign", {
      malakarDefeated: true,
      thornlordDefeated: true,
      southRoadOpen: false,
    })?.text,
    "THE WILDS. The forest has gone quiet. Nothing calls you south... for now.",
  );
});

test("Ashfen arrival directions explain the next step in each story stage", () => {
  assert.equal(
    getAshfenArrivalGuide({}),
    "START: TALK TO ELDER MAREN.",
  );
  assert.equal(
    getAshfenArrivalGuide({ elderSpokenTo: true, classChosen: false }),
    "NEXT: SPEAK TO SMITH BRANNOCH TO CHOOSE YOUR CLASS.",
  );
  assert.equal(
    getAshfenArrivalGuide({ elderSpokenTo: true, classChosen: true }),
    "NEXT: DESCEND BENEATH THE BELL TOWER.",
  );
  assert.equal(
    getAshfenArrivalGuide({ classId: "warrior" }),
    "NEXT: DESCEND BENEATH THE BELL TOWER.",
  );
  assert.equal(
    getAshfenArrivalGuide(makeSouthRoadState({ wildsBriefingHeard: true })),
    "NEXT: WALK SOUTH TO ENTER THE WILDS (D5).",
  );
  assert.equal(
    getAshfenArrivalGuide(makeSouthRoadState({ nextDepth: 6, wildsBriefingHeard: true })),
    "NEXT: WALK SOUTH TO ENTER THE WILDS (D6).",
  );
  assert.equal(
    getAshfenArrivalGuide(makeSouthRoadState({
      thornlordDefeated: true,
      wildsBriefingHeard: true,
      cathedralBriefingHeard: true,
    })),
    "NEXT: GRAVE CHAPEL STAIR TO ACT III (D9). BELLWATER IS EAST.",
  );
  assert.equal(
    getAshfenArrivalGuide({ ashfenQuests: { thornlordDefeated: true, reaperDefeated: true } }),
    "THE BELLS ARE SILENT. THE DROWNED CATHEDRAL REMAINS OPEN.",
  );
});

test("returning from the Reaper ending leaves Ashfen open with the Cathedral route available", () => {
  const state: any = {
    depth: 12,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    hero: { x: 0, y: 0 },
    cam: { x: 0, y: 0 },
    enemies: [{}],
    shots: [{}],
    loot: [{}],
    villageArrivalT: 0,
  };
  returnFromBossToVillage(state, "reaper", true, {
    storeFloorSnapshot: () => {},
    createVillageLevel: () => ({ w: 40, h: 26 }),
    spawn: { x: 14, y: 9 },
    tileSize: 16,
    viewWidth: 240,
    viewHeight: 160,
  });
  assert.equal(state.villageOpen, true);
  assert.equal(state.villageNextDepth, 9);
  assert.equal(state.villageVictoryPending, false);
  assert.equal(state.msg, "ASHFEN AT DAWN");
});

test("Continue derives the road from restored progress without a new save field", () => {
  const restored = restoreAshfenHubSave({
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    villageOpen: true,
    villageNextDepth: 6,
    villageVictoryPending: false,
    ashfenQuests: { malakarDefeated: true, thornlordDefeated: false },
  });
  assert.equal(
    getAshfenSouthRoadDestination({
      ...restored,
      villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
      walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
      mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    }),
    6,
  );
});
