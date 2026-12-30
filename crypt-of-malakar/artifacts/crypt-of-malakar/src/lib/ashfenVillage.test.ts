import assert from "node:assert/strict";
import test from "node:test";
import {
  ASHFEN_HUB_SAVE_VERSION,
  EMPTY_ASHFEN_QUEST_PROGRESS,
  bossPortalDestination,
  claimAshfenQuest,
  canRerollAtSmith,
  getAshfenOnboardingProgress,
  getAshfenSmithOnboardingDialogue,
  getAshfenTowerBlockedMessage,
  createTomasSpawn,
  getAshfenQuestEntries,
  getAshfenDialogue,
  isAshfenHubSave,
  normalizeAshfenQuestProgress,
  newGameFlow,
  recordAshfenQuestEvent,
  recordAshfenWildsMonsterKill,
  resolveVillageGate,
  restoreAshfenHubSave,
  shouldGenerateDungeonMerchant,
  sisterBlessingPurchase,
  sisterHeal,
} from "./ashfenVillage";

test("new Ashfen run uses a distinct version and legacy saves remain out of the hub", () => {
  assert.equal(isAshfenHubSave(ASHFEN_HUB_SAVE_VERSION), true);
  assert.equal(isAshfenHubSave(undefined), false);
  assert.equal(restoreAshfenHubSave({ depth: 3 }).enabled, false);
});

test("new game goes through the optional intro and then enters the village", () => {
  assert.deepEqual(newGameFlow(true), ["story-intro", "village"]);
  assert.deepEqual(newGameFlow(false), ["village"]);
  assert.equal(restoreAshfenHubSave({ villageHubVersion: 1, villageOpen: true }).villageOpen, true);
  assert.equal(restoreAshfenHubSave({ villageHubVersion: 1, villageOpen: false }).villageOpen, false);
});

test("Ashfen onboarding saves its two steps and treats class-selected legacy saves as complete", () => {
  assert.deepEqual(getAshfenOnboardingProgress(null), {
    elderSpokenTo: false,
    classChosen: false,
  });
  assert.deepEqual(getAshfenOnboardingProgress({
    classId: "ranger",
    elderSpokenTo: true,
    classChosen: false,
  }), {
    elderSpokenTo: true,
    classChosen: false,
  });
  assert.deepEqual(getAshfenOnboardingProgress({ classId: "warrior" }), {
    elderSpokenTo: true,
    classChosen: true,
  });
});

test("Brannoch and the tower enforce Elder, then class selection", () => {
  assert.deepEqual(getAshfenSmithOnboardingDialogue({ classChosen: false }), {
    speaker: "SMITH BRANNOCH",
    text: "Speak to Elder Maren first, child of Ashfen. Then come see me.",
  });
  assert.deepEqual(getAshfenSmithOnboardingDialogue({
    elderSpokenTo: true,
    classChosen: false,
  }), {
    speaker: "SMITH BRANNOCH",
    text: "So the elder sent you. Every hero needs a path — choose yours.",
  });
  assert.equal(getAshfenSmithOnboardingDialogue({
    elderSpokenTo: true,
    classChosen: true,
  }), null);
  assert.equal(
    getAshfenTowerBlockedMessage({ elderSpokenTo: false, classChosen: false }),
    "The tower door is barred. Speak to Elder Maren first.",
  );
  assert.equal(
    getAshfenTowerBlockedMessage({ elderSpokenTo: true, classChosen: false }),
    "The tower door is barred. Visit Smith Brannoch to choose your path.",
  );
  assert.equal(
    getAshfenTowerBlockedMessage({ elderSpokenTo: true, classChosen: true }),
    null,
  );
  assert.equal(
    getAshfenTowerBlockedMessage({
      elderSpokenTo: true,
      classChosen: true,
      ashfenQuests: { thornlordDefeated: true },
    }),
    "The flooded stair waits. Speak with Elder Maren about the bells.",
  );
  assert.equal(
    getAshfenTowerBlockedMessage({
      elderSpokenTo: true,
      classChosen: true,
      ashfenQuests: { thornlordDefeated: true, cathedralBriefingHeard: true },
    }),
    null,
  );
});

test("village gate starts D1 and after Malakar starts D5", () => {
  assert.deepEqual(resolveVillageGate(null, false), { kind: "floor", depth: 1 });
  assert.deepEqual(resolveVillageGate(5, false), { kind: "floor", depth: 5 });
  assert.deepEqual(bossPortalDestination("malakar"), { nextDepth: 5, victoryPending: false });
});

test("Thornlord opens the Drowned Cathedral route instead of ending the game", () => {
  assert.deepEqual(bossPortalDestination("thornlord"), { nextDepth: 9, victoryPending: false });
  assert.deepEqual(resolveVillageGate(9, false), { kind: "floor", depth: 9 });
  assert.deepEqual(bossPortalDestination("reaper"), { nextDepth: 9, victoryPending: false });
});

test("old saves with a defeated Thornlord migrate from victory to the Act 3 entrance", () => {
  const restored = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 7,
    villageOpen: true,
    villageVictoryPending: true,
    ashfenQuests: { thornlordDefeated: true },
  });
  assert.equal(restored.villageNextDepth, 9);
  assert.equal(restored.villageVictoryPending, false);

  const wilds = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 7,
    depth: 6,
    ashfenQuests: { malakarDefeated: true, wildsReached: true },
  });
  assert.equal(wilds.ashfenQuests.wildsBriefingHeard, true);

  const cathedral = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 7,
    depth: 9,
    ashfenQuests: {
      malakarDefeated: true,
      thornlordDefeated: true,
      drownedCathedralEntered: true,
    },
  });
  assert.equal(cathedral.ashfenQuests.cathedralBriefingHeard, true);

  const earlierActSave = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 4,
    villageVictoryPending: true,
    ashfenQuests: { thornlordDefeated: true },
  });
  assert.equal(earlierActSave.villageNextDepth, null);
  assert.equal(earlierActSave.villageVictoryPending, true);

  const legacyVictoryFlag = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 7,
    depth: 8,
    villageVictoryPending: true,
  });
  assert.equal(legacyVictoryFlag.ashfenQuests.thornlordDefeated, true);
  assert.equal(legacyVictoryFlag.villageNextDepth, 9);
  assert.equal(legacyVictoryFlag.villageVictoryPending, false);
});

test("a saved D9 run implies the Thornlord route was already unlocked", () => {
  const restored = restoreAshfenHubSave({
    villageHubVersion: 1,
    mapCatalogVersion: 7,
    villageOpen: true,
    depth: 9,
  });
  assert.equal(restored.ashfenQuests.thornlordDefeated, true);
  assert.equal(restored.ashfenQuests.drownedCathedralEntered, true);
  assert.equal(restored.villageNextDepth, 9);
});

test("ghost visibility follows Malakar defeat", () => {
  const before = normalizeAshfenQuestProgress(null);
  const after = recordAshfenQuestEvent(before, "malakar");
  assert.equal(before.malakarDefeated, false);
  assert.equal(after.malakarDefeated, true);
});

test("story-critical NPC conversations unlock the next region and update the ledger", () => {
  let progress = normalizeAshfenQuestProgress({
    malakarDefeated: true,
    thornlordDefeated: true,
  });
  assert.equal(progress.wildsBriefingHeard, false);
  assert.equal(progress.cathedralBriefingHeard, false);
  assert.match(
    getAshfenQuestEntries(progress).find((quest) => quest.id === "main-wilds")!.detail,
    /Warden's Ghost/,
  );
  assert.match(
    getAshfenQuestEntries(progress).find((quest) => quest.id === "main-cathedral")!.detail,
    /Elder Maren/,
  );

  progress = recordAshfenQuestEvent(progress, "wilds-briefing");
  progress = recordAshfenQuestEvent(progress, "cathedral-briefing");
  assert.equal(progress.wildsBriefingHeard, true);
  assert.equal(progress.cathedralBriefingHeard, true);
  assert.match(
    getAshfenQuestEntries(progress).find((quest) => quest.id === "main-wilds")!.detail,
    /Enter the dying Wilds/,
  );
  assert.match(
    getAshfenQuestEntries(progress).find((quest) => quest.id === "main-cathedral")!.detail,
    /Drowned Cathedral/,
  );
});

test("Ashfen villagers use the approved dialogue for each story stage", () => {
  assert.equal(
    getAshfenDialogue("elder", "start").text,
    "The bells rang again last night. The seal grows weaker every hour. Child — bring me a relic from the crypt before the seal breaks on its own.",
  );
  assert.equal(
    getAshfenDialogue("ghost", "after-malakar").text,
    "You broke the seal. Malakar is gone, yes... but feel the forest. It is still dying. Go into the Wilds. Find what is left of me.",
  );
  assert.match(
    getAshfenDialogue("elder", "after-malakar").text,
    /silence is not peace.*Wilds.*Warden's roots.*Sun, Eye, and Moon.*order changes.*nearby clue/s,
  );
  assert.equal(
    getAshfenDialogue("elder", "after-thornlord").text,
    "The bells are ringing below the old cathedral, child. The stair beneath the grave chapel has opened. Go there to begin Act III: the Drowned Cathedral.",
  );
});

test("quests track progress, claim exactly once, and persist in the run save", () => {
  let progress = normalizeAshfenQuestProgress(undefined);
  progress = recordAshfenQuestEvent(progress, "tomas");
  progress = recordAshfenQuestEvent(progress, "bone-archer");
  progress = recordAshfenQuestEvent(progress, "bone-archer");
  progress = recordAshfenQuestEvent(progress, "bone-archer");
  progress = recordAshfenQuestEvent(progress, "shrine");
  progress = recordAshfenQuestEvent(progress, "shrine");
  progress = recordAshfenQuestEvent(progress, "shrine");
  progress = recordAshfenQuestEvent(progress, "cathedral");
  progress = recordAshfenQuestEvent(progress, "warlock");
  progress = recordAshfenQuestEvent(progress, "reaper");
  progress.acceptedQuestIds = ["main-relic"];
  assert.equal(getAshfenQuestEntries(progress).find((quest) => quest.id === "tomas")?.complete, true);
  assert.equal(claimAshfenQuest(progress, "tomas")?.claimed.tomas, true);
  assert.equal(claimAshfenQuest(claimAshfenQuest(progress, "tomas")!, "tomas"), null);
  assert.equal(claimAshfenQuest(progress, "archers")?.claimed.archers, true);
  assert.equal(claimAshfenQuest(progress, "shrines")?.claimed.shrines, true);
  const actThree = getAshfenQuestEntries(progress);
  assert.deepEqual(
    actThree.slice(4, 7).map(({ title, complete, reward }) => ({ title, complete, reward })),
    [
      { title: "Enter the Drowned Cathedral", complete: true, reward: "Story progress" },
      { title: "Silence the Warlock", complete: true, reward: "Story progress" },
      { title: "Defeat the Reaper", complete: true, reward: "The true ending" },
    ],
  );
  const loaded = restoreAshfenHubSave({
    villageHubVersion: 1,
    villageOpen: true,
    ashfenQuests: progress,
    villageBlessingPending: true,
  });
  assert.deepEqual(loaded.ashfenQuests, progress);
  assert.deepEqual(
    normalizeAshfenQuestProgress({ acceptedQuestIds: ["seal", "", 3, "seal"] }).acceptedQuestIds,
    ["seal"],
  );
  assert.equal(loaded.villageBlessingPending, true);
});

test("the Wilds hunt counts five mixed Wilds species and claims only once", () => {
  let progress = normalizeAshfenQuestProgress({
    wildsMonstersKilled: 0,
    claimed: { wildsHunt: false },
  });
  for (const kind of ["boar", "wolf", "ogre", "wisp", "boar"]) {
    progress = recordAshfenWildsMonsterKill(progress, kind);
  }
  assert.equal(progress.wildsMonstersKilled, 5);
  assert.equal(
    getAshfenQuestEntries(progress).find((quest) => quest.id === "wilds-hunt")?.complete,
    true,
  );
  assert.equal(claimAshfenQuest(progress, "wilds-hunt")?.claimed.wildsHunt, true);
  assert.equal(
    claimAshfenQuest(claimAshfenQuest(progress, "wilds-hunt")!, "wilds-hunt"),
    null,
  );
  assert.equal(recordAshfenWildsMonsterKill(progress, "skeleton").wildsMonstersKilled, 5);
});

test("legacy saves without hub or quest fields load with hub disabled and empty quest progress", () => {
  const loaded = restoreAshfenHubSave({ depth: 4, gold: 55 });
  assert.equal(loaded.enabled, false);
  assert.equal(loaded.villageOpen, false);
  assert.equal(loaded.villageNextDepth, null);
  assert.deepEqual(loaded.ashfenQuests, EMPTY_ASHFEN_QUEST_PROGRESS);
});

test("village merchant replaces dungeon merchants only on new hub runs", () => {
  assert.equal(shouldGenerateDungeonMerchant(ASHFEN_HUB_SAVE_VERSION), false);
  assert.equal(shouldGenerateDungeonMerchant(undefined), true);
  assert.equal(shouldGenerateDungeonMerchant(0), true);
});

test("Smith rerolls only selected rare gear in the new hub, while legacy shop rerolls remain", () => {
  assert.equal(canRerollAtSmith(true, 1, "smith", false), true);
  assert.equal(canRerollAtSmith(false, 1, "smith", false), false);
  assert.equal(canRerollAtSmith(true, 1, "merchant", true), false);
  assert.equal(canRerollAtSmith(true, undefined, null, true), true);
});

test("Sister's free healing fills HP and the paid blessing preserves the next-floor state", () => {
  assert.equal(sisterHeal(12, 44), 44);
  assert.equal(sisterHeal(50, 44), 50);
  assert.deepEqual(sisterBlessingPurchase(200, 120), {
    purchased: true,
    gold: 80,
    blessingPending: true,
  });
  assert.deepEqual(sisterBlessingPurchase(90, 120), {
    purchased: false,
    gold: 90,
    blessingPending: false,
  });
});

test("Continue keeps a saved hub screen and legacy saves do not enter Ashfen", () => {
  const village = restoreAshfenHubSave({
    villageHubVersion: 1,
    villageOpen: true,
    villageNextDepth: 5,
    villageMerchantStock: [],
  });
  assert.equal(village.enabled, true);
  assert.equal(village.villageOpen, true);
  assert.equal(village.villageNextDepth, 5);
  assert.equal(restoreAshfenHubSave({ mapCatalogVersion: 6, depth: 5 }).enabled, false);
});

test("Tomas appears deterministically on D1-D3 only at a walkable non-stair tile", () => {
  const level = {
    w: 10,
    h: 10,
    tiles: new Uint8Array(100).fill(0),
    spawn: { x: 2, y: 2 },
    stairs: { x: 8, y: 8 },
  };
  const first = createTomasSpawn(level, 2, 12345);
  assert.deepEqual(first, createTomasSpawn(level, 2, 12345));
  assert.ok(first);
  assert.notDeepEqual(first, level.spawn);
  assert.notDeepEqual(first, level.stairs);
  assert.equal(createTomasSpawn(level, 4, 12345), null);
});
