import {
  DEFAULT_SETTINGS,
  getDefaultTouchControlPositions,
  normalizeKeyBindingLabels,
  normalizeKeyBindings,
  type GameSettings,
} from "./gameAudio";
import { storyIntroEnabled } from "./storyIntro";
import {
  ASHFEN_HUB_SAVE_VERSION,
  normalizeAshfenQuestProgress,
  restoreAshfenHubSave,
  type AshfenQuestProgress,
} from "./ashfenVillage";
import {
  ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
} from "./ashfenWalkableVillage";
import { captureFloor, isValidFloorSnapshot, type FloorSnapshot } from "./floorHistory";
import {
  floorSnapshotKey,
  legacyFloorSnapshotKey,
  type BossFloorStage,
} from "./bossFloorFlow";
import { migrateSavedGearAffixes, type GearAffixId } from "./gearAffixes";
import { normalizeGearPity, restoreGearPity, type GearRarity } from "./lootDrops";
import type { PlayerClassId, SkillRanks } from "./playerClasses";
import { restoreStoryProgress, type StoryProgress } from "./storyProgress";
import type { HeroAttributes } from "./heroAttributes";
import type { EquipmentSlot, InventoryItem } from "./inventory/types";

export const SAVE_KEY = "cryptOfMalakar.save.v1";
export const SAVE_BACKUP_KEYS = [
  `${SAVE_KEY}.backup.1`,
  `${SAVE_KEY}.backup.2`,
] as const;
export const SAVE_EXPORT_PREFIX = "CRYPT-OF-MALAKAR-SAVE-1:";
const SETTINGS_KEY = "gba-diablo-settings-v1";

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SavedItem = InventoryItem;
export type SavedGearItem = Omit<InventoryItem, "slot" | "kind"> & {
  slot: "weapon" | "armor" | "helmet";
};

export type SaveData = {
  gold: number;
  gearLuck?: number;
  floorBlessingDepth?: number;
  floorBlessingType?: "swift";
  ancientRelics?: number;
  malakarGateOpen?: boolean;
  depth: number;
  seed?: number;
  mapCatalogVersion?: number;
  bossStage?: BossFloorStage;
  floors?: Record<string, FloorSnapshot<any, any, SavedItem>>;
  heroPosition?: { x: number; y: number };
  nextEntityId?: number;
  deepestDepth?: number;
  solvedPuzzles?: number[];
  puzzleProgress?: Record<string, number>;
  claimedPuzzleRewards?: number[];
  defeatedPuzzleGuardians?: number[];
  heroLevel: number;
  xp: number;
  nextXp: number;
  maxHp: number;
  maxMp: number;
  hp?: number;
  mp?: number;
  dmg: number;
  savedAt: number;
  weapon?: SavedGearItem | null;
  armor?: SavedGearItem | null;
  helmet?: SavedGearItem | null;
  amulet?: InventoryItem | null;
  ring?: InventoryItem | null;
  boots?: InventoryItem | null;
  gloves?: InventoryItem | null;
  quickConsumableUid?: number | null;
  consumableBuffs?: Partial<Record<"defense" | "attack" | "speed", number>>;
  bag?: SavedItem[];
  perks?: Record<string, number>;
  classId?: PlayerClassId;
  elderSpokenTo?: boolean;
  classChosen?: boolean;
  skillRanks?: SkillRanks;
  skillPending?: number;
  firstKillIronSwordDropped?: boolean;
  newItemsSeen?: boolean;
  statsVersion?: number;
  attributes?: Partial<HeroAttributes>;
  statPoints?: number;
  potHp?: number;
  potMp?: number;
  villageHubVersion?: number;
  walkableVillageVersion?: number;
  villageOpen?: boolean;
  villageTownId?: "ashfen" | "bellwater";
  bellwaterAreaId?: "town" | "moonfen" | "bellShrine";
  villageNextDepth?: number | null;
  villageVictoryPending?: boolean;
  villageBlessingPending?: boolean;
  villageMerchantStock?: SavedItem[] | null;
  ashfenQuests?: AshfenQuestProgress;
  tomasPositions?: Record<string, { x: number; y: number } | null>;
  storyProgress?: StoryProgress;
  tutorialSeen?: boolean;
  unseenQuestUpdate?: boolean;
  bellwaterQuestAccepted?: boolean;
  bellwaterLanternFound?: boolean;
  bellwaterQuestClaimed?: boolean;
  bellwaterFenQuestAccepted?: boolean;
  bellwaterMoonmintsFound?: string[];
  bellwaterFenQuestClaimed?: boolean;
  bellwaterShrineQuestAccepted?: boolean;
  bellwaterShrineBattleStarted?: boolean;
  bellwaterShrineBattleCleared?: boolean;
  bellwaterShrineRewardClaimed?: boolean;
  bellwaterClapperFound?: boolean;
  bellwaterShrineQuestClaimed?: boolean;
};

export type SaveRecoverySource = "main" | "backup-1" | "backup-2";
export type SaveRecoveryResult = {
  save: SaveData | null;
  source: SaveRecoverySource | null;
};

export function isSaveRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type ReadSaveOptions = {
  storage?: SaveStorage;
  /** Called for each loaded item ID so the game's existing ID counter can stay ahead. */
  updateNextItemUid?: (nextUid: number) => void;
};

function getStorage(storage?: SaveStorage): SaveStorage | null {
  if (storage) return storage;
  return typeof window !== "undefined" ? localStorage : null;
}

export function storeFloorSnapshot(
  state: any,
  stage = (state.bossStage ?? "normal") as BossFloorStage,
  depth = state.depth,
): void {
  state.floors ??= {};
  const key = floorSnapshotKey(depth, state.mapCatalogVersion, stage);
  state.floors[key] = captureFloor<any, any, SavedItem>(state);
  const legacyKey = legacyFloorSnapshotKey(depth, state.mapCatalogVersion, stage);
  if (legacyKey !== key) delete state.floors[legacyKey];
}

function parseSaveText(
  raw: string | null,
  options: ReadSaveOptions = {},
): SaveData | null {
  try {
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSaveRecord(parsed)) return null;
    const floorRecords = isSaveRecord(parsed.floors) ? parsed.floors : {};
    const validFloorRecords = Object.fromEntries(
      Object.entries(floorRecords).filter(([, floor]) => isValidFloorSnapshot(floor)),
    );
    const restoredHub = restoreAshfenHubSave(parsed as SaveData);
    const p = migrateSavedGearAffixes({
      ...restoreGearPity(parsed as SaveData),
      unseenQuestUpdate: parsed.unseenQuestUpdate === true,
      ...(restoredHub.enabled
        ? {
            villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
            villageOpen: restoredHub.villageOpen,
            villageNextDepth: restoredHub.villageNextDepth,
            villageVictoryPending: restoredHub.villageVictoryPending,
            villageBlessingPending: restoredHub.villageBlessingPending,
            ashfenQuests: restoredHub.ashfenQuests,
          }
        : {}),
      floors: validFloorRecords as Record<string, FloorSnapshot<any, any, SavedItem>>,
    });
    if (typeof p?.gold !== "number" || typeof p?.depth !== "number") return null;
    const all: unknown[] = [
      p.weapon, p.armor, p.helmet, p.amulet, p.ring, p.boots, p.gloves,
      ...(Array.isArray(p.bag) ? p.bag : []),
      ...(Array.isArray(p.villageMerchantStock) ? p.villageMerchantStock : []),
    ].filter(Boolean);
    for (const floor of Object.values(validFloorRecords) as FloorSnapshot<any, any, SavedItem>[]) {
      for (const loot of floor.loot) {
        if (loot.item) all.push(loot.item);
      }
      for (const stock of Object.values(floor.merchantStocks)) all.push(...stock);
    }
    for (const item of all) {
      if (isSaveRecord(item) && Number.isSafeInteger(item.uid) && (item.uid as number) >= 0) {
        options.updateNextItemUid?.((item.uid as number) + 1);
      }
    }
    return p as SaveData;
  } catch {
    return null;
  }
}

export function readSave(options: ReadSaveOptions = {}): SaveData | null {
  try {
    const storage = getStorage(options.storage);
    return parseSaveText(storage?.getItem(SAVE_KEY) ?? null, options);
  } catch {
    return null;
  }
}

export function readSaveWithRecovery(
  options: ReadSaveOptions = {},
): SaveRecoveryResult {
  try {
    const storage = getStorage(options.storage);
    if (!storage) return { save: null, source: null };
    const candidates: Array<{ key: string; source: SaveRecoverySource }> = [
      { key: SAVE_KEY, source: "main" },
      { key: SAVE_BACKUP_KEYS[0], source: "backup-1" },
      { key: SAVE_BACKUP_KEYS[1], source: "backup-2" },
    ];
    for (const candidate of candidates) {
      const raw = storage.getItem(candidate.key);
      if (!parseSaveText(raw)) continue;
      const save = parseSaveText(raw, options);
      if (save) return { save, source: candidate.source };
    }
  } catch {
    return { save: null, source: null };
  }
  return { save: null, source: null };
}

function rotateSaveBackups(storage: SaveStorage) {
  const previousMain = storage.getItem(SAVE_KEY);
  if (!previousMain || !parseSaveText(previousMain)) return;

  const newestBackup = storage.getItem(SAVE_BACKUP_KEYS[0]);
  if (newestBackup && parseSaveText(newestBackup)) {
    try {
      storage.removeItem(SAVE_BACKUP_KEYS[1]);
      storage.setItem(SAVE_BACKUP_KEYS[1], newestBackup);
    } catch {
      // Keep the main save writable when browser quota blocks backup rotation.
    }
  }
  storage.setItem(SAVE_BACKUP_KEYS[0], previousMain);
}

function writeSaveRecord(data: SaveData, storage: SaveStorage): boolean {
  try {
    try {
      rotateSaveBackups(storage);
    } catch {
      // Backup failure must not prevent the current save from being written.
    }
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function encodeSaveCode(save: SaveData): string {
  return SAVE_EXPORT_PREFIX + btoa(encodeURIComponent(JSON.stringify(save)));
}

export function decodeSaveCode(code: string): SaveData | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith(SAVE_EXPORT_PREFIX)) return null;
    const encoded = trimmed.slice(SAVE_EXPORT_PREFIX.length);
    if (!encoded || encoded.length > 2_000_000) return null;
    const json = decodeURIComponent(atob(encoded));
    return parseSaveText(json);
  } catch {
    return null;
  }
}

export function writeImportedSave(
  save: SaveData,
  storageOverride?: SaveStorage,
): boolean {
  const validated = parseSaveText(JSON.stringify(save));
  if (!validated) return false;
  try {
    const storage = storageOverride ?? (typeof window !== "undefined" ? localStorage : null);
    if (!storage) return false;
    return writeSaveRecord(validated, storage);
  } catch {
    return false;
  }
}

export function writeSave(s: any, storageOverride?: SaveStorage): void {
  if (s.completed) return;
  // Save after the frame's loot filtering and death/drop handling have completed.
  if (s.updating) {
    s.savePending = true;
    return;
  }
  try {
    const h = s.hero;
    s.floors ??= {};
    const stage = (s.bossStage ?? "normal") as BossFloorStage;
    if (!(s.villageOpen && s.walkableVillage)) {
      storeFloorSnapshot(s, stage);
    }
    const data: SaveData = {
      gold: h.gold,
      gearLuck: normalizeGearPity(s.gearLuck),
      floorBlessingDepth:
        h.floorBlessingType === "swift" && h.floorBlessingDepth === s.depth
          ? h.floorBlessingDepth
          : undefined,
      floorBlessingType:
        h.floorBlessingType === "swift" && h.floorBlessingDepth === s.depth
          ? "swift"
          : undefined,
      ancientRelics: s.ancientRelics,
      malakarGateOpen: s.malakarGateOpen,
      depth: s.depth,
      seed: s.seed,
      mapCatalogVersion: s.mapCatalogVersion,
      bossStage: stage,
      floors: s.floors,
      heroPosition: { x: h.x, y: h.y },
      nextEntityId: s.lastId,
      deepestDepth: s.deepestDepth ?? s.depth,
      solvedPuzzles: s.solvedPuzzles ?? [],
      puzzleProgress: s.puzzleProgress ?? {},
      claimedPuzzleRewards: s.claimedPuzzleRewards ?? [],
      defeatedPuzzleGuardians: s.defeatedPuzzleGuardians ?? [],
      heroLevel: h.level,
      xp: h.xp,
      nextXp: h.nextXp,
      maxHp: h.maxHp,
      maxMp: h.maxMp,
      hp: h.hp,
      mp: h.mp,
      dmg: h.dmg,
      savedAt: Date.now(),
      weapon: h.equip.weapon as SavedGearItem | null,
      armor: h.equip.armor as SavedGearItem | null,
      helmet: h.equip.helmet as SavedGearItem | null,
      amulet: h.equip.amulet ?? null,
      ring: h.equip.ring ?? null,
      boots: h.equip.boots ?? null,
      gloves: h.equip.gloves ?? null,
      quickConsumableUid: h.quickConsumableUid ?? null,
      consumableBuffs: h.consumableBuffs ?? {},
      bag: h.bag,
      perks: h.perks ?? {},
      classId: h.classId,
      elderSpokenTo: Boolean(s.elderSpokenTo),
      classChosen: Boolean(s.classChosen),
      skillRanks: h.skillRanks ?? {},
      skillPending: h.skillPending ?? 0,
      firstKillIronSwordDropped: Boolean(s.firstKillIronSwordDropped),
      newItemsSeen: Boolean(s.newItemsSeen),
      statsVersion: h.statsVersion,
      attributes: h.attributes,
      statPoints: h.statPoints ?? 0,
      potHp: h.potHp ?? 0,
      potMp: h.potMp ?? 0,
      tutorialSeen: Boolean(s.tutorialSeen),
      unseenQuestUpdate: s.unseenQuestUpdate === true,
      bellwaterQuestAccepted: s.bellwaterQuestAccepted === true,
      bellwaterLanternFound: s.bellwaterLanternFound === true,
      bellwaterQuestClaimed: s.bellwaterQuestClaimed === true,
      bellwaterFenQuestAccepted: s.bellwaterFenQuestAccepted === true,
      bellwaterMoonmintsFound: Array.isArray(s.bellwaterMoonmintsFound)
        ? s.bellwaterMoonmintsFound
        : [],
      bellwaterFenQuestClaimed: s.bellwaterFenQuestClaimed === true,
      bellwaterShrineQuestAccepted: s.bellwaterShrineQuestAccepted === true,
      bellwaterShrineBattleStarted: s.bellwaterShrineBattleStarted === true,
      bellwaterShrineBattleCleared: s.bellwaterShrineBattleCleared === true,
      bellwaterShrineRewardClaimed: s.bellwaterShrineRewardClaimed === true,
      bellwaterClapperFound: s.bellwaterClapperFound === true,
      bellwaterShrineQuestClaimed: s.bellwaterShrineQuestClaimed === true,
      ...(s.villageHubVersion === ASHFEN_HUB_SAVE_VERSION
        ? {
            villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
            ...(s.walkableVillage
              ? {
                  walkableVillageVersion:
                    s.walkableVillageVersion === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION
                      ? ASHFEN_LEGACY_VILLAGE_SAVE_VERSION
                      : ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
                }
              : {}),
            villageOpen: Boolean(s.villageOpen),
            ...(s.villageOpen && s.villageTownId === "bellwater"
              ? {
                  villageTownId: "bellwater" as const,
                  bellwaterAreaId:
                    s.bellwaterAreaId === "moonfen" || s.bellwaterAreaId === "bellShrine"
                      ? s.bellwaterAreaId
                      : "town" as const,
                }
              : {}),
            villageNextDepth: Number.isInteger(s.villageNextDepth)
              ? s.villageNextDepth
              : null,
            villageVictoryPending: Boolean(s.villageVictoryPending),
            villageBlessingPending: Boolean(s.villageBlessingPending),
            villageMerchantStock: s.villageMerchantStock ?? null,
            ashfenQuests: normalizeAshfenQuestProgress(s.ashfenQuests),
            tomasPositions: s.tomasPositions ?? {},
            ...(s.mapCatalogVersion >= 7
              ? { storyProgress: restoreStoryProgress(s.storyProgress, s.ashfenQuests) }
              : {}),
          }
        : {}),
    };
    const storage = storageOverride ?? localStorage;
    if (!writeSaveRecord(data, storage)) throw new Error("Unable to write save");
  } catch {
    s.msg = "SAVE FAILED — CHECK STORAGE";
    s.msgT = 3;
  }
}

export function clearSave(storageOverride?: SaveStorage): void {
  try {
    const storage = storageOverride ?? localStorage;
    storage.removeItem(SAVE_KEY);
    for (const key of SAVE_BACKUP_KEYS) storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readPosition(value: unknown, fallback: { x: number; y: number }) {
  const position = value as { x?: unknown; y?: unknown } | null;
  return {
    x: typeof position?.x === "number" && Number.isFinite(position.x)
      ? Math.max(0, Math.min(1, position.x))
      : fallback.x,
    y: typeof position?.y === "number" && Number.isFinite(position.y)
      ? Math.max(0, Math.min(1, position.y))
      : fallback.y,
  };
}

function readVolume(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(8, Math.round(value)))
    : fallback;
}

export function loadSettings(storageOverride?: SaveStorage): GameSettings {
  try {
    const storage = storageOverride ?? (typeof window !== "undefined" ? localStorage : null);
    const raw = typeof window !== "undefined" ? storage?.getItem(SETTINGS_KEY) ?? null : null;
    if (!raw) return { ...DEFAULT_SETTINGS };
    const stored = JSON.parse(raw);
    const legacyVolume = readVolume(stored?.volume, DEFAULT_SETTINGS.musicVolume);
    const leftHanded = typeof stored?.leftHanded === "boolean"
      ? stored.leftHanded
      : DEFAULT_SETTINGS.leftHanded;
    const defaultPositions = getDefaultTouchControlPositions(leftHanded);
    const savedPositions = {
      movement: readPosition(
        stored?.touchControlPositions?.movement,
        defaultPositions.movement,
      ),
      actions: readPosition(
        stored?.touchControlPositions?.actions,
        defaultPositions.actions,
      ),
    };
    const matchesPositions = (
      positions: typeof savedPositions,
      defaults: typeof savedPositions,
    ) =>
      (["movement", "actions"] as const).every(
        (group) =>
          positions[group].x === defaults[group].x &&
          positions[group].y === defaults[group].y,
      );
    const matchesEitherDefault =
      matchesPositions(
        savedPositions,
        getDefaultTouchControlPositions(false),
      ) ||
      matchesPositions(
        savedPositions,
        getDefaultTouchControlPositions(true),
      );
    const hasSavedPositions =
      stored?.touchControlPositions &&
      typeof stored.touchControlPositions === "object";
    const touchControlPositionsMigrationPending =
      stored?.touchControlPositionsMigrationPending === true ||
      (typeof stored?.touchControlPositionsCustomized !== "boolean" &&
        Boolean(hasSavedPositions) &&
        !matchesEitherDefault);
    const touchControlPositionsCustomized =
      typeof stored?.touchControlPositionsCustomized === "boolean"
        ? stored.touchControlPositionsCustomized
        : false;
    const touchControlPositions = touchControlPositionsCustomized
      || touchControlPositionsMigrationPending
      ? savedPositions
      : defaultPositions;
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      musicVolume: readVolume(stored?.musicVolume, legacyVolume),
      sfxVolume: readVolume(stored?.sfxVolume, legacyVolume),
      storyIntro: storyIntroEnabled(stored?.storyIntro, DEFAULT_SETTINGS.storyIntro),
      keyBindings: normalizeKeyBindings(stored?.keyBindings),
      keyBindingLabels: normalizeKeyBindingLabels(
        stored?.keyBindingLabels,
        normalizeKeyBindings(stored?.keyBindings),
      ),
      leftHanded,
      touchMovementEnabled: typeof stored?.touchMovementEnabled === "boolean"
        ? stored.touchMovementEnabled
        : DEFAULT_SETTINGS.touchMovementEnabled,
      touchActionsEnabled: typeof stored?.touchActionsEnabled === "boolean"
        ? stored.touchActionsEnabled
        : DEFAULT_SETTINGS.touchActionsEnabled,
      showFps: typeof stored?.showFps === "boolean"
        ? stored.showFps
        : DEFAULT_SETTINGS.showFps,
      touchControlSize: ["small", "medium", "large"].includes(stored?.touchControlSize)
        ? stored.touchControlSize
        : DEFAULT_SETTINGS.touchControlSize,
      touchControlVisibility: ["full", "reduced", "low"].includes(stored?.touchControlVisibility)
        ? stored.touchControlVisibility
        : DEFAULT_SETTINGS.touchControlVisibility,
      touchControlPositions,
      touchControlPositionsCustomized,
      touchControlPositionsMigrationPending,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: GameSettings, storageOverride?: SaveStorage): void {
  try {
    const { touchControlPositionsMigrationPending: _migrationPending, ...persisted } = s;
    if (_migrationPending) {
      (persisted as Omit<GameSettings, "touchControlPositionsMigrationPending"> & {
        touchControlPositionsMigrationPending?: boolean;
      }).touchControlPositionsMigrationPending = true;
    }
    const storage = storageOverride ?? localStorage;
    storage.setItem(SETTINGS_KEY, JSON.stringify(persisted));
  } catch {
    /* ignore */
  }
}
