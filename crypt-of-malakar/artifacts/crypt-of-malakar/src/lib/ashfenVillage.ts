import { NEW_AREA_LAYOUT_VERSION } from "./areaDefinitions";

export const ASHFEN_HUB_SAVE_VERSION = 1;
export const ASHFEN_VILLAGE_NPCS = [
  "elder",
  "sister",
  "smith",
  "merchant",
  "ghost",
  "crypt",
] as const;
export type VillageMarkerId = (typeof ASHFEN_VILLAGE_NPCS)[number];

export const ASHFEN_DIALOGUE: Record<
  Exclude<VillageMarkerId, "crypt">,
  { speaker: string; text: string }
> = {
  elder: {
    speaker: "ELDER MAREN",
    text: "The bells rang again last night. The seal grows weaker every hour. Child — bring me a relic from the crypt before the seal breaks on its own.",
  },
  smith: {
    speaker: "SMITH BRANNOCH",
    text: "Bring me rare steel and gold, and I'll hammer new runes into it. 80 gold a reroll. Fair price for staying alive.",
  },
  sister: {
    speaker: "SISTER ILSE",
    text: "Rest here, and I'll mend your wounds. For 120 gold, the old gods may even bless your blade.",
  },
  merchant: {
    speaker: "THE MERCHANT",
    text: "Potions, steel, curios. Buy or sell, traveller. ...And don't ask where I was before Ashfen. Some doors are better left sealed.",
  },
  ghost: {
    speaker: "THE WARDEN'S GHOST",
    text: "You broke the seal. Malakar is gone, yes... but feel the forest. It is still dying. Did they ever tell you why the seal needed the Wilds?",
  },
};

export const ASHFEN_PROGRESS_DIALOGUE: Record<
  "after-malakar" | "after-thornlord" | "after-reaper",
  Record<Exclude<VillageMarkerId, "crypt">, { speaker: string; text: string }>
> = {
  "after-malakar": {
    elder: {
      speaker: "ELDER MAREN",
      text: "The bells fell silent when the seal broke, but silence is not peace. The Wilds still wither, and the Warden's roots reach beyond the crypt. Follow them, child. They may know what the seal was truly holding. If you find a sealed path, watch for three marks: Sun, Eye, and Moon. Their order changes from gate to gate; read the nearby clue, then follow it. The roots guard what remains.",
    },
    smith: {
      speaker: "SMITH BRANNOCH",
      text: "Malakar's steel is cold as grave dirt. Bring me more of it, I'll make it sing.",
    },
    sister: {
      speaker: "SISTER ILSE",
      text: "The shrines feel... thinner since the seal broke. Pray while you still can.",
    },
    merchant: {
      speaker: "THE MERCHANT",
      text: "The Wilds, is it? Then you'll want sharper steel. And perhaps... a lantern that sees through rot. For a price, of course.",
    },
    ghost: {
      speaker: "THE WARDEN'S GHOST",
      text: "You broke the seal. Malakar is gone, yes... but feel the forest. It is still dying. Go into the Wilds. Find what is left of me.",
    },
  },
  "after-thornlord": {
    elder: {
      speaker: "ELDER MAREN",
      text: "The bells are ringing below the old cathedral, child. The stair beneath the grave chapel has opened. Go there to begin Act III: the Drowned Cathedral.",
    },
    smith: {
      speaker: "SMITH BRANNOCH",
      text: "The forest went quiet. Too quiet. Whatever you're chasing now, take my best work.",
    },
    sister: {
      speaker: "SISTER ILSE",
      text: "The lake has been cold for a hundred years. Now it's colder.",
    },
    merchant: {
      speaker: "THE MERCHANT",
      text: "The Drowned Cathedral? Ha. I know the way... I mean, I've heard stories.",
    },
    ghost: {
      speaker: "THE WARDEN'S GHOST",
      text: "The Reaper stirs below the cathedral. Malakar was only its servant. I will go with you when the flooded stair opens.",
    },
  },
  "after-reaper": {
    elder: {
      speaker: "ELDER MAREN",
      text: "The bells are silent, child. Ashfen owes its dawn to you.",
    },
    smith: {
      speaker: "SMITH BRANNOCH",
      text: "The cathedral is quiet at last. Come back if you need repairs.",
    },
    sister: {
      speaker: "SISTER ILSE",
      text: "The bells are silent. May the morning bring you peace.",
    },
    merchant: {
      speaker: "THE MERCHANT",
      text: "You returned from beneath the cathedral. I believe the bells stopped.",
    },
    ghost: {
      speaker: "THE WARDEN'S GHOST",
      text: "The Reaper is gone. The roots can sleep.",
    },
  },
};

export function getAshfenDialogue(
  marker: Exclude<VillageMarkerId, "crypt">,
  stage: "start" | "after-malakar" | "after-thornlord" | "after-reaper" = "start",
) {
  return stage === "start" ? ASHFEN_DIALOGUE[marker] : ASHFEN_PROGRESS_DIALOGUE[stage][marker];
}

export type AshfenOnboardingProgress = {
  elderSpokenTo: boolean;
  classChosen: boolean;
};

/**
 * Saves written before village onboarding existed already had a classId,
 * because class selection happened before the game started.
 */
export function getAshfenOnboardingProgress(value: any): AshfenOnboardingProgress {
  const classId = value?.classId ?? value?.hero?.classId;
  const legacyClassChosen = typeof classId === "string" && classId.length > 0;
  return {
    elderSpokenTo: typeof value?.elderSpokenTo === "boolean"
      ? value.elderSpokenTo
      : legacyClassChosen,
    classChosen: typeof value?.classChosen === "boolean"
      ? value.classChosen
      : legacyClassChosen,
  };
}

export function getAshfenSmithOnboardingDialogue(value: any) {
  const progress = getAshfenOnboardingProgress(value);
  if (progress.classChosen) return null;
  return progress.elderSpokenTo
    ? {
        speaker: "SMITH BRANNOCH",
        text: "So the elder sent you. Every hero needs a path — choose yours.",
      }
    : {
        speaker: "SMITH BRANNOCH",
        text: "Speak to Elder Maren first, child of Ashfen. Then come see me.",
      };
}

export function getAshfenTowerBlockedMessage(value: any): string | null {
  const progress = getAshfenOnboardingProgress(value);
  const story = normalizeAshfenQuestProgress(value?.ashfenQuests);
  if (!progress.elderSpokenTo) {
    return "The tower door is barred. Speak to Elder Maren first.";
  }
  if (!progress.classChosen) {
    return "The tower door is barred. Visit Smith Brannoch to choose your path.";
  }
  if (story.thornlordDefeated && !story.cathedralBriefingHeard) {
    return "The flooded stair waits. Speak with Elder Maren about the bells.";
  }
  if (story.malakarDefeated && !story.thornlordDefeated && !story.wildsBriefingHeard) {
    return "The south road stays sealed. Speak with the Warden's Ghost at the well.";
  }
  return null;
}

export const ASHFEN_GATE_TEXT = "The crypt of Malakar. Cold air breathes through the bars. ENTER?";
export const ASHFEN_POST_THORNLORD_GATE_TEXT = "A flooded stair descends beneath the old cathedral.";
export const TOMAS_TEXT =
  "The bells ring when the seal weakens. Three rang last night. Three! Tell the elder, please... she'll know what it means.";
export const ASHFEN_VILLAGE_ART_FILES = {
  background: "town-ashfen.jpg",
  elder: "portrait-elder.jpg",
  smith: "portrait-smith.jpg",
  sister: "portrait-sister.jpg",
  merchant: "portrait-merchant.jpg",
  ghost: "portrait-ghost.jpg",
} as const;

export async function preloadAshfenVillageImages(baseUrl: string) {
  const entries = Object.entries(ASHFEN_VILLAGE_ART_FILES);
  const loaded = await Promise.all(entries.map(([key, file]) =>
    new Promise<[string, boolean]>((resolve) => {
      const image = new Image();
      image.onload = () => resolve([key, true]);
      image.onerror = () => resolve([key, false]);
      image.src = `${baseUrl}${file}`;
    }),
  ));
  const result = Object.fromEntries(loaded);
  return {
    background: result.background === true,
    portraits: {
      elder: result.elder === true,
      smith: result.smith === true,
      sister: result.sister === true,
      merchant: result.merchant === true,
      ghost: result.ghost === true,
    },
  };
}

export type AshfenQuestProgress = {
  relicFound: boolean;
  malakarDefeated: boolean;
  wildsReached: boolean;
  wildsBriefingHeard: boolean;
  thornlordDefeated: boolean;
  cathedralBriefingHeard: boolean;
  drownedCathedralEntered: boolean;
  warlockSilenced: boolean;
  reaperDefeated: boolean;
  tomasFound: boolean;
  boneArchersKilled: number;
  wildsMonstersKilled: number;
  shrinesVisited: number;
  acceptedQuestIds: string[];
  claimedMaterialCommissionIds: string[];
  unlockedCraftingRecipeIds: string[];
  claimed: {
    tomas: boolean;
    archers: boolean;
    shrines: boolean;
    wildsHunt: boolean;
  };
};

export type AshfenQuestEvent =
  | "relic"
  | "malakar"
  | "wilds"
  | "wilds-briefing"
  | "thornlord"
  | "cathedral-briefing"
  | "cathedral"
  | "warlock"
  | "reaper"
  | "tomas"
  | "bone-archer"
  | "shrine";

export type AshfenQuestEntry = {
  id: string;
  title: string;
  detail: string;
  complete: boolean;
  claimed: boolean;
  reward: string;
  offerNpc?: "elder" | "smith" | "bellwater";
  turnInAtSmith?: boolean;
};

export const EMPTY_ASHFEN_QUEST_PROGRESS: AshfenQuestProgress = {
  relicFound: false,
  malakarDefeated: false,
  wildsReached: false,
  wildsBriefingHeard: false,
  thornlordDefeated: false,
  cathedralBriefingHeard: false,
  drownedCathedralEntered: false,
  warlockSilenced: false,
  reaperDefeated: false,
  tomasFound: false,
  boneArchersKilled: 0,
  wildsMonstersKilled: 0,
  shrinesVisited: 0,
  acceptedQuestIds: [],
  claimedMaterialCommissionIds: [],
  unlockedCraftingRecipeIds: [],
  claimed: { tomas: false, archers: false, shrines: false, wildsHunt: false },
};

export function normalizeAshfenQuestProgress(value: unknown): AshfenQuestProgress {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return structuredClone(EMPTY_ASHFEN_QUEST_PROGRESS);
  }
  const raw = value as Partial<AshfenQuestProgress>;
  const claimed = raw.claimed && typeof raw.claimed === "object"
    ? raw.claimed
    : EMPTY_ASHFEN_QUEST_PROGRESS.claimed;
  return {
    relicFound: raw.relicFound === true,
    malakarDefeated: raw.malakarDefeated === true,
    wildsReached: raw.wildsReached === true,
    wildsBriefingHeard: raw.wildsBriefingHeard === true,
    thornlordDefeated: raw.thornlordDefeated === true,
    cathedralBriefingHeard: raw.cathedralBriefingHeard === true,
    drownedCathedralEntered: raw.drownedCathedralEntered === true,
    warlockSilenced: raw.warlockSilenced === true,
    reaperDefeated: raw.reaperDefeated === true,
    tomasFound: raw.tomasFound === true,
    boneArchersKilled: Math.max(
      0,
      Math.min(999, Math.floor(Number.isFinite(raw.boneArchersKilled) ? Number(raw.boneArchersKilled) : 0)),
    ),
    wildsMonstersKilled: Math.max(
      0,
      Math.min(5, Math.floor(Number.isFinite(raw.wildsMonstersKilled) ? Number(raw.wildsMonstersKilled) : 0)),
    ),
    shrinesVisited: Math.max(
      0,
      Math.min(999, Math.floor(Number.isFinite(raw.shrinesVisited) ? Number(raw.shrinesVisited) : 0)),
    ),
    acceptedQuestIds: Array.isArray(raw.acceptedQuestIds)
      ? [...new Set(raw.acceptedQuestIds.filter((id): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 80,
        ))].slice(0, 32)
      : [],
    claimedMaterialCommissionIds: Array.isArray(raw.claimedMaterialCommissionIds)
      ? [...new Set(raw.claimedMaterialCommissionIds.filter((id): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 80,
        ))].slice(0, 16)
      : [],
    unlockedCraftingRecipeIds: Array.isArray(raw.unlockedCraftingRecipeIds)
      ? [...new Set(raw.unlockedCraftingRecipeIds.filter((id): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 80,
        ))].slice(0, 32)
      : [],
    claimed: {
      tomas: claimed.tomas === true,
      archers: claimed.archers === true,
      shrines: claimed.shrines === true,
      wildsHunt: claimed.wildsHunt === true,
    },
  };
}

export function recordAshfenQuestEvent(
  progress: AshfenQuestProgress,
  event: AshfenQuestEvent,
): AshfenQuestProgress {
  const next = normalizeAshfenQuestProgress(progress);
  if (event === "relic") next.relicFound = true;
  if (event === "malakar") next.malakarDefeated = true;
  if (event === "wilds") {
    next.wildsReached = true;
    next.wildsBriefingHeard = true;
  }
  if (event === "wilds-briefing") next.wildsBriefingHeard = true;
  if (event === "thornlord") next.thornlordDefeated = true;
  if (event === "cathedral-briefing") next.cathedralBriefingHeard = true;
  if (event === "cathedral") {
    next.drownedCathedralEntered = true;
    next.cathedralBriefingHeard = true;
  }
  if (event === "warlock") next.warlockSilenced = true;
  if (event === "reaper") next.reaperDefeated = true;
  if (event === "tomas") next.tomasFound = true;
  if (event === "bone-archer") next.boneArchersKilled = Math.min(999, next.boneArchersKilled + 1);
  if (event === "shrine") next.shrinesVisited = Math.min(999, next.shrinesVisited + 1);
  return next;
}

const WILDS_HUNT_ENEMIES = new Set(["wolf", "wisp", "ogre", "boar"]);

/** Counts any regular Wilds species toward the Elder's mixed-monster hunt. */
export function recordAshfenWildsMonsterKill(
  progress: AshfenQuestProgress,
  enemyKind: string,
): AshfenQuestProgress {
  const next = normalizeAshfenQuestProgress(progress);
  if (WILDS_HUNT_ENEMIES.has(enemyKind)) {
    next.wildsMonstersKilled = Math.min(5, next.wildsMonstersKilled + 1);
  }
  return next;
}

export function getAshfenQuestEntries(progress: AshfenQuestProgress): AshfenQuestEntry[] {
  const p = normalizeAshfenQuestProgress(progress);
  return [
    { id: "main-relic", title: "Find an Ancient Relic", detail: "Find an Ancient Relic (D2)", complete: p.relicFound, claimed: true, reward: "Story progress" },
    { id: "main-seal", title: "Break Malakar's seal", detail: "Break Malakar's seal (D4)", complete: p.malakarDefeated, claimed: true, reward: "Story progress" },
    { id: "main-wilds", title: "Reach the dying Wilds", detail: p.wildsBriefingHeard ? "Enter the dying Wilds (D5)" : "Speak to the Warden's Ghost to open the south road", complete: p.wildsReached, claimed: true, reward: "Story progress" },
    { id: "main-thornlord", title: "Defeat the Thornlord", detail: "Defeat the Thornlord (D8)", complete: p.thornlordDefeated, claimed: true, reward: "Story progress" },
    { id: "main-cathedral", title: "Enter the Drowned Cathedral", detail: p.cathedralBriefingHeard ? "Descend to the Drowned Cathedral (D9)" : "Speak to Elder Maren to open the flooded stair", complete: p.drownedCathedralEntered, claimed: true, reward: "Story progress" },
    { id: "main-warlock", title: "Silence the Warlock", detail: "Silence the Warlock (D10)", complete: p.warlockSilenced, claimed: true, reward: "Story progress" },
    { id: "main-reaper", title: "Defeat the Reaper", detail: "Defeat the Reaper (D12)", complete: p.reaperDefeated, claimed: true, reward: "The true ending" },
    { id: "tomas", title: "The silent bell", detail: "Find Tomas the bell-ringer (D1–D3)", complete: p.tomasFound, claimed: p.claimed.tomas, reward: "150 gold" },
    { id: "archers", title: "Bone collector", detail: `Kill 3 Bone Archers (${Math.min(3, p.boneArchersKilled)}/3)`, complete: p.boneArchersKilled >= 3, claimed: p.claimed.archers, reward: "One rare class item" },
    { id: "shrines", title: "Shrine pilgrim", detail: `Pray at 3 shrines (${Math.min(3, p.shrinesVisited)}/3)`, complete: p.shrinesVisited >= 3, claimed: p.claimed.shrines, reward: "One free floor blessing" },
    { id: "wilds-hunt", title: "A Wilder Hunt", detail: `Defeat any 5 Wilds monsters (${p.wildsMonstersKilled}/5)`, complete: p.wildsMonstersKilled >= 5, claimed: p.claimed.wildsHunt, reward: "200 gold" },
  ];
}

export type AshfenClaim = "tomas" | "archers" | "shrines" | "wilds-hunt";

export function claimAshfenQuest(
  progress: AshfenQuestProgress,
  id: string,
): AshfenQuestProgress | null {
  const p = normalizeAshfenQuestProgress(progress);
  const allowed: Record<AshfenClaim, boolean> = {
    tomas: p.tomasFound && !p.claimed.tomas,
    archers: p.boneArchersKilled >= 3 && !p.claimed.archers,
    shrines: p.shrinesVisited >= 3 && !p.claimed.shrines,
    "wilds-hunt": p.wildsMonstersKilled >= 5 && !p.claimed.wildsHunt,
  };
  if (!(id in allowed) || !allowed[id as AshfenClaim]) return null;
  if (id === "wilds-hunt") p.claimed.wildsHunt = true;
  else p.claimed[id as Exclude<AshfenClaim, "wilds-hunt">] = true;
  return p;
}

export type TomasSpawnLevel = {
  w: number;
  h: number;
  tiles: ArrayLike<number>;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
};

export function createTomasSpawn(
  level: TomasSpawnLevel,
  depth: number,
  seed: number,
): { x: number; y: number } | null {
  if (depth < 1 || depth > 3 || level.tiles.length < level.w * level.h) return null;
  let value = (seed ^ Math.imul(depth + 17, 0x45d9f3b)) >>> 0;
  const random = () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const candidates: Array<{ x: number; y: number; score: number }> = [];
  for (let y = 1; y < level.h - 1; y++) {
    for (let x = 1; x < level.w - 1; x++) {
      const tile = level.tiles[y * level.w + x];
      if (tile !== 0 && tile !== 3) continue;
      const distanceToSpawn = Math.hypot(x - level.spawn.x, y - level.spawn.y);
      const distanceToStairs = Math.hypot(x - level.stairs.x, y - level.stairs.y);
      if (distanceToSpawn < 5 || distanceToStairs < 3) continue;
      candidates.push({ x, y, score: distanceToSpawn + distanceToStairs * 0.15 + random() * 2 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0];
  return chosen ? { x: chosen.x, y: chosen.y } : null;
}

export function isAshfenHubSave(version: unknown): boolean {
  return version === ASHFEN_HUB_SAVE_VERSION;
}

export function newGameFlow(storyIntroEnabled: boolean): string[] {
  return [
    ...(storyIntroEnabled ? ["story-intro"] : []),
    "village",
  ];
}

export function shouldGenerateDungeonMerchant(hubVersion: unknown): boolean {
  return !isAshfenHubSave(hubVersion);
}

export function canRerollAtSmith(
  hasRareGearSelected: boolean,
  hubVersion: unknown,
  service: string | null | undefined,
  legacyShopOpen: boolean,
): boolean {
  return hasRareGearSelected &&
    (isAshfenHubSave(hubVersion) ? service === "smith" : legacyShopOpen);
}

export function sisterHeal(currentHp: number, maxHp: number): number {
  return Math.max(currentHp, maxHp);
}

export function sisterBlessingPurchase(
  gold: number,
  cost: number,
): { purchased: boolean; gold: number; blessingPending: boolean } {
  if (gold < cost) return { purchased: false, gold, blessingPending: false };
  return { purchased: true, gold: gold - cost, blessingPending: true };
}

export function restoreAshfenHubSave(value: {
  villageHubVersion?: unknown;
  villageOpen?: unknown;
  villageNextDepth?: unknown;
  villageVictoryPending?: unknown;
  ashfenQuests?: unknown;
  depth?: unknown;
  deepestDepth?: unknown;
  mapCatalogVersion?: unknown;
} | null | undefined) {
  const enabled = isAshfenHubSave(value?.villageHubVersion);
  const savedNextDepth = typeof value?.villageNextDepth === "number" &&
      Number.isInteger(value.villageNextDepth) &&
      value.villageNextDepth >= 1 &&
      value.villageNextDepth <= 1000
    ? value.villageNextDepth
    : null;
  const savedDepth = Math.max(
    Number.isInteger(value?.depth) ? Number(value?.depth) : 1,
    Number.isInteger(value?.deepestDepth) ? Number(value?.deepestDepth) : 1,
  );
  const act3Available =
    typeof value?.mapCatalogVersion === "number" &&
    value.mapCatalogVersion >= NEW_AREA_LAYOUT_VERSION;
  const ashfenQuests = normalizeAshfenQuestProgress(value?.ashfenQuests);
  if (
    ashfenQuests.wildsReached ||
    savedDepth >= 5 ||
    (savedNextDepth !== null && savedNextDepth >= 5 && savedNextDepth <= 8)
  ) {
    ashfenQuests.wildsBriefingHeard = true;
  }
  if (ashfenQuests.drownedCathedralEntered || savedDepth >= 9) {
    ashfenQuests.cathedralBriefingHeard = true;
  }
  if (savedDepth >= 9) {
    ashfenQuests.thornlordDefeated = true;
    ashfenQuests.drownedCathedralEntered = true;
  } else if (
    act3Available &&
    savedDepth >= 8 &&
    value?.villageVictoryPending === true
  ) {
    // Older Act 3 saves used the same flag for the Thornlord's former ending.
    ashfenQuests.thornlordDefeated = true;
  }
  const act3Unlocked = act3Available && ashfenQuests.thornlordDefeated;
  const nextDepth = enabled && act3Unlocked
    ? Math.max(9, savedNextDepth ?? 9)
    : savedNextDepth;
  return {
    enabled,
    villageOpen: enabled && value?.villageOpen === true,
    villageNextDepth: nextDepth,
    villageVictoryPending: enabled && !act3Unlocked && value?.villageVictoryPending === true,
    ashfenQuests,
    villageBlessingPending: enabled && (value as { villageBlessingPending?: unknown } | null | undefined)?.villageBlessingPending === true,
  };
}

export function resolveVillageGate(nextDepth: number | null, victoryPending: boolean):
  | { kind: "floor"; depth: number }
  | { kind: "victory" } {
  if (victoryPending) return { kind: "victory" };
  return { kind: "floor", depth: Math.max(1, Math.floor(nextDepth ?? 1)) };
}

export function bossPortalDestination(
  boss: "malakar" | "thornlord" | "reaper",
): { nextDepth: number | null; victoryPending: boolean } {
  if (boss === "malakar") return { nextDepth: 5, victoryPending: false };
  return { nextDepth: 9, victoryPending: false };
}
