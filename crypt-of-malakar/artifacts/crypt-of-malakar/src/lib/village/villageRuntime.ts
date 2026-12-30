import {
  ASHFEN_HUB_SAVE_VERSION,
  bossPortalDestination,
  claimAshfenQuest,
  createTomasSpawn,
  getAshfenDialogue,
  getAshfenOnboardingProgress,
  getAshfenSmithOnboardingDialogue,
  getAshfenTowerBlockedMessage,
  normalizeAshfenQuestProgress,
  recordAshfenQuestEvent,
  recordAshfenWildsMonsterKill,
  resolveVillageGate,
  sisterBlessingPurchase,
  sisterHeal,
  type AshfenQuestEvent,
  type VillageMarkerId,
} from "../ashfenVillage";
import {
  getFinalDepthForLayout,
  NEW_AREA_LAYOUT_VERSION,
  TELEPORT_PIT_LAYOUT_VERSION,
} from "../areaDefinitions";
import { getStoryStage } from "../storyProgress";
import { markUnseenQuestUpdate } from "./questPresentation";
import {
  ASHFEN_LANDMARKS,
  getAshfenVillagers,
  getAshfenLandmarkDialogue,
  getAshfenTargetAction,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  findNearbyAshfenTarget,
  type AshfenLandmarkId,
} from "../ashfenWalkableVillage";
import type { BossFloorStage } from "../bossFloorFlow";

/** Returns the bell-tower destination only while the new-layout south road is open. */
export function getAshfenSouthRoadDestination(state: any): number | null {
  if (
    state?.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION ||
    state?.walkableVillageVersion !== ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION ||
    (state?.mapCatalogVersion ?? 0) < TELEPORT_PIT_LAYOUT_VERSION
  ) return null;

  const quests = normalizeAshfenQuestProgress(state.ashfenQuests);
  if (!quests.malakarDefeated || quests.thornlordDefeated) return null;
  if (!quests.wildsBriefingHeard) return null;

  const route = resolveVillageGate(
    Number.isInteger(state.villageNextDepth) ? state.villageNextDepth : null,
    Boolean(state.villageVictoryPending),
  );
  return route.kind === "floor" && route.depth >= 5 && route.depth <= 8
    ? route.depth
    : null;
}

export function getAshfenSouthRoadPromptText(state: any): string | null {
  const destination = getAshfenSouthRoadDestination(state);
  return destination === null
    ? null
    : `Travel south into the Wilds (D${destination})? ATK: go · ▲: stay`;
}

/** Short, actionable directions for players arriving in Ashfen. */
export function getAshfenArrivalGuide(state: any): string | null {
  const destination = getAshfenSouthRoadDestination(state);
  const quests = normalizeAshfenQuestProgress(state?.ashfenQuests);
  const onboarding = getAshfenOnboardingProgress(state);
  if (quests.reaperDefeated) {
    return "THE BELLS ARE SILENT. THE DROWNED CATHEDRAL REMAINS OPEN.";
  }
  if (quests.thornlordDefeated) {
    return quests.cathedralBriefingHeard
      ? "NEXT: GRAVE CHAPEL STAIR TO ACT III (D9). BELLWATER IS EAST."
      : "NEXT: TALK TO ELDER MAREN. BELLWATER IS EAST.";
  }
  if (quests.malakarDefeated) {
    if (!quests.wildsBriefingHeard) {
      return "NEXT: SPEAK WITH THE WARDEN'S GHOST AT THE WELL.";
    }
    return destination === null
      ? "NEXT: THE WILDS ARE OPEN. CHECK THE SOUTH ROAD SIGN."
      : `NEXT: WALK SOUTH TO ENTER THE WILDS (D${destination}).`;
  }
  if (!onboarding.elderSpokenTo) return "START: TALK TO ELDER MAREN.";
  if (!onboarding.classChosen) {
    return "NEXT: SPEAK TO SMITH BRANNOCH TO CHOOSE YOUR CLASS.";
  }
  if (quests.thornlordDefeated && !quests.cathedralBriefingHeard) {
    return "NEXT: TALK TO ELDER MAREN ABOUT THE FLOODED STAIR.";
  }
  return "NEXT: DESCEND BENEATH THE BELL TOWER.";
}

export type AshfenStoryGuideTarget = {
  id: "elder" | "smith" | "ghost" | "bellTower" | "wildsSign" | "graveChapel";
  x: number;
  y: number;
};

/** The persistent world marker points to the next required story step. */
export function getAshfenStoryGuideTarget(state: any): AshfenStoryGuideTarget | null {
  if (!state?.villageOpen || !state?.walkableVillage || state.villageTownId === "bellwater") return null;
  const quests = normalizeAshfenQuestProgress(state.ashfenQuests);
  const onboarding = getAshfenOnboardingProgress(state);
  let id: AshfenStoryGuideTarget["id"];

  if (quests.reaperDefeated) return null;
  if (quests.thornlordDefeated && !quests.cathedralBriefingHeard) id = "elder";
  else if (quests.thornlordDefeated) id = "graveChapel";
  else if (quests.malakarDefeated && !quests.wildsBriefingHeard) id = "ghost";
  else if (!onboarding.elderSpokenTo) id = "elder";
  else if (!onboarding.classChosen) id = "smith";
  else if (quests.malakarDefeated && !quests.thornlordDefeated) id = "wildsSign";
  else id = "bellTower";

  if (id === "elder" || id === "smith" || id === "ghost") {
    const villager = getAshfenVillagers(
      state.walkableVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    ).find((entry) => entry.id === id);
    return villager ? { id, x: villager.x, y: villager.y } : null;
  }

  // The named landmarks belong to the painted village map. Older map layouts
  // retain their existing text guidance rather than pointing at wrong coords.
  if (state.walkableVillageVersion !== ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION) return null;
  const landmark = ASHFEN_LANDMARKS.find((entry) => entry.id === id);
  return landmark ? { id, x: landmark.x, y: landmark.y } : null;
}

/** Opens the south-road prompt once the player walks beyond the painted road. */
export function openAshfenSouthRoadPrompt(state: any): number | null {
  const destination = getAshfenSouthRoadDestination(state);
  if (
    destination === null ||
    !state?.villageOpen ||
    !state?.walkableVillage ||
    state.hero?.y <= 253 ||
    state.villagePromptOpen
  ) return null;
  state.villagePromptOpen = true;
  state.villageConversationOpen = true;
  state.villageActionLatch = false;
  return destination;
}

/** Cancels the transient south-road prompt without changing saved progression. */
export function cancelAshfenSouthRoadPrompt(state: any): boolean {
  if (!state?.villagePromptOpen || !state?.hero) return false;
  state.hero.y = 247.7;
  state.villagePromptOpen = false;
  state.villageConversationOpen = false;
  state.villageActionLatch = false;
  return true;
}

export function recordVillageQuestEvent(state: any, event: AshfenQuestEvent) {
  if (state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION) return;
  const previous = normalizeAshfenQuestProgress(state.ashfenQuests);
  const updated = recordAshfenQuestEvent(previous, event);
  if (JSON.stringify(previous) !== JSON.stringify(updated)) {
    markUnseenQuestUpdate(state);
  }
  state.ashfenQuests = updated;
  state.savePending = true;
}

export function recordStoryNpcConversation(
  state: any,
  marker: Exclude<VillageMarkerId, "crypt">,
): boolean {
  const progress = normalizeAshfenQuestProgress(state?.ashfenQuests);
  const event = marker === "ghost" && progress.malakarDefeated && !progress.wildsBriefingHeard
    ? "wilds-briefing"
    : marker === "elder" && progress.thornlordDefeated && !progress.cathedralBriefingHeard
      ? "cathedral-briefing"
      : null;
  if (!event) return false;
  recordVillageQuestEvent(state, event);
  return true;
}

export function recordVillageWildsMonsterKill(state: any, enemyKind: string) {
  if (state?.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION) return false;
  const previous = normalizeAshfenQuestProgress(state.ashfenQuests);
  const updated = recordAshfenWildsMonsterKill(previous, enemyKind);
  if (updated.wildsMonstersKilled === previous.wildsMonstersKilled) return false;
  state.ashfenQuests = updated;
  markUnseenQuestUpdate(state);
  state.savePending = true;
  return true;
}

export function ensureTomasSpawn(state: any) {
  if (
    state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION ||
    state.depth < 1 ||
    state.depth > 3 ||
    normalizeAshfenQuestProgress(state.ashfenQuests).tomasFound
  ) return;
  state.tomasPositions ??= {};
  const key = String(state.depth);
  const saved = state.tomasPositions[key];
  if (
    saved &&
    Number.isInteger(saved.x) &&
    Number.isInteger(saved.y) &&
    saved.x >= 0 &&
    saved.x < state.level.w &&
    saved.y >= 0 &&
    saved.y < state.level.h &&
    (state.level.tiles[saved.y * state.level.w + saved.x] === 0 ||
      state.level.tiles[saved.y * state.level.w + saved.x] === 3)
  ) return;
  state.tomasPositions[key] = createTomasSpawn(state.level, state.depth, state.seed);
}

export function tryCompleteTomasEncounter(state: any, tileSize: number) {
  const position = state.tomasPositions?.[String(state.depth)];
  if (
    !position ||
    state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION ||
    (state.mapCatalogVersion ?? 0) >= TELEPORT_PIT_LAYOUT_VERSION ||
    normalizeAshfenQuestProgress(state.ashfenQuests).tomasFound ||
    Math.hypot(
      state.hero.x - (position.x * tileSize + tileSize / 2),
      state.hero.y - (position.y * tileSize + tileSize / 2),
    ) >= 18
  ) return false;
  recordVillageQuestEvent(state, "tomas");
  state.msg = "Tomas: The bells rang by themselves. I heard them from the crypt road.";
  state.msgT = 3;
  return true;
}

export function isNearTomas(state: any, tileSize: number, range = tileSize * 1.35) {
  const position = state?.tomasPositions?.[String(state.depth)];
  if (
    !position ||
    state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION ||
    (state.mapCatalogVersion ?? 0) < TELEPORT_PIT_LAYOUT_VERSION ||
    normalizeAshfenQuestProgress(state.ashfenQuests).tomasFound
  ) return false;
  return Math.hypot(
    state.hero.x - (position.x * tileSize + tileSize / 2),
    state.hero.y - (position.y * tileSize + tileSize / 2),
  ) < range;
}

export function completeTomasDialogue(state: any) {
  if (!state?.nearbyTomas || normalizeAshfenQuestProgress(state.ashfenQuests).tomasFound) {
    return false;
  }
  recordVillageQuestEvent(state, "tomas");
  state.nearbyTomas = false;
  state.tomasDialogueOpen = false;
  state.msg = "TOMAS FOUND — RETURN TO ELDER MAREN";
  state.msgT = 2;
  return true;
}

export type VillageAction =
  | { kind: "none" }
  | { kind: "dismiss-arrival" }
  | { kind: "continue-dialogue" }
  | { kind: "blocked-tower"; text: string }
  | { kind: "crypt-prompt" }
  | { kind: "crafting" }
  | { kind: "landmark-dialogue"; targetId: AshfenLandmarkId; speaker: string; text: string }
  | { kind: "talk"; marker: Exclude<VillageMarkerId, "crypt">; speaker: string; text: string };

export function tickVillageRuntime(state: any, dt: number, actionDown: boolean) {
  state.nearbyPuzzleControl = null;
  state.nearbyPuzzleClue = null;
  state.nearbyMalakarSeal = false;
  const nearestTarget = findNearbyAshfenTarget(
    state.hero.x,
    state.hero.y,
    Boolean(state.ashfenQuests?.malakarDefeated),
    undefined,
    state.walkableVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  );
  state.nearbyVillageTarget = nearestTarget;
  const arrivalWasActive = state.villageArrivalT > 0;
  let arrivalEnded = false;
  if (state.villageArrivalT > 0) {
    state.villageArrivalT = Math.max(0, state.villageArrivalT - dt);
    arrivalEnded = state.villageArrivalT === 0;
  }
  state.msgT = Math.max(0, state.msgT - dt);
  let actionRequested = false;
  if (!actionDown) state.villageActionLatch = false;
  else if (!state.villageActionLatch) {
    state.villageActionLatch = true;
    actionRequested = true;
  }
  return { arrivalWasActive, arrivalEnded, actionRequested };
}

export function resolveVillageAction(
  state: any,
  arrivalWasActive = false,
): VillageAction {
  if (!state?.villageOpen || !state.walkableVillage) return { kind: "none" };
  if (arrivalWasActive || state.villageArrivalT > 0) {
    state.villageArrivalT = 0;
    return { kind: "dismiss-arrival" };
  }
  if (state.villageConversationOpen || state.villagePromptOpen) {
    return { kind: "continue-dialogue" };
  }
  const target = findNearbyAshfenTarget(
    state.hero.x,
    state.hero.y,
    Boolean(state.ashfenQuests?.malakarDefeated),
    undefined,
    state.walkableVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  );
  state.nearbyVillageTarget = target;
  if (target === "crypt" || target === "bellTower") {
    const blockedMessage = getAshfenTowerBlockedMessage(state);
    if (blockedMessage) {
      state.villagePromptOpen = false;
      state.villageConversationOpen = false;
      state.msg = blockedMessage;
      state.msgT = 2.5;
      return { kind: "blocked-tower", text: blockedMessage };
    }
    state.villagePromptOpen = true;
    return { kind: "crypt-prompt" };
  }
  if (!target) return { kind: "none" };
  if (target === "craftingBench") {
    state.villageConversationOpen = true;
    state.villageService = "crafting";
    return { kind: "crafting" };
  }
  const progress = normalizeAshfenQuestProgress(state.ashfenQuests);
  if (target !== "elder" && target !== "sister" && target !== "smith" &&
    target !== "merchant" && target !== "ghost") {
    const dialogue = getAshfenLandmarkDialogue(target, {
      tomasFound: progress.tomasFound,
      malakarDefeated: progress.malakarDefeated,
      wildsBriefingHeard: progress.wildsBriefingHeard,
      thornlordDefeated: progress.thornlordDefeated,
      cathedralBriefingHeard: progress.cathedralBriefingHeard,
      southRoadOpen: getAshfenSouthRoadDestination(state) !== null,
    });
    if (!dialogue) return { kind: "none" };
    if (
      target === "graveChapel" &&
      progress.thornlordDefeated &&
      progress.cathedralBriefingHeard
    ) {
      state.villagePromptOpen = true;
      return { kind: "crypt-prompt" };
    }
    state.villageConversationOpen = true;
    return { kind: "landmark-dialogue", targetId: target, ...dialogue };
  }
  const marker = target as Exclude<VillageMarkerId, "crypt">;
  if (marker === "ghost" && !progress.malakarDefeated) return { kind: "none" };
  state.villageConversationOpen = true;
  const isNewStoryRun =
    state.villageHubVersion === ASHFEN_HUB_SAVE_VERSION &&
    (state.mapCatalogVersion ?? 0) >= TELEPORT_PIT_LAYOUT_VERSION;
  const stage = getStoryStage(state.storyProgress, progress, isNewStoryRun);
  const dialogue = marker === "smith"
    ? getAshfenSmithOnboardingDialogue(state) ?? getAshfenDialogue(marker, stage)
    : getAshfenDialogue(marker, stage);
  return { kind: "talk", marker, speaker: dialogue.speaker, text: dialogue.text };
}

export function villageDialogueNext(
  marker: VillageMarkerId,
  dialogueDone: boolean,
):
  | "open-quest-log"
  | "show-elder-again"
  | "ghost-again"
  | "close"
  | "smith"
  | "sister"
  | "merchant"
  | "crypt" {
  if (marker === "elder") return dialogueDone ? "close" : "open-quest-log";
  if (marker === "ghost") return dialogueDone ? "close" : "ghost-again";
  if (marker === "smith") return "smith";
  if (marker === "sister") return "sister";
  if (marker === "merchant") return "merchant";
  return "crypt";
}

export function resolveVillageGateState(
  state: any,
  tileSize: number,
  travelToFloor: (state: any, depth: number) => void,
) {
  const enteringFromVillage = Boolean(state.villageOpen);
  const act3Unlocked =
    getFinalDepthForLayout(state.mapCatalogVersion ?? 0) > 8 &&
    normalizeAshfenQuestProgress(state.ashfenQuests).thornlordDefeated;
  const restoredNextDepth = Number.isInteger(state.villageNextDepth)
    ? state.villageNextDepth
    : act3Unlocked
      ? 9
      : null;
  const route = resolveVillageGate(
    act3Unlocked ? Math.max(9, restoredNextDepth ?? 9) : restoredNextDepth,
    act3Unlocked ? false : Boolean(state.villageVictoryPending),
  );
  const story = normalizeAshfenQuestProgress(state.ashfenQuests);
  const needsWildsBriefing =
    route.kind === "floor" &&
    route.depth >= 5 &&
    route.depth <= 8 &&
    story.malakarDefeated &&
    !story.thornlordDefeated &&
    !story.wildsBriefingHeard;
  const needsCathedralBriefing =
    route.kind === "floor" &&
    route.depth >= 9 &&
    act3Unlocked &&
    !story.cathedralBriefingHeard;
  if (needsWildsBriefing || needsCathedralBriefing) {
    state.msg = needsWildsBriefing
      ? "Speak with the Warden's Ghost to open the south road."
      : "Speak with Elder Maren to open the flooded stair.";
    state.msgT = 3;
    state.villagePromptOpen = false;
    return { kind: "blocked" as const };
  }
  state.villagePromptOpen = false;
  state.villageConversationOpen = false;
  if (route.kind === "victory") {
    if (
      state.villageHubVersion === ASHFEN_HUB_SAVE_VERSION &&
      (state.mapCatalogVersion ?? 0) >= TELEPORT_PIT_LAYOUT_VERSION
    ) {
      state.msg = "The flooded stair remains sealed until the Thornlord falls.";
      state.msgT = 3;
      state.villagePromptOpen = false;
      return { kind: "blocked" as const };
    }
    state.villageOpen = false;
    state.completed = true;
    return { kind: "victory" as const };
  }
  state.villageNextDepth = null;
  state.villageVictoryPending = false;
  if (route.depth === state.depth && !enteringFromVillage) {
    const arrival = state.level.spawn;
    state.hero.x = arrival.x * tileSize + tileSize / 2;
    state.hero.y = arrival.y * tileSize + tileSize / 2;
    state.travelArrivalIndex = arrival.y * state.level.w + arrival.x;
  } else {
    travelToFloor(state, route.depth);
  }
  if (state.villageBlessingPending) {
    state.hero.floorBlessingDepth = state.depth;
    state.hero.floorBlessingType = "swift";
    state.villageBlessingPending = false;
    state.msg = "BLESSED — +20% SPEED THIS FLOOR";
    state.msgT = 2;
  }
  state.villageOpen = false;
  state.villageService = null;
  return { kind: "entered" as const, depth: route.depth };
}

export function openVillageMerchantState(
  state: any,
  rollStock: (depth: number, classId?: any, mapCatalogVersion?: number) => any[],
) {
  if (!state || state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION) return false;
  state.villageService = "merchant";
  if (!Array.isArray(state.villageMerchantStock)) {
    state.villageMerchantStock = rollStock(
      state.depth, state.hero.classId, state.mapCatalogVersion,
    );
  }
  state.shop = { stock: state.villageMerchantStock };
  state.shopTile = -2;
  return true;
}

export type VillageQuestRewardResult =
  | { kind: "unavailable" }
  | { kind: "inventory-space-required" }
  | { kind: "bag-full" }
  | { kind: "gold" | "gear" | "blessing" };

export function claimVillageQuestReward(
  state: any,
  id: string,
  dependencies: {
    canReceive: (hero: any, id: string) => boolean;
    grantInventory: (input: any) => { kind: "bag-full" | "gold" | "gear" } | null;
    random: () => number;
  },
): VillageQuestRewardResult {
  if (!state || state.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION) {
    return { kind: "unavailable" };
  }
  if (!dependencies.canReceive(state.hero, id)) return { kind: "inventory-space-required" };
  const progress = claimAshfenQuest(state.ashfenQuests, id);
  if (!progress) return { kind: "unavailable" };
  state.ashfenQuests = progress;
  if (id === "tomas" || id === "archers" || id === "wilds-hunt") {
    const reward = dependencies.grantInventory({
      hero: state.hero,
      questId: id,
      depth: state.villageNextDepth ?? state.depth,
      classId: state.hero.classId,
      mapCatalogVersion: state.mapCatalogVersion,
      random: dependencies.random,
    });
    if (!reward || reward.kind === "bag-full") return { kind: "bag-full" };
    return { kind: reward.kind };
  }
  if (id === "shrines") {
    state.villageBlessingPending = true;
    return { kind: "blessing" };
  }
  return { kind: "unavailable" };
}

export function healAtVillageSister(state: any, maxHp: number) {
  if (!state) return false;
  state.hero.hp = sisterHeal(state.hero.hp, maxHp);
  state.msg = "SISTER ILSE RESTORED YOUR HEALTH";
  state.msgT = 2;
  state.villageConversationOpen = false;
  return true;
}

export function buyVillageBlessingState(state: any, cost: number) {
  if (!state) return { purchased: false as const, shortBy: 0 };
  const purchase = sisterBlessingPurchase(state.hero.gold, cost);
  if (!purchase.purchased) {
    return { purchased: false as const, shortBy: cost - state.hero.gold };
  }
  state.hero.gold = purchase.gold;
  state.villageBlessingPending = purchase.blessingPending;
  state.msg = "BLESSING READY FOR THE NEXT FLOOR";
  state.msgT = 2;
  state.villageConversationOpen = false;
  return { purchased: true as const, shortBy: 0 };
}

export function returnFromBossToVillage(
  state: any,
  bossKind: "malakar" | "thornlord" | "reaper",
  walkableVillage: boolean,
  dependencies: {
    storeFloorSnapshot: (state: any, stage: BossFloorStage) => void;
    createVillageLevel: () => any;
    spawn: { x: number; y: number };
    arrivalPosition?: { x: number; y: number };
    tileSize: number;
    viewWidth: number;
    viewHeight: number;
  },
) {
  const legacyThornlordVictory =
    bossKind === "thornlord" &&
    (state.mapCatalogVersion ?? 0) < NEW_AREA_LAYOUT_VERSION;
  const destination = legacyThornlordVictory
    ? { nextDepth: null, victoryPending: true }
    : bossPortalDestination(bossKind);
  dependencies.storeFloorSnapshot(state, "arena");
  state.villageNextDepth = destination.nextDepth;
  state.villageVictoryPending = destination.victoryPending;
  state.villageOpen = true;
  state.villageService = null;
  state.shop = null;
  state.shopTile = -1;
  if (walkableVillage) {
    state.villageArrivalT = 3;
    state.msg = "";
    state.msgT = 0;
    state.villageConversationOpen = false;
    state.villagePromptOpen = false;
    state.nearbyVillageTarget = null;
    state.level = dependencies.createVillageLevel();
    state.enemies = [];
    state.shots = [];
    state.loot = [];
    state.bossAlive = false;
    state.explored = new Uint8Array(state.level.w * state.level.h).fill(1);
    const paintedMap = state.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
    if (paintedMap && dependencies.arrivalPosition) {
      state.hero.x = dependencies.arrivalPosition.x;
      state.hero.y = dependencies.arrivalPosition.y;
      state.hero.dir = "down";
    } else {
      state.hero.x = dependencies.spawn.x * dependencies.tileSize + dependencies.tileSize / 2;
      state.hero.y = dependencies.spawn.y * dependencies.tileSize + dependencies.tileSize / 2;
    }
    state.travelArrivalIndex = -1;
    if (paintedMap) {
      const worldWidth = 384;
      const worldHeight = 258;
      state.cam.x = Math.max(0, Math.min(
        worldWidth - dependencies.viewWidth,
        state.hero.x - dependencies.viewWidth / 2,
      ));
      state.cam.y = Math.max(0, Math.min(
        worldHeight - dependencies.viewHeight,
        state.hero.y - dependencies.viewHeight / 2,
      ));
    } else {
      state.cam.x = Math.max(0, state.hero.x - dependencies.viewWidth / 2);
      state.cam.y = Math.max(0, state.hero.y - dependencies.viewHeight / 2);
    }
  }
  state.msg = bossKind === "malakar"
    ? "ASHFEN — THE WILDS WAIT"
    : bossKind === "reaper"
      ? "ASHFEN AT DAWN"
      : "ASHFEN — THE CATHEDRAL STANDS SILENT";
  state.msgT = 2;
  return { kind: walkableVillage ? "walkable" as const : "marker" as const };
}
