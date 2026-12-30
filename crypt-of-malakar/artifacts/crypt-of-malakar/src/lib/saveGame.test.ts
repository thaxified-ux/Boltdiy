import assert from "node:assert/strict";
import { test } from "node:test";
import { ASHFEN_HUB_SAVE_VERSION, EMPTY_ASHFEN_QUEST_PROGRESS } from "./ashfenVillage";
import {
  CURRENT_MAP_CATALOG_VERSION,
  isValidFloorSnapshot,
  restoreFloor,
  restoreFloorOrFallback,
  STAIRS_UP,
  type FloorLevel,
} from "./floorHistory";
import { floorSnapshotKey } from "./bossFloorFlow";
import { createBellkeepersEchoItem } from "./inventory/itemGeneration";
import {
  clearSave,
  decodeSaveCode,
  encodeSaveCode,
  isSaveRecord,
  readSave,
  readSaveWithRecovery,
  SAVE_KEY,
  SAVE_BACKUP_KEYS,
  writeSave,
  writeImportedSave,
  type SaveData,
  type SaveStorage,
} from "./saveGame";
import { ASHFEN_LEGACY_VILLAGE_SAVE_VERSION, ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION } from "./ashfenWalkableVillage";

const MAP_W = 28;
const MAP_H = 22;

class MemoryStorage implements SaveStorage {
  values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

function createLevel(): FloorLevel {
  const tiles = new Uint8Array(MAP_W * MAP_H).fill(1);
  tiles[0] = STAIRS_UP;
  tiles[2] = 2;
  return {
    w: MAP_W,
    h: MAP_H,
    tiles,
    scenery: new Uint8Array(MAP_W * MAP_H),
    gates: [],
    spawn: { x: 0, y: 0 },
    stairs: { x: 2, y: 0 },
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsUnlocked: true,
    stairsTargetKilled: true,
  };
}

function createState(overrides: Record<string, any> = {}) {
  const depth = overrides.depth ?? 2;
  const bossStage = overrides.bossStage ?? "normal";
  const enemies = overrides.enemies ?? [];
  const bossAlive = overrides.bossAlive ?? false;
  const state = {
    completed: false,
    updating: false,
    savePending: false,
    depth,
    seed: 4711,
    mapCatalogVersion: CURRENT_MAP_CATALOG_VERSION,
    bossStage,
    deepestDepth: depth,
    gearLuck: 11,
    ancientRelics: 1,
    malakarGateOpen: false,
    floors: {},
    level: createLevel(),
    enemies,
    loot: [],
    explored: new Uint8Array(MAP_W * MAP_H),
    bossAlive,
    merchantStocks: {},
    lastId: 42,
    solvedPuzzles: [2],
    puzzleProgress: { "3": 1 },
    claimedPuzzleRewards: [1],
    defeatedPuzzleGuardians: [2],
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    walkableVillage: false,
    villageOpen: false,
    villageNextDepth: null,
    villageVictoryPending: false,
    villageBlessingPending: false,
    villageMerchantStock: null,
    ashfenQuests: {
      ...EMPTY_ASHFEN_QUEST_PROGRESS,
      relicFound: true,
      boneArchersKilled: 2,
    },
    tomasPositions: { "2": { x: 120, y: 144 } },
    hero: {
      x: 24,
      y: 24,
      gold: 321,
      level: 5,
      xp: 77,
      nextXp: 100,
      maxHp: 48,
      maxMp: 30,
      hp: 41,
      mp: 20,
      dmg: 9,
      equip: { weapon: null, armor: null, helmet: null },
      bag: [],
      perks: { attack: 1 },
      classId: "ranger",
      skillRanks: { dash: 1 },
      skillPending: 0,
      potHp: 2,
      potMp: 1,
      floorBlessingType: null,
      floorBlessingDepth: null,
    },
    msg: "",
    msgT: 0,
    ...overrides,
  };
  return state;
}

function createBoss() {
  return {
    id: 41,
    kind: "malakar",
    x: 200,
    y: 160,
    hp: 380,
    maxHp: 380,
    dmg: 12,
    spd: 20,
    atkCd: 0,
    hurtT: 0,
    dir: "down",
    xp: 0,
    gold: 0,
    boss: true,
  };
}

function writeRaw(storage: MemoryStorage, value: unknown) {
  storage.setItem(SAVE_KEY, JSON.stringify(value));
}

test("new-layout run round-trips with its current catalog and exact run-save key", () => {
  const storage = new MemoryStorage();
  const state = createState({ unseenQuestUpdate: true });

  writeSave(state, storage);

  const rawText = storage.getItem(SAVE_KEY);
  assert.ok(rawText);
  const raw = JSON.parse(rawText) as Record<string, unknown>;
  assert.equal(SAVE_KEY, "cryptOfMalakar.save.v1");
  assert.equal(raw.mapCatalogVersion, CURRENT_MAP_CATALOG_VERSION);
  assert.equal(raw.depth, 2);
  assert.equal(raw.bossStage, "normal");
  assert.equal(raw.gearLuck, 11);
  assert.equal(raw.unseenQuestUpdate, true);
  assert.equal("settings" in raw, false);
  assert.ok(isSaveRecord(raw.floors));
  const currentFloorKey = floorSnapshotKey(2, CURRENT_MAP_CATALOG_VERSION, "normal");
  assert.equal(isValidFloorSnapshot(raw.floors[currentFloorKey]), true);

  const nextUid: number[] = [];
  const loaded = readSave({
    storage,
    updateNextItemUid: (next) => nextUid.push(next),
  });
  assert.ok(loaded);
  assert.equal(loaded.mapCatalogVersion, CURRENT_MAP_CATALOG_VERSION);
  assert.equal(loaded.depth, 2);
  assert.equal(loaded.gold, 321);
  assert.equal(loaded.heroLevel, 5);
  assert.equal(loaded.gearLuck, 11);
  assert.equal(loaded.unseenQuestUpdate, true);
  assert.deepEqual(loaded.solvedPuzzles, [2]);
  assert.ok(loaded.floors?.[currentFloorKey]);
  assert.equal(nextUid.length, 0);
});

test("a D9 Cathedral floor and its visual scenery survive save and restore", () => {
  const storage = new MemoryStorage();
  const state = createState({ depth: 9, deepestDepth: 9 });
  state.level.tiles[4] = 0;
  state.level.tiles[5] = 0;
  state.level.scenery[4] = 5;
  state.level.scenery[5] = 6;
  state.level.stairsKillGoal = 3;
  state.level.stairsKillCount = 2;
  state.level.stairsUnlocked = false;
  state.level.stairsTargetKilled = false;
  state.enemies = [{
    id: 91,
    kind: "skeleton",
    x: 80,
    y: 80,
    hp: 17,
    maxHp: 17,
    dmg: 2,
    spd: 1,
    xp: 0,
    gold: 0,
    atkCd: 0,
    hurtT: 0,
    dir: "down",
  }];

  writeSave(state, storage);

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(loaded.depth, 9);
  assert.equal(loaded.deepestDepth, 9);
  const key = floorSnapshotKey(9, CURRENT_MAP_CATALOG_VERSION, "normal");
  const snapshot = loaded.floors?.[key];
  assert.ok(snapshot);
  assert.equal(isValidFloorSnapshot(snapshot), true);

  const restored = {
    level: createLevel(),
    enemies: [] as any[],
    loot: [] as any[],
    explored: new Uint8Array(MAP_W * MAP_H),
    bossAlive: false,
    merchantStocks: {},
  };
  assert.equal(restoreFloor(restored, snapshot), true);
  assert.equal(restored.level.scenery[4], 5);
  assert.equal(restored.level.scenery[5], 6);
  assert.equal(restored.enemies[0]?.kind, "skeleton");
  assert.equal(restored.level.stairsKillGoal, 3);
});

test("the first-kill Iron Sword claim is preserved in the save", () => {
  const storage = new MemoryStorage();
  writeSave(createState({ firstKillIronSwordDropped: true }), storage);
  assert.equal(readSave({ storage })?.firstKillIronSwordDropped, true);
});

test("NEW item markers and inventory acknowledgment survive save reloads", () => {
  const storage = new MemoryStorage();
  const state = createState();
  (state as any).newItemsSeen = true;
  state.hero.bag = [{
    uid: 73,
    slot: "armor",
    name: "Leather Vest",
    base: "Leather Vest",
    rarity: "common",
    atk: 0,
    def: 1,
    hp: 0,
    isNew: true,
  }];
  writeSave(state, storage);

  const loaded = readSave({ storage });
  assert.equal(loaded?.newItemsSeen, true);
  assert.equal(loaded?.bag?.[0]?.isNew, true);
});

test("save writes rotate two valid generations of backups", () => {
  const storage = new MemoryStorage();
  const state = createState();
  writeSave(state, storage);

  state.hero.gold = 444;
  writeSave(state, storage);
  state.hero.gold = 555;
  writeSave(state, storage);

  assert.equal(JSON.parse(storage.getItem(SAVE_KEY)!).gold, 555);
  assert.equal(JSON.parse(storage.getItem(SAVE_BACKUP_KEYS[0])!).gold, 444);
  assert.equal(JSON.parse(storage.getItem(SAVE_BACKUP_KEYS[1])!).gold, 321);
});

test("corrupt primary save offers the newest valid backup for Continue", () => {
  const storage = new MemoryStorage();
  const state = createState();
  writeSave(state, storage);
  state.hero.gold = 444;
  writeSave(state, storage);
  state.hero.gold = 555;
  writeSave(state, storage);
  storage.setItem(SAVE_KEY, "{corrupt");

  assert.equal(readSave({ storage }), null);
  const recovered = readSaveWithRecovery({ storage });
  assert.equal(recovered.source, "backup-1");
  assert.equal(recovered.save?.gold, 444);
});

test("save export and confirmed import round-trip through the save validator", () => {
  const sourceStorage = new MemoryStorage();
  const state = createState({ tutorialSeen: true });
  writeSave(state, sourceStorage);
  const source = readSave({ storage: sourceStorage });
  assert.ok(source);

  const code = encodeSaveCode(source);
  const decoded = decodeSaveCode(code);
  assert.ok(decoded);
  assert.equal(decodeSaveCode("not-a-save-code"), null);

  const destinationStorage = new MemoryStorage();
  assert.equal(writeImportedSave(decoded, destinationStorage), true);
  const restored = readSave({ storage: destinationStorage });
  assert.equal(restored?.gold, source.gold);
  assert.equal(restored?.tutorialSeen, true);
});

test("old-layout saves load without being upgraded to the current map catalog", () => {
  const storage = new MemoryStorage();
  const oldSave: SaveData = {
    gold: 95,
    depth: 6,
    seed: 123,
    heroLevel: 8,
    xp: 140,
    nextXp: 180,
    maxHp: 64,
    maxMp: 30,
    hp: 44,
    mp: 18,
    dmg: 12,
    savedAt: 1_700_000_000_000,
    bag: [],
    floors: {},
  };
  delete oldSave.mapCatalogVersion;
  delete oldSave.villageHubVersion;
  writeRaw(storage, oldSave);

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(loaded.depth, 6);
  assert.equal(loaded.mapCatalogVersion, undefined);
  assert.equal(loaded.villageHubVersion, undefined);
  assert.equal(loaded.gearLuck, 0);
  assert.equal(loaded.unseenQuestUpdate, false);
});

test("village saves retain village position, progression, stock and quest data", () => {
  const storage = new MemoryStorage();
  const state = createState({
    walkableVillage: true,
    villageOpen: true,
    villageTownId: "bellwater",
    villageNextDepth: 5,
    villageMerchantStock: [{
      uid: 19,
      slot: "weapon",
      name: "Ashfen Blade",
      rarity: "rare",
      atk: 4,
      def: 0,
      hp: 0,
    }],
  });
  state.bellwaterQuestAccepted = true;
  state.bellwaterLanternFound = true;
  state.bellwaterQuestClaimed = true;
  state.bellwaterAreaId = "moonfen";
  state.bellwaterFenQuestAccepted = true;
  state.bellwaterMoonmintsFound = ["moonmint-a", "moonmint-c"];
  state.bellwaterShrineQuestAccepted = true;
  state.bellwaterShrineBattleStarted = false;
  state.bellwaterShrineBattleCleared = true;
  state.bellwaterShrineRewardClaimed = true;
  state.bellwaterClapperFound = true;
  state.hero.bag = [createBellkeepersEchoItem()];
  state.ashfenQuests = {
    ...state.ashfenQuests,
    malakarDefeated: true,
    wildsReached: true,
  };

  writeSave(state, storage);

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(loaded.villageHubVersion, ASHFEN_HUB_SAVE_VERSION);
  assert.equal(loaded.walkableVillageVersion, ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION);
  assert.equal(loaded.villageOpen, true);
  assert.equal(loaded.villageTownId, "bellwater");
  assert.equal(loaded.bellwaterAreaId, "moonfen");
  assert.equal(loaded.villageNextDepth, 5);
  assert.equal(loaded.bellwaterQuestAccepted, true);
  assert.equal(loaded.bellwaterLanternFound, true);
  assert.equal(loaded.bellwaterQuestClaimed, true);
  assert.equal(loaded.bellwaterFenQuestAccepted, true);
  assert.deepEqual(loaded.bellwaterMoonmintsFound, ["moonmint-a", "moonmint-c"]);
  assert.equal(loaded.bellwaterShrineQuestAccepted, true);
  assert.equal(loaded.bellwaterShrineBattleStarted, false);
  assert.equal(loaded.bellwaterShrineBattleCleared, true);
  assert.equal(loaded.bellwaterShrineRewardClaimed, true);
  assert.equal(
    loaded.bag?.filter((item) => item.name === "Bellkeeper's Echo").length,
    1,
  );
  assert.equal(loaded.bellwaterClapperFound, true);
  assert.equal(loaded.ashfenQuests?.malakarDefeated, true);
  assert.equal(loaded.ashfenQuests?.wildsReached, true);
  assert.equal(loaded.villageMerchantStock?.[0]?.name, "Ashfen Blade");
  assert.deepEqual(loaded.tomasPositions, { "2": { x: 120, y: 144 } });
});

test("an unfinished Bellwater shrine encounter remains accepted and uncleared in saves", () => {
  const storage = new MemoryStorage();
  const state = createState({
    walkableVillage: true,
    villageOpen: true,
    villageTownId: "bellwater",
  });
  state.bellwaterAreaId = "bellShrine";
  state.bellwaterShrineQuestAccepted = true;
  state.bellwaterShrineBattleStarted = true;
  state.bellwaterShrineBattleCleared = false;
  state.bellwaterShrineRewardClaimed = false;

  writeSave(state, storage);

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(loaded.villageTownId, "bellwater");
  assert.equal(loaded.bellwaterAreaId, "bellShrine");
  assert.equal(loaded.bellwaterShrineQuestAccepted, true);
  assert.equal(loaded.bellwaterShrineBattleStarted, true);
  assert.equal(loaded.bellwaterShrineBattleCleared, false);
  assert.equal(loaded.bellwaterShrineRewardClaimed, false);
});

test("continuing and saving a version-one walkable village retains its layout flag", () => {
  const storage = new MemoryStorage();
  const state = createState({
    walkableVillage: true,
    walkableVillageVersion: ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
    villageOpen: true,
  });
  writeSave(state, storage);
  const loaded = readSave({ storage });
  assert.equal(loaded?.walkableVillageVersion, ASHFEN_LEGACY_VILLAGE_SAVE_VERSION);
});

test("arena checkpoint saves retain the arena stage and boss floor record", () => {
  const storage = new MemoryStorage();
  const state = createState({
    depth: 4,
    bossStage: "arena",
    enemies: [createBoss()],
    bossAlive: true,
  });

  writeSave(state, storage);

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(loaded.depth, 4);
  assert.equal(loaded.bossStage, "arena");
  const arenaKey = floorSnapshotKey(4, CURRENT_MAP_CATALOG_VERSION, "arena");
  assert.equal(isValidFloorSnapshot(loaded.floors?.[arenaKey]), true);
  assert.equal(loaded.floors?.[arenaKey]?.bossAlive, true);
  assert.equal(loaded.floors?.[arenaKey]?.enemies[0]?.kind, "malakar");
});

test("new-layout save resumes an active boss story scene without replaying its opening", () => {
  const storage = new MemoryStorage();
  const state = createState({
    depth: 4,
    bossStage: "arena",
    ashfenQuests: {
      ...EMPTY_ASHFEN_QUEST_PROGRESS,
      malakarDefeated: true,
    },
    storyProgress: {
      stage: "after-malakar",
      malakarSceneSeen: false,
      thornlordSceneSeen: false,
      currentScene: { kind: "malakar", phase: "fade" },
    },
  });

  writeSave(state, storage);
  const loaded = readSave({ storage });
  assert.ok(loaded?.storyProgress);
  assert.deepEqual(loaded.storyProgress.currentScene, {
    kind: "malakar",
    phase: "fade",
  });
  assert.equal(loaded.storyProgress.stage, "after-malakar");
  assert.equal(loaded.storyProgress.malakarSceneSeen, true);
});

test("Act III quest state and the Reaper ending scene survive a save/load round trip", () => {
  const storage = new MemoryStorage();
  const state = createState({
    depth: 10,
    deepestDepth: 10,
    mapCatalogVersion: CURRENT_MAP_CATALOG_VERSION,
    ashfenQuests: {
      ...EMPTY_ASHFEN_QUEST_PROGRESS,
      thornlordDefeated: true,
      drownedCathedralEntered: true,
      warlockSilenced: true,
      reaperDefeated: true,
    },
    villageNextDepth: 9,
    villageVictoryPending: false,
    storyProgress: {
      stage: "after-reaper",
      malakarSceneSeen: true,
      thornlordSceneSeen: true,
      reaperSceneSeen: false,
      currentScene: { kind: "reaper", phase: "dawn" },
    },
  });

  writeSave(state, storage);
  const loaded = readSave({ storage });
  assert.equal(loaded?.depth, 10);
  assert.equal(loaded?.villageNextDepth, 9);
  assert.equal(loaded?.villageVictoryPending, false);
  assert.equal(loaded?.ashfenQuests?.drownedCathedralEntered, true);
  assert.equal(loaded?.ashfenQuests?.warlockSilenced, true);
  assert.equal(loaded?.ashfenQuests?.reaperDefeated, true);
  assert.deepEqual(loaded?.storyProgress?.currentScene, {
    kind: "reaper",
    phase: "dawn",
  });
});

test("invalid floor records safely fall back, and partial top-level saves are rejected", () => {
  const storage = new MemoryStorage();
  const broken: any = {
    level: {
      w: MAP_W,
      h: MAP_H,
      tiles: Array.from(createLevel().tiles),
      scenery: Array.from(createLevel().scenery),
      gates: [],
      spawn: { x: 0, y: 0 },
    },
    enemies: [],
    loot: [],
    explored: Array(MAP_W * MAP_H).fill(0),
    bossAlive: false,
    merchantStocks: {},
  };
  writeRaw(storage, {
    gold: 60,
    depth: 2,
    heroLevel: 2,
    xp: 0,
    nextXp: 20,
    maxHp: 30,
    maxMp: 10,
    dmg: 5,
    savedAt: 1,
    floors: { "2": broken },
  });

  const loaded = readSave({ storage });
  assert.ok(loaded);
  assert.equal(isValidFloorSnapshot(loaded.floors?.["2"]), false);

  const savedHero = { hp: 27, gold: loaded.gold };
  const runtime: any = {
    level: createLevel(),
    enemies: [],
    loot: [],
    explored: new Uint8Array(MAP_W * MAP_H),
    bossAlive: false,
    merchantStocks: {},
    hero: savedHero,
  };
  let fallbackCalled = false;
  const restored = restoreFloorOrFallback(runtime, loaded.floors?.["2"], () => {
    fallbackCalled = true;
    runtime.level = createLevel();
    runtime.enemies = [];
    runtime.loot = [];
  });
  assert.equal(restored, false);
  assert.equal(fallbackCalled, true);
  assert.equal(runtime.hero, savedHero);

  writeRaw(storage, { depth: 2 });
  assert.equal(readSave({ storage }), null);

  clearSave(storage);
  assert.equal(storage.getItem(SAVE_KEY), null);
});
