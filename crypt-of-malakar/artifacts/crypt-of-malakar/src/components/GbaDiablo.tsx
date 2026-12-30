import { CRYPT_FLOOR_LOOKS } from "@/lib/render/cryptFloorDecor";
import { LevelUpNotice } from "./LevelUpNotice";
import { SHOW_LANDSCAPE_BEZEL } from "../lib/landscapeConfig";
import { applyLiveViewportHeight, getLiveViewportHeight, getLiveViewportWidth } from "../lib/liveViewport";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useCallback, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from "react";
import { BagPanel } from "./BagPanel";
import { CraftingPanel } from "./CraftingPanel";
import { TouchControlsLayout } from "./TouchControlsLayout";
import { ControlLayoutToolbar } from "./ControlLayoutToolbar";
import type { ControlLayoutToolbarProps } from "./ControlLayoutToolbar";
import { LootComparison } from "./LootComparison";
import type { MenuRow } from "./MenuButton";
import { TitleScreen } from "./TitleScreen";
import { DeathScreen } from "./DeathScreen";
import { VictoryScreen } from "./VictoryScreen";
import { ClassSelection } from "./ClassSelection";
import { SkillChoiceModal } from "./SkillChoiceModal";
import { SaveTransferDialog } from "./SaveTransferDialog";
import { HeroStatsPanel } from "./HeroStatsPanel";
import { HeroSkillsPanel } from "./HeroSkillsPanel";
import { PixelText } from "./PixelText";
import { formatVt323Text } from "@/lib/render/uiText";
import { QuestLogPanel } from "./QuestLogPanel";
import { getItemDisplayName } from "@/lib/inventory/itemNames";
import {
  clearConsumableBuffs,
  getQuickConsumable,
  setQuickConsumable,
  tickConsumableBuffs,
  useConsumable,
  useQuickConsumable,
} from "@/lib/inventory/consumables";
import { getSkillIconUrl } from "@/lib/skillIcons";
import { WARRIOR_SKILL_FRAMES } from "@/lib/render/warriorSkillData";
import { useWarriorBaseRenderReadiness } from "@/lib/render/useWarriorBaseRenderReadiness";
import { useRangerRenderReadiness } from "@/lib/render/useRangerRenderReadiness";
import { useArcanistRenderReadiness } from "@/lib/render/useArcanistRenderReadiness";
import { advanceRangerCombat, rangerCastBusy, startRangerCast } from "@/lib/combat/rangerCombat";
import {
  advanceArcanistBurn,
  advanceArcanistCombat,
  arcanistDirectionVector,
  createArcanistBurnState,
  createGraveWaveSpikes,
  selectArcanistAimTarget,
  startArcanistCast,
} from "@/lib/combat/arcanistCombat";
import {
  advanceArcanistVisualEffects,
  type ArcanistVisualEffect,
  type ArcanistBurnState,
} from "@/lib/render/arcanistSprites";
import {
  CONTROL_LAYOUT_IDS,
  copyControlLayout,
  createControlLayout,
  entryCenter,
  entryFromCenter,
  readControlLayout,
  removeControlLayout,
  sanitizeControlLayout,
  writeControlLayout,
  type ControlLayout,
  type ControlLayoutEntry,
  type ControlLayoutId,
  type ControlLayoutOrientation,
} from "@/lib/controlLayout";
const PauseOptionsMenu = lazy(() => import("./PauseOptionsMenu").then((module) => ({ default: module.PauseOptionsMenu })));
const MerchantPanel = lazy(() => import("./MerchantPanel").then((module) => ({ default: module.MerchantPanel })));
const SisterPanel = lazy(() => import("./SisterPanel").then((module) => ({ default: module.SisterPanel })));
const StoryIntro = lazy(() => import("./StoryIntro").then((module) => ({ default: module.StoryIntro })));
import {
  StorySceneOverlay,
  type StorySceneOverlayHandle,
} from "./StorySceneOverlay";
import { AshfenVillage } from "./AshfenVillage";
import {
  AshfenArrival,
  type AshfenArrivalHandle,
} from "./AshfenArrival";
import {
  AshfenVillageInteraction,
  type AshfenVillageInteractionHandle,
} from "./AshfenVillageInteraction";
import { preloadStoryIntroImages } from "@/lib/storyIntro";
import {
  BOSS_CHEST_CLOSED,
  BOSS_CHEST_OPEN,
  DEFAULT_GAME_VIEW_HEIGHT,
  ELITE_COLOR,
  GBA_H,
  GBA_W,
  getGameViewWidth,
  getSceneRenderScale,
  PAL,
  pickSceneRenderScale,
  setGameViewHeight as setRenderGameViewHeight,
  setGameViewWidth,
  setSceneRenderScale,
  TILE,
} from "@/lib/render/constants";
import type { Theme } from "@/lib/render/types";
import { drawGameScene, getGameSceneCamera } from "@/lib/render/scene";
import { beginBossDeath } from "@/lib/render/bossPose";
import { drawMinimap, getMinimapPlacement } from "@/lib/render/minimap";
import {
  DEATH_SCREEN_FADE_SECONDS,
  HERO_ANIMATION_DURATIONS,
  WARRIOR_ATTACK_HIT_AT_SECONDS,
} from "@/lib/render/heroAnimations";
import {
  beginEnemyAtlasDeath,
  shouldRetainEnemyAtlasCorpse,
} from "@/lib/render/enemyAtlases";
import {
  drawAshfenMapBackground,
  hideAshfenMapBackground,
} from "@/lib/render/ashfenBackgroundCanvas";
import {
  drawPaintedFloorBackground,
  hidePaintedFloorBackground,
} from "@/lib/render/paintedFloorBackground";
import {
  clearSave,
  encodeSaveCode,
  isSaveRecord,
  loadSettings,
  readSaveWithRecovery,
  saveSettings,
  storeFloorSnapshot,
  writeSave,
  writeImportedSave,
  type SaveData,
  type SaveRecoveryResult,
} from "@/lib/saveGame";
import {
  ASHFEN_POST_THORNLORD_GATE_TEXT,
  ASHFEN_HUB_SAVE_VERSION,
  canRerollAtSmith,
  getAshfenQuestEntries,
  getAshfenDialogue,
  getAshfenOnboardingProgress,
  getAshfenSmithOnboardingDialogue,
  getAshfenTowerBlockedMessage,
  normalizeAshfenQuestProgress,
  newGameFlow,
  preloadAshfenVillageImages,
  restoreAshfenHubSave,
  shouldGenerateDungeonMerchant,
  type AshfenQuestProgress,
  type VillageMarkerId,
} from "@/lib/ashfenVillage";
import {
  buyVillageBlessingState,
  claimVillageQuestReward,
  ensureTomasSpawn,
  healAtVillageSister,
  openVillageMerchantState,
  recordVillageQuestEvent,
  recordStoryNpcConversation,
  recordVillageWildsMonsterKill,
  returnFromBossToVillage,
  resolveVillageAction,
  resolveVillageGateState,
  getAshfenSouthRoadDestination,
  getAshfenSouthRoadPromptText,
  openAshfenSouthRoadPrompt,
  cancelAshfenSouthRoadPrompt,
  tickVillageRuntime,
  getAshfenArrivalGuide,
  completeTomasDialogue,
  isNearTomas,
  tryCompleteTomasEncounter,
  villageDialogueNext,
} from "@/lib/village/villageRuntime";
import {
  advanceBossStoryScene,
  beginBossStoryScene,
  getStoryStage,
  restoreStoryProgress,
} from "@/lib/storyProgress";
import { WARLOCK_DEFEAT_WARNING } from "@/lib/storyScenes";
import {
  clearUnseenQuestUpdate,
  getNextOfferedQuestId,
  getVisibleQuests,
  markUnseenQuestUpdate,
  shouldShowQuestUpdateBadge,
} from "@/lib/village/questPresentation";
import {
  carveConnectedPathAroundBossRoom,
  carveDedicatedBossRoom,
  chooseBossRoomRect,
  isInsideBossRoom,
  type BossRoomLayout,
} from "@/lib/bossRoom";
import {
  createBossAntechamber,
  createDedicatedBossLevel,
  createPureBossArenaLevel,
  finalDepthForMapCatalog,
  malakarDepthForMapCatalog,
} from "@/lib/bossLevels";
import {
  findFloorSnapshotRecord,
  isTeleportPitLayout,
  isPureBossFloorLayout,
  isPureBossDepth,
  resolveBossFloorStage,
  stageForFloorDepth,
  type BossFloorStage,
} from "@/lib/bossFloorFlow";
import { prepareBossPitSave } from "@/lib/progression/bossArenaMigration";
import { getBottomFloorHint } from "@/lib/progression/floorHint";
import { addCathedralFloorScenery } from "@/lib/cathedralFloor";
import { isKnightGuardingFromHero, reduceKnightGuardDamage } from "@/lib/combat/knightGuard";
import {
  getAreaAccent,
  getAreaBoundedDropDepth,
  getAreaForDepth,
  getAreaStairsEliteKind,
  getAreaNameForDepth,
  getAreaThemeKey,
  getBossForDepth,
  getEnemyCombatDepth,
  getRelicSourceHint,
  NEW_AREA_LAYOUT_VERSION,
  shouldGenerateCryptRuneGate,
} from "@/lib/areaDefinitions";
import {
  STATIC_WORLD_SEED,
  CURRENT_MAP_CATALOG_VERSION,
  STAIRS_UP,
  restoreFloor,
  restoreFloorOrFallback,
  type FloorLevel,
} from "@/lib/floorHistory";
import {
  getProgressionBossCombatStats,
  getRegularEnemyCombatStats,
  getRegularEnemyMoveSpeed,
  getRegularEnemyMoveSpeedScale,
  getRegularEnemyChampionChance,
  getSavageDamageMultiplier,
  rollRegularEnemyKind,
  type ProgressionBossKind,
  type RegularEnemyKind,
} from "@/lib/combatBalance";
import {
  createSmallSlimes,
  GUARDIAN_SLAM,
  shouldSplitSlimeOnDeath,
  SLIME_SPLIT,
} from "@/lib/enemyTelegraphs";
import {
  rollAnyChampionAffix,
  rollFloorChampionAffix,
} from "@/lib/combat/champions";
import {
  advanceCombatTimers,
  applyEnemyHit,
  applyPlayerDamage,
} from "@/lib/combat/hitResolution";
import { updateEnemyAndBossCombat } from "@/lib/combat/update";
import type { Enemy, Shot } from "@/lib/combat/types";
import {
  moveEntityWithCollision,
  movePlayerForFrame,
  recoverBlockedHeroPosition,
} from "@/lib/runtime/playerMovement";
import {
  advanceFrameEffects,
  spawnFrameParticles,
} from "@/lib/runtime/frameEffects";
import {
  affixDescriptions,
  calculateGearAffixTotals,
  cooldownWithAffixes,
  isBellkeepersEcho,
  restoreMpWithAffixes,
  ZERO_GEAR_AFFIX_TOTALS,
  type GearAffixId,
  type GearAffixTotals,
} from "@/lib/gearAffixes";
import { craftRecipe, getCraftingResources, reforgeAffix, type CraftingRecipeId, type CraftedAccessorySlot } from "@/lib/crafting";
import {
  acceptSmithMaterialCommission,
  getSmithMaterialCommissionQuestEntries,
  turnInSmithMaterialCommission,
  type SmithMaterialCommissionId,
} from "@/lib/materialCommissions";
import { getLegendaryDefinition, hasLegendaryEquipped } from "@/lib/legendaryItems";
import {
  applyDuskwatcherBonus,
  applyEventideKillRestore,
  bulwarkDamageReductionPercent,
  malakarsEdgeHeal,
  resolveMalakarsEdgeHit,
  shouldStaffSpellBeFree,
} from "@/lib/legendaryEffects";
import {
  affixRerollCost,
  generateChangedStock,
  normalizeGearPity,
  paidShrineBlessingCost,
  resetGearPity,
  stockRefreshCost,
} from "@/lib/lootDrops";
import {
  playerHitOpacity,
} from "@/lib/hitProtection";
import {
  BAG_CAPACITY,
  compareGear,
  equipStoredGear,
  gearSellValue,
  planFullBagAutoSell,
  planMerchantPurchase,
  purchaseMerchantGear,
  sumEquippedGearStats,
} from "@/lib/gearComparison";
import {
  applyDraggedItemDrop,
  sellBackpackItemsBelowRarity,
  unequipStoredGear,
} from "@/lib/inventory/bagActions";
import { planBestGearUpgrades, sortBackpackItems } from "@/lib/inventory/bagLogic";
import {
  ensureNextItemUid,
  createRangerStartingKit,
  createArcanistStartingKit,
  createWarriorStartingKit,
  getStartingGearForRun,
  rollItem,
} from "@/lib/inventory/itemGeneration";
import {
  ETHER_PRICE,
  itemPrice,
  POTION_PRICE,
  rollShopStock,
} from "@/lib/inventory/merchantLogic";
import {
  buyMerchantPotion,
  refreshMerchantOffers,
  rerollSelectedGearAffixes,
} from "@/lib/inventory/merchantServices";
import {
  canReceiveVillageQuestReward,
  grantVillageQuestInventoryReward,
} from "@/lib/inventory/questRewards";
import { resolveLootPickup } from "@/lib/inventory/lootPickup";
import {
  createEnemyKillRewards,
  createFirstKillIronSwordDrop,
  shouldDropFirstKillIronSword,
} from "@/lib/inventory/lootRewards";
import {
  createBossFallbackGearDrop,
  createChestRewards,
} from "@/lib/inventory/chestRewards";
import type {
  BackpackSortMode,
  InventoryItem as Item,
  LootDrop as Loot,
  EquipmentSlot,
  Rarity,
} from "@/lib/inventory/types";
import { RARITY_COLOR, RARITY_LABEL } from "@/lib/rarityColors";
import { loadAutoSellPreference, saveAutoSellPreference } from "@/lib/autoSellPreference";
import { decorateForest } from "./forestScenery";
import {
  audio,
  DEFAULT_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_KEY_BINDING_LABELS,
  KEY_BINDING_ACTIONS,
  getKeyBindingLabel,
  normalizeKeyBindings,
  getDefaultTouchControlPositions,
  type GameSettings,
  type KeyBindingAction,
} from "@/lib/gameAudio";
import {
  bindKeyboardLayoutLabels,
  bindGameKeyboardInput,
  KEYBOARD_POINTER_IDS,
} from "@/lib/input/keyboardInput";
import {
  createPointerInputHandlers,
  keyboardActivate,
  keyboardRelease,
} from "@/lib/input/pointerInput";
import {
  bindGameLifecycle,
  type VirtualControls,
} from "@/lib/input/touchInput";
import { useTouchControlsInput } from "@/lib/input/useTouchControls";
import {
  findWalkableLootPosition,
} from "@/lib/worldLoot";
import {
  GATE_CLOSED,
  GATE_OPEN,
  GATE_SWITCH,
  GATE_SWITCH_USED,
  RUNE_EYE,
  RUNE_MOON,
  RUNE_SUN,
  addWildsRuneClues,
  placeCryptGate,
  type GateControl,
  type GuardianChamber,
} from "@/lib/dungeonGates";
import { restoreRelicProgress, spendRelicAtMalakarGate } from "@/lib/ancientRelics";
import { stairEliteHitPoints, stairKillGoalForDepth } from "@/lib/stairProgress";
import {
  bossRoomGatePosition,
  bossRoomSealed,
  grandfatherLegacyStairs,
  malakarSealed,
  placePuzzleChest,
  preserveLegacyStairs,
  progressStairsFromKill,
  restorePuzzleEncounters,
  restoreSavedCryptPuzzles,
  syncBossRoomGate,
  syncMalakarSeal,
} from "@/lib/progression/floorState";
import {
  enterBossArenaState,
  resetFloorForDepthState,
  travelToFloorState,
  type FloorTransitionDependencies,
} from "@/lib/progression/floorTransitions";
import { restoreRunFloorState } from "@/lib/progression/floorRestore";
import {
  activateRuneSequence,
  findNearbyCryptRune,
  findNearbyCryptRuneClue,
  readCryptRuneClue,
} from "@/lib/progression/runePuzzle";
import {
  activateBossDoor,
  activateLegacyMalakarSeal,
  openBossExitPortal,
  openWarlockSealExit,
  updateNearbyMalakarSeal,
} from "@/lib/progression/relicSeal";
import { activateShrine } from "@/lib/progression/shrine";
import {
  getArenaDeathRetryDepth,
  installTeleportPit,
  interactWithTeleportPit,
  teleportPitReturnPosition,
  updateNearbyTeleportPit,
} from "@/lib/teleportPit";
import { processStairTile } from "@/lib/progression/stairInteraction";
import {
  ensurePuzzleTrapElites as ensurePuzzleTrapElitesState,
  keepPuzzleChambersClear as keepPuzzleChambersClearState,
  startPuzzleChestTrap as startPuzzleChestTrapState,
  type PuzzleTrapDependencies,
} from "@/lib/progression/puzzleTraps";
import {
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  ASHFEN_RETURN_ARRIVAL_POSITION,
  createAshfenVillageLevel,
  getAshfenLandmarkDialogue,
  getAshfenTargetAction,
  getAshfenVillageResume,
  getAshfenVillageSpawn,
  getAshfenVillageVersion,
  getAshfenVillagers,
  isAshfenVillagePositionBlocked,
} from "@/lib/ashfenWalkableVillage";
import { preloadAshfenTopdownMap } from "@/lib/render/ashfenTopdownMap";
import { HERO_SPRITE_SCALE, preloadCharacterSpriteSheet } from "@/lib/render/characterSprites";
import {
  BELLWATER_TOWN_ID,
  BELLWATER_ARRIVAL_POSITION,
  createBellwaterVillageLevel,
  drawBellwaterMapBackground,
  getBellwaterQuestEntries,
  isBellwaterPositionBlocked,
  keepShrineEnemiesOnStone,
  normalizeBellwaterAreaId,
  resolveBellwaterAction,
  startBellwaterShrineEncounter,
  tickBellwaterVillage,
  travelBellwaterArea,
  travelBetweenAshfenAndBellwater,
} from "@/lib/bellwaterVillage";
import type { HudDomOverlayRefs } from "@/lib/render/hud";
import { guiAssetUrl } from "@/lib/guiAssets";
import {
  BASE_HERO_ATTRIBUTES,
  HERO_STATS_VERSION,
  changeHeroAttribute,
  dexterityBonuses,
  grantHeroLevelPoints,
  migrateHeroStats,
  skillPowerBonus,
  type HeroAttribute,
} from "@/lib/heroAttributes";
import {
  BASE_PLAYER_WALK_SPEED,
  PLAYER_CLASS_IDS,
  applySkillChoice,
  availableSkillChoices,
  getPlayerClass,
  legacyWarriorSkillRanks,
  migrateArcanistSkillRanks,
  remainingSkillChoiceCapacity,
  rankedSkillStats,
  restorePendingSkillChoices,
  skillRank,
  type PlayerClassId,
  type SkillRanks,
} from "@/lib/playerClasses";

/* ------------------------------------------------------------
   Crypt of Malakar — a GBA-style Diablo-like
   All art rendered programmatically at 240x160 (GBA resolution),
   then scaled up with nearest-neighbor.
------------------------------------------------------------ */

// --- Biomes (one per depth) ------------------------------------
const CRYPT_THEME: Theme = {
  name: "CRYPT",
  biome: "crypt",
  bg: "#222936",
  floor1: "#626c79",
  floor2: "#596471",
  floorHi: "#7e8995",
  wallLit: "#727e90",
  wallDark: "#343d50",
  wallTop: "#99a6b5",
  crack: "#414d60",
  glow: "255,170,80",
  mote: "#c99a4a",
};

// The world beyond the crypt — daylight wilds
const WILD_THEME: Theme = {
  name: "WILDS",
  biome: "wilds",
  bg: "#284d45",
  floor1: "#91c66a",
  floor2: "#85bc60",
  floorHi: "#b4da86",
  wallLit: "#428663",
  wallDark: "#285748",
  wallTop: "#73b876",
  crack: "#5b984e",
  glow: "180,255,140",
  mote: "#bff08a",
  outdoor: true,
};

const CATHEDRAL_THEME: Theme = {
  name: "THE DROWNED CATHEDRAL",
  biome: "cathedral",
  bg: "#14262e",
  floor1: "#526f78",
  floor2: "#3e5e68",
  floorHi: "#83a3a8",
  wallLit: "#63818a",
  wallDark: "#263c47",
  wallTop: "#8ba9ad",
  crack: "#34545e",
  glow: "155,118,234",
  mote: "#9ed9dc",
};


function isWild(
  depth: number,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
) {
  return getAreaThemeKey(depth, mapCatalogVersion) === "wilds";
}

function themeFor(
  depth: number,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
  village = false,
  villageTownId?: string,
): Theme {
  if (village) {
    return {
      name: villageTownId === BELLWATER_TOWN_ID ? "BELLWATER" : "ASHFEN",
      bg: "#18221d",
      floor1: "#46523b",
      floor2: "#3d4935",
      floorHi: "#65704b",
      wallLit: "#55614a",
      wallDark: "#1d261e",
      wallTop: "#78815a",
      crack: "#343d2d",
      glow: "255,174,79",
      mote: "#c9a75f",
      accent: "#d4aa50",
      outdoor: true,
    };
  }
  const biome = getAreaThemeKey(depth, mapCatalogVersion);
  if (biome === "cathedral") {
    return { ...CATHEDRAL_THEME, accent: getAreaAccent(depth, mapCatalogVersion) };
  }
  return {
    ...(biome === "wilds" ? WILD_THEME : CRYPT_THEME),
    ...(biome === "crypt" ? CRYPT_FLOOR_LOOKS[depth] : undefined),
    biome,
    accent: getAreaAccent(depth, mapCatalogVersion),
  };
}


type Vec = { x: number; y: number };
type Dir = "up" | "down" | "left" | "right";


type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

type FloatText = { x: number; y: number; life: number; text: string; color: string };

type Level = FloorLevel;

// --- RNG --------------------------------------------------------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Level generation (rooms + corridors) ----------------------
function findStairTargetSpawn(
  tiles: Uint8Array,
  width: number,
  height: number,
  spawn: Vec,
  stairs: Vec,
  gates: GateControl[],
  bossRoom?: BossRoomLayout,
  teleportPit?: { x: number; y: number; width: number; height: number },
) {
  const distances = new Int32Array(tiles.length).fill(-1);
  const start = spawn.y * width + spawn.x;
  const queue = [start];
  distances[start] = 0;
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % width;
    const y = Math.floor(index / width);
    for (const [dx, dy] of directions) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
      const next = ny * width + nx;
      if (distances[next] >= 0 || tiles[next] === 1 || tiles[next] === GATE_CLOSED) continue;
      distances[next] = distances[index] + 1;
      queue.push(next);
    }
  }

  const protectedTiles = new Set<number>();
  for (const gate of gates) {
    protectedTiles.add(gate.gateIndex);
    protectedTiles.add(gate.switchIndex);
    protectedTiles.add(gate.rewardIndex);
    gate.runeIndices.forEach((index) => protectedTiles.add(index));
    gate.guardianChamber?.tileIndices.forEach((index) => protectedTiles.add(index));
  }
  if (teleportPit) {
    for (let y = teleportPit.y; y < teleportPit.y + teleportPit.height; y += 1) {
      for (let x = teleportPit.x; x < teleportPit.x + teleportPit.width; x += 1) {
        protectedTiles.add(y * width + x);
      }
    }
  }

  let best: { x: number; y: number; score: number } | undefined;
  for (let index = 0; index < tiles.length; index++) {
    if ((tiles[index] !== 0 && tiles[index] !== 3) || distances[index] < 4) continue;
    if (protectedTiles.has(index)) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    if (isInsideBossRoom(bossRoom, x, y)) continue;
    if ((x === spawn.x && y === spawn.y) || (x === stairs.x && y === stairs.y)) continue;
    let openNeighbors = 0;
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const tile = tiles[ny * width + nx];
        if (tile === 0 || tile === 3) openNeighbors++;
      }
    }
    if (openNeighbors < 9) continue;
    const score = distances[index] * 4 + openNeighbors;
    if (!best || score > best.score) best = { x, y, score };
  }
  if (best) return { x: best.x, y: best.y };

  // Very small or heavily gated legacy layouts still get a safe target tile.
  for (let index = 0; index < tiles.length; index++) {
    if ((tiles[index] !== 0 && tiles[index] !== 3) || distances[index] < 0) continue;
    if (protectedTiles.has(index)) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    if (isInsideBossRoom(bossRoom, x, y)) continue;
    if ((x === spawn.x && y === spawn.y) || (x === stairs.x && y === stairs.y)) continue;
    if (!best || distances[index] > best.score) best = { x, y, score: distances[index] };
  }
  return best ? { x: best.x, y: best.y } : undefined;
}

function genLevel(
  depth: number,
  seed: number,
  mapCatalogVersion = CURRENT_MAP_CATALOG_VERSION,
  merchantInDungeon = true,
): Level {
  const rand = mulberry32(seed + depth * 1013);
  const wild = isWild(depth, mapCatalogVersion);
  const caveCrypt = !wild && mapCatalogVersion >= 1;
  const malakarDepth = malakarDepthForMapCatalog(mapCatalogVersion);
  const bossKind = getBossForDepth(depth, mapCatalogVersion);
  if (mapCatalogVersion >= 3 && bossKind) {
    if (isPureBossFloorLayout(mapCatalogVersion)) {
      const arena = createPureBossArenaLevel(depth, mapCatalogVersion);
      if (!arena) throw new Error(`Missing pure boss arena for depth ${depth}`);
      if (wild) decorateForest(arena);
      return arena;
    }
    const bossLevel = createDedicatedBossLevel(
      depth,
      stairKillGoalForDepth(depth),
      mapCatalogVersion,
    );
    if (!bossLevel) throw new Error(`Missing dedicated boss floor for depth ${depth}`);
    if (!wild) {
      const gate = placeCryptGate(bossLevel.tiles, bossLevel.w, bossLevel.h, bossLevel.spawn, rand);
      if (gate) {
        bossLevel.gates.push(gate);
        placePuzzleChest(bossLevel, gate);
      }
    } else {
      decorateForest(bossLevel);
    }
    bossLevel.stairTargetSpawn = findStairTargetSpawn(
      bossLevel.tiles,
      bossLevel.w,
      bossLevel.h,
      bossLevel.spawn,
      bossLevel.stairs,
      bossLevel.gates,
      bossLevel.bossRoom,
    );
    return bossLevel;
  }
  const wantsBossRoom = mapCatalogVersion >= 2 &&
    Boolean(bossKind);
  const w = (wild ? 34 : 28) + Math.min(depth, 6) * 2;
  const h = (wild ? 26 : 22) + Math.min(depth, 6);
  const tiles = new Uint8Array(w * h).fill(1);
  const scenery = new Uint8Array(w * h);

  type Room = { x: number; y: number; w: number; h: number };
  const rooms: Room[] = [];
  let reservedBossRoom: Room | undefined;
  const carveTunnel = (startX: number, startY: number, endX: number, endY: number) => {
    let x = startX;
    let y = startY;
    const carve = (cx: number, cy: number) => {
      if (cx < 1 || cy < 1 || cx >= w - 1 || cy >= h - 1) return;
      tiles[cy * w + cx] = 0;
    };
    const bendX = Math.max(
      1,
      Math.min(w - 2, Math.round((startX + endX) / 2 + (rand() - 0.5) * 4)),
    );
    const bendY = Math.max(
      1,
      Math.min(h - 2, Math.round((startY + endY) / 2 + (rand() - 0.5) * 4)),
    );
    const waypoints = [
      { x: bendX, y: startY },
      { x: bendX, y: bendY },
      { x: endX, y: bendY },
      { x: endX, y: endY },
    ];
    const route: Vec[] = [];
    for (const waypoint of waypoints) {
      while (x !== waypoint.x) {
        route.push({ x, y });
        x += x < waypoint.x ? 1 : -1;
      }
      while (y !== waypoint.y) {
        route.push({ x, y });
        y += y < waypoint.y ? 1 : -1;
      }
      route.push({ x, y });
    }
    if (reservedBossRoom && route.some((point) =>
      isInsideBossRoom(reservedBossRoom, point.x, point.y)
    )) {
      carveConnectedPathAroundBossRoom(
        tiles,
        scenery,
        w,
        h,
        { x: startX, y: startY },
        { x: endX, y: endY },
        reservedBossRoom,
      );
      return;
    }
    for (const point of route) carve(point.x, point.y);
  };
  // New catalog crypts use fewer, larger caverns joined by narrow tunnels.
  // Forests and older saved runs keep their established room layout.
  const nRooms = caveCrypt
    ? 4 + Math.floor(rand() * 3) + Math.floor(depth / 2)
    : (wild ? 14 : 6) + Math.floor(rand() * 4) + depth;
  for (let i = 0; i < nRooms; i++) {
    let r: Room | undefined;
    for (let attempt = 0; attempt < (reservedBossRoom ? 100 : 1); attempt++) {
      const rw = caveCrypt
        ? 8 + Math.floor(rand() * 7)
        : (wild ? 6 : 4) + Math.floor(rand() * (wild ? 8 : 5));
      const rh = caveCrypt
        ? 7 + Math.floor(rand() * 5)
        : (wild ? 5 : 4) + Math.floor(rand() * (wild ? 7 : 4));
      const rx = 1 + Math.floor(rand() * (w - rw - 2));
      const ry = 1 + Math.floor(rand() * (h - rh - 2));
      const candidate = { x: rx, y: ry, w: rw, h: rh };
      const overlapsBossRoom = reservedBossRoom &&
        candidate.x < reservedBossRoom.x + reservedBossRoom.w &&
        candidate.x + candidate.w > reservedBossRoom.x &&
        candidate.y < reservedBossRoom.y + reservedBossRoom.h &&
        candidate.y + candidate.h > reservedBossRoom.y;
      if (overlapsBossRoom) continue;
      r = candidate;
      break;
    }
    if (!r) continue;
    const { x: rx, y: ry, w: rw, h: rh } = r;
    if (!caveCrypt) {
      for (let y = ry; y < ry + rh; y++)
        for (let x = rx; x < rx + rw; x++) tiles[y * w + x] = 0;
    } else {
      // Elliptical chambers with a gently irregular edge read as caves rather
      // than square rooms, while keeping a broad, safe center for combat.
      const cx = rx + (rw >> 1);
      const cy = ry + (rh >> 1);
      const radiusX = Math.max(1, rw / 2);
      const radiusY = Math.max(1, rh / 2);
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          const nx = (x - cx) / radiusX;
          const ny = (y - cy) / radiusY;
          const edgeVariation = (rand() - 0.5) * 0.2;
          if (nx * nx + ny * ny <= 1 + edgeVariation) tiles[y * w + x] = 0;
        }
      }
    }
    if (rooms.length) {
      const p = rooms[rooms.length - 1];
      const cx = p.x + (p.w >> 1);
      const cy = p.y + (p.h >> 1);
      const tx = rx + (rw >> 1);
      const ty = ry + (rh >> 1);
      if (caveCrypt) {
        carveTunnel(cx, cy, tx, ty);
      } else if (reservedBossRoom) {
        carveConnectedPathAroundBossRoom(
          tiles, scenery, w, h,
          { x: cx, y: cy },
          { x: tx, y: ty },
          reservedBossRoom,
        );
      } else {
        let tunnelX = cx;
        let tunnelY = cy;
        while (tunnelX !== tx) {
          tiles[tunnelY * w + tunnelX] = 0;
          if (wild && tunnelY + 1 < h - 1) tiles[(tunnelY + 1) * w + tunnelX] = 0;
          tunnelX += tunnelX < tx ? 1 : -1;
        }
        while (tunnelY !== ty) {
          tiles[tunnelY * w + tunnelX] = 0;
          if (wild && tunnelX + 1 < w - 1) tiles[tunnelY * w + tunnelX + 1] = 0;
          tunnelY += tunnelY < ty ? 1 : -1;
        }
      }
    }
    rooms.push(r);
    if (i === 0 && wantsBossRoom) {
      reservedBossRoom = chooseBossRoomRect(w, h, [r], {
        x: r.x + (r.w >> 1),
        y: r.y + (r.h >> 1),
      }) ?? undefined;
    }
  }
  // A side passage creates one short loop in most crypt floors, like an
  // interconnected cave system rather than a single chain of square rooms.
  if (caveCrypt && rooms.length >= 5 && rand() < 0.7) {
    const from = rooms[1];
    const to = rooms[rooms.length - 2];
    carveTunnel(
      from.x + (from.w >> 1),
      from.y + (from.h >> 1),
      to.x + (to.w >> 1),
      to.y + (to.h >> 1),
    );
  }
  // decorative details (cracks in the crypt, flowers/bushes in the wilds)
  for (let i = 0; i < w * h * (wild ? 0.06 : 0.03); i++) {
    const idx = Math.floor(rand() * w * h);
    if (tiles[idx] === 0) tiles[idx] = 3;
  }
  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  const spawn = { x: first.x + (first.w >> 1), y: first.y + (first.h >> 1) };
  let bossRoom: BossRoomLayout | undefined;
  if (wantsBossRoom && reservedBossRoom && rooms.length > 0) {
    const roomCenter = {
      x: reservedBossRoom.x + (reservedBossRoom.w >> 1),
      y: reservedBossRoom.y + (reservedBossRoom.h >> 1),
    };
    const approachRoom = rooms.reduce((nearest, candidate) => {
      const centerX = candidate.x + (candidate.w >> 1);
      const centerY = candidate.y + (candidate.h >> 1);
      const distance = Math.hypot(centerX - roomCenter.x, centerY - roomCenter.y);
      const nearestDistance = Math.hypot(
        nearest.x + (nearest.w >> 1) - roomCenter.x,
        nearest.y + (nearest.h >> 1) - roomCenter.y,
      );
      return distance < nearestDistance ? candidate : nearest;
    }, rooms[0]);
    bossRoom = carveDedicatedBossRoom(
      tiles, scenery, w, h, reservedBossRoom, approachRoom, spawn,
    ) ?? undefined;
  }
  let stairs = bossRoom?.stairs ??
    { x: last.x + (last.w >> 1), y: last.y + (last.h >> 1) };
  // Overlapping rooms must not place both directions on the same tile.
  if (stairs.x === spawn.x && stairs.y === spawn.y) {
    let farthest = 0;
    for (let index = 0; index < tiles.length; index++) {
      if (tiles[index] !== 0 && tiles[index] !== 3) continue;
      const x = index % w;
      const y = Math.floor(index / w);
      const distance = Math.hypot(x - spawn.x, y - spawn.y);
      if (distance <= farthest) continue;
      stairs = { x, y };
      farthest = distance;
    }
  }
  // The entrance is an up staircase; Malakar's exit becomes a portal on defeat.
  tiles[stairs.y * w + stairs.x] = 2;
  if (depth > 1) tiles[spawn.y * w + spawn.x] = STAIRS_UP;
  // 5 = shrine — 1..2 per level, in the middle rooms, never on spawn/stairs
  const nShrines = 1 + (rand() < 0.5 ? 1 : 0);
  for (let i = 0; i < nShrines && rooms.length > 3; i++) {
    const r = rooms[1 + Math.floor(rand() * (rooms.length - 2))];
    const sx = r.x + (r.w >> 1);
    const sy = r.y + (r.h >> 1);
    if ((sx === spawn.x && sy === spawn.y) || (sx === stairs.x && sy === stairs.y)) continue;
    tiles[sy * w + sx] = 5;
  }
  // Legacy runs keep the wandering merchant; new Ashfen-hub runs use the
  // village merchant instead.
  if (merchantInDungeon && rooms.length > 3) {
    for (let tryN = 0; tryN < 8; tryN++) {
      const r = rooms[1 + Math.floor(rand() * (rooms.length - 2))];
      const mx = r.x + 1 + Math.floor(rand() * Math.max(1, r.w - 2));
      const my = r.y + 1 + Math.floor(rand() * Math.max(1, r.h - 2));
      if (mx >= w - 1 || my >= h - 1) continue;
      if (tiles[my * w + mx] !== 0 && tiles[my * w + mx] !== 3) continue;
      if (mx === spawn.x && my === spawn.y) continue;
      if (mx === stairs.x && my === stairs.y) continue;
      tiles[my * w + mx] = 7;
      break;
    }
  }
  // Sparse, one-way-open gates create an optional exploration beat. The
  // placement helper only uses corridor choke points with a spawn-reachable
  // switch, so closing the gate cannot strand the player without its lever.
  const gates: GateControl[] = [];
  if (shouldGenerateCryptRuneGate(depth, mapCatalogVersion)) {
    let gate = placeCryptGate(tiles, w, h, spawn, rand);
    // Organic Wilds maps can lack a viable natural choke point or have too
    // little reachable room for three runes. Guarantee the optional D5/D6
    // clue route with the same safe, sealed side-alcove fallback.
    if (!gate && wild && (depth === 5 || depth === 6)) {
      gate = placeCryptGate(tiles, w, h, spawn, rand, {
        forceAlcove: true,
        protectedIndices: [stairs.y * w + stairs.x],
      });
    }
    if (gate && wild && (depth === 5 || depth === 6)) {
      addWildsRuneClues(tiles, w, h, spawn, gate, rand);
    }
    if (gate) gates.push(gate);
  }
  // treasure chests (kind 8) only appear after a boss is defeated — see boss death
  const level: Level = {
    w, h, tiles, scenery, gates, spawn, stairs,
    ...(bossRoom ? { bossRoom } : {}),
    stairsKillGoal: stairKillGoalForDepth(depth),
    stairsKillCount: 0,
    stairsUnlocked: false,
    stairsTargetKilled: false,
  };
  // Let players spot the reward beyond a closed rune gate before solving it.
  // The guardian chamber remains empty until the chest itself is opened.
  for (const gate of gates) placePuzzleChest(level, gate);
  if (wild) decorateForest(level);
  // The exit stays hidden in the floor until the kill quota is met.
  tiles[stairs.y * w + stairs.x] = 0;
  if (isTeleportPitLayout(mapCatalogVersion) && (depth === 3 || depth === 7)) {
    const bossAtNextDepth = getBossForDepth(depth + 1, mapCatalogVersion);
    if (bossAtNextDepth) {
      installTeleportPit(level, {
        destinationDepth: depth + 1,
        style: wild ? "wilds" : "crypt",
        requiresRelic: depth === 3,
      });
    }
  }
  if (getAreaThemeKey(depth, mapCatalogVersion) === "cathedral") {
    addCathedralFloorScenery(level, rooms, rand);
  }
  level.stairTargetSpawn = findStairTargetSpawn(
    tiles, w, h, spawn, stairs, gates, bossRoom, level.teleportPit,
  );
  level.stairsEliteRequired =
    !wild &&
    !level.teleportPit &&
    !level.bossRoom &&
    !getBossForDepth(depth, mapCatalogVersion) &&
    !level.gates?.length &&
    Boolean(level.stairTargetSpawn) &&
    (level.stairsKillGoal ?? 0) > 0;
  level.stairsEliteSpawned = false;
  return level;

}

function isSolid(lv: Level, tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h) return true;
  const tile = lv.tiles[ty * lv.w + tx];
  return tile === 1 || tile === GATE_CLOSED;
}

function hasClearArrowLine(lv: Level, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const distance = Math.hypot(dx, dy);
  const steps = Math.ceil(distance / 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isSolid(lv, Math.floor((x0 + dx * t) / TILE), Math.floor((y0 + dy * t) / TILE))) {
      return false;
    }
  }
  return true;
}

function isInGuardianChamber(
  lv: Level,
  chamber: number[] | undefined,
  x: number,
  y: number,
) {
  if (!chamber) return true;
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  return chamber.includes(ty * lv.w + tx);
}

function monsterName(kind?: RegularEnemyKind) {
  if (kind === "boneArcher") return "BONE ARCHER";
  if (kind === "advancedGoblin") return "ADVANCED GOBLIN";
  if (kind === "eliteGoblin") return "GOBLIN";
  return kind ? kind.toUpperCase() : "ELITE";
}

// --- Items ------------------------------------------------------
function readCurrentSaveStatus(): SaveRecoveryResult {
  return readSaveWithRecovery({
    updateNextItemUid: ensureNextItemUid,
  });
}
// --- Merchant ---------------------------------------------------
// --- Perks (chosen on level up) ---------------------------------
export type Perk = { id: string; name: string; desc: string; color: string };
const PERKS: Perk[] = [
  { id: "might", name: "MIGHT", desc: "+3 ATTACK", color: "#ff6b4a" },
  { id: "vitality", name: "VITALITY", desc: "+12 MAX HP", color: "#7ef0a0" },
  { id: "ward", name: "WARD", desc: "+2 DEFENSE", color: "#8fb8ff" },
  { id: "swift", name: "SWIFTNESS", desc: "+8% MOVE SPEED", color: "#ffd24a" },
  { id: "focus", name: "FOCUS", desc: "+4 MAX MANA", color: "#c46cff" },
];
function perkLv(h: any, id: string) {
  return h?.perks?.[id] ?? 0;
}
function rollPerks(rand: () => number): string[] {
  const pool = PERKS.map((p) => p.id);
  const out: string[] = [];
  while (out.length < 3 && pool.length) {
    out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  }
  return out;
}
function applyPerk(h: any, id: string) {
  h.perks = { ...(h.perks ?? {}) };
  h.perks[id] = (h.perks[id] ?? 0) + 1;
  if (id === "vitality") {
    h.maxHp += 12;
  }
  if (id === "focus") {
    h.maxMp += 4;
  }
}

// Shrine blessings — temporary boons picked up from shrines in the level.
const BLESSINGS = [
  { id: "heal", name: "RESTORED", color: "#ff5a5a", dur: 0 },
  { id: "atk", name: "MIGHT OF THE OLD GODS", color: "#ffd24a", dur: 30 },
  { id: "speed", name: "SWIFT WINDS", color: "#8fb8ff", dur: 30 },
  { id: "mana", name: "ARCANE SPRING", color: "#c46cff", dur: 0 },
] as const;

function blessActive(h: any, id: string) {
  return h?.bless?.id === id && (h.bless.t ?? 0) > 0;
}

function effAtk(h: any) {
  const gear = sumEquippedGearStats(h.equip ?? {});
  const base =
    h.dmg +
    perkLv(h, "might") * 3 +
    (blessActive(h, "atk") ? 6 : 0) +
    gear.atk;
  return (h.consumableBuffs?.attack ?? 0) > 0 ? Math.round(base * 1.25) : base;
}

function effDef(h: any) {
  const gear = sumEquippedGearStats(h.equip ?? {});
  return (
    perkLv(h, "ward") * 2 +
    gear.def +
    ((h.consumableBuffs?.defense ?? 0) > 0 ? 4 : 0)
  );
}
function effMaxHp(h: any) {
  return h.maxHp + sumEquippedGearStats(h.equip ?? {}).hp;
}

function effMaxMp(h: any) {
  return h.maxMp + sumEquippedGearStats(h.equip ?? {}).mp;
}

function refreshEquippedAffixTotals(h: any) {
  h.gearAffixTotals = calculateGearAffixTotals([
    ...(Object.values(h.equip ?? {}) as any[]),
  ]);
}

function gearAffixTotals(h: any): GearAffixTotals {
  const totals = h?.gearAffixTotals ?? ZERO_GEAR_AFFIX_TOTALS;
  const legendaryCrit = Object.values(h?.equip ?? {}).reduce<number>(
    (sum: number, item: any) => sum + (item?.critChance ?? 0),
    0,
  );
  return legendaryCrit > 0
    ? { ...totals, critChance: totals.critChance + legendaryCrit }
    : totals;
}

type ControlLayoutRect = { x: number; y: number; width: number; height: number };
type ControlLayoutRectMap = Partial<Record<ControlLayoutId, ControlLayoutRect>>;

function orientationForViewport(width: number, height: number): ControlLayoutOrientation {
  return width > height ? "landscape" : "portrait";
}


export default function GbaDiablo() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudDomOverlayRef = useRef<HudDomOverlayRefs>({
    root: null,
    level: null,
    gold: null,
    relic: null,
    statusContainer: null,
    status: null,
    target: null,
    villageStatus: null,
    fps: null,
    blessingPanel: null,
    blessingLabel: null,
    blessingTimer: null,
  });
  const villageBackgroundCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintedFloorBackgroundCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const landscapeMinimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const viewWidth = GBA_W;
  const [canvasViewHeight, setCanvasViewHeight] = useState(GBA_H);
  const [gamePxScale, setGamePxScale] = useState(1);
  const [isLandscape, setIsLandscape] = useState(
    () => typeof window !== "undefined" && getLiveViewportWidth() > getLiveViewportHeight(),
  );
  const gamePxScaleRef = useRef(1);
  const [layoutViewport, setLayoutViewport] = useState(() => ({
    width: typeof window === "undefined" ? 0 : window.innerWidth,
    height: typeof window === "undefined" ? 0 : window.innerHeight,
  }));
  const [gameScreenBox, setGameScreenBox] = useState<ControlLayoutRect & {
    left: number;
    top: number;
  }>({ x: 0, y: 0, width: 0, height: 0, left: 0, top: 0 });
  const initialLayoutOrientation = typeof window !== "undefined"
    ? orientationForViewport(window.innerWidth, window.innerHeight)
    : "portrait";
  const [appliedControlLayout, setAppliedControlLayout] = useState<ControlLayout | null>(
    () => typeof window !== "undefined"
      ? readControlLayout(initialLayoutOrientation)
      : null,
  );
  const [controlEditOpen, setControlEditOpen] = useState(false);
  const [controlLayoutDraft, setControlLayoutDraft] = useState<ControlLayout | null>(null);
  const [controlLayoutResetAll, setControlLayoutResetAll] = useState(false);
  const [controlLayoutSelectedId, setControlLayoutSelectedId] =
    useState<ControlLayoutId>("dpad");
  const [controlLayoutSnap, setControlLayoutSnap] = useState(true);
  const [controlLayoutRects, setControlLayoutRects] =
    useState<ControlLayoutRectMap>({});
  const [controlLayoutClipboardText, setControlLayoutClipboardText] = useState("");
  const [controlLayoutClipboardOpen, setControlLayoutClipboardOpen] = useState(false);
  const controlLayoutDefaultsRef = useRef<
    Partial<Record<ControlLayoutOrientation, ControlLayout>>
  >({});
  const controlLayoutDragRef = useRef<{
    id: ControlLayoutId;
    pointerId: number;
    pointerX: number;
    pointerY: number;
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    entry: ControlLayoutEntry;
  } | null>(null);
  const appliedControlLayoutRef = useRef<ControlLayout | null>(null);
  appliedControlLayoutRef.current = controlEditOpen
    ? controlLayoutDraft
    : appliedControlLayout;
  const isLandscapeRef = useRef(isLandscape);
  isLandscapeRef.current = isLandscape;
  const externalHudLayoutRef = useRef(isLandscape || Boolean(appliedControlLayout) || controlEditOpen);
  externalHudLayoutRef.current =
    isLandscape || Boolean(appliedControlLayout) || controlEditOpen;
  const [rotateHintVisible, setRotateHintVisible] = useState(() => {
    try {
      return window.localStorage.getItem("crypt-malakar-rotate-hint-dismissed") !== "1";
    } catch {
      return true;
    }
  });
  const [hudTick, setHudTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setHudTick((tick) => tick + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  const [screen, setScreen] = useState<"title" | "play" | "dead" | "win">("title");
  const [titlePressStartOpen, setTitlePressStartOpen] = useState(true);
  const warriorBaseReadyRef = useRef(false);
  const [ashfenVillageOpen, setAshfenVillageOpen] = useState(false);
  const [villageGatePrompt, setVillageGatePrompt] = useState(false);
  const [villageSouthRoadPromptOpen, setVillageSouthRoadPromptOpen] = useState(false);
  const [villageSouthRoadFading, setVillageSouthRoadFading] = useState(false);
  const villageSouthRoadPromptRef = useRef(false);
  const villageSouthRoadTransitionPendingRef = useRef(false);
  const villageSouthRoadTransitionTimerRef = useRef<number | null>(null);
  const villageInteractionRef = useRef<AshfenVillageInteractionHandle | null>(null);
  const villageArrivalRef = useRef<AshfenArrivalHandle | null>(null);
  const [villageSelectedMarker, setVillageSelectedMarker] =
    useState<VillageMarkerId>("elder");
  const [villageDialogue, setVillageDialogue] = useState<{
    marker: VillageMarkerId;
    speaker: string;
    text: string;
    portrait?: "nera" | "orin";
    landmark?: boolean;
    closeAfter?: boolean;
  } | null>(null);
  const [villageDialogueDone, setVillageDialogueDone] = useState(false);
  const storySceneRef = useRef<StorySceneOverlayHandle | null>(null);

  useEffect(() => () => {
    if (villageSouthRoadTransitionTimerRef.current !== null) {
      window.clearTimeout(villageSouthRoadTransitionTimerRef.current);
    }
  }, []);
  useEffect(() => {
    const orientation = isLandscape ? "landscape" : "portrait";
    setAppliedControlLayout(readControlLayout(orientation));
    setControlLayoutDraft(null);
    setControlEditOpen(false);
    setControlLayoutResetAll(false);
    controlLayoutDragRef.current = null;
  }, [isLandscape]);

  useEffect(() => {
    if (!controlEditOpen) return;
    const blockGameplayKeys = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Node && shellRef.current?.querySelector(
        '[data-testid="control-layout-editor"]',
      )?.contains(target)) {
        event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", blockGameplayKeys, true);
    return () => window.removeEventListener("keydown", blockGameplayKeys, true);
  }, [controlEditOpen]);

  const [villageQuestLogOpen, setVillageQuestLogOpen] = useState(false);
  const [villageTrackedQuestId, setVillageTrackedQuestId] = useState<string | null>(null);
  const [villageSisterOpen, setVillageSisterOpen] = useState(false);
  const [ashfenVillageArt, setAshfenVillageArt] = useState<{
    background: boolean;
    portraits: Partial<Record<VillageMarkerId, boolean>>;
  }>({ background: false, portraits: {} });
  const [classSelectOpen, setClassSelectOpen] = useState(false);
  const [classSelectIndex, setClassSelectIndex] = useState(0);
  const [pendingNewGame, setPendingNewGame] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [introReplay, setIntroReplay] = useState(false);
  const [saveTransferMode, setSaveTransferMode] = useState<"export" | "import" | null>(null);
  const [saveExportCode, setSaveExportCode] = useState("");
  const [storyIntroImageAvailability, setStoryIntroImageAvailability] = useState<
    readonly boolean[]
  >([]);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [audioVolumeAnnouncement, setAudioVolumeAnnouncement] = useState("");
  const [keyboardLayoutLabels, setKeyboardLayoutLabels] = useState<
    Partial<Record<KeyBindingAction, string>>
  >({});
  const [menuIdx, setMenuIdx] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [keyBindingsOpen, setKeyBindingsOpen] = useState(false);
  const [optIdx, setOptIdx] = useState(0);
  const [rebindingAction, setRebindingAction] = useState<KeyBindingAction | null>(null);
  const [bindingError, setBindingError] = useState("");
  const optionsListRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState("");
  const [autoSellNotice, setAutoSellNotice] = useState<{
    itemText: string;
    gold: number;
  } | null>(null);
  const [autoSellEnabled, setAutoSellEnabled] = useState(loadAutoSellPreference);
  const autoSellEnabledRef = useRef(autoSellEnabled);
  autoSellEnabledRef.current = autoSellEnabled;
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;
  const fpsCounterRef = useRef({ windowStart: 0, frames: 0, value: 0 });

  const advanceTitlePressStart = useCallback(() => {
    if (!titlePressStartOpen || !warriorBaseReadyRef.current) return;
    audio.unlockMusicFromGesture();
    setTitlePressStartOpen(false);
  }, [titlePressStartOpen]);

  useEffect(() => {
    let mounted = true;
    void preloadAshfenVillageImages(import.meta.env.BASE_URL).then((art) => {
      if (mounted) setAshfenVillageArt(art);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const updateSetting = useCallback(<K extends keyof GameSettings>(k: K, v: GameSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [k]: v };
      if (
        k === "leftHanded" &&
        !prev.touchControlPositionsCustomized &&
        !prev.touchControlPositionsMigrationPending
      ) {
        next.touchControlPositions = getDefaultTouchControlPositions(Boolean(v));
      }
      saveSettings(next);
      audio.applySettings(next);
      return next;
    });
  }, []);
  const updateAudioVolume = (
    key: "musicVolume" | "sfxVolume",
    value: number,
  ) => {
    updateSetting(key, value);
    const label = key === "musicVolume" ? "Music" : "Sound effects";
    setAudioVolumeAnnouncement(`${label} volume level ${value} of 8.`);
  };

  useEffect(() => {
    audio.applySettings(settingsRef.current);
    return () => audio.stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 1400);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!autoSellNotice) return;
    const id = setTimeout(() => setAutoSellNotice(null), 2000);
    return () => clearTimeout(id);
  }, [autoSellNotice]);

  useEffect(() => {
    if (!keyBindingsOpen) {
      setKeyboardLayoutLabels({});
      return;
    }
    return bindKeyboardLayoutLabels(settings.keyBindings, setKeyboardLayoutLabels);
  }, [keyBindingsOpen, settings.keyBindings]);

  useEffect(() => {
    if (screen !== "title") return;
    const unlockMusic = () => audio.unlockMusicFromGesture();
    window.addEventListener("pointerdown", unlockMusic, { once: true });
    window.addEventListener("keydown", unlockMusic, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockMusic);
      window.removeEventListener("keydown", unlockMusic);
    };
  }, [screen]);
  useEffect(() => {
    if (screen !== "title") return;
    // Warm the options chunk after the title is visible, without blocking first paint.
    const timer = window.setTimeout(() => { void import("./PauseOptionsMenu"); }, 1800);
    return () => window.clearTimeout(timer);
  }, [screen]);

  const stateRef = useRef<any>(null);
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as any).__game = stateRef;
      (window as any).__touchControls = virtRef;
      (window as any).__generateLevelForTests = genLevel;
    }
  }, []);
  const sceneBufferRef = useRef<HTMLCanvasElement | null>(null);
  const virtRef = useRef<VirtualControls>({
    mx: 0,
    my: 0,
    atk: false,
    sk1: false,
    sk2: false,
    sk3: false,
    potHp: false,
    potMp: false,
  });
  const {
    touchInputsRef,
    touchControlsRef,
    touchGroupRefs,
    touchLayoutMeasuredForMigration,
    touchDragRef,
    movingTouchGroup,
    touchControlMoveAnnouncement,
    resetTouchControlGroup,
    resetTouchControlPositions,
    resolveLegacyTouchLayout,
    beginTouchControlMove,
    moveTouchControl,
    moveTouchControlByKeyboard,
    finishTouchControlMove,
  } = useTouchControlsInput({
    settings,
    settingsRef,
    setSettings,
    virtualControls: virtRef,
    setToast,
    isLandscape,
    touchControlsVisible: screen === "play" && !introOpen,
  });

  const [gearTick, setGearTick] = useState(0);
  const warriorBaseArt = useWarriorBaseRenderReadiness(
    stateRef.current,
    () => readCurrentSaveStatus().save,
  );
  warriorBaseReadyRef.current = warriorBaseArt.ready;
  const rangerArt = useRangerRenderReadiness(stateRef.current, () => readCurrentSaveStatus().save);
  const arcanistArt = useArcanistRenderReadiness(stateRef.current, () => readCurrentSaveStatus().save);
  const [bagOpen, setBagOpen] = useState(false);
  const [skillChoiceOpen, setSkillChoiceOpen] = useState(false);
  const [perkChoiceOpen, setPerkChoiceOpen] = useState(false);
  const [heroStatsOpen, setHeroStatsOpen] = useState(false);
  const [heroSkillsOpen, setHeroSkillsOpen] = useState(false);
  const [levelUpNotice, setLevelUpNotice] = useState<number | null>(null);
  const [navQuestLogOpen, setNavQuestLogOpen] = useState(false);
  const bagCloseRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (bagOpen) bagCloseRef.current?.focus();
  }, [bagOpen]);
  const [selectedBagUid, setSelectedBagUid] = useState<number | null>(null);
  const selectedBagUidRef = useRef(selectedBagUid);
  selectedBagUidRef.current = selectedBagUid;
  const [merchantComparisonUid, setMerchantComparisonUid] = useState<number | null>(null);
  const [drag, setDrag] = useState<any>(null);
  const dragRef = useRef<any>(null);
  const pausedRef = useRef(false);
  pausedRef.current =
    !rangerArt.ready ||
    !warriorBaseArt.ready ||
    !arcanistArt.ready ||
    bagOpen ||
    optionsOpen ||
    controlEditOpen ||
    introOpen ||
    classSelectOpen ||
    saveTransferMode !== null ||
    (ashfenVillageOpen && !stateRef.current?.walkableVillage) ||
    !!stateRef.current?.shrinePrompt ||
    !!stateRef.current?.shop ||
    skillChoiceOpen ||
    perkChoiceOpen ||
    heroStatsOpen ||
    heroSkillsOpen ||
    navQuestLogOpen;
  const ashfenBackgroundMenuOpenRef = useRef(false);
  ashfenBackgroundMenuOpenRef.current =
    pausedRef.current ||
    keyBindingsOpen ||
    classSelectOpen ||
    villageQuestLogOpen ||
    villageSisterOpen ||
    heroStatsOpen ||
    heroSkillsOpen ||
    navQuestLogOpen;

  // Keep square game pixels in both orientations. Portrait uses a square
  // 240x240 viewport; landscape retains its 240x160 game window.
  useEffect(() => {
    const compute = () => {
      applyLiveViewportHeight();
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      const landscape = getLiveViewportWidth() > getLiveViewportHeight();
      const nextScale = rect.width / GBA_W;
      if (!Number.isFinite(nextScale) || nextScale <= 0 || rect.height <= 0) return;
      const nextViewHeight = landscape ? DEFAULT_GAME_VIEW_HEIGHT : GBA_W;
      if (nextViewHeight !== GBA_H) {
        setRenderGameViewHeight(nextViewHeight);
        setCanvasViewHeight(nextViewHeight);
      }
      const shellRect = shellRef.current?.getBoundingClientRect();
      if (shellRect) {
        const nextBox = {
          x: rect.left - shellRect.left,
          y: rect.top - shellRect.top,
          left: rect.left - shellRect.left,
          top: rect.top - shellRect.top,
          width: rect.width,
          height: rect.height,
        };
        setGameScreenBox((current) =>
          Math.abs(current.left - nextBox.left) < 0.5 &&
          Math.abs(current.top - nextBox.top) < 0.5 &&
          Math.abs(current.width - nextBox.width) < 0.5 &&
          Math.abs(current.height - nextBox.height) < 0.5
            ? current
            : nextBox,
        );
      }
      setLayoutViewport((current) =>
        current.width === window.innerWidth && current.height === window.innerHeight
          ? current
          : { width: window.innerWidth, height: window.innerHeight },
      );
      setIsLandscape((current) => current === landscape ? current : landscape);
      if (Number.isFinite(nextScale) && nextScale > 0 &&
          Math.abs(nextScale - gamePxScaleRef.current) > 0.01) {
        gamePxScaleRef.current = nextScale;
        setGamePxScale(nextScale);
      }
      setGameViewWidth(GBA_W);
      setSceneRenderScale(pickSceneRenderScale(rect.width, window.devicePixelRatio || 1));
    };
    compute();
    const wrap = wrapRef.current;
    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(compute)
      : null;
    if (wrap) observer?.observe(wrap);
    window.addEventListener("resize", compute);
    window.addEventListener("orientationchange", compute);
    window.visualViewport?.addEventListener("resize", compute);
    const delayedCompute = () => window.setTimeout(compute, 300);
    window.addEventListener("orientationchange", delayedCompute);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", compute);
      window.removeEventListener("orientationchange", compute);
      window.removeEventListener("orientationchange", delayedCompute);
      window.visualViewport?.removeEventListener("resize", compute);
    };
  }, []);

  const [saveRecovery, setSaveRecovery] = useState<SaveRecoveryResult>(() => readCurrentSaveStatus());
  const hasSave = saveRecovery.save;
  useEffect(() => {
    setSaveRecovery(readCurrentSaveStatus());
  }, [screen]);

  const startGame = useCallback((load: SaveData | null, requestedClass?: PlayerClassId) => {
    void import("./PauseOptionsMenu");
    const bossPitUpgrade = prepareBossPitSave(load);
    if (load && bossPitUpgrade) {
      load = {
        ...load,
        mapCatalogVersion: bossPitUpgrade.mapCatalogVersion,
        bossStage: bossPitUpgrade.bossStage as SaveData["bossStage"],
        floors: bossPitUpgrade.floors,
      };
    }
    const heroStats = load
      ? migrateHeroStats(load)
      : {
          statsVersion: HERO_STATS_VERSION,
          attributes: { ...BASE_HERO_ATTRIBUTES },
          statPoints: 0,
        };
    const restoredHub = restoreAshfenHubSave(load);
    const villageHubEnabled = load
      ? restoredHub.enabled
      : true;
    const legacyLoad = Boolean(load && !load.classId);
    const playerClass = getPlayerClass(load?.classId ?? requestedClass);
    const onboarding = load
      ? getAshfenOnboardingProgress(load)
      : {
          elderSpokenTo: Boolean(requestedClass),
          classChosen: Boolean(requestedClass),
        };
    const loadedSkillRanks = load?.skillRanks
      ? { ...load.skillRanks }
      : legacyLoad
        ? legacyWarriorSkillRanks()
        : {};
    const savedSkillRanks = playerClass.id === "arcanist"
      ? migrateArcanistSkillRanks(loadedSkillRanks)
      : loadedSkillRanks;
    const startingGear = onboarding.classChosen
      ? getStartingGearForRun(
          playerClass.id,
          load ? { armor: load.armor ?? null, helmet: load.helmet ?? null } : null,
        )
      : { armor: null, helmet: null };
    void preloadCharacterSpriteSheet();
    const seed = load && Number.isFinite(load.seed)
      ? load.seed!
      : STATIC_WORLD_SEED;
    // Old saves, including those with the fixed world seed, keep their catalog.
    const mapCatalogVersion = load
      ? (load.mapCatalogVersion ?? 0)
      : CURRENT_MAP_CATALOG_VERSION;
    const savedDepth = load
      ? Math.max(1, Math.min(finalDepthForMapCatalog(mapCatalogVersion), load.depth))
      : 1;
    const retryDepth = getArenaDeathRetryDepth(
      savedDepth,
      mapCatalogVersion,
      load?.hp,
      load?.bossStage,
      isTeleportPitLayout,
      isPureBossDepth,
    );
    const arenaDeathRetry = retryDepth !== null;
    const depth = retryDepth ?? savedDepth;
    const bossStage = arenaDeathRetry
      ? "normal"
      : resolveBossFloorStage(depth, mapCatalogVersion, load?.bossStage, load?.hp === 0);
    const bossKind = getBossForDepth(depth, mapCatalogVersion);
    const villageOpen = load ? restoredHub.villageOpen : true;
    const villageTownId =
      load?.villageTownId === BELLWATER_TOWN_ID ? BELLWATER_TOWN_ID : "ashfen";
    const loadedVillageVersion = load ? getAshfenVillageVersion(load) : undefined;
    const walkableVillage = !load || loadedVillageVersion !== undefined;
    const walkableVillageVersion = loadedVillageVersion !== undefined &&
      loadedVillageVersion < ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
      ? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
      : loadedVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
    if (villageOpen) {
      void import("./MerchantPanel");
      void import("./SisterPanel");
    }
    if (villageOpen && walkableVillage) preloadAshfenTopdownMap();
    const level = villageOpen && walkableVillage
      ? villageTownId === BELLWATER_TOWN_ID
        ? createBellwaterVillageLevel()
        : createAshfenVillageLevel(walkableVillageVersion)
      : bossStage === "antechamber" && bossKind
      ? createBossAntechamber(depth, bossKind)
      : genLevel(
          depth,
          seed,
          mapCatalogVersion,
          shouldGenerateDungeonMerchant(
            villageHubEnabled ? ASHFEN_HUB_SAVE_VERSION : undefined,
          ),
        );
    const solvedPuzzles = load?.solvedPuzzles ?? [];
    const puzzleProgress = load?.puzzleProgress ?? {};
    const claimedPuzzleRewards = load?.claimedPuzzleRewards ?? [];
    const defeatedPuzzleGuardians = load?.defeatedPuzzleGuardians ?? [];
    if (!(villageOpen && walkableVillage)) {
      restoreSavedCryptPuzzles(
        level, depth, solvedPuzzles, puzzleProgress, GATE_CLOSED, GATE_OPEN,
      );
    }
    const s = {
      seed,
      mapCatalogVersion,
      ...(villageHubEnabled ? { villageHubVersion: ASHFEN_HUB_SAVE_VERSION } : {}),
      depth,
      bossStage,
      ...restoreRelicProgress(load, mapCatalogVersion),
      gearLuck: normalizeGearPity(load?.gearLuck),
      firstKillIronSwordDropped: Boolean(load?.firstKillIronSwordDropped),
      newItemsSeen: load?.newItemsSeen === true,
      deepestDepth: Math.max(depth, load?.deepestDepth ?? depth),
      level,
      floors: { ...(isSaveRecord(load?.floors) ? load.floors : {}) },
      villageOpen,
      walkableVillage,
      walkableVillageVersion,
      villageTownId,
      bellwaterAreaId: normalizeBellwaterAreaId(load?.bellwaterAreaId),
      bellwaterQuestAccepted: load?.bellwaterQuestAccepted === true,
      bellwaterLanternFound: load?.bellwaterLanternFound === true,
      bellwaterQuestClaimed: load?.bellwaterQuestClaimed === true,
      bellwaterFenQuestAccepted: load?.bellwaterFenQuestAccepted === true,
      bellwaterMoonmintsFound: Array.isArray(load?.bellwaterMoonmintsFound)
        ? [...load.bellwaterMoonmintsFound]
        : [],
      bellwaterFenQuestClaimed: load?.bellwaterFenQuestClaimed === true,
      bellwaterShrineQuestAccepted: load?.bellwaterShrineQuestAccepted === true,
      bellwaterShrineBattleStarted: load?.bellwaterShrineBattleStarted === true,
      bellwaterShrineBattleCleared: load?.bellwaterShrineBattleCleared === true,
      bellwaterShrineRewardClaimed: load?.bellwaterShrineRewardClaimed === true,
      bellwaterClapperFound: load?.bellwaterClapperFound === true,
      bellwaterShrineQuestClaimed: load?.bellwaterShrineQuestClaimed === true,
      villageArrivalT: load ? 0 : 3,
      elderSpokenTo: onboarding.elderSpokenTo,
      classChosen: onboarding.classChosen,
      villageBannerT: villageOpen ? 2 : 0,
      villageConversationOpen: false,
      villagePromptOpen: false,
      nearbyVillageTarget: null as string | null,
      villageNextDepth: load ? restoredHub.villageNextDepth : null,
      villageVictoryPending: load ? restoredHub.villageVictoryPending : false,
      villageBlessingPending: load ? restoredHub.villageBlessingPending : false,
      villageMerchantStock: load && Array.isArray(load.villageMerchantStock)
        ? [...load.villageMerchantStock]
        : null,
      villageService: null as null | "merchant" | "smith" | "crafting",
      ashfenQuests: villageHubEnabled
        ? restoredHub.ashfenQuests
        : normalizeAshfenQuestProgress(null),
      storyProgress: restoreStoryProgress(load?.storyProgress, restoredHub.ashfenQuests),
      tutorialSeen: Boolean(load?.tutorialSeen),
      unseenQuestUpdate: load?.unseenQuestUpdate === true,
      tomasPositions: load && isSaveRecord(load.tomasPositions)
        ? { ...load.tomasPositions }
        : {},
      nearbyTomas: false,
      tomasDialogueOpen: false,
      tomasActionLatch: false,
      storyActionLatch: false,
      merchantStocks: {} as Record<string, Item[]>,
      solvedPuzzles: [...solvedPuzzles],
      puzzleProgress: { ...puzzleProgress },
      claimedPuzzleRewards: [...claimedPuzzleRewards],
      defeatedPuzzleGuardians: [...defeatedPuzzleGuardians],
      explored: new Uint8Array(level.w * level.h),

      hero: {
        x: level.spawn.x * TILE + TILE / 2,
        y: level.spawn.y * TILE + TILE / 2,
        hp: load ? Math.max(1, Math.min(load.maxHp, load.hp ?? load.maxHp)) : playerClass.start.hp,
        maxHp: load ? load.maxHp : playerClass.start.hp,
        mp: load
          ? Math.max(0, Math.min(
              load.maxMp + [
                load.weapon, load.armor, load.helmet, load.amulet, load.ring, load.boots, load.gloves,
              ].reduce((sum, item) => sum + (item?.mp ?? 0), 0),
              load.mp ?? load.maxMp,
            ))
          : playerClass.start.mp,
        maxMp: load ? load.maxMp : playerClass.start.mp,
        bless: null,
        floorBlessingDepth:
          load?.floorBlessingType === "swift" && load.floorBlessingDepth === depth
            ? depth
            : null,
        floorBlessingType:
          load?.floorBlessingType === "swift" && load.floorBlessingDepth === depth
            ? "swift"
            : null,

        dmg: load ? load.dmg : playerClass.start.attack,
        statsVersion: heroStats.statsVersion,
        attributes: heroStats.attributes,
        statPoints: heroStats.statPoints,
        atkCd: 0,
        hurtT: 0,
        hitProtectionT: 0,
        hitStopT: 0,
        animT: 0,
        step: 0,
        walkedDistance: 0,
        moving: false,
        dir: "down" as Dir,
        attacking: 0,
        attackDir: null as Dir | null,
        warriorAttackPending: false,
        warriorAttackHitT: 0,
        warriorAttackDamage: 0,
        warriorAttackDirection: "down" as Dir,
        deathT: 0,
        cds: [0, 0, 0] as number[],
        dashT: 0,
        dashSpeed: 300,
        dashDamageMultiplier: 0,
        dashColor: "#8fb8ff",
        dashDir: { x: 0, y: 0 },
        spinT: 0,
        novaT: 0,
        warriorSpinFrame: -1,
        warriorSpinDamage: 0,
        warriorSpinRadius: 0,
        warriorSpinColor: "#ffd24a",
        warriorChargeT: 0,
        warriorChargeHit: false,
        warriorChargeDamage: 0,
        warriorChargeRadius: 14,
        warriorChargeColor: "#8fb8ff",
        warriorNovaHit: false,
        warriorNovaDamage: 0,
        warriorNovaRadius: 46,
        warriorNovaColor: "#c46cff",
        arcanistCast: null as null | {
          animation: "attack" | "walk-attack" | "fireball" | "blink" | "grave-wave";
          elapsed: number;
          duration: number;
          releaseAt: number;
          damage: number;
          mpRefund: number;
          direction: Dir;
          released: boolean;
        },
        gold: load ? load.gold : 0,
        potHp: load?.potHp ?? 2,
        potMp: load?.potMp ?? 1,
        quickConsumableUid: load?.quickConsumableUid ?? null,
        consumableBuffs: load?.consumableBuffs ?? {},
        potCd: 0,
        xp: load ? load.xp : 0,
        level: load ? load.heroLevel : 1,
        nextXp: load ? load.nextXp : 20,
        classId: playerClass.id,
        skillRanks: savedSkillRanks,
        skillPending: onboarding.classChosen
          ? restorePendingSkillChoices(
              playerClass.id,
              savedSkillRanks,
              load?.heroLevel ?? 1,
              load?.skillPending,
            )
          : 0,
        equip: {
          weapon: (load?.weapon ?? null) as Item | null,
          armor: startingGear.armor as Item | null,
          helmet: startingGear.helmet as Item | null,
          amulet: (load?.amulet ?? null) as Item | null,
          ring: (load?.ring ?? null) as Item | null,
          boots: (load?.boots ?? null) as Item | null,
          gloves: (load?.gloves ?? null) as Item | null,
        },
        bag: (load?.bag ?? []) as Item[],
        perks: (load?.perks ?? {}) as Record<string, number>,
        pending: 0,
        perkChoices: [] as string[],
      },

      enemies: [] as Enemy[],
      shots: [] as Shot[],
      arcanistEffects: [] as ArcanistVisualEffect[],
      arcanistBurns: {} as Record<number, ArcanistBurnState>,
      bossAlive: false,
      loot: [] as Loot[],

      particles: [] as Particle[],
      floats: [] as FloatText[],
      cam: { x: 0, y: 0 },
      t: 0,
      pitEffectsTime: 0,
      pitJumpT: null as number | null,
      pitJumpDepth: null as number | null,
      shake: 0,
      msg: load
        ? `Continue — ${getAreaNameForDepth(depth, mapCatalogVersion)} D${depth}`
        : `CRYPT D1`,

      msgT: 2,
      lastId: load?.nextEntityId ?? 1,
      shop: null as null | { stock: Item[] },
      shopTile: -1,
      shrinePrompt: false,
      travelArrivalIndex: -1,
      saveElapsed: 0,
    };
    if (villageOpen && walkableVillage) {
      s.msg = "";
      s.msgT = 0;
    }
    const loadedFloors = isSaveRecord(load?.floors) ? load.floors : {};
    const currentFloorSnapshot = findFloorSnapshotRecord(
      loadedFloors,
      depth,
      mapCatalogVersion,
      bossStage,
    );
    const restoredRunFloor = restoreRunFloorState(s, load, {
      skipDungeonRestore: villageOpen && walkableVillage,
      hasFloorRecord: currentFloorSnapshot.found,
      floorRecord: currentFloorSnapshot.record,
      tileSize: TILE,
      stairsUp: STAIRS_UP,
      gateClosed: GATE_CLOSED,
      resetFloorForDepth,
      restoreFloorOrFallback,
      isSaveRecord,
      refreshEquippedAffixTotals,
      grandfatherLegacyStairs,
      preserveLegacyStairs,
      restorePuzzleEncounters: (state) =>
        restorePuzzleEncounters(state, { tileSize: TILE, findWalkableLootPosition }),
      keepPuzzleChambersClear,
      ensurePuzzleTrapElites,
      syncBossRoomGate,
      monsterName,
      isSolid,
      ensureTomasSpawn,
      getBossForDepth,
    });
    if (
      load &&
      !villageOpen &&
      !walkableVillage &&
      (currentFloorSnapshot.legacy || !restoredRunFloor.restoredCurrentFloor)
    ) {
      // Promote legacy keys and persist a one-time safe fallback if an old or
      // damaged save did not contain a usable snapshot for this floor.
      writeSave(s);
    }
    if (villageOpen && walkableVillage) {
      const villageResume = villageTownId === BELLWATER_TOWN_ID
        ? load?.heroPosition &&
          Number.isFinite(load.heroPosition.x) &&
          Number.isFinite(load.heroPosition.y) &&
          load.heroPosition.x >= 0 &&
          load.heroPosition.x <= 384 &&
          load.heroPosition.y >= 0 &&
          load.heroPosition.y <= 258
          ? { position: load.heroPosition, direction: "down" as const }
          : { position: BELLWATER_ARRIVAL_POSITION, direction: "right" as const }
        : getAshfenVillageResume(
            loadedVillageVersion,
            load?.heroPosition,
            !load,
          );
      s.hero.x = villageResume.position.x;
      s.hero.y = villageResume.position.y;
      s.hero.dir = villageResume.direction;
      recoverBlockedHeroPosition(s, {
        tileSize: TILE,
        isSolid,
        isVillagePositionBlocked: (x, y, malakarDefeated) =>
          s.villageTownId === BELLWATER_TOWN_ID
            ? isBellwaterPositionBlocked(x, y, s.bellwaterAreaId)
            : isAshfenVillagePositionBlocked(
            x, y, getAshfenVillagers(s.walkableVillageVersion),
            malakarDefeated, undefined, s.walkableVillageVersion,
            getAshfenSouthRoadDestination(s) !== null,
          ),
      });
      if (
        villageTownId === BELLWATER_TOWN_ID &&
        normalizeBellwaterAreaId(s.bellwaterAreaId) === "bellShrine" &&
        s.bellwaterShrineQuestAccepted &&
        !s.bellwaterShrineBattleCleared
      ) {
        startBellwaterShrineEncounter(s);
      }
    }
    if (arenaDeathRetry && s.level.teleportPit) {
      s.level.teleportPit.open = true;
      s.level.teleportPit.awaitingRelicConfirmation = false;
      if (s.level.teleportPit.requiresRelic) s.level.teleportPit.relicConsumed = true;
      const retryPosition = teleportPitReturnPosition(s.level, TILE, isSolid);
      if (retryPosition) {
        s.hero.x = retryPosition.x;
        s.hero.y = retryPosition.y;
      }
    }
    // Retain the legacy save field for compatibility. The blocking controls
    // tutorial has been removed; the separate story intro remains available.
    if (load?.hp === 0) {
      // Retry is a fresh attempt, not a Continue at the minimum clamped 1 HP.
      // Preserve cleared enemies, loot, equipment and mana from the save.
      s.hero.hp = effMaxHp(s.hero);
      s.hero.hitProtectionT = 2;
    }
    s.tutorialSeen = true;
    stateRef.current = s;
    setMerchantComparisonUid(null);
    writeSave(s);
    setSaveRecovery(readCurrentSaveStatus());
    setBagOpen(false);
    setHeroStatsOpen(false);
    setHeroSkillsOpen(false);
    setLevelUpNotice(null);
    setSkillChoiceOpen(false);
    setNavQuestLogOpen(false);
    setGearTick((n) => n + 1);
    setClassSelectOpen(false);
    setScreen("play");
    setVillageDialogue(null);
    setVillageDialogueDone(false);
    setVillageQuestLogOpen(false);
    setVillageTrackedQuestId(null);
    setVillageGatePrompt(false);
    setVillageSisterOpen(false);
    setVillageSelectedMarker("elder");
    setAshfenVillageOpen(Boolean(s.villageOpen));

  }, []);

  const startNew = useCallback(async () => {
    clearSave();
    setClassSelectIndex(0);
    setPendingNewGame(false);
    setClassSelectOpen(false);
    setScreen("title");
    setIntroOpen(false);
    setIntroReplay(false);
    if (newGameFlow(settingsRef.current.storyIntro).includes("story-intro")) {
      const [, imageAvailability] = await Promise.all([
        import("./StoryIntro"),
        preloadStoryIntroImages(import.meta.env.BASE_URL),
      ]);
      setStoryIntroImageAvailability(imageAvailability);
      setPendingNewGame(true);
      setIntroReplay(false);
      setIntroOpen(true);
      return;
    }
    startGame(null);
  }, [startGame]);

  const applyVillageClass = useCallback((classId: PlayerClassId) => {
    const st = stateRef.current;
    if (
      !st?.villageOpen ||
      !st?.walkableVillage ||
      !st.elderSpokenTo ||
      st.classChosen
    ) {
      setClassSelectOpen(false);
      return;
    }
    const playerClass = getPlayerClass(classId);
    const hero = st.hero;
    hero.classId = playerClass.id;
    hero.hp = playerClass.start.hp;
    hero.maxHp = playerClass.start.hp;
    hero.mp = playerClass.start.mp;
    hero.maxMp = playerClass.start.mp;
    hero.dmg = playerClass.start.attack;
    hero.skillRanks = {};
    hero.skillPending = 1;
    const starterItems = playerClass.id === "warrior"
      ? createWarriorStartingKit()
      : playerClass.id === "ranger"
        ? createRangerStartingKit()
        : createArcanistStartingKit();
    hero.equip.weapon = starterItems.find((item) => item.slot === "weapon") ?? null;
    hero.equip.armor = starterItems.find((item) => item.slot === "armor") ?? null;
    hero.equip.helmet = starterItems.find((item) => item.slot === "helmet") ?? null;
    hero.bag.push(...starterItems.filter((item) =>
      item.slot !== "weapon" && item.slot !== "armor" && item.slot !== "helmet"
    ));
    if (playerClass.id === "warrior") {
      // The blacksmith's sword satisfies the one-time guaranteed Iron Sword reward.
      st.firstKillIronSwordDropped = true;
      st.newItemsSeen = false;
      st.villageConversationOpen = true;
      setVillageDialogue({
        marker: "smith",
        speaker: "SMITH BRANNOCH",
        text: "Take these. They'll keep you alive.",
        closeAfter: true,
      });
      setVillageDialogueDone(false);
    } else if (playerClass.id === "ranger") {
      // The Worn Shortbow satisfies the one-time guaranteed first weapon.
      st.firstKillIronSwordDropped = true;
      st.newItemsSeen = false;
      st.villageConversationOpen = true;
      setVillageDialogue({
        marker: "smith",
        speaker: "SMITH BRANNOCH",
        text: "A bow, a hood, a coat. Wear them well, ranger.",
        closeAfter: true,
      });
      setVillageDialogueDone(false);
    } else {
      // The Arcanist's wand is in the bag, so no guaranteed sword drop is needed.
      st.firstKillIronSwordDropped = true;
      st.newItemsSeen = false;
      st.villageConversationOpen = false;
    }
    st.classChosen = true;
    st.villageService = null;
    setClassSelectOpen(false);
    writeSave(st);
    setSaveRecovery(readCurrentSaveStatus());
    setGearTick((n) => n + 1);
    setHudTick((n) => n + 1);
  }, []);

  const continueGame = useCallback(() => {
    const recovery = readCurrentSaveStatus();
    const save = recovery.save;
    setSaveRecovery(recovery);
    if (save) {
      if (recovery.source !== "main") setToast("RESTORED FROM BACKUP");
      setIntroOpen(false);
      setIntroReplay(false);
      startGame(save);
    }
  }, [startGame]);

  // ---------- menu / options ----------
  const closeOptions = useCallback(() => {
    audio.sfx("back");
    setOptionsOpen(false);
    setKeyBindingsOpen(false);
    setRebindingAction(null);
  }, []);

  const doSave = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;
    writeSave(s);
    setSaveRecovery(readCurrentSaveStatus());
    audio.sfx("coin");
    setToast("GAME SAVED");
  }, []);

  const doLoad = useCallback(() => {
    const recovery = readCurrentSaveStatus();
    const save = recovery.save;
    setSaveRecovery(recovery);
    if (!save) return;
    if (recovery.source !== "main") setToast("RESTORED FROM BACKUP");
    audio.sfx("select");
    setOptionsOpen(false);
    startGame(save);
  }, [startGame]);

  const doErase = useCallback(() => {
    clearSave();
    setSaveRecovery({ save: null, source: null });
    audio.sfx("back");
    setToast("SAVE ERASED");
  }, []);

  const openSaveExport = useCallback(() => {
    if (screen === "play" && stateRef.current) writeSave(stateRef.current);
    const recovery = readCurrentSaveStatus();
    if (!recovery.save) {
      setToast("NO SAVE TO EXPORT");
      return;
    }
    setSaveRecovery(recovery);
    setSaveExportCode(encodeSaveCode(recovery.save));
    setSaveTransferMode("export");
  }, [screen]);

  const openSaveImport = useCallback(() => {
    setSaveExportCode("");
    setSaveTransferMode("import");
  }, []);

  const copySaveExport = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(saveExportCode);
      setToast("SAVE CODE COPIED");
    } catch {
      setToast("SELECT THE CODE TO COPY");
    }
  }, [saveExportCode]);

  const downloadSaveExport = useCallback(() => {
    try {
      const blob = new Blob([saveExportCode], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "crypt-of-malakar-save.txt";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast("SAVE FILE DOWNLOADED");
    } catch {
      setToast("DOWNLOAD NOT AVAILABLE");
    }
  }, [saveExportCode]);

  const confirmSaveImport = useCallback((save: SaveData) => {
    if (!writeImportedSave(save)) {
      setToast("SAVE IMPORT FAILED");
      return;
    }
    const recovery = readCurrentSaveStatus();
    setSaveRecovery(recovery);
    setSaveTransferMode(null);
    setToast("SAVE IMPORTED");
    if (screen === "play" && recovery.save) {
      setOptionsOpen(false);
      startGame(recovery.save);
    }
  }, [screen, startGame]);


  const puzzleTrapDependencies = (): PuzzleTrapDependencies => ({
    tileSize: TILE,
    staticWorldSeed: STATIC_WORLD_SEED,
    gateClosed: GATE_CLOSED,
    gateOpen: GATE_OPEN,
    randomSeed: mulberry32,
    rollEnemyKind: rollRegularEnemyKind,
    rollChampionAffix: rollAnyChampionAffix,
    getEnemyStats: getRegularEnemyCombatStats,
    getEnemyCombatDepth,
    getEnemyMoveSpeed: getRegularEnemyMoveSpeed,
    isInGuardianChamber,
    isSolid,
    spawnParticles,
    writeSave,
    stairKillGoalForDepth,
  });

  function keepPuzzleChambersClear(s: any) {
    keepPuzzleChambersClearState(s, puzzleTrapDependencies());
  }

  function configureWarlockMiniBoss(enemy: Enemy, s: any) {
    const stats = getRegularEnemyCombatStats(
      "warlock",
      getEnemyCombatDepth(s.depth, s.mapCatalogVersion),
      null,
      getSavageDamageMultiplier(s.depth, s.mapCatalogVersion),
    );
    const previousRatio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
    const maxHp = Math.round(stats.hp * 2.5);
    enemy.kind = "warlock";
    enemy.maxHp = maxHp;
    enemy.hp = enemy.hp <= 0 ? 0 : Math.max(1, Math.ceil(maxHp * previousRatio));
    enemy.dmg = stats.dmg;
    enemy.spd = Math.round(getRegularEnemyMoveSpeed("warlock") * getRegularEnemyMoveSpeedScale(s.depth));
    enemy.boss = true;
    enemy.elite = null;
    enemy.stairsElite = true;
    enemy.castCd ??= 0.8;
    s.bossAlive = enemy.hp > 0;
  }

  function ensurePuzzleTrapElites(s: any) {
    ensurePuzzleTrapElitesState(s, puzzleTrapDependencies());
  }

  function startPuzzleChestTrap(s: any, gate: GateControl) {
    return startPuzzleChestTrapState(s, gate, puzzleTrapDependencies());
  }

  function spawnStairsGoalElite(s: any) {
    const lv: Level = s.level;
    if (
      !lv.stairsEliteRequired ||
      lv.stairsEliteSpawned ||
      lv.stairsTargetKilled ||
      (lv.stairsKillCount ?? 0) < (lv.stairsKillGoal ?? 0) - 1
    ) return;
    const spawn = lv.stairTargetSpawn;
    const kind = lv.stairsTargetKind as RegularEnemyKind | undefined;
    if (!spawn || !kind) {
      // Never strand a malformed legacy floor because its reserved spawn is gone.
      lv.stairsTargetKilled = true;
      return;
    }
    const stats = getRegularEnemyCombatStats(
      kind,
      getEnemyCombatDepth(s.depth, s.mapCatalogVersion),
      null,
      getSavageDamageMultiplier(s.depth, s.mapCatalogVersion),
    );
    const isWarlockMiniBoss = kind === "warlock";
    const hp = isWarlockMiniBoss
      ? Math.round(stats.hp * 2.5)
      : stairEliteHitPoints(stats.hp);
    const elite: Enemy = {
      id: s.lastId++,
      kind,
      x: spawn.x * TILE + TILE / 2,
      y: spawn.y * TILE + TILE / 2,
      hp,
      maxHp: hp,
      dmg: stats.dmg,
      spd: Math.round(getRegularEnemyMoveSpeed(kind) * getRegularEnemyMoveSpeedScale(s.depth)),
      atkCd: s.depth === 1 ? 2.4 : 0,
      hurtT: 0,
      dir: "down",
      xp: isWarlockMiniBoss ? 120 : 6 + s.depth * 2,
      gold: isWarlockMiniBoss ? 90 : 3 + s.depth,
      elite: null,
      stairTarget: true,
      stairsElite: true,
      ...(isWarlockMiniBoss ? { boss: true, castCd: 0.8 } : {}),
    };
    s.enemies.push(elite);
    lv.stairsTargetEnemyId = elite.id;
    lv.stairsTargetKind = kind;
    lv.stairsEliteSpawned = true;
    if (isWarlockMiniBoss) s.bossAlive = true;
  }

  function migrateStairsEliteGoal(s: any) {
    const lv: Level = s.level;
    if (!lv) return;
    const required = !isWild(s.depth, s.mapCatalogVersion) &&
      (lv.stairsKillGoal ?? 0) > 0 &&
      !lv.teleportPit &&
      !lv.bossRoom &&
      !getBossForDepth(s.depth, s.mapCatalogVersion) &&
      !lv.gates?.length;
    const isCathedral = getAreaThemeKey(s.depth, s.mapCatalogVersion) === "cathedral";
    const cathedralElite = getAreaStairsEliteKind(s.depth, s.mapCatalogVersion);
    if (isCathedral) {
      const combatDepth = getEnemyCombatDepth(s.depth, s.mapCatalogVersion);
      for (const enemy of s.enemies as Enemy[]) {
        const mappedKind: RegularEnemyKind | null = enemy.stairsElite && cathedralElite
          ? cathedralElite
          : enemy.kind === "skeleton" || enemy.kind === "slime"
            ? "knight"
            : enemy.kind === "goblin"
              ? "advancedGoblin"
              : enemy.kind === "boneArcher"
                ? "bat"
                : null;
        if (mappedKind) {
          const isTarget = enemy.id === lv.stairsTargetEnemyId || Boolean(enemy.stairTarget);
          enemy.kind = isTarget && cathedralElite ? cathedralElite : mappedKind;
          if (enemy.kind === "warlock" && isTarget) {
            configureWarlockMiniBoss(enemy, s);
          } else if (!enemy.stairsElite) {
            const previousHpRatio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
            const stats = getRegularEnemyCombatStats(
              enemy.kind as RegularEnemyKind,
              combatDepth,
              enemy.elite ?? null,
              getSavageDamageMultiplier(s.depth, s.mapCatalogVersion),
            );
            enemy.maxHp = stats.hp;
            enemy.hp = enemy.hp <= 0 ? 0 : Math.max(1, Math.ceil(stats.hp * previousHpRatio));
            enemy.dmg = stats.dmg;
            enemy.spd = Math.round(
              getRegularEnemyMoveSpeed(enemy.kind as RegularEnemyKind, enemy.elite ?? null) *
                getRegularEnemyMoveSpeedScale(s.depth),
            );
          }
          if (enemy.kind === "bat") enemy.cathedralEye = true;
          s.savePending = true;
        } else if (enemy.kind === "bat" && !enemy.cathedralEye) {
          enemy.cathedralEye = true;
          s.savePending = true;
        }
      }
    }
    if (required && cathedralElite) {
      const existingTarget = s.enemies.find(
        (enemy: Enemy) => enemy.id === lv.stairsTargetEnemyId,
      );
      if (existingTarget) {
        existingTarget.kind = cathedralElite;
        if (cathedralElite === "warlock") configureWarlockMiniBoss(existingTarget, s);
      }
      if (!lv.stairsTargetKilled) lv.stairsTargetKind = cathedralElite;
    }
    if (lv.stairsEliteRequired !== undefined) {
      if (lv.stairsEliteRequired && !required) {
        // A saved new-layout floor can be opened as a legacy catalog. Drop the
        // staged rule when that catalog has no kill goal or uses special stairs.
        lv.stairsEliteRequired = false;
        lv.stairsEliteSpawned = false;
        if ((lv.stairsKillGoal ?? 0) <= 0) {
          lv.stairsTargetKilled = true;
          lv.stairsUnlocked = true;
        }
        s.savePending = true;
      }
      return;
    }
    lv.stairsEliteRequired = required;
    if (!required) return;
    lv.stairsEliteSpawned = false;
    if (lv.stairsUnlocked) {
      lv.stairsEliteSpawned = true;
      return;
    }

    const oldTarget = s.enemies.find(
      (enemy: Enemy) => enemy.id === lv.stairsTargetEnemyId,
    );
    if (oldTarget) {
      lv.stairsTargetKind = oldTarget.kind as RegularEnemyKind;
      s.enemies = s.enemies.filter(
        (enemy: Enemy) => enemy.id !== oldTarget.id,
      );
    }
    lv.stairsTargetEnemyId = undefined;
    // Older saves may have counted a target before the ordinary quota.
    // Preserve their progress, but make the Elite the final required kill.
    lv.stairsKillCount = Math.min(
      lv.stairsKillCount ?? 0,
      Math.max(0, (lv.stairsKillGoal ?? 0) - 1),
    );
    lv.stairsTargetKilled = false;
    if (!lv.stairTargetSpawn && oldTarget) {
      lv.stairTargetSpawn = {
        x: Math.floor(oldTarget.x / TILE),
        y: Math.floor(oldTarget.y / TILE),
      };
    }
    if (!lv.stairTargetSpawn || !lv.stairsTargetKind) {
      lv.stairsTargetKilled = true;
      lv.stairsEliteSpawned = true;
      return;
    }
    spawnStairsGoalElite(s);
    s.savePending = true;
  }

  function populate(s: any) {
    const lv: Level = s.level;
    const pureBossArena = s.bossStage === "arena" &&
      isPureBossDepth(s.depth, s.mapCatalogVersion);
    if (s.bossStage === "antechamber" &&
      isPureBossDepth(s.depth, s.mapCatalogVersion)) {
      s.enemies = [];
      s.loot = [];
      s.bossAlive = false;
      s.shots = [];
      lv.stairsKillGoal = 0;
      lv.stairsKillCount = 0;
      lv.stairsUnlocked = true;
      lv.stairsTargetKilled = true;
      delete lv.stairTargetSpawn;
      delete lv.stairsTargetEnemyId;
      delete lv.stairsTargetKind;
      return;
    }
    const rand = mulberry32(s.seed + s.depth * 77);
    const nEnemies = pureBossArena ? 0 : 5 + s.depth * 2;
    const enemies: Enemy[] = [];
    const targetIndex = !pureBossArena && lv.stairTargetSpawn
      ? lv.stairTargetSpawn.y * lv.w + lv.stairTargetSpawn.x
      : -1;
    const puzzleChamberTiles = new Set(
      lv.gates.flatMap((gate) => gate.guardianChamber?.tileIndices ?? []),
    );
    let tries = 0;
    while (enemies.length < nEnemies && tries < 400) {
      tries++;
      const tx = Math.floor(rand() * lv.w);
      const ty = Math.floor(rand() * lv.h);
      if (isSolid(lv, tx, ty)) continue;
      if (isInsideBossRoom(lv.bossRoom, tx, ty)) continue;
      if (puzzleChamberTiles.has(ty * lv.w + tx)) continue;
      if (ty * lv.w + tx === targetIndex) continue;
      const dx = tx - lv.spawn.x;
      const dy = ty - lv.spawn.y;
      if (dx * dx + dy * dy < 25) continue;
      const kind = rollRegularEnemyKind(
        s.depth,
        rand,
        s.mapCatalogVersion,
      );
      // Champions are rare, but their guaranteed gear makes them worth fighting.
      const aff = rand() < getRegularEnemyChampionChance(s.depth)
        ? { key: rollFloorChampionAffix(s.depth, s.mapCatalogVersion, rand, enemies) }
        : null;
      const combatStats = getRegularEnemyCombatStats(
        kind as RegularEnemyKind,
        getEnemyCombatDepth(s.depth, s.mapCatalogVersion),
        aff?.key,
        getSavageDamageMultiplier(s.depth, s.mapCatalogVersion),
      );
      const hpVal = combatStats.hp;
      enemies.push({
        id: s.lastId++,
        kind,
        x: tx * TILE + TILE / 2,
        y: ty * TILE + TILE / 2,
        hp: hpVal,
        maxHp: hpVal,
        dmg: combatStats.dmg,
        spd: Math.round(getRegularEnemyMoveSpeed(
          kind as RegularEnemyKind,
          aff?.key,
        ) * getRegularEnemyMoveSpeedScale(s.depth)),
        atkCd: s.depth === 1 ? 2.4 : 0,
        hurtT: 0,
        dir: "down",
        xp: (6 + s.depth * 2) * (aff ? 3 : 1),
        gold: (3 + Math.floor(rand() * 6) + s.depth) * (aff ? 3 : 1),
        elite: aff ? aff.key : null,
        cathedralEye: kind === "bat" &&
          getAreaThemeKey(s.depth, s.mapCatalogVersion) === "cathedral",
        knightGuardCooldown: kind === "knight" ? 1.3 + rand() * 1.4 : undefined,
      });
    }
    if (targetIndex >= 0 && (lv.tiles[targetIndex] === 0 || lv.tiles[targetIndex] === 3)) {
      const kind = getAreaStairsEliteKind(s.depth, s.mapCatalogVersion) ??
        rollRegularEnemyKind(s.depth, rand, s.mapCatalogVersion) as RegularEnemyKind;
      lv.stairsTargetKind = kind;
      lv.stairsTargetKilled = false;
      if (lv.stairsEliteRequired) {
        // The stairs elite is held back until the ordinary kill quota is met.
        lv.stairsEliteSpawned = false;
      } else {
        const affix = s.depth === 1
          ? null
          : rollFloorChampionAffix(s.depth, s.mapCatalogVersion, rand, enemies);
        const stats = getRegularEnemyCombatStats(
          kind,
          getEnemyCombatDepth(s.depth, s.mapCatalogVersion),
          affix,
          getSavageDamageMultiplier(s.depth, s.mapCatalogVersion),
        );
        enemies.push({
          id: s.lastId++,
          kind,
          x: lv.stairTargetSpawn!.x * TILE + TILE / 2,
          y: lv.stairTargetSpawn!.y * TILE + TILE / 2,
          hp: stats.hp,
          maxHp: stats.hp,
          dmg: stats.dmg,
          spd: Math.round(getRegularEnemyMoveSpeed(kind, affix) * getRegularEnemyMoveSpeedScale(s.depth)),
          atkCd: s.depth === 1 ? 2.4 : 0,
          hurtT: 0,
          dir: "down",
          xp: (6 + s.depth * 2) * (affix ? 3 : 1),
          gold: (3 + Math.floor(rand() * 6) + s.depth) * (affix ? 3 : 1),
          elite: affix,
          stairTarget: true,
        });
        lv.stairsTargetEnemyId = s.lastId - 1;
        lv.stairsEliteSpawned = false;
      }
    } else {
      // If a malformed legacy map has no safe distant tile, don't lock its exit.
      lv.stairsEliteRequired = false;
      lv.stairsTargetKilled = true;
      lv.stairsEliteSpawned = true;
      delete lv.stairsTargetEnemyId;
      delete lv.stairsTargetKind;
    }
    s.shots = [];
    s.bossAlive = false;
    const bossKind = getBossForDepth(s.depth, s.mapCatalogVersion);
    if (bossKind && (pureBossArena || s.depth >= s.deepestDepth)) {
      const final = bossKind === "thornlord" || bossKind === "reaper";
      const bossStats = getProgressionBossCombatStats(bossKind);
      enemies.push({
        id: s.lastId++,
        kind: bossKind,
        x: (lv.bossRoom?.bossSpawn.x ?? lv.stairs.x) * TILE + TILE / 2,
        y: (lv.bossRoom?.bossSpawn.y ?? lv.stairs.y) * TILE + TILE / 2,
        hp: bossStats.hp,
        maxHp: bossStats.hp,
        dmg: bossStats.dmg,
        spd: bossKind === "reaper" ? 16 : final ? 32 : 26,
        atkCd: isTeleportPitLayout(s.mapCatalogVersion) && s.depth === 4 ? 1.4 : 0,
        hurtT: 0,
        dir: "down",
        xp: final ? 800 : 300,
        gold: final ? 1200 : 500,
        castCd: 2,
        phase: 0,
        boss: true,
      });
      s.bossAlive = true;
    } else if (bossKind === "malakar" && s.depth < s.deepestDepth) {
      // Old saves did not remember earlier floors, but reaching the wilds
      // proves Malakar was already defeated. Never re-lock that return path.
      lv.tiles[lv.stairs.y * lv.w + lv.stairs.x] = 4;
    }
    s.enemies = enemies;
    if (pureBossArena) {
      lv.stairsKillGoal = 0;
      lv.stairsKillCount = 0;
      lv.stairsUnlocked = true;
      lv.stairsEliteRequired = false;
      lv.stairsEliteSpawned = false;
      lv.stairsTargetKilled = true;
      delete lv.stairTargetSpawn;
      delete lv.stairsTargetEnemyId;
      delete lv.stairsTargetKind;
    } else {
      lv.stairsKillGoal = Math.min(
        lv.stairsKillGoal ?? stairKillGoalForDepth(s.depth),
        enemies.filter((enemy) => !enemy.boss).length,
      );
      lv.stairsKillCount = Math.max(0, lv.stairsKillCount ?? 0);
      lv.stairsUnlocked =
        lv.stairsKillGoal === 0 && lv.stairsTargetKilled !== false;
      if (lv.stairsUnlocked && !lv.teleportPit) {
        lv.tiles[lv.stairs.y * lv.w + lv.stairs.x] = 2;
      }
    }
  }

  const floorTransitionDependencies = (): FloorTransitionDependencies => ({
    tileSize: TILE,
    gateClosed: GATE_CLOSED,
    gateOpen: GATE_OPEN,
    getBossForDepth,
    createBossAntechamber,
    genLevel,
    shouldGenerateDungeonMerchant,
    restoreSavedCryptPuzzles,
    populate,
    ensureTomasSpawn,
    storeFloorSnapshot,
    stageForFloorDepth,
    restoreFloorOrFallback,
    resetFloorForDepth: (state, depth) =>
      resetFloorForDepthState(state, depth, floorTransitionDependencies()),
    preserveLegacyStairs,
    restorePuzzleEncounters: (state) =>
      restorePuzzleEncounters(state, { tileSize: TILE, findWalkableLootPosition }),
    keepPuzzleChambersClear,
    ensurePuzzleTrapElites,
    syncBossRoomGate,
    getAreaNameForDepth,
    recordVillageQuestEvent,
    monsterName,
    stairKillGoalForDepth,
    audioSfx: (event) => audio.sfx(event),
    writeSave,
  });

  function resetFloorForDepth(s: any, depth: number) {
    resetFloorForDepthState(s, depth, floorTransitionDependencies());
  }

  function travelToFloor(s: any, targetDepth: number) {
    travelToFloorState(s, targetDepth, floorTransitionDependencies());
    if (s.depth === 9) recordVillageQuestEvent(s, "cathedral");
  }

  function enterBossArena(s: any) {
    return enterBossArenaState(s, floorTransitionDependencies());
  }


  // main loop
  useEffect(() => {
    let raf = 0;
    let idleTimer = 0;
    let last = performance.now();
    let fontReady = false;
    let cancelled = false;
    const scheduleFrame = () => {
      if (!fontReady || cancelled) return;
      if (document.visibilityState === "hidden") return;
      const deathAnimationRunning =
        screen === "dead" &&
        (stateRef.current?.hero?.deathT ?? 0) <
          HERO_ANIMATION_DURATIONS.death + DEATH_SCREEN_FADE_SECONDS;
      if ((screen === "play" && !pausedRef.current) || deathAnimationRunning) {
        raf = requestAnimationFrame(tick);
      } else {
        idleTimer = window.setTimeout(() => {
          idleTimer = 0;
          if (document.visibilityState !== "hidden") {
            raf = requestAnimationFrame(tick);
          }
        }, 100);
      }
    };
    const tick = (now: number) => {
      raf = 0;
      if (document.visibilityState === "hidden") return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const canvas = canvasRef.current;
      try {
        if (canvas && s && screen === "play") {
          if (!pausedRef.current) {
            s.updating = true;
            try {
              migrateStairsEliteGoal(s);
              update(s, dt);
            } finally {
              s.updating = false;
              if (s.savePending) {
                s.savePending = false;
                writeSave(s);
              }
            }
          } else {
            // Level-up choices and other blocking panels pause the simulation.
            // Clear transient camera shake instead of preserving a partially
            // shaken frame throughout the pause.
            s.shake = 0;
          }

          draw(canvas, s);
        } else if (canvas && screen === "title") {
          const backgroundCanvas = villageBackgroundCanvasRef.current;
          if (backgroundCanvas) hideAshfenMapBackground(backgroundCanvas, canvas);
          canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
        } else if (canvas && (screen === "dead" || screen === "win") && s) {
          if (screen === "dead") {
            s.hero.deathT = Math.min(
              HERO_ANIMATION_DURATIONS.death + DEATH_SCREEN_FADE_SECONDS,
              (s.hero.deathT ?? 0) + dt,
            );
            s.shake = Math.max(0, (s.shake ?? 0) - dt * 12);
            // Let the last damage numbers fade so the fall can be seen.
            for (const float of s.floats) float.life -= dt * 1.5;
            s.floats = s.floats.filter((float: { life: number }) => float.life > 0);
          }
          draw(canvas, s, screen === "dead" ? "YOU DIED" : "THORNLORD SLAIN");
        }
      } catch (error) {
        console.error("[game-render] frame failed; retaining the last complete frame", error);
      } finally {
        scheduleFrame();
      }
    };
    const detachLifecycle = bindGameLifecycle(document, window, {
      onHidden: () => {
        if (stateRef.current?.hero && screen === "play") writeSave(stateRef.current);
        if (raf) cancelAnimationFrame(raf);
        if (idleTimer) window.clearTimeout(idleTimer);
        raf = 0;
        idleTimer = 0;
        audio.stopMusic();
      },
      onVisible: () => {
        last = performance.now();
        audio.applySettings(settingsRef.current);
        scheduleFrame();
      },
      releaseInputs: () => touchInputsRef.current.releaseAll(),
    });
    const startAfterFontLoad = () => {
      fontReady = true;
      scheduleFrame();
    };
    void document.fonts.load("16px VT323").then(startAfterFontLoad, startAfterFontLoad);
    return () => {
      cancelled = true;
      detachLifecycle();
      if (raf) cancelAnimationFrame(raf);
      if (idleTimer) window.clearTimeout(idleTimer);
      touchInputsRef.current.releaseAll();
    };
  }, [screen]);

  // HUD refresh
  useEffect(() => {
    if (screen !== "play") return;
    const id = setInterval(() => {
      if (document.visibilityState !== "hidden") {
        setHudTick((n) => n + 1);
      }
    }, 250);
    return () => clearInterval(id);
  }, [screen]);

  const selectBagItem = (uid: number) => {
    const st = stateRef.current;
    if (!st) return;
    const equippedItems = Object.values(st.hero.equip) as Array<Item | null>;
    const item = st.hero.bag.find((candidate: Item) => candidate.uid === uid) ??
      equippedItems.find((candidate) => candidate?.uid === uid);
    if (item?.isNew) {
      item.isNew = false;
      writeSave(st);
      setGearTick((n) => n + 1);
    }
    setSelectedBagUid(uid);
  };

  const equipFromBag = (uid: number) => {
    const s = stateRef.current;
    if (!s) return;
    const h = s.hero;
    const item = h.bag.find((candidate: Item) => candidate.uid === uid);
    if (!item || item.kind || item.slot === "material" || item.slot === "consumable") return;
    if (
      item.classId &&
      item.classId !== h.classId &&
      (item.rarity === "legendary" || ["boots", "gloves", "amulet", "ring"].includes(item.slot))
    ) {
      setToast(`${item.classId.toUpperCase()} ONLY`);
      return;
    }
    const previouslyEquipped = item ? h.equip[item.slot] : null;
    if (!equipStoredGear(h.bag, h.equip, uid)) return;
    if (item) {
      const equippedItem = h.equip[item.slot];
      if (equippedItem?.uid === uid && equippedItem.isNew) equippedItem.isNew = false;
    }
    refreshEquippedAffixTotals(h);
    if (selectedBagUid === uid || selectedBagUid === null) {
      setSelectedBagUid(previouslyEquipped?.uid ?? h.bag[0]?.uid ?? null);
    }
    h.hp = Math.min(effMaxHp(h), h.hp);
    h.mp = Math.min(effMaxMp(h), h.mp);
    writeSave(s);
    setGearTick((n) => n + 1);
  };

  const equipBestBagGear = () => {
    const s = stateRef.current;
    if (!s?.hero) return;
    const h = s.hero;
    const upgrades = planBestGearUpgrades(h.bag, h.equip, h.classId);
    if (!upgrades.length) {
      setToast("NO BETTER GEAR");
      return;
    }
    for (const item of upgrades) {
      if (!equipStoredGear(h.bag, h.equip, item.uid)) continue;
      const equipped = h.equip[item.slot];
      if (equipped) equipped.isNew = false;
    }
    refreshEquippedAffixTotals(h);
    h.hp = Math.min(effMaxHp(h), h.hp);
    h.mp = Math.min(effMaxMp(h), h.mp);
    writeSave(s);
    setToast(`${upgrades.length} BEST GEAR UPGRADES EQUIPPED`);
    setGearTick((n) => n + 1);
  };

  const sellBagGearBelowRarity = (belowRarity: Rarity) => {
    const s = stateRef.current;
    if (!s?.hero) return;
    const result = sellBackpackItemsBelowRarity(s.hero, belowRarity);
    if (!result.items.length) {
      setToast(`NO GEAR BELOW ${RARITY_LABEL[belowRarity].toUpperCase()}`);
      return;
    }
    audio.sfx("sell");
    if (result.items.some((item) => item.uid === selectedBagUidRef.current)) {
      setSelectedBagUid(s.hero.bag[0]?.uid ?? null);
    }
    writeSave(s);
    setToast(`SOLD ${result.items.length} GEAR · +${result.totalGold}G`);
    setGearTick((n) => n + 1);
  };

  const unequip = (slot: EquipmentSlot) => {
    const s = stateRef.current;
    if (!s) return;
    const h = s.hero;
    const cur: Item | null = h.equip[slot];
    if (!cur) return;
    if (!unequipStoredGear(h, slot, BAG_CAPACITY)) {
      setToast("BAG FULL");
      return;
    }
    refreshEquippedAffixTotals(h);
    h.hp = Math.min(effMaxHp(h), h.hp);
    h.mp = Math.min(effMaxMp(h), h.mp);
    writeSave(s);
    setGearTick((n) => n + 1);
  };

  // ---- drag & drop (pointer based: works with mouse + touch) ----
  const dropItem = (target: string, idx: number) => {
    const s = stateRef.current;
    const d = dragRef.current;
    if (!s || !d) return;
    const h = s.hero;
    const result = applyDraggedItemDrop(
      h,
      d,
      target,
      idx,
      selectedBagUid,
      BAG_CAPACITY,
      h.classId,
    );
    if (result.kind === "bag-full") {
      setToast("BAG FULL");
      setDrag(null);
      dragRef.current = null;
      return;
    }
    if (result.kind === "class-locked") {
      setToast(`${d.item.classId?.toUpperCase() ?? "CLASS"} ONLY`);
      setDrag(null);
      dragRef.current = null;
      return;
    }
    if (result.sold) audio.sfx("sell");
    if (
      (target === "weapon" || target === "armor" || target === "helmet" ||
        target === "amulet" || target === "ring" || target === "boots" || target === "gloves") &&
      h.equip[target]?.uid === d.item.uid &&
      h.equip[target]?.isNew
    ) {
      h.equip[target]!.isNew = false;
    }
    refreshEquippedAffixTotals(h);
    if (result.selectedUid !== undefined) setSelectedBagUid(result.selectedUid);
    h.hp = Math.min(effMaxHp(h), h.hp);
    h.mp = Math.min(effMaxMp(h), h.mp);
    writeSave(s);
    setDrag(null);
    dragRef.current = null;
    setGearTick((n) => n + 1);
  };

  const sortBackpack = (mode: BackpackSortMode) => {
    const s = stateRef.current;
    if (!s?.hero) return;
    s.hero.bag = sortBackpackItems(s.hero.bag, mode);
    writeSave(s);
    setGearTick((n) => n + 1);
  };

  const beginDrag = (
    e: React.PointerEvent,
    item: Item,
    from: "bag" | EquipmentSlot,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const d = { item, from, x: e.clientX, y: e.clientY };
    dragRef.current = d;
    setDrag(d);

    const move = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      dragRef.current = { ...dragRef.current, x: ev.clientX, y: ev.clientY };
      setDrag(dragRef.current);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const zone = el?.closest("[data-drop]") as HTMLElement | null;
      if (zone) {
        dropItem(zone.dataset.drop!, Number(zone.dataset.idx ?? -1));
      } else {
        setDrag(null);
        dragRef.current = null;
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };


  function tryMove(s: any, e: { x: number; y: number }, nx: number, ny: number, r: number) {
    moveEntityWithCollision(s, e, nx, ny, r, {
      tileSize: TILE,
      isSolid,
      isVillagePositionBlocked: (x, y, malakarDefeated) =>
        s.villageOpen && s.villageTownId === BELLWATER_TOWN_ID
          ? isBellwaterPositionBlocked(x, y, s.bellwaterAreaId)
          : isAshfenVillagePositionBlocked(
              x,
              y,
              getAshfenVillagers(s.walkableVillageVersion),
              malakarDefeated,
              undefined,
              s.walkableVillageVersion,
              getAshfenSouthRoadDestination(s) !== null,
            ),
    });
  }

  function spawnParticles(s: any, x: number, y: number, color: string, n = 6) {
    spawnFrameParticles(s, x, y, color, n);
  }

  function update(s: any, dt: number) {
    const playerHitStopped = advanceCombatTimers(s, dt);
    const h = s.hero;
    const lv: Level = s.level;
    if (
      !s.villageOpen &&
      getAreaForDepth(s.depth, s.mapCatalogVersion)?.id === "wilds" &&
      (s.depth === 5 || s.depth === 6)
    ) {
      const routeGate = lv.gates?.find((gate) => !gate.open);
      if (routeGate && !routeGate.runeClueIndices?.length) {
        addWildsRuneClues(
          lv.tiles,
          lv.w,
          lv.h,
          lv.spawn,
          routeGate,
          mulberry32(s.seed + s.depth * 1013 + routeGate.gateIndex),
        );
        s.savePending = true;
      }
    }
    const actionDown = Boolean(virtRef.current.atk);
    if (!actionDown) {
      s.storyActionLatch = false;
      s.tomasActionLatch = false;
    }
    if (s.storyProgress?.currentScene) {
      h.moving = false;
      if (actionDown && !s.storyActionLatch) {
        s.storyActionLatch = true;
        storySceneRef.current?.pressAction();
      }
      s.t += dt;
      return;
    }
    if (s.tomasDialogueOpen) {
      h.moving = false;
      if (actionDown && !s.tomasActionLatch) {
        s.tomasActionLatch = true;
        storySceneRef.current?.pressAction();
      }
      s.t += dt;
      return;
    }
    s.pitEffectsTime = (s.pitEffectsTime ?? 0) + dt;
    if (typeof s.pitJumpT === "number") {
      h.moving = false;
      s.pitJumpT += dt;
      if (s.pitJumpT >= 0.95) {
        const destinationDepth = s.pitJumpDepth;
        s.pitJumpT = null;
        s.pitJumpDepth = null;
        if (Number.isInteger(destinationDepth)) {
          travelToFloor(s, destinationDepth);
          s.pitEffectsTime = 0;
        }
      }
      return;
    }
    keepPuzzleChambersClear(s);

    // Player movement is a runtime phase, separate from screen orchestration.
    tickConsumableBuffs(h, dt);
    const movementSpeed =
        BASE_PLAYER_WALK_SPEED *
        (1 + perkLv(h, "swift") * 0.08) *
        (1 + gearAffixTotals(h).moveSpeed) *
        ((h.consumableBuffs?.speed ?? 0) > 0 ? 1.2 : 1) *
        (1 + dexterityBonuses(h.attributes).moveSpeed) *
        getPlayerClass(h.classId).moveMultiplier *
        (blessActive(h, "speed") ? 1.4 : 1) *
        (h.floorBlessingDepth === s.depth && h.floorBlessingType === "swift" ? 1.2 : 1);
    const rangerRolling = h.classId === "ranger" && h.rangerCast?.animation === "roll";
    movePlayerForFrame(s, rangerRolling ? { x: 0, y: 0 } : { x: virtRef.current.mx, y: virtRef.current.my }, dt, {
      tileSize: TILE,
      hitStopped: playerHitStopped,
      speed: movementSpeed,
      isSolid,
      isVillagePositionBlocked: (x, y, malakarDefeated) =>
        s.villageOpen && s.villageTownId === BELLWATER_TOWN_ID
          ? isBellwaterPositionBlocked(x, y, s.bellwaterAreaId)
          : isAshfenVillagePositionBlocked(
              x,
              y,
              getAshfenVillagers(s.walkableVillageVersion),
              malakarDefeated,
              undefined,
              s.walkableVillageVersion,
              getAshfenSouthRoadDestination(s) !== null,
            ),
    });
    if (h.classId === "ranger" && !playerHitStopped) {
      advanceRangerCombat(s, dt, (x, y) => tryMove(s, h, x, y, 5));
    }
    s.nearbyTomas = isNearTomas(s, TILE);
    if (
      s.villageOpen &&
      s.walkableVillage &&
      s.villageTownId === BELLWATER_TOWN_ID &&
      normalizeBellwaterAreaId(s.bellwaterAreaId) === "bellShrine" &&
      s.bellwaterShrineQuestAccepted &&
      !s.bellwaterShrineBattleCleared &&
      !s.bellwaterShrineBattleStarted
    ) {
      startBellwaterShrineEncounter(s);
    }
    if (s.villageOpen && s.walkableVillage) {
      s.villageBannerT = Math.max(0, (s.villageBannerT ?? 0) - dt);
      const inBellwater = s.villageTownId === BELLWATER_TOWN_ID;
      const villageTick = inBellwater
        ? tickBellwaterVillage(s, dt, Boolean(virtRef.current.atk))
        : tickVillageRuntime(s, dt, Boolean(virtRef.current.atk));
      if (villageTick.arrivalEnded) {
        s.villageBannerT = 2;
        villageArrivalRef.current?.dismiss();
      }
      const paintedVillage =
        s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
      const viewWidth = getGameViewWidth();
      const villageWorldWidth = paintedVillage ? 384 : s.level.w * TILE;
      const villageWorldHeight = paintedVillage ? 258 : s.level.h * TILE + 24;
      s.cam.x = Math.max(0, Math.min(
        villageWorldWidth - viewWidth,
        h.x - viewWidth / 2,
      ));
      s.cam.y = Math.max(0, Math.min(
        villageWorldHeight - GBA_H,
        h.y - GBA_H / 2 + 8,
      ));
      if (villageTick.actionRequested) performVillageAction(villageTick.arrivalWasActive);
      const southRoadDepth = inBellwater ? null : openAshfenSouthRoadPrompt(s);
      if (southRoadDepth !== null) {
        villageSouthRoadPromptRef.current = true;
        setVillageSouthRoadPromptOpen(true);
        setVillageGatePrompt(true);
        setHudTick((tick) => tick + 1);
      }
      const shrineCombatActive =
        inBellwater &&
        normalizeBellwaterAreaId(s.bellwaterAreaId) === "bellShrine" &&
        s.bellwaterShrineBattleStarted &&
        !s.bellwaterShrineBattleCleared &&
        !s.villageConversationOpen;
      // Bellwater remains talk/use-only except for the quest-gated shrine fight.
      if (!shrineCombatActive) {
        if (!s.updating && s.savePending) {
          s.savePending = false;
          writeSave(s);
        }
        return;
      }
    }
    s.nearbyPuzzleControl = findNearbyCryptRune(s, lv, TILE);
    s.nearbyPuzzleClue = findNearbyCryptRuneClue(s, lv, TILE);
    syncBossRoomGate(s, GATE_CLOSED);
    updateNearbyTeleportPit(s, TILE);
    updateNearbyMalakarSeal(s, TILE, {
      bossRoomSealed,
      bossRoomGatePosition,
    });
    if (!virtRef.current.atk) s.puzzleAttackLatch = false;

    // attack
    h.atkCd = Math.max(0, h.atkCd - dt);
    h.attacking = Math.max(0, h.attacking - dt);
    h.animT = (h.animT ?? 0) + dt;
    h.warriorAttackHitT = Math.max(0, (h.warriorAttackHitT ?? 0) - dt);
    if (h.attacking <= 0) h.attackDir = null;
    h.hurtT = Math.max(0, h.hurtT - dt);
    h.spinT = Math.max(0, (h.spinT ?? 0) - dt);
    h.novaT = Math.max(0, (h.novaT ?? 0) - dt);
    h.cds = (h.cds ?? [0, 0, 0]).map((c: number) => Math.max(0, c - dt));

    // blessing timer
    if (h.bless && h.bless.t > 0) {
      h.bless.t -= dt;
      if (h.bless.t <= 0) {
        s.floats.push({
          x: h.x,
          y: h.y - 14,
          life: 1,
          text: "BLESSING FADES",
          color: "#9fe8ff",
        } as any);
        h.bless = null;
      }

    }

    const hitEnemy = (e: Enemy, dmgOut: number, rx: number, ry: number, color = PAL.blood) => {
      const wasAlive = e.hp > 0 && !e.stairKillCounted;
      const edgeEquipped = hasLegendaryEquipped(h.equip, "warrior", "Malakar's Edge");
      const canCountLegendaryHit = e.hp > 0 && !e.stairKillCounted &&
        !(e.boss && bossRoomSealed(s));
      const edgeHit = resolveMalakarsEdgeHit(
        dmgOut,
        h.malakarEdgeHitCount ?? 0,
        edgeEquipped && canCountLegendaryHit,
      );
      if (edgeEquipped && canCountLegendaryHit) h.malakarEdgeHitCount = edgeHit.hitCount;
      dmgOut = edgeHit.damage;
      if (e.kind === "knight" && isKnightGuardingFromHero(e, h)) {
        dmgOut = reduceKnightGuardDamage(dmgOut);
        e.knightDeflectT = 0.5;
      }
      applyEnemyHit(s, h, lv, e, dmgOut, rx, ry, color, {
        bossRoomSealed: bossRoomSealed(s),
        critChance: gearAffixTotals(h).critChance + dexterityBonuses(h.attributes).critChance,
        lifesteal: gearAffixTotals(h).lifesteal,
        maxHp: effMaxHp(h),
        spawnParticles,
        playSound: () => audio.sfx("monsterHit"),
        isInGuardianChamber,
        onKilled: () => {
          if (hasLegendaryEquipped(h.equip, "arcanist", "Robes of Eventide")) {
            const restored = applyEventideKillRestore(
              h.mp,
              effMaxMp(h),
              h.cds ?? [0, 0, 0],
              true,
            );
            h.mp = restored.mp;
            h.cds = restored.cooldowns;
          }
        },
      });
      if (edgeHit.triggered && e.hp < e.maxHp) {
        const heal = malakarsEdgeHeal(effMaxHp(h));
        h.hp = Math.min(effMaxHp(h), h.hp + heal);
        s.floats.push({
          x: h.x,
          y: h.y - 12,
          life: 0.65,
          text: `+${heal}`,
          color: PAL.hp,
        });
      }
      if (wasAlive && e.hp <= 0) {
        beginEnemyAtlasDeath(e, s.t);
        beginBossDeath(e, s.t, s.level);
        e.stairKillCounted = true;
        if (e.bellwaterShrineEnemy) {
          const otherGuardiansRemain = s.enemies.some(
            (enemy: Enemy) =>
              enemy.id !== e.id &&
              enemy.bellwaterShrineEnemy &&
              enemy.hp > 0,
          );
          if (!otherGuardiansRemain) {
            s.bellwaterShrineBattleStarted = false;
            s.bellwaterShrineBattleCleared = true;
            s.unseenQuestUpdate = true;
            s.msg = "THE DROWNED BELL FALLS SILENT";
            s.msgT = 2.8;
            s.shake = 5;
            s.savePending = true;
          }
        }
        if (!e.boss && !e.bellwaterShrineEnemy) {
          const isStairTarget = e.id === lv.stairsTargetEnemyId;
          const countsTowardCryptGoal = !lv.stairsEliteRequired ||
            isStairTarget ||
            (!e.elite && !e.puzzleElite && !e.guardian);
          if (countsTowardCryptGoal) {
            progressStairsFromKill(s, isStairTarget, {
              gateClosed: GATE_CLOSED,
              monsterName,
            });
            if (lv.stairsEliteRequired && !isStairTarget) {
              spawnStairsGoalElite(s);
            }
          }
        }
        audio.sfx("monsterDeath");
        if (!e.boss && !e.bellwaterShrineEnemy && isWild(s.depth, s.mapCatalogVersion)) {
          recordVillageWildsMonsterKill(s, e.kind);
        }
        if (e.kind === "boneArcher") {
          recordVillageQuestEvent(s, "bone-archer");
        }
        if (e.puzzleElite && e.puzzleGateIndex !== undefined) {
          const gate = lv.gates.find((candidate) =>
            candidate.gateIndex === e.puzzleGateIndex,
          );
          if (gate?.chestTrapStarted && !gate.chestTrapCleared) {
            gate.chestTrapElitesDefeated = Math.min(
              2,
              (gate.chestTrapElitesDefeated ?? 0) + 1,
            );
            if (gate.chestTrapElitesDefeated >= 2) {
              gate.chestTrapCleared = true;
              lv.tiles[gate.gateIndex] = GATE_OPEN;
              s.msg = "2 ELITES SLAIN — GATE OPEN";
              s.msgT = 2.2;
              spawnParticles(
                s,
                (gate.gateIndex % lv.w) * TILE + TILE / 2,
                Math.floor(gate.gateIndex / lv.w) * TILE + TILE / 2,
                "#e3bd67",
                18,
              );
            }
          }
        }
        const dropPosition = findWalkableLootPosition(s.level as Level, e.x, e.y, TILE);
        if (!e.bellwaterShrineEnemy && !s.firstKillIronSwordDropped) {
          if (shouldDropFirstKillIronSword({
            alreadyClaimed: false,
            classId: h.classId,
            weapon: h.equip.weapon,
            bag: h.bag,
          })) {
            s.loot.push(
              createFirstKillIronSwordDrop(
                s.lastId++,
                dropPosition.x,
                dropPosition.y,
                Math.random,
              ),
            );
          }
          s.firstKillIronSwordDropped = true;
        }
        spawnParticles(s, e.x, e.y, color, e.boss ? 40 : 14);
        h.xp += e.xp;
        const availableEnemySlots =
          SLIME_SPLIT.enemyCountCap -
          s.enemies.filter((enemy: Enemy) => enemy.hp > 0).length;
        if (
          e.kind === "slime" &&
          shouldSplitSlimeOnDeath(Boolean(e.smallSlime), Boolean(e.elite), availableEnemySlots)
        ) {
          const children = createSmallSlimes(
            e,
            s.lastId,
            availableEnemySlots,
          );
          s.lastId += children.length;
          s.enemies.push(...children.map((child) => ({ ...child, animT: s.t })));
        }
        if (e.puzzleDepth !== undefined) {
          if (!s.defeatedPuzzleGuardians.includes(e.puzzleDepth)) {
            s.defeatedPuzzleGuardians.push(e.puzzleDepth);
          }
          writeSave(s);
        }
        if (e.boss && e.kind === "warlock") {
          s.bossAlive = false;
          recordVillageQuestEvent(s, "warlock");
          s.msg = WARLOCK_DEFEAT_WARNING;
          s.msgT = 2.6;
          s.shake = 7;
          s.loot.push({
            id: s.lastId++,
            x: dropPosition.x,
            y: dropPosition.y,
            kind: "seal",
            amount: 0,
            bob: Math.random() * 6,
          });
          spawnParticles(s, dropPosition.x, dropPosition.y, "#67d8dc", 20);
        } else if (e.boss) {
          s.bossAlive = false;
          if (e.kind === "malakar") recordVillageQuestEvent(s, "malakar");
          if (e.kind === "thornlord") recordVillageQuestEvent(s, "thornlord");
          if (e.kind === "reaper") recordVillageQuestEvent(s, "reaper");
          if (
            s.villageHubVersion === ASHFEN_HUB_SAVE_VERSION &&
            ((e.kind === "malakar" && s.mapCatalogVersion >= 7) ||
              ((e.kind === "thornlord" || e.kind === "reaper") &&
                s.mapCatalogVersion >= NEW_AREA_LAYOUT_VERSION))
          ) {
            s.storyProgress = beginBossStoryScene(s.storyProgress, e.kind);
            // Don't let the held attack that defeated the boss skip the scene.
            s.storyActionLatch = Boolean(virtRef.current.atk);
            setHudTick((tick) => tick + 1);
          }
          s.shake = 12;
          s.msg = e.kind === "reaper"
            ? "THE REAPER FALLS — THE CATHEDRAL FALLS SILENT"
            : e.kind === "thornlord"
              ? "THORNLORD FALLS!"
              : "MALAKAR FALLS! A PORTAL OPENS";
          s.msgT = 3;
          // Open the boss-floor exit portal; keep its sound event in the component.
          if (
            (e.kind === "malakar" || e.kind === "thornlord" || e.kind === "reaper") &&
            openBossExitPortal(s, e.kind, { isPureBossDepth }) &&
            !s.storyProgress?.currentScene
          ) audio.sfx("portalOpen");
          // The first chest holds the guaranteed epic-or-better boss gear.
          const lvl2: Level = s.level;
          const btx = Math.floor(e.x / TILE);
          const bty = Math.floor(e.y / TILE);
          const playerTileX = Math.floor(h.x / TILE);
          const playerTileY = Math.floor(h.y / TILE);
          const playerTileIndex = playerTileY * lvl2.w + playerTileX;
          let placed = 0;
          let epicChestPlaced = false;
          for (let tryN = 0; tryN < 40 && placed < 2; tryN++) {
            const tx = btx + Math.floor(Math.random() * 7) - 3;
            const ty = bty + Math.floor(Math.random() * 7) - 3;
            if (tx < 1 || ty < 1 || tx >= lvl2.w - 1 || ty >= lvl2.h - 1) continue;
            if (tx === playerTileX && ty === playerTileY) continue;
            if (lvl2.tiles[ty * lvl2.w + tx] !== 0) continue;
            const isEpicChest = placed === 0;
            lvl2.tiles[ty * lvl2.w + tx] = isEpicChest ? BOSS_CHEST_CLOSED : 8;
            epicChestPlaced ||= isEpicChest;
            placed++;
          }
          if (placed < 2) {
            const fallbackTiles: Array<{ index: number; distance: number }> = [];
            for (let y = 1; y < lvl2.h - 1; y += 1) {
              for (let x = 1; x < lvl2.w - 1; x += 1) {
                if (lvl2.tiles[y * lvl2.w + x] !== 0) continue;
                if (y * lvl2.w + x === playerTileIndex) continue;
                fallbackTiles.push({
                  index: y * lvl2.w + x,
                  distance: Math.hypot(x - btx, y - bty),
                });
              }
            }
            fallbackTiles.sort((a, b) => a.distance - b.distance);
            for (const candidate of fallbackTiles) {
              if (placed >= 2) break;
              const isEpicChest = placed === 0;
              lvl2.tiles[candidate.index] = isEpicChest ? BOSS_CHEST_CLOSED : 8;
              epicChestPlaced ||= isEpicChest;
              placed += 1;
            }
          }
          if (!epicChestPlaced) {
            s.loot.push(createBossFallbackGearDrop({
              id: s.lastId++,
              x: dropPosition.x,
              y: dropPosition.y,
              depth: s.depth,
              classId: s.hero.classId,
              mapCatalogVersion: s.mapCatalogVersion,
              random: Math.random,
            }));
          }
          // The boss's guaranteed epic gear comes from the marked chest, not
          // from an additional ordinary gear roll.
          s.gearLuck = resetGearPity();
        }
        if (!e.bellwaterShrineEnemy) {
          const rewards = createEnemyKillRewards({
            nextId: s.lastId,
            x: dropPosition.x,
            y: dropPosition.y,
            gold: e.gold,
            goldBonus: gearAffixTotals(h).goldBonus,
            depth: getAreaThemeKey(s.depth, s.mapCatalogVersion) === "cathedral"
              ? Math.min(s.depth + 1, getAreaForDepth(s.depth, s.mapCatalogVersion)?.lastDepth ?? s.depth)
              : s.depth,
            guaranteedGearDepth: getAreaBoundedDropDepth(
              s.depth,
              2,
              s.mapCatalogVersion,
            ),
            classId: h.classId,
            mapCatalogVersion: s.mapCatalogVersion,
            gearPity: s.gearLuck,
            boss: Boolean(e.boss),
            champion: Boolean(e.elite),
            smallSlime: Boolean(e.smallSlime),
            enemyKind: e.kind,
            ownedLegendaryNames: [
              ...Object.values(h.equip ?? {}),
              ...(h.bag ?? []),
            ]
              .filter((item: any) => item?.rarity === "legendary")
              .map((item: any) => item.base ?? item.name),
            random: Math.random,
            onChampion: e.elite
              ? () => {
                  const col = ELITE_COLOR[e.elite!] ?? "#ffffff";
                  spawnParticles(s, e.x, e.y, col, 22);
                  s.shake = 6;
                }
              : undefined,
          });
          s.lastId = rewards.nextId;
          s.gearLuck = rewards.gearPity;
          s.loot.push(...rewards.loot);
        }
        writeSave(s);
      }
    };

    const checkLevelUp = () => {
      // Saved or externally edited data must never be able to trap the frame
      // loop in a zero/invalid-threshold loop. Normal progression is unchanged.
      let levelsProcessed = 0;
      while (
        Number.isFinite(h.xp) &&
        Number.isFinite(h.nextXp) &&
        h.nextXp > 0 &&
        h.xp >= h.nextXp &&
        levelsProcessed < 100
      ) {
        levelsProcessed += 1;
        h.xp -= h.nextXp;
        h.level++;
        h.nextXp = Math.floor(h.nextXp * 1.5);
        grantHeroLevelPoints(h);
        h.pending = (h.pending ?? 0) + 1;
        const playerClassId = getPlayerClass(h.classId).id;
        const skillChoiceCapacity = remainingSkillChoiceCapacity(
          playerClassId,
          h.skillRanks ?? {},
        );
        if ((h.skillPending ?? 0) < skillChoiceCapacity) {
          h.skillPending = (h.skillPending ?? 0) + 1;
        }
        if (!h.perkChoices?.length) h.perkChoices = rollPerks(Math.random);
        s.msg = `LEVEL UP! Lv.${h.level} — 3 STAT POINTS`;
        setLevelUpNotice(h.level);
        s.msgT = 2;
        audio.sfx("level");
        spawnParticles(s, h.x, h.y, PAL.gold, 20);
        writeSave(s);
      }
    };

    if (h.warriorAttackPending && h.warriorAttackHitT <= 0) {
      h.warriorAttackPending = false;
      if (h.hp > 0) {
        const direction = (h.warriorAttackDirection ?? h.dir) as Dir;
        const rx = ({ up: 0, down: 0, left: -1, right: 1 } as const)[direction];
        const ry = ({ up: -1, down: 1, left: 0, right: 0 } as const)[direction];
        const hx = h.x + rx * 14;
        const hy = h.y + ry * 14;
        for (const enemy of s.enemies) {
          if (Math.abs(enemy.x - hx) < 10 && Math.abs(enemy.y - hy) < 10) {
            hitEnemy(enemy, h.warriorAttackDamage, rx, ry);
          }
        }
        checkLevelUp();
      }
    }

    const radialHit = (cxp: number, cyp: number, radius: number, dmgOut: number, color: string) => {
      for (const e of s.enemies) {
        const dx = e.x - cxp;
        const dy = e.y - cyp;
        const dd = Math.hypot(dx, dy);
        if (dd < radius) hitEnemy(e, dmgOut, dx / (dd || 1), dy / (dd || 1), color);
      }
    };
    const advanceWarriorSkillTimeline = () => {
      if (h.classId !== "warrior") return;
      let appliedDamage = false;

      if (h.spinT > 0) {
        const skill = WARRIOR_SKILL_FRAMES.whirlwind;
        const elapsed = Math.max(0, skill.seconds - h.spinT);
        const frame = Math.min(
          skill.frames - 1,
          Math.floor((elapsed / skill.seconds) * skill.frames),
        );
        const previousFrame = h.warriorSpinFrame ?? -1;
        for (const hitFrame of skill.hit_frames) {
          if (hitFrame > previousFrame && hitFrame <= frame) {
            radialHit(
              h.x,
              h.y,
              h.warriorSpinRadius ?? 26,
              h.warriorSpinDamage ?? effAtk(h),
              h.warriorSpinColor ?? "#ffd24a",
            );
            appliedDamage = true;
          }
        }
        h.warriorSpinFrame = frame;
      }

      if (h.novaT > 0 && !h.warriorNovaHit) {
        const skill = WARRIOR_SKILL_FRAMES["soul-nova"];
        const elapsed = Math.max(0, skill.seconds - h.novaT);
        const frame = Math.min(
          skill.frames - 1,
          Math.floor((elapsed / skill.seconds) * skill.frames),
        );
        if (frame >= skill.burst_frame) {
          radialHit(
            h.x,
            h.y,
            h.warriorNovaRadius ?? 46,
            h.warriorNovaDamage ?? effAtk(h),
            h.warriorNovaColor ?? "#c46cff",
          );
          h.warriorNovaHit = true;
          spawnParticles(s, h.x, h.y, h.warriorNovaColor ?? "#c46cff", 34);
          s.shake = 8;
          appliedDamage = true;
        }
      }

      if (appliedDamage) checkLevelUp();
    };
    const facingAngle = () => ({
      up: -Math.PI / 2,
      down: Math.PI / 2,
      left: Math.PI,
      right: 0,
    } as const)[h.dir as Dir];
    const fireHeroShot = (
      angle: number,
      dmg: number,
      color: string,
      splashRadius = 0,
      speed = 260,
    ) => {
      s.shots.push({
        id: s.lastId++,
        x: h.x,
        y: h.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.8,
        dmg,
        color,
        kind: "hero",
        ...(splashRadius > 0 ? { splashRadius } : {}),
      });
    };
    const arcanistCellOffsets: Record<Dir, [number, number]> = {
      down: [-26, 1],
      left: [-41, -27],
      right: [39, -38],
      up: [39, -80],
    };
    const arcanistShotOrigin = (direction: Dir) => {
      const [offsetX, offsetY] = arcanistCellOffsets[direction];
      const scale = HERO_SPRITE_SCALE;
      return { x: h.x + offsetX * scale, y: h.y + offsetY * scale };
    };
    const directionAngle = (direction: Dir) => ({
      up: -Math.PI / 2,
      down: Math.PI / 2,
      left: Math.PI,
      right: 0,
    } as const)[direction];

    const wantAtk = virtRef.current.atk;
    if (
      !playerHitStopped &&
      wantAtk &&
      h.atkCd <= 0 &&
      s.nearbyTomas &&
      s.mapCatalogVersion >= 7
    ) {
      h.atkCd = 0.35;
      s.tomasDialogueOpen = true;
      s.tomasActionLatch = true;
      setHudTick((tick) => tick + 1);
    } else if (!playerHitStopped && wantAtk && h.atkCd <= 0 && s.nearbyTeleportPit) {
      h.atkCd = 0.35;
      const pitResult = interactWithTeleportPit(s, {
        spendRelic: spendRelicAtMalakarGate,
      });
      if (pitResult === "opened") {
        const pit = lv.teleportPit;
        if (pit) {
          spawnParticles(
            s,
            (pit.x + pit.width / 2) * TILE,
            (pit.y + pit.height / 2) * TILE,
            pit.style === "crypt" ? "#afa9ec" : "#5dcaa5",
            22,
          );
        }
        writeSave(s);
      } else if (pitResult === "jumping") {
        audio.sfx("portalEnter");
      }
    } else if (
      !playerHitStopped &&
      wantAtk &&
      h.atkCd <= 0 &&
      s.nearbyMalakarSeal &&
      lv.bossDoor &&
      s.bossStage === "antechamber"
    ) {
      h.atkCd = 0.35;
      const result = activateBossDoor(s, spendRelicAtMalakarGate);
      if (result === "opened") {
        spawnParticles(s, lv.bossDoor.x * TILE + TILE / 2,
          lv.bossDoor.y * TILE + TILE / 2, "#9fffe2", 24);
      }
      if (result === "opened" || result === "enter-arena") {
        enterBossArena(s);
      }
    } else if (!playerHitStopped && wantAtk && h.atkCd <= 0 && s.nearbyMalakarSeal) {
      h.atkCd = 0.35;
      const gatePosition = bossRoomGatePosition(lv);
      const sealResult = activateLegacyMalakarSeal(s, {
        malakarDepth: malakarDepthForMapCatalog(s.mapCatalogVersion),
        spendRelic: spendRelicAtMalakarGate,
        getRelicSourceHint,
      });
      if (sealResult === "opened") {
        audio.sfx("portalEnter");
        spawnParticles(s, gatePosition.x * TILE + TILE / 2,
          gatePosition.y * TILE + TILE / 2, "#9fffe2", 24);
        writeSave(s);
      }
    } else if (!playerHitStopped && wantAtk && h.atkCd <= 0 && s.nearbyPuzzleClue) {
      h.atkCd = 0.35;
      const clueRead = readCryptRuneClue(s, s.nearbyPuzzleClue, {
        tileSize: TILE,
        spawnParticles,
        writeSave,
      });
      if (clueRead) audio.sfx("gearPickup");
    } else if (!playerHitStopped && wantAtk && h.atkCd <= 0 &&
      !rangerCastBusy(h) && (h.classId !== "ranger" || h.equip?.weapon?.slot === "weapon")) {
      const runeActivated = activateRuneSequence(
        s,
        s.nearbyPuzzleControl,
        {
          tileSize: TILE,
          gateOpen: GATE_OPEN,
          placePuzzleChest,
          findWalkableLootPosition,
          spawnParticles,
          writeSave,
          wildsStoryBeat: getAreaForDepth(s.depth, s.mapCatalogVersion)?.id === "wilds",
        },
      );
      h.atkCd = 0.35;
      audio.sfx(runeActivated ? "gearPickup" : "swing");
      const classId = getPlayerClass(h.classId).id;
      const rollBonusActive = classId === "ranger" && Boolean(h.rangerNextAttackBonus);
      const dmgOut = applyDuskwatcherBonus(effAtk(h), rollBonusActive);
      h.attacking = classId === "warrior" || classId === "ranger"
        ? HERO_ANIMATION_DURATIONS.attack
        : classId === "arcanist"
          ? 0.36
        : 0.15;
      if (classId === "warrior") {
        h.attackDir = h.dir;
        h.warriorAttackPending = true;
        h.warriorAttackHitT = WARRIOR_ATTACK_HIT_AT_SECONDS;
        h.warriorAttackDamage = dmgOut;
        h.warriorAttackDirection = h.dir;
      } else if (h.classId === "ranger") {
        if (startRangerCast(h, "attack", dmgOut) && rollBonusActive) {
          h.rangerNextAttackBonus = false;
        }
      } else if (classId === "arcanist") {
        startArcanistCast(h, h.moving ? "walk-attack" : "attack", dmgOut);
        checkLevelUp();
      } else {
        const speed = 230;
        const damage = Math.max(1, Math.round(dmgOut * 0.9));
        fireHeroShot(
          facingAngle(),
          damage,
          "#c58cff",
          0,
          speed,
        );
        checkLevelUp();
      }
    }

    // ---- potion belt -----------------------------------------
    h.potCd = Math.max(0, (h.potCd ?? 0) - dt);
    const wantHpPot = virtRef.current.potHp;
    const wantMpPot = virtRef.current.potMp;
    if (h.potCd <= 0 && (wantHpPot || wantMpPot)) {
      if (wantHpPot && (h.potHp ?? 0) > 0 && h.hp < effMaxHp(h)) {
        h.potHp -= 1;
        h.potCd = 0.6;
        const heal = Math.round(effMaxHp(h) * 0.45);
        h.hp = Math.min(effMaxHp(h), h.hp + heal);
        audio.sfx("potion");
        spawnParticles(s, h.x, h.y, PAL.hp, 12);
        s.floats.push({ x: h.x, y: h.y - 14, life: 0.8, text: `+${heal}`, color: PAL.hp });
        writeSave(s);
      } else if (wantMpPot && (h.potMp ?? 0) > 0 && h.mp < effMaxMp(h)) {
        h.potMp -= 1;
        h.potCd = 0.6;
        const gain = Math.round(effMaxMp(h) * 0.6);
        const restored = restoreMpWithAffixes(gain, gearAffixTotals(h).mpRestoreBonus);
        const actualRestore = Math.min(restored, effMaxMp(h) - h.mp);
        h.mp += actualRestore;
        audio.sfx("potion");
        spawnParticles(s, h.x, h.y, PAL.mana, 12);
        s.floats.push({ x: h.x, y: h.y - 14, life: 0.8, text: `+${actualRestore}mp`, color: PAL.mana });
        writeSave(s);
      }
    }

    // ---- special attacks -------------------------------------
    const wantSkill = [
      virtRef.current.sk1,
      virtRef.current.sk2,
      virtRef.current.sk3,
    ];
    for (let i = 0; i < 3; i++) {
      if (!wantSkill[i] || playerHitStopped) continue;
      const sk = getPlayerClass(h.classId).skills[i];
      const rank = skillRank(h.skillRanks, sk.id);
      if (rank < 1 || h.cds[i] > 0) continue;
      if (h.classId === "ranger" && (h.equip?.weapon?.slot !== "weapon" || rangerCastBusy(h) || h.hurtT > 0)) continue;
      if (h.classId === "arcanist" && (h.arcanistCast || h.hurtT > 0 || h.hp <= 0)) continue;
      const ranked = rankedSkillStats(sk, rank);
      const isArcanistSpell = h.classId === "arcanist" &&
        ["fireball", "wave", "blink"].includes(sk.action);
      const hollowStarFreeCast = isArcanistSpell && shouldStaffSpellBeFree(
        hasLegendaryEquipped(h.equip, "arcanist", "Staff of Hollow Star"),
        Math.random,
      );
      if (h.mp < ranked.mp && !hollowStarFreeCast) continue;
      const actualMpCost = hollowStarFreeCast ? 0 : ranked.mp;
      h.mp -= actualMpCost;
      h.cds[i] = cooldownWithAffixes(
        ranked.cooldown,
        gearAffixTotals(h).cooldownReduction,
      );
      writeSave(s);
      const atk = effAtk(h);
      const powerMultiplier = 1 + skillPowerBonus(h.attributes);
      const rollBonusActive = h.classId === "ranger" &&
        Boolean(h.rangerNextAttackBonus) &&
        (sk.action === "shot" || sk.action === "volley");
      const skillDamage = applyDuskwatcherBonus(
        Math.round(atk * ranked.damageMultiplier * powerMultiplier),
        rollBonusActive,
      );
      if (sk.action === "fireball") {
        audio.sfx("soulNova");
        startArcanistCast(h, "fireball", skillDamage, actualMpCost);
      } else if (sk.action === "wave" && h.classId === "arcanist") {
        audio.sfx("soulNova");
        startArcanistCast(h, "grave-wave", skillDamage);
      } else if (sk.action === "blink" && h.classId === "arcanist") {
        audio.sfx("soulNova");
        const started = startArcanistCast(h, "blink");
        if (started) {
          s.arcanistEffects.push({
            type: "blink-vanish",
            x: h.x,
            y: h.y,
            elapsed: 0,
          });
        }
      } else if (sk.action === "spin") {
        audio.sfx("whirlwind");
        h.spinT = h.classId === "warrior" ? 0.75 : 0.5;
        if (h.classId === "warrior") {
          h.warriorSpinFrame = -1;
          h.warriorSpinDamage = skillDamage;
          h.warriorSpinRadius = 26 + (rank - 1) * 4;
          h.warriorSpinColor = sk.color;
        } else {
          radialHit(h.x, h.y, 26 + (rank - 1) * 4, skillDamage, sk.color);
        }
        spawnParticles(s, h.x, h.y, sk.color, 22);
        s.shake = 5;
      } else if (sk.action === "charge" || sk.action === "roll" || sk.action === "blink") {
        audio.sfx(sk.action === "blink" ? "soulNova" : "charge");
        const d = h.dir as Dir;
        h.dashDir = {
          x: ({ up: 0, down: 0, left: -1, right: 1 } as const)[d],
          y: ({ up: -1, down: 1, left: 0, right: 0 } as const)[d],
        };
        h.dashT = sk.action === "blink" ? 0.14 : 0.22;
        h.dashSpeed = sk.action === "roll" ? 360 : sk.action === "blink" ? 390 : 300;
        h.dashDamageMultiplier = sk.action === "charge"
          ? ranked.damageMultiplier * powerMultiplier
          : 0;
        h.dashColor = sk.color;
        h.attacking = sk.action === "charge" ? 0.25 : 0;
        if (h.classId === "warrior" && sk.action === "charge") {
          h.dashT = 0;
          h.warriorChargeT = 0.62;
          h.warriorChargeHit = false;
          h.warriorChargeDamage = skillDamage;
          h.warriorChargeRadius = 18;
          h.warriorChargeColor = sk.color;
        }
        if (h.classId === "ranger" && sk.action === "roll") {
          h.dashT = 0;
          if (
            startRangerCast(h, "roll", 0) &&
            hasLegendaryEquipped(h.equip, "ranger", "Duskwatcher Cloak")
          ) h.rangerNextAttackBonus = true;
        }
        spawnParticles(s, h.x, h.y, sk.color, 12);
      } else if (sk.action === "shot") {
        audio.sfx("soulNova");
        if (h.classId === "ranger") {
          if (startRangerCast(h, "pierce", skillDamage) && rollBonusActive) {
            h.rangerNextAttackBonus = false;
          }
        }
        else fireHeroShot(facingAngle(), skillDamage, sk.color, ranked.splashRadius ?? 0);
      } else if (sk.action === "volley") {
        audio.sfx("whirlwind");
        if (h.classId === "ranger") {
          if (
            startRangerCast(h, "volley", Math.max(1, Math.round(skillDamage / 2))) &&
            rollBonusActive
          ) h.rangerNextAttackBonus = false;
        } else {
          const angle = facingAngle();
          const arrowCount = 3 + rank - 1;
          for (let shot = 0; shot < arrowCount; shot++) {
            const spread = (shot - (arrowCount - 1) / 2) * 0.13;
            fireHeroShot(angle + spread, Math.max(1, Math.round(skillDamage / 2)), sk.color, 0, 250);
          }
        }
      } else {
        audio.sfx("soulNova");
        if (h.classId === "warrior") {
          h.novaT = 0.85;
          h.warriorNovaHit = false;
          h.warriorNovaDamage = skillDamage;
          h.warriorNovaRadius = 46 + (rank - 1) * 5;
          h.warriorNovaColor = sk.color;
        } else {
          h.novaT = 0.45;
          radialHit(h.x, h.y, 46 + (rank - 1) * 5, skillDamage, sk.color);
          spawnParticles(s, h.x, h.y, sk.color, 34);
          s.shake = 8;
        }
      }
      checkLevelUp();
      s.msg = sk.name;
      s.msgT = 0.8;
    }
    if (h.classId === "arcanist") {
      const castEvents = advanceArcanistCombat(h, dt);
      for (const event of castEvents) {
        if (event.type === "orb") {
          const direction = event.direction as Dir;
          const origin = arcanistShotOrigin(direction);
          const angle = directionAngle(direction);
          const speed = 290;
          s.shots.push({
            id: s.lastId++,
            x: origin.x,
            y: origin.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1.2,
            maxLife: 1.2,
            dmg: event.damage,
            color: "#c58cff",
            kind: "hero",
            arcanistProjectile: "orb",
          });
        } else if (event.type === "fireball") {
          const direction = event.direction as Dir;
          const origin = arcanistShotOrigin(direction);
          // Start collision at the staff tip, not 22px beyond it. Otherwise a
          // close enemy can already be behind the fireball when it is created.
          const startX = origin.x;
          const startY = origin.y;
          const target = selectArcanistAimTarget(
            startX,
            startY,
            direction,
            s.enemies,
            7 * TILE,
          );
          const angle = target?.angle ?? directionAngle(direction);
          const speed = 290 * 0.7;
          const maxLife = (7 * TILE) / speed;
          s.shots.push({
            id: s.lastId++,
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: maxLife,
            maxLife,
            dmg: event.damage,
            color: "#ff8a2a",
            kind: "hero",
            arcanistProjectile: "fireball",
            projectileHitRadius: TILE * 0.8,
            splashRadius: TILE * 1.4,
            splashDamageMultiplier: 0.6,
            burnDamage: Math.max(1, Math.round(effAtk(h) * 0.2)),
            homingTargetId: target?.id,
            homingTurnRate: 125 * Math.PI / 180,
            homingMaxAngle: 50 * Math.PI / 180,
          });
          audio.sfx("soulNova");
        } else if (event.type === "blink") {
          const vector = arcanistDirectionVector(event.direction);
          const startX = h.x;
          const startY = h.y;
          const dashDistance = 390 * 0.14;
          tryMove(
            s,
            h,
            h.x + vector.x * dashDistance,
            h.y + vector.y * dashDistance,
            5,
          );
          s.arcanistEffects.push({
            type: "blink-appear",
            x: h.x,
            y: h.y,
            elapsed: 0,
          });
          spawnParticles(s, startX, startY, "#8fb8ff", 12);
          spawnParticles(s, h.x, h.y, "#8fb8ff", 12);
        } else if (event.type === "grave-wave") {
          const hitIds: number[] = [];
          const spikes = createGraveWaveSpikes(h.x, h.y, event.direction, TILE);
          for (const spike of spikes) {
            s.arcanistEffects.push({
              type: "grave-spike",
              x: spike.x,
              y: spike.y,
              tileX: spike.tileX,
              tileY: spike.tileY,
              elapsed: 0,
              delay: spike.delay,
              damage: event.damage,
              hitIds,
            });
          }
          s.shake = 4;
        }
      }
    }
    advanceWarriorSkillTimeline();
    // Consume touch skill taps each frame so a quick tap (set+cleared between
    // frames) is never missed.
    touchInputsRef.current.consumeSkill("sk1");
    touchInputsRef.current.consumeSkill("sk2");
    touchInputsRef.current.consumeSkill("sk3");

    // Warrior charge has an authored windup, dash window, and a single impact.
    if (
      h.classId === "warrior" &&
      h.warriorChargeT > 0 &&
      !playerHitStopped
    ) {
      const skill = WARRIOR_SKILL_FRAMES.charge;
      const frameTime = skill.seconds / skill.frames;
      const previousElapsed = skill.seconds - h.warriorChargeT;
      const nextRemaining = Math.max(0, h.warriorChargeT - dt);
      const nextElapsed = skill.seconds - nextRemaining;
      const moveStart = skill.move_frames[0]! * frameTime;
      const moveEnd = (skill.move_frames.at(-1)! + 1) * frameTime;
      const moveSeconds = Math.max(
        0,
        Math.min(nextElapsed, moveEnd) - Math.max(previousElapsed, moveStart),
      );
      h.warriorChargeT = nextRemaining;
      if (moveSeconds > 0) {
        tryMove(
          s,
          h,
          h.x + h.dashDir.x * (h.dashSpeed ?? 300) * moveSeconds,
          h.y + h.dashDir.y * (h.dashSpeed ?? 300) * moveSeconds,
          5,
        );
        spawnParticles(s, h.x, h.y, h.warriorChargeColor ?? "#8fb8ff", 2);
      }
      const hitTime = skill.hit_frame * frameTime;
      if (
        !h.warriorChargeHit &&
        previousElapsed < hitTime &&
        nextElapsed >= hitTime
      ) {
        radialHit(
          h.x,
          h.y,
          h.warriorChargeRadius ?? 18,
          h.warriorChargeDamage ?? effAtk(h),
          h.warriorChargeColor ?? "#8fb8ff",
        );
        h.warriorChargeHit = true;
        spawnParticles(s, h.x, h.y, h.warriorChargeColor ?? "#8fb8ff", 12);
        checkLevelUp();
      }
      if (h.warriorChargeT <= 0) h.dashDamageMultiplier = 0;
    }

    // Existing non-Warrior dash movement and damage.
    if (h.dashT > 0 && !playerHitStopped) {
      h.dashT -= dt;
      tryMove(
        s,
        h,
        h.x + h.dashDir.x * (h.dashSpeed ?? 300) * dt,
        h.y + h.dashDir.y * (h.dashSpeed ?? 300) * dt,
        5,
      );
      spawnParticles(s, h.x, h.y, h.dashColor ?? "#8fb8ff", 2);
      if ((h.dashDamageMultiplier ?? 1.6) > 0) {
        for (const e of s.enemies) {
          if (Math.hypot(e.x - h.x, e.y - h.y) < 14 && e.hurtT <= 0) {
            hitEnemy(
              e,
              Math.round(effAtk(h) * (h.dashDamageMultiplier ?? 1.6)),
              h.dashDir.x,
              h.dashDir.y,
              h.dashColor ?? "#8fb8ff",
            );
          }
        }
      }
      if (h.dashT <= 0) h.dashDamageMultiplier = 0;
      checkLevelUp();
    }

    // remove dead
    s.enemies = s.enemies.filter(
      (e: Enemy) => e.hp > 0 || shouldRetainEnemyAtlasCorpse(e, s.t),
    );


    const hurtHero = (amount: number, source: "melee" | "projectile" = "melee") =>
      applyPlayerDamage(s, h, amount, source, {
        defense: effDef(h),
        damageReduction: gearAffixTotals(h).damageReduction,
        bellkeepersEchoActive: isBellkeepersEcho(h.equip?.amulet),
        damageReductionPercent: bulwarkDamageReductionPercent(
          hasLegendaryEquipped(h.equip, "warrior", "Bulwark of the Fallen"),
          h.hp,
          effMaxHp(h),
        ),
        bloodColor: PAL.blood,
        healthColor: PAL.hp,
        playSound: (damageSource) =>
          audio.sfx(damageSource === "projectile" ? "hurtProjectile" : "hurtMelee"),
        playHurt: () => audio.hurtPlayer(),
        spawnParticles,
        save: writeSave,
        onDeath: () => {
          clearConsumableBuffs(h);
          writeSave(s);
          if (
            h.classId === "arcanist" &&
            h.arcanistCast?.animation === "fireball" &&
            !h.arcanistCast.released
          ) {
            h.mp = Math.min(effMaxMp(h), h.mp + h.arcanistCast.mpRefund);
          }
          if (h.classId === "arcanist") h.arcanistCast = null;
          h.deathT = 0;
          setScreen("dead");
        },
      });

    advanceArcanistVisualEffects(s, dt, (spike) => {
      if (spike.tileX == null || spike.tileY == null || spike.damage == null) return;
      for (const enemy of s.enemies as Enemy[]) {
        if (
          enemy.hp <= 0 ||
          Math.floor(enemy.x / TILE) !== spike.tileX ||
          Math.floor(enemy.y / TILE) !== spike.tileY ||
          spike.hitIds?.includes(enemy.id)
        ) continue;
        spike.hitIds ??= [];
        spike.hitIds.push(enemy.id);
        hitEnemy(
          enemy,
          spike.damage,
          Math.sign(enemy.x - spike.x),
          Math.sign(enemy.y - spike.y),
          "#c9b8ff",
        );
        if (enemy.hp > 0) {
          enemy.slowBaseSpeed ??= enemy.spd;
          enemy.slowT = 1.5;
          enemy.spd = enemy.slowBaseSpeed * 0.7;
        }
      }
    });
    for (const enemy of s.enemies as Enemy[]) {
      if (enemy.slowBaseSpeed == null || (enemy.slowT ?? 0) <= 0) continue;
      enemy.slowT = Math.max(0, (enemy.slowT ?? 0) - dt);
      if (enemy.slowT <= 0) {
        enemy.spd = enemy.slowBaseSpeed;
        delete enemy.slowBaseSpeed;
      } else {
        enemy.spd = enemy.slowBaseSpeed * 0.7;
      }
    }
    for (const [enemyId, burn] of Object.entries(s.arcanistBurns ?? {}) as [string, ArcanistBurnState][]) {
      const enemy = (s.enemies as Enemy[]).find((candidate) => candidate.id === Number(enemyId));
      const active = advanceArcanistBurn(
        burn,
        dt,
        () => Boolean(enemy && enemy.hp > 0),
        (damage) => {
          if (enemy) hitEnemy(enemy, damage, 0, 0, "#ff8a2a");
        },
      );
      if (!active) {
        delete s.arcanistBurns[Number(enemyId)];
      }
    }

    if (s.villageOpen) keepShrineEnemiesOnStone(s);
    // Enemy AI, boss patterns and projectiles remain in their original order.
    updateEnemyAndBossCombat(s, dt, {
      tryMove,
      isInGuardianChamber,
      isBossRoomSealed: bossRoomSealed,
      isSolid,
      hasClearArrowLine,
      hurtHero,
      spawnParticles,
      playSound: (name) => audio.sfx(name),
      hitEnemy,
      onHeroProjectileHit: (enemy, projectile) => {
        if (projectile.arcanistProjectile !== "fireball" || enemy.hp <= 0) return;
        const existing = s.arcanistBurns[enemy.id] as ArcanistBurnState | undefined;
        s.arcanistBurns[enemy.id] = createArcanistBurnState(
          Math.max(1, projectile.burnDamage ?? Math.round(effAtk(h) * 0.2)),
          existing?.animationTime ?? 0,
        );
      },
      onHeroProjectileImpact: (projectile) => {
        if (!projectile.arcanistProjectile) return;
        s.arcanistEffects.push({
          type: projectile.arcanistProjectile === "fireball" ? "fireball-impact" : "orb-impact",
          x: projectile.x,
          y: projectile.y,
          elapsed: 0,
        });
      },
    });


    // loot pickup
    let persistLootPickup = false;
    s.loot = s.loot.filter((l: Loot) => {
      l.bob += dt * 3;
      const pickup = resolveLootPickup({
        loot: l,
        playerX: h.x,
        playerY: h.y,
        hero: h,
        autoSellEnabled: autoSellEnabledRef.current,
        selectedBagUid: selectedBagUidRef.current,
        claimedPuzzleRewards: s.claimedPuzzleRewards,
        onRelic: () => {
          s.ancientRelics++;
          recordVillageQuestEvent(s, "relic");
        },
        onSeal: () => {
          const level = s.level as Level;
          if (openWarlockSealExit(s)) {
            s.msg = "THE SEAL OPENS THE WAY TO D11";
            s.msgT = 2.8;
            s.shake = Math.max(s.shake ?? 0, 2);
            spawnParticles(
              s,
              level.stairs.x * TILE + TILE / 2,
              level.stairs.y * TILE + TILE / 2,
              "#68dce0",
              24,
            );
            audio.sfx("portalOpen");
          }
        },
      });
      if (pickup.persist) persistLootPickup = true;

      if (pickup.event === "gold") {
        audio.sfx("goldPickup");
        s.floats.push({
          x: l.x,
          y: l.y - 10,
          life: 0.7,
          text: `+${l.amount}g`,
          color: PAL.gold,
        });
      } else if (pickup.event === "relic") {
          s.msg = "RELIC +1 — KEY TO MALAKAR";
          s.msgT = 2;
          audio.sfx("goldPickup");
      } else if (pickup.event === "seal") {
        audio.sfx("goldPickup");
        s.floats.push({
          x: l.x,
          y: l.y - 10,
          life: 1.1,
          text: "SEAL",
          color: "#68dce0",
        });
          s.floats.push({
            x: l.x,
            y: l.y - 10,
            life: 0.9,
            text: `+1 RELIC +${l.amount}g`,
            color: "#9fffe2",
          });
          writeSave(s);
      } else if (pickup.event === "item" && pickup.item) {
        const it = pickup.item;
        s.msg = `FOUND ${RARITY_LABEL[it.rarity]}: ${getItemDisplayName(it).toUpperCase()}`;
        s.msgT = 1.4;
        audio.sfx("gearPickup");
        s.floats.push({
          x: l.x,
          y: l.y - 10,
          life: 0.9,
          text: it.slot === "weapon" ? `+${it.atk}atk` : `+${it.def}def`,
          color: RARITY_COLOR[it.rarity],
        });
        setGearTick((n) => n + 1);
        setSelectedBagUid(it.uid);
      } else if (pickup.event === "auto-sell-replaced" && pickup.item && pickup.sold) {
        setAutoSellNotice({
          itemText: `Bag full. Sold ${getItemDisplayName(pickup.sold)} for ${getItemDisplayName(pickup.item)}`,
          gold: pickup.gold ?? 0,
        });
        audio.sfx("sell");
        setGearTick((n) => n + 1);
        setSelectedBagUid(pickup.item.uid);
      } else if (pickup.event === "auto-sold-incoming" && pickup.item) {
        setAutoSellNotice({
          itemText: `Bag full. Sold ${getItemDisplayName(pickup.item)}`,
          gold: pickup.gold ?? 0,
        });
        audio.sfx("sell");
      } else if (pickup.event === "bag-full") {
        s.msg = "BAG FULL: SELL OR EQUIP GEAR";
        s.msgT = 1.4;
      } else if (pickup.event === "hp") {
        s.floats.push({
          x: l.x,
          y: l.y - 10,
          life: 0.8,
          text: `FLASK ${h.potHp}/5`,
          color: PAL.hp,
        });
        writeSave(s);
      } else if (pickup.event === "mp") {
        s.floats.push({
          x: l.x,
          y: l.y - 10,
          life: 0.8,
          text: `ETHER ${h.potMp}/5`,
          color: PAL.mana,
        });
        writeSave(s);
      }
      return pickup.keep;
    });
    if (persistLootPickup) writeSave(s);

    // stairs
    const htx = Math.floor(h.x / TILE);
    const hty = Math.floor(h.y / TILE);

    // fog of war reveal around hero
    if (!s.explored || s.explored.length !== lv.w * lv.h) {
      s.explored = new Uint8Array(lv.w * lv.h);
    }
    const R = 5;
    for (let y = hty - R; y <= hty + R; y++) {
      for (let x = htx - R; x <= htx + R; x++) {
        if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
        if ((x - htx) * (x - htx) + (y - hty) * (y - hty) <= R * R) {
          s.explored[y * lv.w + x] = 1;
        }
      }
    }

    const hereIdx = hty * lv.w + htx;
    const hereTile = lv.tiles[hereIdx];
    if (tryCompleteTomasEncounter(s, TILE)) {
      audio.sfx("select");
      writeSave(s);
    }
    if (hereTile === 5) {
      // Restorative shrine outcomes add manual-use potions, never direct refills.
      activateShrine(s, htx, hty, BLESSINGS, {
        tileSize: TILE,
        random: Math.random,
        recordVillageQuestEvent,
        spawnParticles,
        playLevelSound: () => audio.sfx("level"),
        writeSave,
      });
    }

    const chestTrapStillActive = lv.gates.some(
      (gate) =>
        gate.rewardIndex === hereIdx &&
        gate.chestTrapStarted &&
        !gate.chestTrapCleared,
    );
    if ((hereTile === 8 || hereTile === BOSS_CHEST_CLOSED) && !chestTrapStillActive) {
      // treasure chest: pop it open and spill gold + gear around it
      const bossChest = hereTile === BOSS_CHEST_CLOSED;
      lv.tiles[hty * lv.w + htx] = bossChest ? BOSS_CHEST_OPEN : 9;
      const cx = htx * TILE + TILE / 2;
      const cy = hty * TILE + TILE / 2;
      s.shake = Math.max(s.shake ?? 0, 0.15);
      spawnParticles(s, cx, cy, "#ffd666", 26);
      const chestRewards = createChestRewards({
        nextId: s.lastId,
        x: cx,
        y: cy,
        depth: s.depth,
        classId: s.hero.classId,
        mapCatalogVersion: s.mapCatalogVersion,
        bossChest,
        random: Math.random,
      });
      s.lastId = chestRewards.nextId;
      s.gearLuck = chestRewards.gearPity;
      s.loot.push(...chestRewards.loot);
      s.floats.push({ x: h.x, y: h.y - 14, life: 1.2, text: "TREASURE!", color: "#ffd666" } as any);
      const puzzleGate = lv.gates.find((gate) => gate.rewardIndex === hereIdx);
      if (puzzleGate) startPuzzleChestTrap(s, puzzleGate);
      writeSave(s);
    } else if (hereTile === 8 && chestTrapStillActive && s.msgT <= 0) {
      s.msg = "ELITES GUARD THE CHEST";
      s.msgT = 1.2;
    }

    // wandering merchant: open the shop once per visit (leave the tile to reset)
    if (hereTile === 7) {
      if (!s.shop && s.shopTile !== hereIdx) {
        s.shopTile = hereIdx;
        s.merchantStocks ??= {};
        s.merchantStocks[String(hereIdx)] ??= rollShopStock(
          s.depth,
          h.classId,
          s.mapCatalogVersion,
        );
        s.shop = { stock: s.merchantStocks[String(hereIdx)] };
        writeSave(s);
        audio.sfx("coin");
        s.msg = "MERCHANT";
        s.msgT = 1.2;
      }
    } else if (s.shopTile !== -1) {
      s.shopTile = -1;
    }

    if (hereIdx !== s.travelArrivalIndex) s.travelArrivalIndex = -1;
    const stairResult = processStairTile(s, hereTile, {
      stairsUp: STAIRS_UP,
      villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
      finalDepthForMapCatalog,
      getBossForDepth,
      isWild,
      travelToFloor,
      returnFromBossToVillage: (state, bossKind, walkable) => {
        returnFromBossToVillage(state, bossKind, walkable, {
          storeFloorSnapshot,
          createVillageLevel: () => createAshfenVillageLevel(s.walkableVillageVersion),
          spawn: getAshfenVillageSpawn(s.walkableVillageVersion),
          arrivalPosition: ASHFEN_RETURN_ARRIVAL_POSITION,
          tileSize: TILE,
          viewWidth: getGameViewWidth(),
          viewHeight: GBA_H,
        });
        state.villageBannerT = 2;
      },
      random: Math.random,
    });
    if (stairResult.kind === "village-walkable") {
      setAshfenVillageOpen(true);
      setVillageGatePrompt(false);
      setVillageDialogue(null);
      setVillageDialogueDone(false);
      setVillageQuestLogOpen(false);
      setVillageSisterOpen(false);
      audio.sfx("portalEnter");
      writeSave(s);
    } else if (stairResult.kind === "village-marker") {
      setAshfenVillageOpen(true);
      setVillageSelectedMarker("elder");
      setVillageDialogue(null);
      setVillageDialogueDone(false);
      setVillageQuestLogOpen(false);
      pausedRef.current = true;
      audio.sfx("portalEnter");
      writeSave(s);
    } else if (stairResult.kind === "victory") {
      clearSave();
      setScreen("win");
    }

    advanceFrameEffects(s, dt, {
      tileSize: TILE,
      viewWidth: getGameViewWidth(),
      viewHeight: GBA_H,
      particleLimit: settingsRef.current.particlesHigh ? 400 : 60,
      save: writeSave,
    });
  }

  function draw(canvas: HTMLCanvasElement, s: any, overlayMessage?: string) {
    let sceneBuffer = sceneBufferRef.current;
    if (!sceneBuffer) {
      sceneBuffer = document.createElement("canvas");
      sceneBufferRef.current = sceneBuffer;
    }
    const viewWidth = getGameViewWidth();
    const bufferWidth = viewWidth * getSceneRenderScale();
    const bufferHeight = GBA_H * getSceneRenderScale();
    if (sceneBuffer.width !== bufferWidth || sceneBuffer.height !== bufferHeight) {
      sceneBuffer.width = bufferWidth;
      sceneBuffer.height = bufferHeight;
    }
    let fps = 0;
    if (settingsRef.current.showFps && (!isLandscapeRef.current || /[?&]debug\b/.test(window.location.search))) {
      const now = performance.now();
      const sample = fpsCounterRef.current;
      if (!sample.windowStart) sample.windowStart = now;
      sample.frames += 1;
      const elapsed = now - sample.windowStart;
      if (elapsed >= 500) {
        sample.value = Math.round((sample.frames * 1000) / elapsed);
        sample.windowStart = now;
        sample.frames = 0;
      }
      fps = sample.value;
    } else {
      fpsCounterRef.current.windowStart = 0;
      fpsCounterRef.current.frames = 0;
      fpsCounterRef.current.value = 0;
    }
    // The painted world stays in place behind the death and victory screens.
    const worldVisible = screen === "play" || screen === "dead" || screen === "win";
    const paintedVillage = Boolean(
      worldVisible &&
      s.villageOpen &&
      s.walkableVillage &&
      s.villageTownId !== BELLWATER_TOWN_ID &&
      s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    );
    const bellwaterVillage = Boolean(
      worldVisible &&
      s.villageOpen &&
      s.walkableVillage &&
      s.villageTownId === BELLWATER_TOWN_ID,
    );
    const camera = worldVisible
      ? getGameSceneCamera(s, settingsRef.current.shake)
      : undefined;
    const sceneTheme = themeFor(
      s.depth,
      s.mapCatalogVersion,
      Boolean(s.villageOpen && s.walkableVillage),
      s.villageTownId,
    );
    const paintedDungeonFloor = Boolean(
      worldVisible &&
      !s.villageOpen &&
      Number(s.depth) > 0,
    );
    const paintedFloorCanvas = paintedFloorBackgroundCanvasRef.current;
    const paintedFloorTorches = Boolean(camera && paintedFloorCanvas)
      ? drawPaintedFloorBackground(
          paintedFloorCanvas!,
          canvas,
          s.level,
          sceneTheme,
          camera!.cameraX,
          camera!.cameraY,
          paintedDungeonFloor,
        )
      : null;
    const paintedFloorVisible = paintedFloorTorches !== null;
    const backgroundCanvas = villageBackgroundCanvasRef.current;
    const ashfenBackgroundVisible = Boolean(
      paintedVillage &&
      camera &&
      backgroundCanvas &&
      drawAshfenMapBackground(
        backgroundCanvas,
        canvas,
        s,
        camera,
        screen,
        ashfenBackgroundMenuOpenRef.current ||
          Boolean(s.shop || s.villageService || s.pauseMenuOpen || s.menuOpen),
        playerHitOpacity(s.hero.hitProtectionT ?? 0, s.t * 1000),
      ),
    );
    const bellwaterBackgroundVisible = Boolean(
      bellwaterVillage &&
      camera &&
      backgroundCanvas &&
      drawBellwaterMapBackground(
        backgroundCanvas,
        canvas,
        s,
        camera,
        screen,
        ashfenBackgroundMenuOpenRef.current ||
          Boolean(s.shop || s.villageService || s.pauseMenuOpen || s.menuOpen),
        playerHitOpacity(s.hero.hitProtectionT ?? 0, s.t * 1000),
      ),
    );
    const backgroundVisible = ashfenBackgroundVisible || bellwaterBackgroundVisible;
    const villageCharactersOnBackground = Boolean(
      backgroundVisible &&
      backgroundCanvas?.dataset.charactersDrawn === "true",
    );
    if (backgroundCanvas && !paintedVillage && !bellwaterVillage) {
      hideAshfenMapBackground(backgroundCanvas, canvas);
    }
    if (paintedFloorCanvas && !paintedDungeonFloor) {
      hidePaintedFloorBackground(paintedFloorCanvas, canvas);
    }
    canvas.style.backgroundColor =
      paintedFloorVisible || backgroundVisible || screen === "title"
        ? "transparent"
        : "#000";
    drawGameScene(sceneBuffer, s, {
      theme: sceneTheme,
      shakeEnabled: settingsRef.current.shake,
      touchActionsEnabled: settingsRef.current.touchActionsEnabled,
      showFps: settingsRef.current.showFps && (!isLandscapeRef.current || /[?&]debug\b/.test(window.location.search)),
      fps,
      guardianSlamWindup: GUARDIAN_SLAM.windupSeconds,
      guardianSlamRadius: GUARDIAN_SLAM.radius,
      isBossRoomSealed: bossRoomSealed,
      getBossRoomGatePosition: bossRoomGatePosition,
      playerHitOpacity,
      villageBackgroundVisible: backgroundVisible,
      villageCharactersOnBackground,
      paintedFloorBackgroundVisible: paintedFloorVisible,
      paintedFloorTorches: paintedFloorTorches ?? undefined,
      overlayMessage,
      deathAnimation: overlayMessage === "YOU DIED",
      hudDomOverlay: hudDomOverlayRef.current,
      landscapeLayout: externalHudLayoutRef.current,
    }, camera);

    if (externalHudLayoutRef.current) {
      const minimapCanvas = landscapeMinimapCanvasRef.current;
      if (minimapCanvas && s.level) {
        const placement = getMinimapPlacement(
          s.level.w,
          s.level.h,
          isLandscapeRef.current,
        );
        if (minimapCanvas.width !== placement.frame.width) {
          minimapCanvas.width = placement.frame.width;
        }
        if (minimapCanvas.height !== placement.frame.height) {
          minimapCanvas.height = placement.frame.height;
        }
        const minimapContext = minimapCanvas.getContext("2d");
        if (minimapContext) {
          minimapContext.setTransform(1, 0, 0, 1, 0, 0);
          minimapContext.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
          drawMinimap(minimapContext, s, bossRoomSealed, {
            landscape: isLandscapeRef.current,
            localCanvas: true,
          });
        }
      }
    }

    if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
      canvas.width = bufferWidth;
      canvas.height = bufferHeight;
    }
    const visibleContext = canvas.getContext("2d");
    if (!visibleContext) return;
    visibleContext.save();
    visibleContext.setTransform(1, 0, 0, 1, 0, 0);
    visibleContext.globalAlpha = 1;
    visibleContext.globalCompositeOperation = "source-over";
    visibleContext.filter = "none";
    visibleContext.imageSmoothingEnabled = false;
    visibleContext.clearRect(0, 0, bufferWidth, bufferHeight);
    visibleContext.drawImage(sceneBuffer, 0, 0);
    visibleContext.restore();
    canvas.dataset.characterLayer = sceneBuffer.dataset.characterLayer ?? "game-canvas";
  }

  // ----- Touch dpad ----- (menu-aware handlers defined after the menu model below)

  const s = stateRef.current;
  const h = s?.hero;
  const paintedVillageScreen = Boolean(
    screen === "play" &&
    s?.villageOpen &&
    s?.walkableVillage &&
    s?.villageTownId !== BELLWATER_TOWN_ID &&
    s?.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  );
  const normalizedAshfenQuests = normalizeAshfenQuestProgress(s?.ashfenQuests);
  const allVillageQuests = s && h
    ? [
        ...getAshfenQuestEntries(normalizedAshfenQuests),
        ...(s.villageTownId === BELLWATER_TOWN_ID || s.bellwaterQuestAccepted
          ? getBellwaterQuestEntries(s)
          : []),
        ...getSmithMaterialCommissionQuestEntries(
          normalizedAshfenQuests,
          getCraftingResources(h).materials,
        ),
      ]
    : [];
  const villageQuestEntries = getVisibleQuests(allVillageQuests);
  const offeredVillageQuestId = getNextOfferedQuestId(
    allVillageQuests,
    villageTrackedQuestId,
    normalizeAshfenQuestProgress(s?.ashfenQuests).acceptedQuestIds,
  );
  const attackButtonLabel = villageSouthRoadPromptOpen
    ? "GO"
    : ashfenVillageOpen && s?.walkableVillage && s.nearbyVillageTarget
      ? s.villageTownId === BELLWATER_TOWN_ID
        ? ["lostLantern", "moonmint", "bellClapper"].includes(s.nearbyVillageTarget)
          ? "SEARCH"
          : ["fenGate", "shrineGate"].includes(s.nearbyVillageTarget)
            ? "ENTER"
            : ["westRoad", "fenExit", "shrineExit"].includes(s.nearbyVillageTarget)
              ? "RETURN"
              : "TALK"
        : getAshfenTargetAction(
          s.nearbyVillageTarget,
          Boolean(getAshfenTowerBlockedMessage(s)),
        ) ?? "USE"
      : s?.tomasDialogueOpen || s?.storyProgress?.currentScene
        ? "NEXT"
        : s?.nearbyTomas
          ? "TALK"
          : "ATK";
  const nearbyVillageAction = s?.nearbyVillageTarget
    ? getAshfenTargetAction(
        s.nearbyVillageTarget,
        Boolean(getAshfenTowerBlockedMessage(s)),
      )
    : null;
  const attackButtonAriaLabel = villageSouthRoadPromptOpen
    ? "Go south"
    : ashfenVillageOpen && s?.walkableVillage && s.nearbyVillageTarget
      ? s.villageTownId === BELLWATER_TOWN_ID
        ? s.nearbyVillageTarget === "westRoad"
          ? "Return to Ashfen"
          : s.nearbyVillageTarget === "fenExit"
            ? "Return to Bellwater"
            : s.nearbyVillageTarget === "shrineExit"
              ? "Return to Mosslight Fen"
              : s.nearbyVillageTarget === "lostLantern"
                ? "Search the reedbank"
                : s.nearbyVillageTarget === "moonmint"
                  ? "Gather moonmint"
                  : s.nearbyVillageTarget === "bellClapper"
                    ? "Take the bell clapper"
                    : s.nearbyVillageTarget === "fenGate"
                      ? "Enter Mosslight Fen"
                      : s.nearbyVillageTarget === "shrineGate"
                        ? "Enter the Sunken Bell Shrine"
                        : `Talk to ${s.nearbyVillageTarget}`
        : nearbyVillageAction === "TALK"
          ? "Talk"
          : nearbyVillageAction === "READ"
            ? `Read ${s.nearbyVillageTarget}`
            : nearbyVillageAction === "BLOCKED"
              ? "Tower blocked"
              : s.nearbyVillageTarget === "bellTower"
                ? "Enter bell tower"
                : `Enter ${s.nearbyVillageTarget}`
      : s?.tomasDialogueOpen || s?.storyProgress?.currentScene
        ? "Advance story"
        : s?.nearbyTomas
          ? "Talk to Tomas"
          : "Attack";
  const merchantItem: Item | undefined = s?.shop?.stock.find(
    (item: Item) => item.uid === merchantComparisonUid,
  );
  const quickConsumable = h ? getQuickConsumable(h) : null;
  const activeConsumableBuffs = (["defense", "attack", "speed"] as const).flatMap((effect) => {
    const seconds = h?.consumableBuffs?.[effect] ?? 0;
    if (seconds <= 0) return [];
    return [{
      effect,
      seconds: Math.ceil(seconds),
      label: effect === "defense" ? "IRONSKIN" : effect === "attack" ? "FURY" : "SWIFTSTEP",
    }];
  });
  const merchantPrice = merchantItem ? itemPrice(merchantItem, s.depth) : 0;
  const merchantPlan = merchantItem && h
    ? planMerchantPurchase(h, merchantItem, merchantPrice, autoSellEnabled, selectedBagUid)
    : null;
  const merchantSale = merchantPlan?.sale;
  const merchantSaleNotice = merchantSale?.kind === "replace"
    ? `Buying will auto-sell ${merchantSale.sold.name} for ${gearSellValue(merchantSale.sold)}g to make room.`
    : merchantSale?.kind === "sell-incoming"
      ? `Buying will immediately auto-sell ${merchantItem!.name} for ${gearSellValue(merchantItem!)}g. You will not keep it.`
      : null;
  const buyComparedGear = () => {
    const st = stateRef.current;
    const item: Item | undefined = st?.shop?.stock.find(
      (candidate: Item) => candidate.uid === merchantComparisonUid,
    );
    if (!st || !item) return;
    const result = purchaseMerchantGear(
      st.hero, st.shop.stock, item.uid, itemPrice(item, st.depth),
      autoSellEnabledRef.current, selectedBagUidRef.current,
    );
    if (!result) {
      setGearTick((n) => n + 1);
      return;
    }
    if (result.sold) {
      setAutoSellNotice({
        itemText: result.sold.uid === item.uid
          ? `Bag full. Sold ${getItemDisplayName(item)}`
          : `Bag full. Sold ${getItemDisplayName(result.sold)} for ${getItemDisplayName(item)}`,
        gold: gearSellValue(result.sold),
      });
    }
    audio.sfx(result.sold ? "sell" : "gearPickup");
    writeSave(st);
    setMerchantComparisonUid(null);
    setGearTick((n) => n + 1);
  };
  const refreshMerchantStock = () => {
    const st = stateRef.current;
    if (!st?.shop) return;
    if (!refreshMerchantOffers(st, st.depth, () =>
      generateChangedStock(
        st.shop.stock,
        () => rollShopStock(st.depth, st.hero.classId, st.mapCatalogVersion),
      )
    )) return;
    setMerchantComparisonUid(null);
    audio.sfx("coin");
    writeSave(st);
    setGearTick((n) => n + 1);
  };
  const buyPaidShrineBlessing = () => {
    const st = stateRef.current;
    if (!st?.shrinePrompt) return;
    const cost = paidShrineBlessingCost(st.depth);
    if (st.hero.gold < cost) return;
    st.hero.gold -= cost;
    st.hero.floorBlessingDepth = st.depth;
    st.hero.floorBlessingType = "swift";
    st.shrinePrompt = false;
    st.msg = "BLESSED — +20% SPEED THIS FLOOR";
    st.msgT = 2;
    audio.sfx("level");
    writeSave(st);
    setGearTick((n) => n + 1);
  };
  const dismissShrinePrompt = () => {
    const st = stateRef.current;
    if (!st) return;
    st.shrinePrompt = false;
    setHudTick((n) => n + 1);
  };
  const selectedEquippedUidItem = (
    Object.values(h?.equip ?? {}) as Array<Item | null>
  ).find((item) => item?.uid === selectedBagUid);
  const selectedBagItem: Item | undefined = h?.bag?.find(
    (item: Item) => item.uid === selectedBagUid,
  ) ?? selectedEquippedUidItem ?? undefined;
  const bestGearUpgrades = h
    ? planBestGearUpgrades(h.bag, h.equip, h.classId)
    : [];
  const hasNewBagItems = Boolean(h?.bag?.some((item: Item) => item.isNew));
  const pulseInventoryForNewItems = hasNewBagItems && !Boolean(s?.newItemsSeen);
  const selectedRerollCost = s ? affixRerollCost(s.depth) : affixRerollCost(1);
  const selectedBagCanReroll = Boolean(
    canRerollAtSmith(
      Boolean(selectedBagItem && ["rare", "epic", "legendary"].includes(selectedBagItem.rarity)),
      s?.villageHubVersion,
      s?.villageService,
      Boolean(s?.shop),
    ),
  );
  const rerollSelectedBagAffixes = () => {
    const st = stateRef.current;
    if (!st || !rerollSelectedGearAffixes({
      hero: st.hero,
      selectedUid: selectedBagUidRef.current,
      depth: st.depth,
      villageHubVersion: st.villageHubVersion,
      villageService: st.villageService,
      legacyShopOpen: Boolean(st.shop),
      random: Math.random,
    })) return;
    audio.sfx("coin");
    writeSave(st);
    setGearTick((n) => n + 1);
  };
  const craftAtBench = (recipeId: CraftingRecipeId, accessorySlot?: CraftedAccessorySlot) => {
    const st = stateRef.current;
    if (!st || st.villageService !== "crafting") return;
    const result = craftRecipe({
      hero: st.hero,
      recipeId,
      accessorySlot,
      classId: getPlayerClass(st.hero.classId).id,
      depth: st.depth,
      mapCatalogVersion: st.mapCatalogVersion,
      unlockedRecipeIds: normalizeAshfenQuestProgress(st.ashfenQuests).unlockedCraftingRecipeIds,
    });
    if (!result.ok) {
      setToast(
        result.reason === "gold" ? "NOT ENOUGH GOLD"
          : result.reason === "bag" ? "MAKE ROOM IN YOUR BAG"
            : result.reason === "slot" ? "CHOOSE AN ACCESSORY SLOT"
              : result.reason === "locked" ? "COMPLETE THE SMITH'S COMMISSION FIRST"
              : "MISSING MATERIALS",
      );
      return;
    }
    const stored = st.hero.bag.find((item: Item) =>
      item.uid === result.item.uid ||
      ((result.item.kind === "consumable" || result.item.slot === "consumable") &&
        (item.base ?? item.name) === (result.item.base ?? result.item.name)),
    );
    if (stored) setSelectedBagUid(stored.uid);
    audio.sfx("gearPickup");
    writeSave(st);
    setToast(`${getItemDisplayName(result.item)} CRAFTED`);
    setGearTick((n) => n + 1);
  };
  const reforgeAtBench = (uid: number, affix: GearAffixId) => {
    const st = stateRef.current;
    if (!st || st.villageService !== "crafting") return;
    const replacement = reforgeAffix({ hero: st.hero, uid, affix });
    if (!replacement) {
      setToast("MISSING REFORGE MATERIALS");
      return;
    }
    refreshEquippedAffixTotals(st.hero);
    audio.sfx("level");
    writeSave(st);
    setToast(`AFFIX REFORGED: ${replacement.toUpperCase()}`);
    setGearTick((n) => n + 1);
  };
  const closeCraftingBench = () => {
    const st = stateRef.current;
    if (st) {
      st.villageService = null;
      st.villageConversationOpen = false;
    }
    setToast("");
    setHudTick((n) => n + 1);
  };
  const selectedBagAffixes = selectedBagItem
    ? affixDescriptions(selectedBagItem)
    : [];
  const selectedEquippedItem: Item | null = selectedBagItem
    ? selectedBagItem.kind || selectedBagItem.slot === "material" || selectedBagItem.slot === "consumable"
      ? null
      : h?.equip[selectedBagItem.slot] ?? null
    : null;
  const selectedGearDelta = selectedBagItem && !selectedBagItem.kind &&
    selectedBagItem.slot !== "material" && selectedBagItem.slot !== "consumable"
    ? compareGear(selectedBagItem, selectedEquippedItem)
    : null;
  const selectedGearStats = selectedBagItem && selectedGearDelta
    ? [
        { id: "attack", label: "ATK", value: selectedBagItem.atk, difference: selectedGearDelta.attack },
        { id: "defense", label: "DEF", value: selectedBagItem.def, difference: selectedGearDelta.defense },
        { id: "health", label: "HP", value: selectedBagItem.hp, difference: selectedGearDelta.maxHealth },
        ...(selectedBagItem.mp || selectedEquippedItem?.mp
          ? [{ id: "mana", label: "MP", value: selectedBagItem.mp ?? 0, difference: selectedGearDelta.maxMana }]
          : []),
        ...(selectedBagItem.critChance || selectedEquippedItem?.critChance
          ? [{
              id: "critical",
              label: "CRIT",
              value: Math.round((selectedBagItem.critChance ?? 0) * 100),
              difference: Math.round(selectedGearDelta.criticalChance * 100),
            }]
          : []),
      ]
    : [];
  const hasGearGain = selectedGearStats.some((stat) => stat.difference > 0);
  const hasGearLoss = selectedGearStats.some((stat) => stat.difference < 0);
  const selectedGearVerdict = !selectedBagItem
    ? null
    : selectedBagItem.kind || selectedBagItem.slot === "material" || selectedBagItem.slot === "consumable"
      ? null
    : !selectedEquippedItem
      ? "NEW SLOT"
      : hasGearGain && hasGearLoss
        ? "MIXED"
        : hasGearGain
          ? "BETTER"
          : hasGearLoss
            ? "WORSE"
            : "EVEN";

  const controlLayoutOrientation: ControlLayoutOrientation = isLandscape
    ? "landscape"
    : "portrait";

  const getLayoutNode = (id: ControlLayoutId) => {
    const shell = shellRef.current;
    if (!shell) return null;
    const matches = Array.from(
      shell.querySelectorAll<HTMLElement>("[data-control-layout-id]"),
    ).filter((node) => node.dataset.controlLayoutId === id);
    return matches.find((node) => {
      const rect = node.getBoundingClientRect();
      return getComputedStyle(node).display !== "none" &&
        rect.width > 0 &&
        rect.height > 0;
    }) ?? matches[0] ?? null;
  };

  const measureLayoutNode = (node: HTMLElement): DOMRect => {
    const savedTranslate = node.style.translate;
    const savedScale = node.style.scale;
    const savedOpacity = node.style.opacity;
    node.style.translate = "none";
    node.style.scale = "none";
    node.style.opacity = "";
    const rect = node.getBoundingClientRect();
    node.style.translate = savedTranslate;
    node.style.scale = savedScale;
    node.style.opacity = savedOpacity;
    return rect;
  };

  const captureDefaultControlLayout = (
    orientation: ControlLayoutOrientation,
  ): ControlLayout => {
    const shell = shellRef.current;
    if (!shell) return createControlLayout(orientation);
    const shellRect = shell.getBoundingClientRect();
    const unit = shellRect.height / 200;
    const elements: ControlLayout["elements"] = {};
    for (const id of CONTROL_LAYOUT_IDS) {
      const node = getLayoutNode(id);
      if (!node) continue;
      const rect = measureLayoutNode(node);
      if (rect.width <= 0 || rect.height <= 0) continue;
      elements[id] = entryFromCenter(
        rect.left + rect.width / 2 - shellRect.left,
        rect.top + rect.height / 2 - shellRect.top,
        shellRect.width,
        shellRect.height,
        unit,
        rect.width,
        rect.height,
      );
    }
    return createControlLayout(orientation, elements);
  };

  const beginControlLayoutEditing = () => {
    if (screen !== "play") return;
    touchInputsRef.current.releaseAll();
    const orientation = controlLayoutOrientation;
    let defaults = controlLayoutDefaultsRef.current[orientation];
    if (!defaults) {
      defaults = captureDefaultControlLayout(orientation);
      controlLayoutDefaultsRef.current[orientation] = copyControlLayout(defaults);
    }
    const stored = readControlLayout(orientation) ?? appliedControlLayout;
    setControlLayoutDraft(copyControlLayout(stored ?? defaults));
    setControlLayoutResetAll(false);
    setControlLayoutSelectedId("dpad");
    setControlLayoutClipboardOpen(false);
    setOptionsOpen(false);
    setControlEditOpen(true);
  };

  // ---------- menu model ----------
  const titleRows: MenuRow[] = [
    { label: "NEW GAME", action: () => startNew() },
    {
      label: "CONTINUE",
      value: saveRecovery.source && saveRecovery.source !== "main" ? "BACKUP" : undefined,
      action: () => continueGame(),
      disabled: !hasSave,
    },
    { label: "OPTIONS", action: () => { setOptIdx(0); setKeyBindingsOpen(false); setOptionsOpen(true); } },
  ];

  const volumeBars = (volume: number) => "|".repeat(volume) + ".".repeat(8 - volume);
  const touchSizeOptions = ["small", "medium", "large"] as const;
  const touchVisibilityOptions = ["full", "reduced", "low"] as const;
  const cycleOption = <T extends string>(options: readonly T[], current: T, direction: number) => {
    const currentIndex = options.indexOf(current);
    const safeIndex = currentIndex < 0 ? 0 : currentIndex;
    return options[(safeIndex + direction + options.length) % options.length];
  };
  const optionRows: MenuRow[] = [
    { label: "MUSIC", value: settings.music ? "ON" : "OFF", adjust: () => updateSetting("music", !settings.music) },
    { label: "SFX", value: settings.sfx ? "ON" : "OFF", adjust: () => updateSetting("sfx", !settings.sfx) },
    {
      label: "MUSIC VOLUME",
      value: volumeBars(settings.musicVolume),
      ariaLabel: `Music volume, level ${settings.musicVolume} of 8. Use the left and right arrow keys to adjust.`,
      adjust: (d) => updateAudioVolume("musicVolume", Math.max(0, Math.min(8, settings.musicVolume + (d || 1)))),
    },
    { label: "PREVIEW MUSIC", action: () => audio.previewMusic() },
    {
      label: "SFX VOLUME",
      value: volumeBars(settings.sfxVolume),
      ariaLabel: `Sound effects volume, level ${settings.sfxVolume} of 8. Use the left and right arrow keys to adjust.`,
      adjust: (d) => updateAudioVolume("sfxVolume", Math.max(0, Math.min(8, settings.sfxVolume + (d || 1)))),
    },
    { label: "PREVIEW EFFECT", action: () => audio.sfx("gearPickup") },
    { label: "SCANLINES", value: settings.scanlines ? "ON" : "OFF", adjust: () => updateSetting("scanlines", !settings.scanlines) },
    { label: "PARTICLES", value: settings.particlesHigh ? "HIGH" : "LOW", adjust: () => updateSetting("particlesHigh", !settings.particlesHigh) },
    { label: "SCREEN SHAKE", value: settings.shake ? "ON" : "OFF", adjust: () => updateSetting("shake", !settings.shake) },
    { label: "SHOW FPS", value: settings.showFps ? "ON" : "OFF", adjust: () => updateSetting("showFps", !settings.showFps) },
    {
      label: "LEFT-HANDED",
      value: settings.leftHanded ? "ON" : "OFF",
      adjust: () => updateSetting("leftHanded", !settings.leftHanded),
    },
    {
      label: "MOVEMENT TOUCH",
      value: settings.touchMovementEnabled ? "ON" : "OFF",
      adjust: () => {
        if (settings.touchMovementEnabled) touchInputsRef.current.releaseAll();
        updateSetting("touchMovementEnabled", !settings.touchMovementEnabled);
      },
    },
    {
      label: "ACTION TOUCH",
      value: settings.touchActionsEnabled ? "ON" : "OFF",
      adjust: () => {
        if (settings.touchActionsEnabled) touchInputsRef.current.releaseAll();
        updateSetting("touchActionsEnabled", !settings.touchActionsEnabled);
      },
    },
    {
      label: "TOUCH SIZE",
      value: settings.touchControlSize.toUpperCase(),
      adjust: (direction) =>
        updateSetting(
          "touchControlSize",
          cycleOption(touchSizeOptions, settings.touchControlSize, direction),
        ),
    },
    {
      label: "BUTTON VISIBILITY",
      value: settings.touchControlVisibility.toUpperCase(),
      adjust: (direction) =>
        updateSetting(
          "touchControlVisibility",
          cycleOption(touchVisibilityOptions, settings.touchControlVisibility, direction),
        ),
    },
    {
      label: "RESET MOVEMENT POSITION",
      action: () => resetTouchControlGroup("movement"),
    },
    {
      label: "RESET ACTION POSITION",
      action: () => resetTouchControlGroup("actions"),
    },
    { label: "RESET TOUCH LAYOUT", action: resetTouchControlPositions },
    {
      label: "KEY BINDINGS",
      action: () => {
        setBindingError("");
        setRebindingAction(null);
        setKeyBindingsOpen(true);
        setOptIdx(0);
      },
    },
    {
      label: "STORY INTRO",
      value: settings.storyIntro ? "ON" : "OFF",
      adjust: () => updateSetting("storyIntro", !settings.storyIntro),
    },
    ...(screen === "play" && (h?.skillPending ?? 0) > 0
      ? [{
          label: `CHOOSE SKILLS (${h!.skillPending})`,
          action: () => {
            setOptionsOpen(false);
            setSkillChoiceOpen(true);
          },
        }]
      : []),
    ...(screen === "play" && (h?.pending ?? 0) > 0
      ? [{
          label: `CHOOSE PERKS (${h!.pending})`,
          action: () => {
            setOptionsOpen(false);
            setPerkChoiceOpen(true);
          },
        }]
      : []),
    {
      label: "VIEW INTRO",
      action: async () => {
        const [, imageAvailability] = await Promise.all([
          import("./StoryIntro"),
          preloadStoryIntroImages(import.meta.env.BASE_URL),
        ]);
        setStoryIntroImageAvailability(imageAvailability);
        setIntroReplay(true);
        setIntroOpen(true);
        setOptionsOpen(false);
        setKeyBindingsOpen(false);
        setRebindingAction(null);
      },
    },
    { label: "EXPORT SAVE", action: openSaveExport, disabled: !hasSave },
    { label: "IMPORT SAVE", action: openSaveImport },
    ...(screen === "play"
      ? ([
          { label: "EDIT CONTROLS", action: beginControlLayoutEditing },
          { label: "SAVE GAME", action: doSave },
          { label: "RESUME", action: closeOptions },
        ] as MenuRow[])
      : []),
    {
      label: "LOAD GAME",
      value: saveRecovery.source && saveRecovery.source !== "main" ? "BACKUP" : undefined,
      action: doLoad,
      disabled: !hasSave,
    },
    { label: "ERASE SAVE", action: doErase, disabled: !hasSave },
    ...(screen === "play"
      ? ([{ label: "QUIT TO TITLE", action: () => { setOptionsOpen(false); setScreen("title"); setMenuIdx(0); } }] as MenuRow[])
      : ([{ label: "BACK", action: closeOptions }] as MenuRow[])),
  ];

  const keyBindingLabels: Record<KeyBindingAction, string> = {
    moveUp: "MOVE UP",
    moveDown: "MOVE DOWN",
    moveLeft: "MOVE LEFT",
    moveRight: "MOVE RIGHT",
    attack: "ATTACK",
    skill1: "SKILL 1",
    skill2: "SKILL 2",
    skill3: "SKILL 3",
    potionHp: "HEALTH POTION",
    potionMp: "MANA POTION",
    inventory: "INVENTORY",
    menu: "GAME MENU",
  };
  const keyBindingRows: MenuRow[] = [
    ...KEY_BINDING_ACTIONS.map((action) => ({
      label: keyBindingLabels[action],
      value: rebindingAction === action
        ? "PRESS A KEY"
        : getKeyBindingLabel(
            settings.keyBindings[action],
            keyboardLayoutLabels[action] ?? settings.keyBindingLabels[action],
          ),
      action: () => {
        setBindingError("");
        setRebindingAction(action);
      },
    })),
    {
      label: "RESTORE DEFAULTS",
      action: () => {
        updateSetting("keyBindings", { ...DEFAULT_KEY_BINDINGS });
        updateSetting("keyBindingLabels", { ...DEFAULT_KEY_BINDING_LABELS });
        setRebindingAction(null);
        setBindingError("DEFAULT KEYS RESTORED");
      },
    },
    {
      label: "BACK",
      action: () => {
        setRebindingAction(null);
        setBindingError("");
        setKeyBindingsOpen(false);
        setOptIdx(optionRows.findIndex((row) => row.label === "KEY BINDINGS"));
      },
    },
  ];
  const activeOptionRows = keyBindingsOpen ? keyBindingRows : optionRows;
  const finishStoryIntro = useCallback(() => {
    setIntroOpen(false);
    if (introReplay) {
      setIntroReplay(false);
      setOptionsOpen(true);
      setOptIdx(optionRows.findIndex((row) => row.label === "VIEW INTRO"));
      return;
    }
    if (pendingNewGame) {
      setPendingNewGame(false);
      startGame(null);
      return;
    }
  }, [introReplay, optionRows, pendingNewGame, startGame]);
  const renderGearLuckBar = (surface: "bag" | "pause") => {
    const pity = normalizeGearPity(s?.gearLuck);
    return (
      <div
        className={`gear-luck-indicator ${surface === "pause" ? "mx-auto mb-2 w-full max-w-[320px]" : "mt-[2px] w-full"}`}
        data-testid={`gear-luck-${surface}`}
        role="progressbar"
        aria-label={`Gear luck bonus ${pity} percent`}
        aria-valuemin={0}
        aria-valuemax={18}
        aria-valuenow={pity}
      >
        <div className="flex items-center justify-between font-pixel text-[6px] leading-none text-[color:var(--color-gold)]">
          <span>GEAR LUCK</span>
          <span>+{pity}%</span>
        </div>
        <div className="mt-[2px] h-[4px] border border-[#664322] bg-[#120b07]">
          <div
            className="h-full bg-[color:var(--color-gold)]"
            style={{ width: `${(pity / 18) * 100}%` }}
          />
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (!optionsOpen) return;
    const selectedRow = optionsListRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${optIdx}"]`,
    );
    selectedRow?.scrollIntoView({ block: "nearest" });
  }, [optionsOpen, optIdx, screen, activeOptionRows.length]);

  const runRow = (rows: MenuRow[], i: number) => {
    const r = rows[i];
    if (!r || r.disabled) return;
    audio.init();
    audio.sfx("select");
    if (r.action) r.action();
    else r.adjust?.(1);
  };

  // ----- Touch dpad (navigates menus on title/options, moves hero in play) -----
  // Potions still use touch/mouse events, so suppress their synthetic mouse fallback.
  const lastDpadTouchRef = useRef(0);
  const keyboardPointerIds = KEYBOARD_POINTER_IDS;
  const openInventory = () => {
    touchInputsRef.current.releaseAll();
    pausedRef.current = true;
    const st = stateRef.current;
    if (st?.hero.bag.some((item: Item) => item.isNew)) {
      st.newItemsSeen = true;
      writeSave(st);
    }
    setHeroStatsOpen(false);
    setHeroSkillsOpen(false);
    setNavQuestLogOpen(false);
    setBagOpen(true);
  };
  const closeInventory = () => {
    setBagOpen(false);
    setSelectedBagUid(null);
    setDrag(null);
    dragRef.current = null;
    if (stateRef.current?.villageService === "smith") {
      stateRef.current.villageService = null;
    }
  };
  const toggleInventory = () => {
    if (screen === "play" && !optionsOpen) {
      if (bagOpen) closeInventory();
      else openInventory();
    }
  };
  const openHeroStats = () => {
    const st = stateRef.current;
    if (!st || screen !== "play") return;
    touchInputsRef.current.releaseAll();
    setBagOpen(false);
    setHeroSkillsOpen(false);
    setNavQuestLogOpen(false);
    setHeroStatsOpen(true);
  };
  const closeHeroStats = () => {
    setHeroStatsOpen(false);
  };
  const adjustHeroStat = (attribute: HeroAttribute, amount: number) => {
    const st = stateRef.current;
    if (!st) return;
    const requested = Math.min(5, Math.max(1, Math.floor(amount)));
    let spent = 0;
    while (spent < requested && (st.hero.statPoints ?? 0) > 0) {
      if (!changeHeroAttribute(st.hero, attribute, 1)) break;
      spent += 1;
    }
    if (spent === 0) return;
    audio.sfx("level");
    writeSave(st);
    setGearTick((tick) => tick + 1);
    setHudTick((tick) => tick + 1);
  };
  const openHeroSkills = () => {
    const st = stateRef.current;
    if (!st || screen !== "play") return;
    touchInputsRef.current.releaseAll();
    setBagOpen(false);
    setHeroStatsOpen(false);
    setNavQuestLogOpen(false);
    setHeroSkillsOpen(true);
  };
  const openNavigationQuestLog = () => {
    if (screen !== "play") return;
    touchInputsRef.current.releaseAll();
    const st = stateRef.current;
    clearUnseenQuestUpdate(st);
    if (st) writeSave(st);
    setBagOpen(false);
    setHeroStatsOpen(false);
    setHeroSkillsOpen(false);
    setNavQuestLogOpen(true);
  };
  const closeNavigationQuestLog = () => setNavQuestLogOpen(false);
  const toggleGameMenu = () => {
    if (screen !== "play") return;
    if (bagOpen) closeInventory();
    else if (heroStatsOpen || heroSkillsOpen || navQuestLogOpen) {
      closeHeroStats();
      setHeroSkillsOpen(false);
      setNavQuestLogOpen(false);
      setOptIdx(0);
      setOptionsOpen(true);
    }
    else if (optionsOpen) {
      setOptionsOpen(false);
      setKeyBindingsOpen(false);
      setRebindingAction(null);
    } else {
      audio.sfx("select");
      setOptIdx(0);
      setKeyBindingsOpen(false);
      setRebindingAction(null);
      setOptionsOpen(true);
    }
  };

  const openVillageMerchant = () => {
    const st = stateRef.current;
    if (!openVillageMerchantState(st, rollShopStock)) return;
    setMerchantComparisonUid(null);
    writeSave(st);
    setGearTick((n) => n + 1);
  };

  const leaveSouthRoadPrompt = () => {
    const st = stateRef.current;
    if (!st || !villageSouthRoadPromptRef.current) return false;
    if (villageSouthRoadTransitionPendingRef.current) return true;
    cancelAshfenSouthRoadPrompt(st);
    villageSouthRoadPromptRef.current = false;
    setVillageSouthRoadPromptOpen(false);
    setVillageGatePrompt(false);
    setHudTick((n) => n + 1);
    return true;
  };

  const completeAshfenGateEntry = () => {
    const st = stateRef.current;
    if (!st || st.villageHubVersion !== ASHFEN_HUB_SAVE_VERSION) return;
    if (
      villageSouthRoadPromptRef.current &&
      getAshfenSouthRoadDestination(st) === null
    ) {
      leaveSouthRoadPrompt();
      return;
    }
    const route = resolveVillageGateState(st, TILE, travelToFloor);
    if (route.kind === "blocked") {
      villageSouthRoadPromptRef.current = false;
      setVillageSouthRoadPromptOpen(false);
      writeSave(st);
      setHudTick((n) => n + 1);
      return;
    }
    villageSouthRoadPromptRef.current = false;
    setVillageSouthRoadPromptOpen(false);
    setAshfenVillageOpen(false);
    setVillageGatePrompt(false);
    setVillageDialogue(null);
    setVillageDialogueDone(false);
    setVillageQuestLogOpen(false);
    if (route.kind === "victory") {
      clearSave();
      setScreen("win");
      return;
    }
    writeSave(st);
    setHudTick((n) => n + 1);
  };

  const enterAshfenGate = () => {
    if (!villageSouthRoadPromptRef.current) {
      completeAshfenGateEntry();
      return;
    }
    const st = stateRef.current;
    if (!st || getAshfenSouthRoadDestination(st) === null) {
      leaveSouthRoadPrompt();
      return;
    }
    if (villageSouthRoadTransitionPendingRef.current) return;
    villageSouthRoadTransitionPendingRef.current = true;
    setVillageSouthRoadFading(true);
    villageSouthRoadTransitionTimerRef.current = window.setTimeout(() => {
      villageSouthRoadTransitionPendingRef.current = false;
      villageSouthRoadTransitionTimerRef.current = null;
      completeAshfenGateEntry();
      window.setTimeout(() => setVillageSouthRoadFading(false), 60);
    }, 200);
  };

  const advanceStoryScene = useCallback(() => {
    const st = stateRef.current;
    if (!st?.storyProgress?.currentScene) return;
    const previous = st.storyProgress.currentScene;
    st.storyProgress = advanceBossStoryScene(st.storyProgress);
    if (previous.kind === "malakar" && !st.storyProgress.currentScene) {
      audio.sfx("portalOpen");
    } else if (previous.kind === "thornlord" && previous.phase === "card") {
      audio.sfx("portalOpen");
    } else if (previous.kind === "reaper" && previous.phase === "end-card") {
      audio.sfx("portalOpen");
      st.msg = "THE RETURN PORTAL WAITS";
      st.msgT = 2.4;
    }
    writeSave(st);
    setHudTick((tick) => tick + 1);
  }, []);

  const completeStoryOverlay = useCallback(() => {
    const st = stateRef.current;
    if (!st) return;
    if (st.tomasDialogueOpen) {
      completeTomasDialogue(st);
      writeSave(st);
      setHudTick((tick) => tick + 1);
      return;
    }
    advanceStoryScene();
  }, [advanceStoryScene]);

  const storyAutomaticAdvance = useCallback(() => {
    advanceStoryScene();
  }, [advanceStoryScene]);

  const recordStoryNpcVisit = (
    st: any,
    marker: VillageMarkerId,
  ) => {
    if (marker === "crypt") return;
    if (!recordStoryNpcConversation(st, marker)) return;
    writeSave(st);
    setHudTick((tick) => tick + 1);
  };

  const selectVillageMarker = (marker: VillageMarkerId) => {
    const st = stateRef.current;
    if (!st || marker === "crypt") {
      setVillageSelectedMarker(marker);
      setVillageDialogue(null);
      return;
    }
    const quests = normalizeAshfenQuestProgress(st.ashfenQuests);
    if (marker === "ghost" && !quests.malakarDefeated) return;
    setVillageSelectedMarker(marker);
    setVillageDialogueDone(false);
    const newStoryRun =
      st.villageHubVersion === ASHFEN_HUB_SAVE_VERSION && st.mapCatalogVersion >= 7;
    const storyStage = getStoryStage(st.storyProgress, quests, newStoryRun);
    const smithOnboarding = marker === "smith"
      ? getAshfenSmithOnboardingDialogue(st)
      : null;
    setVillageDialogue({
      marker,
      ...(smithOnboarding ?? getAshfenDialogue(marker, storyStage)),
    });
  };

  const openVillageQuestLog = () => {
    const st = stateRef.current;
    clearUnseenQuestUpdate(st);
    if (st) writeSave(st);
    setVillageDialogueDone(true);
    setVillageQuestLogOpen(true);
    setHudTick((tick) => tick + 1);
  };

  const acceptVillageQuest = (id: string) => {
    const st = stateRef.current;
    if (!st) return;
    const questProgress = normalizeAshfenQuestProgress(st.ashfenQuests);
    questProgress.acceptedQuestIds = [
      ...new Set([...questProgress.acceptedQuestIds, id]),
    ];
    st.ashfenQuests = questProgress;
    markUnseenQuestUpdate(st);
    setVillageTrackedQuestId(id);
    st.villageConversationOpen = Boolean(villageDialogue);
    openVillageQuestLog();
  };

  const acceptSmithCommission = (id: SmithMaterialCommissionId) => {
    const st = stateRef.current;
    if (!st || st.villageService !== "crafting") return;
    const progress = acceptSmithMaterialCommission(
      normalizeAshfenQuestProgress(st.ashfenQuests),
      id,
    );
    if (!progress) return;
    st.ashfenQuests = progress;
    setVillageTrackedQuestId(id);
    markUnseenQuestUpdate(st);
    st.msg = "BRANNOCH ADDED A COMMISSION";
    st.msgT = 2;
    writeSave(st);
    setHudTick((tick) => tick + 1);
  };

  const turnInSmithCommission = (id: SmithMaterialCommissionId) => {
    const st = stateRef.current;
    if (!st || st.villageService !== "crafting") return;
    const result = turnInSmithMaterialCommission({
      id,
      progress: normalizeAshfenQuestProgress(st.ashfenQuests),
      hero: st.hero,
      depth: st.villageNextDepth ?? st.depth,
      classId: getPlayerClass(st.hero.classId).id,
      mapCatalogVersion: st.mapCatalogVersion,
      random: Math.random,
    });
    if (!result.ok) {
      st.msg = result.reason === "bag"
        ? "MAKE ROOM FOR BRANNOCH'S GEAR"
        : result.reason === "materials"
          ? "THE COMMISSION MATERIALS ARE INCOMPLETE"
          : "BRANNOCH HAS NO READY COMMISSION";
      st.msgT = 2;
      setHudTick((tick) => tick + 1);
      return;
    }
    st.ashfenQuests = result.progress;
    markUnseenQuestUpdate(st);
    if (result.reward === "gear") {
      st.msg = `BRANNOCH REWARDED YOU: ${result.item.name.toUpperCase()}`;
      audio.sfx("gearPickup");
    } else {
      st.msg = "WARDEN'S CHARM RECIPE UNLOCKED";
      audio.sfx("level");
    }
    st.msgT = 3;
    writeSave(st);
    setGearTick((tick) => tick + 1);
    setHudTick((tick) => tick + 1);
  };

  const claimVillageQuest = (id: string) => {
    const st = stateRef.current;
    if (!st) return;
    const result = claimVillageQuestReward(st, id, {
      canReceive: canReceiveVillageQuestReward,
      grantInventory: grantVillageQuestInventoryReward,
      random: Math.random,
    });
    if (result.kind === "inventory-space-required") {
      st.msg = "MAKE ROOM FOR YOUR RARE REWARD";
      st.msgT = 2;
      setHudTick((n) => n + 1);
      return;
    }
    if (result.kind === "unavailable" || result.kind === "bag-full") return;
    if (result.kind === "gold") {
      audio.sfx("goldPickup");
      if (id === "wilds-hunt") {
        st.msg = "THE WILDS ANSWER YOUR HUNT: 200G";
        st.msgT = 2.4;
      }
    } else if (result.kind === "gear") {
      audio.sfx("gearPickup");
    } else if (result.kind === "blessing") {
      audio.sfx("level");
    }
    writeSave(st);
    setGearTick((n) => n + 1);
    setHudTick((n) => n + 1);
  };

  const advanceVillageDialogue = () => {
    const dialogue = villageDialogue;
    const st = stateRef.current;
    if (!dialogue || !st) return;
    if (dialogue.landmark || dialogue.closeAfter) {
      setVillageDialogue(null);
      setVillageDialogueDone(false);
      st.villageConversationOpen = false;
      return;
    }
    const next = villageDialogueNext(dialogue.marker, villageDialogueDone);
    if (next === "open-quest-log") {
      recordStoryNpcVisit(st, dialogue.marker);
      if (dialogue.marker === "elder" && !st.elderSpokenTo) {
        st.elderSpokenTo = true;
        writeSave(st);
        setHudTick((tick) => tick + 1);
      }
      setVillageDialogueDone(true);
      st.villageConversationOpen = true;
      return;
    }
    if (next === "ghost-again") {
      recordStoryNpcVisit(st, dialogue.marker);
      setVillageDialogueDone(true);
      return;
    }
    setVillageDialogue(null);
    setVillageDialogueDone(false);
    st.villageConversationOpen = false;
    if (next === "smith") {
      if (!st.classChosen) {
        if (st.elderSpokenTo) {
          setClassSelectIndex(0);
          setClassSelectOpen(true);
        }
        setHudTick((tick) => tick + 1);
        return;
      }
      st.villageService = "smith";
      openInventory();
    } else if (next === "sister") {
      st.villageConversationOpen = true;
      setVillageSisterOpen(true);
    } else if (next === "merchant") {
      openVillageMerchant();
    } else if (next === "crypt") {
      enterAshfenGate();
    }
  };

  const performVillageAction = (arrivalWasActive = false) => {
    const st = stateRef.current;
    if (st?.villageTownId === BELLWATER_TOWN_ID) {
      if (st.villageConversationOpen) {
        villageInteractionRef.current?.pressAction();
        return;
      }
      const action = arrivalWasActive || st.villageArrivalT > 0
        ? { kind: "none" as const }
        : resolveBellwaterAction(st);
      if (arrivalWasActive || st.villageArrivalT > 0) {
        st.villageArrivalT = 0;
        villageArrivalRef.current?.dismiss();
        setHudTick((tick) => tick + 1);
        return;
      }
      if (action.kind === "return-to-ashfen") {
        travelBetweenAshfenAndBellwater(st, "ashfen");
        writeSave(st);
        setHudTick((tick) => tick + 1);
        return;
      }
      if (action.kind === "return-to-area" || action.kind === "travel-to-area") {
        travelBellwaterArea(st, action.areaId);
        writeSave(st);
        setHudTick((tick) => tick + 1);
        return;
      }
      if (action.kind === "dialogue") {
        setVillageDialogueDone(false);
        setVillageDialogue({
          marker: "crypt",
          speaker: action.speaker,
          text: action.text,
          portrait: action.portrait,
          landmark: true,
        });
        st.villageConversationOpen = true;
        writeSave(st);
        setHudTick((tick) => tick + 1);
      }
      return;
    }
    const action = resolveVillageAction(st, arrivalWasActive);
    if (action.kind === "none") return;
    if (action.kind === "dismiss-arrival") {
      villageArrivalRef.current?.dismiss();
      setHudTick((tick) => tick + 1);
      return;
    }
    if (action.kind === "continue-dialogue") {
      villageInteractionRef.current?.pressAction();
      return;
    }
    if (action.kind === "crypt-prompt") {
      setVillageGatePrompt(true);
      setHudTick((tick) => tick + 1);
      return;
    }
    if (action.kind === "blocked-tower") {
      setHudTick((tick) => tick + 1);
      return;
    }
    if (action.kind === "crafting") {
      setHudTick((tick) => tick + 1);
      return;
    }
    if (action.kind === "landmark-dialogue") {
      if (
        action.targetId === "lakeAshmere" &&
        normalizeAshfenQuestProgress(st?.ashfenQuests).thornlordDefeated
      ) {
        if (st) {
          travelBetweenAshfenAndBellwater(st, "bellwater");
          setVillageDialogue(null);
          setVillageDialogueDone(false);
          setVillageGatePrompt(false);
          writeSave(st);
          setHudTick((tick) => tick + 1);
        }
        return;
      }
      setVillageDialogueDone(false);
      setVillageDialogue({
        marker: "crypt",
        speaker: action.speaker,
        text: action.text,
        landmark: true,
      });
      return;
    }
    setVillageDialogueDone(false);
    setVillageDialogue({
      marker: action.marker,
      speaker: action.speaker,
      text: action.text,
    });
  };

  const {
    pressDirection,
    pressAttack,
    captureTouchPointer,
    dpadDown,
    dpadUp,
    dpadCancel,
    atkDown,
  } = createPointerInputHandlers({
    introOpen,
    optionsOpen,
    screen,
    titlePressStartOpen,
    classSelectOpen,
    classSelectIndex,
    activeOptionRows,
    optIdx,
    titleRows,
    menuIdx,
    audio,
    stateRef,
    touchInputs: touchInputsRef.current,
    setOptIdx,
    setMenuIdx,
    setClassSelectOpen,
    setClassSelectIndex,
    runRow,
    advanceTitlePressStart,
     chooseClassForNewGame: applyVillageClass,
    performVillageAction,
    onSouthRoadCancel: leaveSouthRoadPrompt,
    lastDpadTouchRef,
  });
  const releaseKeyboardPointer = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    pointerId: number,
    cancel = false,
  ) => keyboardRelease(event, touchInputsRef.current, pointerId, cancel);

  const healAtSister = () => {
    const st = stateRef.current;
    if (!st) return;
    healAtVillageSister(st, effMaxHp(st.hero));
    audio.sfx("potion");
    setVillageSisterOpen(false);
    writeSave(st);
    setHudTick((n) => n + 1);
  };

  const buyVillageBlessing = () => {
    const st = stateRef.current;
    if (!st) return;
    const cost = paidShrineBlessingCost(st.depth);
    const purchase = buyVillageBlessingState(st, cost);
    if (!purchase.purchased) {
      st.msg = `NEED ${purchase.shortBy}G MORE`;
      st.msgT = 2;
      setHudTick((n) => n + 1);
      return;
    }
    audio.sfx("level");
    writeSave(st);
    setVillageSisterOpen(false);
    st.villageConversationOpen = false;
    setHudTick((n) => n + 1);
  };

  // Touch buttons act immediately on press — a flag consumed by the game loop
  // can miss a quick tap (touchstart + touchend inside a single frame).
  const drinkPotion = (kind: "hp" | "mp") => {
    const st = stateRef.current;
    const hero = st?.hero;
    if (!st || !hero || screen !== "play" || optionsOpen || bagOpen ||
      (st.villageOpen && st.walkableVillage)) return;
    if (hero.hp <= 0) return;
    const note = (text: string, color: string) => {
      st.floats.push({ x: hero.x, y: hero.y - 14, life: 0.8, text, color });
      setHudTick((n) => n + 1);
    };
    if ((hero.potCd ?? 0) > 0) return;
    if (kind === "hp") {
      if ((hero.potHp ?? 0) <= 0) { audio.sfx("move"); note("NO FLASKS", PAL.hp); return; }
      if (hero.hp >= effMaxHp(hero)) { audio.sfx("move"); note("HP FULL", PAL.hp); return; }
      hero.potHp -= 1;
      hero.potCd = 0.6;
      const heal = Math.round(effMaxHp(hero) * 0.45);
      hero.hp = Math.min(effMaxHp(hero), hero.hp + heal);
      audio.sfx("potion");
      spawnParticles(st, hero.x, hero.y, PAL.hp, 12);
      st.floats.push({ x: hero.x, y: hero.y - 14, life: 0.8, text: `+${heal}`, color: PAL.hp });
    } else {
      if ((hero.potMp ?? 0) <= 0) { audio.sfx("move"); note("NO ETHERS", PAL.mana); return; }
      if (hero.mp >= effMaxMp(hero)) { audio.sfx("move"); note("MANA FULL", PAL.mana); return; }
      hero.potMp -= 1;
      hero.potCd = 0.6;
      const gain = Math.round(effMaxMp(hero) * 0.6);
       const restored = restoreMpWithAffixes(gain, gearAffixTotals(hero).mpRestoreBonus);
       const actualRestore = Math.min(restored, effMaxMp(hero) - hero.mp);
       hero.mp += actualRestore;
      audio.sfx("potion");
      spawnParticles(st, hero.x, hero.y, PAL.mana, 12);
       st.floats.push({ x: hero.x, y: hero.y - 14, life: 0.8, text: `+${actualRestore}mp`, color: PAL.mana });
    }
    writeSave(st);
    setHudTick((n) => n + 1);
  };

  const consumeBagItem = (uid: number) => {
    const st = stateRef.current;
    const hero = st?.hero;
    if (!st || !hero || hero.hp <= 0) return;
    const used = useConsumable(hero, uid);
    if (!used) return;
    audio.sfx("potion");
    const message = used === "Ironskin Tonic"
      ? "IRONSKIN · +4 DEF"
      : used === "Fury Brew"
        ? "FURY · +25% ATK"
        : "SWIFTSTEP · +20% SPEED";
    st.floats.push({ x: hero.x, y: hero.y - 14, life: 1.1, text: message, color: "#f5c542" });
    writeSave(st);
    setGearTick((n) => n + 1);
    setHudTick((n) => n + 1);
  };

  const assignQuickConsumable = (uid: number) => {
    const st = stateRef.current;
    if (!st || !setQuickConsumable(st.hero, uid)) return;
    writeSave(st);
    setGearTick((n) => n + 1);
  };

  const useQuickBuff = () => {
    const st = stateRef.current;
    if (!st || st.hero.hp <= 0) return;
    const used = useQuickConsumable(st.hero);
    if (!used) {
      setToast("NO QUICK BUFF");
      return;
    }
    audio.sfx("potion");
    const label = used === "Ironskin Tonic" ? "IRONSKIN" : used === "Fury Brew" ? "FURY" : "SWIFTSTEP";
    st.floats.push({ x: st.hero.x, y: st.hero.y - 14, life: 1.1, text: label, color: "#f5c542" });
    writeSave(st);
    setGearTick((n) => n + 1);
    setHudTick((n) => n + 1);
  };

  useEffect(() => {
    return bindGameKeyboardInput(window, {
      settings,
      keyBindingLabels,
      rebindingAction,
      optionsOpen,
      villageOpen: ashfenVillageOpen,
      screen,
      titlePressStartOpen,
      bagOpen,
      merchantComparisonUid,
      menuIdx,
      optIdx,
      activeOptionRows,
      titleRows,
      classSelectOpen,
      classSelectIndex,
      introOpen,
      stateRef,
      touchInputs: touchInputsRef.current,
      audio,
      updateSetting,
      setRebindingAction,
      setBindingError,
      setClassSelectIndex,
      advanceTitlePressStart,
      runRow,
      pressDirection,
      pressAttack,
      performVillageAction,
      drinkPotion,
      toggleInventory,
      toggleGameMenu,
    });
  }, [
    settings.keyBindings,
    rebindingAction,
    optionsOpen,
    ashfenVillageOpen,
    screen,
    titlePressStartOpen,
    bagOpen,
    heroStatsOpen,
    heroSkillsOpen,
    navQuestLogOpen,
    merchantComparisonUid,
    menuIdx,
    optIdx,
    activeOptionRows,
    titleRows,
    classSelectOpen,
    classSelectIndex,
    advanceTitlePressStart,
     applyVillageClass,
    introOpen,
    ashfenVillageOpen,
  ]);

  const topMenuBlocked = screen !== "play" ||
    introOpen ||
    classSelectOpen ||
    skillChoiceOpen ||
    perkChoiceOpen ||
    Boolean(
      s?.storyProgress?.currentScene ||
      s?.tomasDialogueOpen ||
      s?.villageConversationOpen ||
      s?.villagePromptOpen ||
      s?.villageArrivalT > 0 ||
      s?.shrinePrompt ||
      s?.shop ||
      villageDialogue ||
      villageGatePrompt ||
      villageSisterOpen ||
      villageQuestLogOpen
    );
  const bottomNavBlocked = topMenuBlocked || optionsOpen;
  const bottomLocation = s?.villageOpen
    ? s.villageTownId === BELLWATER_TOWN_ID
      ? normalizeBellwaterAreaId(s.bellwaterAreaId) === "moonfen"
        ? "MOSSLIGHT FEN"
        : normalizeBellwaterAreaId(s.bellwaterAreaId) === "bellShrine"
          ? "SUNKEN SHRINE"
          : "BELLWATER"
      : "ASHFEN"
    : `${getAreaNameForDepth(s?.depth ?? 1, s?.mapCatalogVersion ?? CURRENT_MAP_CATALOG_VERSION)} D${s?.depth ?? 1}`;
  const hasQuestBadge = shouldShowQuestUpdateBadge(s, villageQuestEntries);
  const navigationButtons = [
    {
      id: "quests",
      label: "QUESTS",
      badge: hasQuestBadge ? "!" : "",
      active: navQuestLogOpen,
      action: () => navQuestLogOpen ? closeNavigationQuestLog() : openNavigationQuestLog(),
    },
    {
      id: "inventory",
      label: "INVENTORY",
      badge: "",
      active: bagOpen,
      action: () => bagOpen ? closeInventory() : openInventory(),
    },
    {
      id: "stats",
      label: "STATS",
      badge: h?.statPoints ? String(h.statPoints) : "",
      active: heroStatsOpen,
      action: () => heroStatsOpen ? closeHeroStats() : openHeroStats(),
    },
    {
      id: "skills",
      label: "SKILLS",
      badge: h?.skillPending ? String(h.skillPending) : "",
      active: heroSkillsOpen,
      action: () => heroSkillsOpen ? setHeroSkillsOpen(false) : openHeroSkills(),
    },
  ] as const;
  const externalHudLayout = isLandscape || Boolean(appliedControlLayout) || controlEditOpen;
  const landscapeHudVisible =
    externalHudLayout &&
    !pausedRef.current &&
    !Boolean(s?.shop || s?.villageService || s?.pauseMenuOpen || s?.menuOpen);

  const activeControlLayout = controlEditOpen
    ? controlLayoutDraft
    : appliedControlLayout;
  const selectedControlEntry =
    activeControlLayout?.elements[controlLayoutSelectedId] ??
    controlLayoutDefaultsRef.current[controlLayoutOrientation]
      ?.elements[controlLayoutSelectedId] ??
    {
      anchorX: "left" as const,
      anchorY: "top" as const,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      opacity: 1,
    };

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const shellRect = shell.getBoundingClientRect();
    const unit = shellRect.height / 200;
    const layout = activeControlLayout;
    const nextRects: ControlLayoutRectMap = {};
    const nodes = Array.from(
      shell.querySelectorAll<HTMLElement>("[data-control-layout-id]"),
    );
    for (const node of nodes) {
      const id = node.dataset.controlLayoutId as ControlLayoutId | undefined;
      if (!id || !CONTROL_LAYOUT_IDS.includes(id)) continue;
      const entry = layout?.elements[id];
      node.style.translate = "none";
      node.style.scale = "none";
      node.style.opacity = "";
      const baseRect = node.getBoundingClientRect();
      if (entry) {
        const center = entryCenter(entry, shellRect.width, shellRect.height, unit);
        node.style.translate =
          `${shellRect.left + center.x - (baseRect.left + baseRect.width / 2)}px ` +
          `${shellRect.top + center.y - (baseRect.top + baseRect.height / 2)}px`;
        node.style.scale = String(entry.scale);
        node.style.opacity = String(entry.opacity);
      }
      const rect = node.getBoundingClientRect();
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        getComputedStyle(node).display !== "none" &&
        getComputedStyle(node).visibility !== "hidden" &&
        !nextRects[id]
      ) {
        nextRects[id] = {
          x: rect.left - shellRect.left,
          y: rect.top - shellRect.top,
          width: rect.width,
          height: rect.height,
        };
      }
    }
    setControlLayoutRects(nextRects);
  }, [
    activeControlLayout,
    controlEditOpen,
    isLandscape,
    screen,
    layoutViewport.width,
    layoutViewport.height,
    gameScreenBox.left,
    gameScreenBox.top,
    gameScreenBox.width,
    gameScreenBox.height,
    settings.leftHanded,
  ]);

  const updateDraftControlEntry = (
    id: ControlLayoutId,
    update: (entry: ControlLayoutEntry) => ControlLayoutEntry,
  ) => {
    setControlLayoutResetAll(false);
    setControlLayoutDraft((current) => {
      const base = current ?? createControlLayout(controlLayoutOrientation);
      const source =
        base.elements[id] ??
        controlLayoutDefaultsRef.current[controlLayoutOrientation]
          ?.elements[id] ??
        selectedControlEntry;
      return {
        ...base,
        elements: { ...base.elements, [id]: update({ ...source }) },
      };
    });
  };

  const handleLayoutPointerDown = (
    id: ControlLayoutId,
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const shell = shellRef.current;
    const rect = controlLayoutRects[id];
    if (!shell || !rect) return;
    const rootRect = shell.getBoundingClientRect();
    const unit = rootRect.height / 200;
    const entry =
      controlLayoutDraft?.elements[id] ??
      controlLayoutDefaultsRef.current[controlLayoutOrientation]
        ?.elements[id] ??
      entryFromCenter(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
        rootRect.width,
        rootRect.height,
        unit,
        rect.width,
        rect.height,
      );
    controlLayoutDragRef.current = {
      id,
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      centerX: rect.x + rect.width / 2,
      centerY: rect.y + rect.height / 2,
      width: rect.width / Math.max(0.01, entry.scale),
      height: rect.height / Math.max(0.01, entry.scale),
      entry,
    };
    setControlLayoutSelectedId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  };

  const handleLayoutPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = controlLayoutDragRef.current;
    const shell = shellRef.current;
    if (!drag || !shell || drag.pointerId !== event.pointerId) return;
    const rect = shell.getBoundingClientRect();
    const unit = rect.height / 200;
    const entry = entryFromCenter(
      drag.centerX + event.clientX - drag.pointerX,
      drag.centerY + event.clientY - drag.pointerY,
      rect.width,
      rect.height,
      unit,
      drag.width,
      drag.height,
      drag.entry.scale,
      drag.entry.opacity,
      controlLayoutSnap,
    );
    updateDraftControlEntry(drag.id, () => entry);
    event.preventDefault();
  };

  const handleLayoutPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (controlLayoutDragRef.current?.pointerId === event.pointerId) {
      controlLayoutDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const layoutDefaults =
    controlLayoutDefaultsRef.current[controlLayoutOrientation] ??
    createControlLayout(controlLayoutOrientation);
  const selectedPositionSummary =
    `x ${selectedControlEntry.offsetX}u from ${selectedControlEntry.anchorX} / ` +
    `y ${selectedControlEntry.offsetY}u from ${selectedControlEntry.anchorY}`;

  const updateControlLayoutSize: ControlLayoutToolbarProps["onSizeChange"] = (delta) => {
    updateDraftControlEntry(controlLayoutSelectedId, (entry) => ({
      ...entry,
      scale: Math.max(0.6, Math.min(1.6, Math.round((entry.scale + delta / 100) * 100) / 100)),
    }));
  };
  const updateControlLayoutOpacity: ControlLayoutToolbarProps["onOpacityChange"] = (delta) => {
    updateDraftControlEntry(controlLayoutSelectedId, (entry) => ({
      ...entry,
      opacity: Math.max(0.3, Math.min(1, Math.round((entry.opacity + delta / 100) * 100) / 100)),
    }));
  };
  const nudgeControlLayout: ControlLayoutToolbarProps["onNudge"] = (dx, dy) => {
    const shell = shellRef.current;
    const rect = controlLayoutRects[controlLayoutSelectedId];
    if (!shell || !rect) return;
    const root = shell.getBoundingClientRect();
    const unit = root.height / 200;
    updateDraftControlEntry(controlLayoutSelectedId, (entry) => {
      const center = entryCenter(entry, root.width, root.height, unit);
      return entryFromCenter(
        center.x + dx * unit,
        center.y + dy * unit,
        root.width,
        root.height,
        unit,
        rect.width / Math.max(0.01, entry.scale),
        rect.height / Math.max(0.01, entry.scale),
        entry.scale,
        entry.opacity,
        controlLayoutSnap,
      );
    });
  };
  const resetSelectedControlLayout = () => {
    const fallback = layoutDefaults.elements[controlLayoutSelectedId];
    if (!fallback) return;
    updateDraftControlEntry(controlLayoutSelectedId, () => ({ ...fallback }));
  };
  const resetAllControlLayouts = () => {
    setControlLayoutDraft(copyControlLayout(layoutDefaults));
    setControlLayoutResetAll(true);
  };
  const finishControlLayoutEdit = () => {
    if (!controlLayoutDraft) return;
    const next = sanitizeControlLayout(controlLayoutDraft, controlLayoutOrientation);
    if (!next) return;
    if (controlLayoutResetAll) {
      removeControlLayout(controlLayoutOrientation);
      setAppliedControlLayout(null);
    } else {
      writeControlLayout(next);
      setAppliedControlLayout(next);
    }
    setControlEditOpen(false);
    setControlLayoutDraft(null);
    setControlLayoutResetAll(false);
    setControlLayoutClipboardOpen(false);
  };
  const cancelControlLayoutEdit = () => {
    setControlEditOpen(false);
    setControlLayoutDraft(null);
    setControlLayoutResetAll(false);
    setControlLayoutClipboardOpen(false);
    controlLayoutDragRef.current = null;
  };
  const copyControlLayoutToClipboard = async () => {
    if (!controlLayoutDraft) return;
    const text = JSON.stringify(controlLayoutDraft);
    setControlLayoutClipboardText(text);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setToast("LAYOUT COPIED");
    } catch {
      setControlLayoutClipboardOpen(true);
    }
  };
  const pasteControlLayoutFromClipboard = async () => {
    const tryPaste = (text: string) => {
      try {
        const parsed = sanitizeControlLayout(JSON.parse(text));
        if (!parsed) return false;
        setControlLayoutDraft({
          version: 1,
          orientation: controlLayoutOrientation,
          elements: parsed.elements,
        });
        return true;
      } catch {
        return false;
      }
    };
    if (controlLayoutClipboardOpen && controlLayoutClipboardText.trim()) {
      if (tryPaste(controlLayoutClipboardText)) {
        setControlLayoutClipboardOpen(false);
        setToast("LAYOUT PASTED");
      }
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (tryPaste(text)) {
        setToast("LAYOUT PASTED");
        return;
      }
    } catch {
      // The textarea below is the fallback for browsers without clipboard access.
    }
    setControlLayoutClipboardOpen(true);
  };
  const controlLayoutToolbarProps: ControlLayoutToolbarProps = {
    selectedName: controlLayoutSelectedId
      .replace(/^nav-/, "")
      .replace(/-/g, " ")
      .toUpperCase(),
    positionSummary: selectedPositionSummary,
    scalePercent: Math.round(selectedControlEntry.scale * 100),
    opacityPercent: Math.round(selectedControlEntry.opacity * 100),
    snapEnabled: controlLayoutSnap,
    onSizeChange: updateControlLayoutSize,
    onNudge: nudgeControlLayout,
    onOpacityChange: updateControlLayoutOpacity,
    onToggleSnap: () => setControlLayoutSnap((value) => !value),
    onResetOne: resetSelectedControlLayout,
    onResetAll: resetAllControlLayouts,
    onCopy: () => void copyControlLayoutToClipboard(),
    onPaste: () => void pasteControlLayoutFromClipboard(),
    onCancel: cancelControlLayoutEdit,
    onDone: finishControlLayoutEdit,
  };

  const phoneGameFooter = screen === "play" &&
    !introOpen &&
    (!ashfenVillageOpen || s?.walkableVillage) ? (
    <footer
      className="phone-game-footer font-pixel text-[7px] text-muted-foreground text-center leading-relaxed max-w-md"
      data-testid="phone-game-context-hint"
    >
      {s?.villageOpen && s?.walkableVillage ? (
        s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
          ? "Stand near a villager, door or sign; press ATK to TALK, ENTER or READ."
          : "Walk beside a villager or the crypt gate and press TALK."
      ) : (
        <>
          {formatVt323Text(getBottomFloorHint(
            s?.depth ?? 1,
            s?.mapCatalogVersion ?? CURRENT_MAP_CATALOG_VERSION,
          ))}
        </>
      )}
    </footer>
  ) : null;

  return (
    <div
      ref={shellRef}
      className="phone-game-shell w-full bg-background text-foreground flex flex-col items-center justify-between py-2 px-3 gap-2 select-none"
      data-orientation={controlLayoutOrientation}
      data-gameplay={screen === "play" ? "true" : undefined}
      data-dev-desktop-preview={import.meta.env.DEV ? "true" : undefined}
      data-testid="game-shell"
    >
      <div
        className="phone-game-header phone-game-portrait-top-spacer"
        aria-hidden="true"
      />
      <div
        className="phone-game-stage"
        data-gameplay={screen === "play" ? "true" : undefined}
        data-control-editing={controlEditOpen ? "true" : "false"}
        data-testid="game-stage"
        style={{ "--g": `${gamePxScale}px` } as CSSProperties}
      >
      <div
        className="phone-game-frame w-full gba-frame"
        data-landscape-bezel={SHOW_LANDSCAPE_BEZEL}
        style={{
          borderWidth: isLandscape ? (SHOW_LANDSCAPE_BEZEL ? "2.9dvh" : 0) : "4.62cqw",
          borderStyle: "solid",
          borderColor: "transparent",
          borderImageSource: isLandscape && !SHOW_LANDSCAPE_BEZEL
            ? "none"
            : `url("${guiAssetUrl("game-bezel-9slice.png")}")`,
          borderImageSlice: 16,
          borderImageWidth: isLandscape ? (SHOW_LANDSCAPE_BEZEL ? "2.9dvh" : 0) : "4.62cqw",
          borderImageRepeat: "repeat",
          backgroundColor: isLandscape ? "transparent" : "#000000",
          imageRendering: "pixelated",
        }}
      >
        <div
          ref={wrapRef}
          className="relative w-full cursor-pointer"
          style={{
            width: "100%",
            height: "100%",
            aspectRatio: "auto",
            containerType: "inline-size",
            containerName: "gba-screen",
          }}
          data-testid="game-screen-container"
          data-view-width={viewWidth}
          data-view-height={canvasViewHeight}
          data-landscape={isLandscape}
          onClick={() => {
            audio.init();
            if (optionsOpen) return;
            if (screen === "dead") continueGame();
            else if (screen === "win") startNew();
          }}
        >
          {screen === "play" && (
            <span className="sr-only" role="status" data-testid="relic-count">
              Ancient Relics: {s?.ancientRelics ?? 0}. Use one at Malakar's seal on D{malakarDepthForMapCatalog(s?.mapCatalogVersion ?? CURRENT_MAP_CATALOG_VERSION)}.
            </span>
          )}
          <canvas
            ref={villageBackgroundCanvasRef}
            width={viewWidth}
            height={canvasViewHeight}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full"
            style={{ display: "none", imageRendering: "auto" }}
            data-testid="ashfen-map-background"
            aria-hidden="true"
          />
          <canvas
            ref={canvasRef}
            width={viewWidth}
            height={canvasViewHeight}
            className="pointer-events-none relative z-10 block h-full w-full bg-black"
            style={{
              imageRendering: "pixelated",
              width: "100%",
              height: "100%",
              backgroundColor: screen === "title" ? "transparent" : "#000",
            }}
            data-testid="game-canvas"
          />
          {screen === "play" && (
            <div
              ref={(node) => { hudDomOverlayRef.current.root = node; }}
              className="gui-hud-overlay"
              aria-hidden="true"
            >
              <div className="gui-hud-level-gold">
                <span ref={(node) => { hudDomOverlayRef.current.level = node; }} className="gui-hud-level" />
                <span ref={(node) => { hudDomOverlayRef.current.gold = node; }} className="gui-hud-gold" />
              </div>
              <div
                ref={(node) => { hudDomOverlayRef.current.statusContainer = node; }}
                className="gui-hud-status"
                data-control-layout-id={isLandscape ? "quest-line" : undefined}
              >
                <span ref={(node) => { hudDomOverlayRef.current.relic = node; }} className="gui-hud-relic" />
                <span ref={(node) => { hudDomOverlayRef.current.status = node; }} />
                <span ref={(node) => { hudDomOverlayRef.current.target = node; }} className="gui-hud-target" />
              </div>
              <span
                ref={(node) => { hudDomOverlayRef.current.villageStatus = node; }}
                className="gui-hud-village"
                data-control-layout-id={isLandscape ? "quest-line" : undefined}
              />
              <span
                ref={(node) => { hudDomOverlayRef.current.fps = node; }}
                className="gui-hud-fps"
              />
              <div className="gui-hud-blessing-stack">
                <div
                  ref={(node) => { hudDomOverlayRef.current.blessingPanel = node; }}
                  className="gui-hud-blessing"
                  data-testid="shrine-buff-banner"
                >
                  <span
                    ref={(node) => { hudDomOverlayRef.current.blessingLabel = node; }}
                    className="gui-hud-blessing-label"
                  />
                  <span className="gui-hud-blessing-track">
                    <span
                      ref={(node) => { hudDomOverlayRef.current.blessingTimer = node; }}
                      className="gui-hud-blessing-timer"
                    />
                  </span>
                </div>
                {activeConsumableBuffs.map((buff) => (
                  <div
                    key={buff.effect}
                    className="gui-hud-consumable-buff"
                    data-testid={`consumable-buff-${buff.effect}`}
                    aria-label={`${buff.label} ${buff.seconds} seconds remaining`}
                  >
                    {buff.label} {buff.seconds}s
                  </div>
                ))}
              </div>
            </div>
          )}
          <canvas
            ref={paintedFloorBackgroundCanvasRef}
            width={viewWidth}
            height={canvasViewHeight}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full"
            style={{ display: "none", imageRendering: "auto" }}
            data-testid="painted-floor-background"
            aria-hidden="true"
          />
          <div className="game-ui-frame" data-testid="game-ui-frame">
          <div
            data-testid="south-road-transition-fade"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 bg-black"
            style={{
              opacity: villageSouthRoadFading ? 1 : 0,
              transition: "opacity 180ms linear",
            }}
          />
          {screen === "play" && ashfenVillageOpen && s?.walkableVillage && (
            <>
              {(s.villageArrivalT ?? 0) > 0 && (
                <AshfenArrival
                  ref={villageArrivalRef}
                  imageAvailable={ashfenVillageArt.background}
                  guidanceText={
                    s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
                      ? getAshfenArrivalGuide(s)
                      : null
                  }
                  onContinue={() => {
                    const current = stateRef.current;
                    if (current) current.villageArrivalT = 0;
                if (current) current.villageBannerT = 2;
                    setHudTick((tick) => tick + 1);
                  }}
                />
              )}
              <AshfenVillageInteraction
                ref={villageInteractionRef}
                dialogue={villageDialogue}
                dialogueDone={villageDialogueDone}
                portraitAvailability={ashfenVillageArt.portraits}
                questLog={villageQuestLogOpen ? villageQuestEntries : null}
                offeredQuestId={offeredVillageQuestId}
                selectedQuestId={villageTrackedQuestId}
                gatePrompt={villageGatePrompt}
                gateTitle={villageSouthRoadPromptOpen
                  ? "THE SOUTH ROAD"
                  : s.nearbyVillageTarget === "graveChapel"
                    ? "GRAVE CHAPEL"
                  : s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
                    ? "BELL TOWER"
                    : undefined}
                gateDescription={villageSouthRoadPromptOpen
                  ? getAshfenSouthRoadPromptText(s)
                    ?? "Travel south into the Wilds (D5)? ATK: go · ▲: stay"
                  : s.nearbyVillageTarget === "graveChapel"
                    ? getAshfenLandmarkDialogue("graveChapel", {
                      thornlordDefeated: normalizeAshfenQuestProgress(s.ashfenQuests).thornlordDefeated,
                      cathedralBriefingHeard: normalizeAshfenQuestProgress(s.ashfenQuests).cathedralBriefingHeard,
                    })?.text
                  : s.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION
                    ? getAshfenLandmarkDialogue("bellTower")?.text
                    : normalizeAshfenQuestProgress(s.ashfenQuests).thornlordDefeated
                      ? ASHFEN_POST_THORNLORD_GATE_TEXT
                      : undefined}
                gateEnterLabel={villageSouthRoadPromptOpen ? "GO" : undefined}
                gateStayLabel="STAY"
                onAdvanceDialogue={advanceVillageDialogue}
                onOpenQuestLog={openVillageQuestLog}
                onAcceptQuest={acceptVillageQuest}
                onClaimQuest={claimVillageQuest}
                onCloseQuestLog={() => {
                  setVillageQuestLogOpen(false);
                  setVillageDialogueDone(true);
                  s.villageConversationOpen = Boolean(villageDialogue);
                }}
                onCloseDialogue={() => {
                  setVillageDialogue(null);
                  setVillageDialogueDone(false);
                  s.villageConversationOpen = false;
                }}
                onEnterGate={enterAshfenGate}
                onStayAtGate={() => {
                  if (leaveSouthRoadPrompt()) return;
                  s.villagePromptOpen = false;
                  setVillageGatePrompt(false);
                }}
              />
            </>
          )}
          {screen === "play" && ashfenVillageOpen && s && !s.walkableVillage && h && (
            <AshfenVillage
              gold={h.gold}
              backgroundAvailability={ashfenVillageArt.background}
              portraitAvailability={ashfenVillageArt.portraits}
              selectedMarker={villageSelectedMarker}
              ghostVisible={normalizeAshfenQuestProgress(s.ashfenQuests).malakarDefeated}
              dialogue={villageDialogue}
              dialogueDone={villageDialogueDone}
              gateDescription={normalizeAshfenQuestProgress(s.ashfenQuests).thornlordDefeated
                ? ASHFEN_POST_THORNLORD_GATE_TEXT
                : undefined}
              questLog={villageQuestLogOpen
                ? villageQuestEntries
                : null}
              offeredQuestId={offeredVillageQuestId}
              selectedQuestId={villageTrackedQuestId}
              onSelectMarker={selectVillageMarker}
              onAdvanceDialogue={advanceVillageDialogue}
              onOpenQuestLog={openVillageQuestLog}
              onAcceptQuest={acceptVillageQuest}
              onClaimQuest={claimVillageQuest}
              onCloseQuestLog={() => setVillageQuestLogOpen(false)}
              onCloseDialogue={() => {
                setVillageDialogue(null);
                setVillageDialogueDone(false);
              }}
              onVillageAction={enterAshfenGate}
            />
          )}

          {h && levelUpNotice === h.level && !bottomNavBlocked &&
            !bagOpen && !heroStatsOpen && !heroSkillsOpen && !navQuestLogOpen && (
            <LevelUpNotice
              level={h.level}
              statPoints={h.statPoints ?? 0}
              skillPoints={h.skillPending ?? 0}
              perkPoints={h.perkChoices?.length ? h.pending ?? 0 : 0}
              onOpenStats={openHeroStats}
              onOpenSkills={openHeroSkills}
              onOpenPerks={() => {
                touchInputsRef.current.releaseAll();
                setPerkChoiceOpen(true);
              }}
              onDismiss={() => setLevelUpNotice(null)}
            />
          )}

          {screen === "play" && h && heroStatsOpen && (
            <HeroStatsPanel
              level={h.level}
              attributes={h.attributes ?? BASE_HERO_ATTRIBUTES}
              statPoints={h.statPoints ?? 0}
              hp={h.hp}
              maxHp={effMaxHp(h)}
              damage={effAtk(h)}
              mp={h.mp}
              maxMp={effMaxMp(h)}
              xp={h.xp}
              nextXp={h.nextXp}
              onChange={adjustHeroStat}
              onClose={closeHeroStats}
            />
          )}

          {screen === "play" && h && heroSkillsOpen && (
            <HeroSkillsPanel
              classId={getPlayerClass(h.classId).id}
              ranks={h.skillRanks ?? {}}
              choicesLeft={h.skillPending ?? 0}
              onClose={() => setHeroSkillsOpen(false)}
              onChoose={(skillId) => {
                const st = stateRef.current;
                if (!st || (st.hero.skillPending ?? 0) <= 0) return;
                const classId = getPlayerClass(st.hero.classId).id;
                const choice = availableSkillChoices(classId, st.hero.skillRanks ?? {})
                  .find((entry) => entry.skillId === skillId);
                if (!choice) return;
                const updated = applySkillChoice(classId, st.hero.skillRanks ?? {}, choice);
                if (!updated) return;
                st.hero.skillRanks = updated;
                st.hero.skillPending = Math.max(0, (st.hero.skillPending ?? 1) - 1);
                audio.sfx("level");
                writeSave(st);
                setHudTick((tick) => tick + 1);
              }}
            />
          )}

          {screen === "play" && navQuestLogOpen && (
            <div className="absolute inset-0 z-[145]">
              <QuestLogPanel
                variant="marker"
                questLog={villageQuestEntries}
                selectedQuestId={villageTrackedQuestId}
                onClaimQuest={claimVillageQuest}
                onCloseQuestLog={closeNavigationQuestLog}
              />
            </div>
          )}

          {screen === "play" && s && (s.storyProgress?.currentScene || s.tomasDialogueOpen) && (
            <StorySceneOverlay
              ref={storySceneRef}
              scene={s.storyProgress?.currentScene ?? (
                s.tomasDialogueOpen ? { kind: "tomas", phase: "dialogue" } : null
              )}
              statPoints={h?.statPoints ?? 0}
              onAdvance={advanceStoryScene}
              onComplete={completeStoryOverlay}
              onAutomaticAdvance={storyAutomaticAdvance}
              onOpenStats={openHeroStats}
            />
          )}

          {screen === "title" && warriorBaseArt.ready && rangerArt.ready && !optionsOpen && !introOpen && (
            <TitleScreen
              rows={titleRows}
              menuIndex={menuIdx}
              onSelectIndex={setMenuIdx}
              runRow={runRow}
              classSelectOpen={classSelectOpen}
              showPressStart={titlePressStartOpen}
              onPressStart={advanceTitlePressStart}
            />
          )}
          {!warriorBaseArt.ready && (
            <div
              data-testid="warrior-base-art-loading"
              className="absolute inset-0 z-[300] flex flex-col items-center justify-center gap-2 bg-[#0e0c10] p-4 text-center font-pixel text-[#d3b780]"
              role={warriorBaseArt.error ? "alert" : "status"}
              onClick={(event) => event.stopPropagation()}
            >
              <span>{warriorBaseArt.error ?? "LOADING HERO ART..."}</span>
              {warriorBaseArt.error && (
                <button type="button" onClick={() => window.location.reload()}>RELOAD</button>
              )}
            </div>
          )}
          {!rangerArt.ready && (
            <div data-testid="ranger-art-loading" role={rangerArt.error ? "alert" : "status"}
              className="absolute inset-0 z-[300] flex flex-col items-center justify-center gap-2 bg-[#0e0c10] p-4 text-center font-pixel text-[#d3b780]"
              onClick={(event) => event.stopPropagation()}>
              <span>{rangerArt.error ?? "LOADING RANGER ART..."}</span>
              {rangerArt.error && <button type="button" onClick={() => window.location.reload()}>RELOAD</button>}
            </div>
          )}

          {screen === "play" && ashfenVillageOpen && s?.walkableVillage &&
            classSelectOpen && !optionsOpen && !introOpen && (
            <ClassSelection
              onChoose={applyVillageClass}
              onCancel={() => setClassSelectOpen(false)}
              selectedClassId={PLAYER_CLASS_IDS[classSelectIndex]}
            />
          )}

          {settings.scanlines && (
            <div className="pointer-events-none absolute inset-0 scanlines rounded-sm mix-blend-multiply" />
          )}

          {optionsOpen && !introOpen && (
            <Suspense fallback={null}><PauseOptionsMenu
              screen={screen}
              renderGearLuckBar={renderGearLuckBar}
              audioVolumeAnnouncement={audioVolumeAnnouncement}
              listRef={optionsListRef}
              rows={activeOptionRows}
              selectedIndex={optIdx}
              setSelectedIndex={setOptIdx}
              keyBindingsOpen={keyBindingsOpen}
              rebindingAction={rebindingAction}
              setRebindingAction={setRebindingAction}
              setBindingError={setBindingError}
              bindingError={bindingError}
              runRow={runRow}
              onBack={() => {
                if (keyBindingsOpen) {
                  setRebindingAction(null);
                  setBindingError("");
                  setKeyBindingsOpen(false);
                } else {
                  closeOptions();
                }
              }}
            /></Suspense>
          )}

          {saveTransferMode && (
            <SaveTransferDialog
              mode={saveTransferMode}
              exportCode={saveExportCode}
              onClose={() => setSaveTransferMode(null)}
              onCopy={copySaveExport}
              onDownload={downloadSaveExport}
              onImport={confirmSaveImport}
            />
          )}

          {introOpen && (
            <Suspense fallback={null}><StoryIntro
              key={`story-intro-${introReplay ? "replay" : "new"}`}
              replay={introReplay}
              onComplete={finishStoryIntro}
              imageAvailability={storyIntroImageAvailability}
            /></Suspense>
          )}

          {toast && (
            <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 font-pixel text-[8px] px-2 py-1 rounded-sm bg-black/80 text-[color:var(--color-gold)] border border-[color:var(--color-gold)]">
              {toast}
            </div>
          )}

          {screen === "play" && s?.shrinePrompt && h && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-sm bg-black/85 p-3"
              role="dialog"
              aria-modal="true"
              aria-label="Shrine blessing"
              data-testid="shrine-blessing-dialog"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="gba-panel w-full max-w-[190px] p-2 text-center">
                <div className="mb-2 font-pixel text-[8px] text-[color:var(--color-gold)]">
                  SHRINE BLESSING
                </div>
                <div className="mb-2 font-display text-[12px] leading-tight text-[color:var(--color-bone)]">
                  +20% movement speed until you leave this floor.
                </div>
                <button
                  type="button"
                  data-testid="shrine-paid-blessing"
                  disabled={h.gold < paidShrineBlessingCost(s.depth)}
                  onClick={buyPaidShrineBlessing}
                  className="gba-panel mb-1 w-full px-1 py-2 font-pixel text-[7px] text-[color:var(--color-gold)] disabled:opacity-40"
                  title={
                    h.gold < paidShrineBlessingCost(s.depth)
                      ? `Need ${paidShrineBlessingCost(s.depth) - h.gold} more gold`
                      : "Buy this-floor movement blessing"
                  }
                >
                  BLESSING · {paidShrineBlessingCost(s.depth)}G
                </button>
                {h.gold < paidShrineBlessingCost(s.depth) && (
                  <div className="mb-1 font-pixel text-[6px] text-[#e05a5a]">
                    NEED {paidShrineBlessingCost(s.depth) - h.gold}G MORE
                  </div>
                )}
                <button
                  type="button"
                  data-testid="shrine-blessing-later"
                  onClick={dismissShrinePrompt}
                  className="w-full border border-[color:var(--color-gold)] px-1 py-1 font-pixel text-[7px] text-[color:var(--color-bone)]"
                >
                  NO THANKS
                </button>
              </div>
            </div>
          )}

          {screen === "play" && ashfenVillageOpen && villageSisterOpen && h && s && (
            <Suspense fallback={null}><SisterPanel
              gold={h.gold}
              depth={s.depth}
              villageBlessingPending={s.villageBlessingPending}
              blessingCost={paidShrineBlessingCost}
              onHeal={healAtSister}
              onBless={buyVillageBlessing}
              onClose={() => {
                setVillageSisterOpen(false);
                const current = stateRef.current;
                if (current) current.villageConversationOpen = false;
              }}
            /></Suspense>
          )}

          {screen === "play" && h && s?.villageService === "crafting" && (
            <CraftingPanel
              hero={h}
              classId={getPlayerClass(h.classId).id}
              depth={s.depth}
              questProgress={normalizeAshfenQuestProgress(s.ashfenQuests)}
              onCraft={craftAtBench}
              onReforge={reforgeAtBench}
              onAcceptCommission={acceptSmithCommission}
              onTurnInCommission={turnInSmithCommission}
              onClose={closeCraftingBench}
            />
          )}

          {screen === "play" && autoSellNotice && (
            <div
              className="pointer-events-none absolute bottom-[2%] left-[3%] right-[3%] z-[110] flex items-center gap-1 border border-[color:var(--color-gold)] bg-[#120b07]/95 px-1 py-1 font-pixel text-[5px] text-[color:var(--color-bone)] shadow-[2px_2px_0_#000]"
              role="status"
              data-testid="auto-sell-notice"
            >
              <span className="min-w-0 flex-1 truncate" title={autoSellNotice.itemText}>
                {autoSellNotice.itemText}
              </span>
              <span className="shrink-0 text-[color:var(--color-gold)]">
                +{autoSellNotice.gold}G
              </span>
            </div>
          )}

          {screen === "dead" && !optionsOpen && (
            <DeathScreen onRetry={continueGame} />
          )}
          {screen === "win" && !optionsOpen && (
            <VictoryScreen onRetry={startNew} />
          )}

          {screen === "play" && !bagOpen && h && stateRef.current?.shop && (
            <Suspense fallback={null}><MerchantPanel
              gold={h.gold}
              depth={stateRef.current.depth}
              stock={stateRef.current.shop.stock as Item[]}
              potHp={h.potHp ?? 0}
              potMp={h.potMp ?? 0}
              refreshCost={stockRefreshCost(stateRef.current.depth)}
              onRefresh={refreshMerchantStock}
              onManageBag={openInventory}
              onLeave={() => {
                const st = stateRef.current;
                if (st) {
                  st.shop = null;
                  if (st.villageService === "merchant") st.villageService = null;
                }
                setMerchantComparisonUid(null);
                setGearTick((n) => n + 1);
              }}
              onBuyPotion={(field, price) => {
                const st = stateRef.current;
                if (!st || !buyMerchantPotion(st.hero, field, price)) return;
                audio.sfx("coin");
                writeSave(st);
                setGearTick((n) => n + 1);
              }}
              onCompare={(item) => {
                touchInputsRef.current.releaseAll();
                setMerchantComparisonUid(item.uid);
              }}
            /></Suspense>
          )}

          {screen === "play" && h && skillChoiceOpen && (h.skillPending ?? 0) > 0 && (
            <SkillChoiceModal
              classId={getPlayerClass(h.classId).id}
              ranks={h.skillRanks ?? {}}
              choicesLeft={h.skillPending}
              onClose={() => {
                setSkillChoiceOpen(false);
                const st = stateRef.current;
                if (st) writeSave(st);
              }}
              onChoose={(skillId) => {
                const st = stateRef.current;
                if (!st) return;
                const playerClassId = getPlayerClass(st.hero.classId).id;
                const offered = availableSkillChoices(
                  playerClassId,
                  st.hero.skillRanks ?? {},
                ).find((choice) => choice.skillId === skillId);
                if (!offered) return;
                const updated = applySkillChoice(
                  playerClassId,
                  st.hero.skillRanks ?? {},
                  offered,
                );
                if (!updated) return;
                st.hero.skillRanks = updated;
                st.hero.skillPending = Math.max(0, (st.hero.skillPending ?? 1) - 1);
                if (st.hero.skillPending === 0) setSkillChoiceOpen(false);
                audio.sfx("level");
                writeSave(st);
                setHudTick((n) => n + 1);
              }}
            />
          )}

          {screen === "play" && h && perkChoiceOpen && (h.pending ?? 0) > 0 && (
            <div
              data-testid="perk-choice-overlay"
              className="absolute inset-0 bg-black/90 rounded-sm p-3 flex flex-col items-center justify-center gap-3 select-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="font-pixel text-[10px] text-[color:var(--color-gold)] text-shadow-crypt">
                LEVEL {h.level} — CHOOSE A PERK
              </div>
              <div className="flex flex-col gap-2 w-full max-w-[280px]">
                {(h.perkChoices ?? []).map((pid: string) => {
                  const perk = PERKS.find((p) => p.id === pid);
                  if (!perk) return null;
                  const owned = perkLv(h, perk.id);
                  return (
                    <button
                      key={perk.id}
                      onClick={() => {
                        const st = stateRef.current;
                        if (!st) return;
                        applyPerk(st.hero, perk.id);
                        st.hero.pending = Math.max(0, (st.hero.pending ?? 1) - 1);
                        st.hero.perkChoices =
                          st.hero.pending > 0 ? rollPerks(Math.random) : [];
                        if (st.hero.pending === 0) setPerkChoiceOpen(false);
                        audio.sfx("level");
                        writeSave(st);
                        setHudTick((n) => n + 1);
                      }}
                      className="gba-panel px-3 py-2 text-left active:translate-y-[2px]"
                      style={{ borderColor: perk.color }}
                    >
                      <div
                        className="font-pixel text-[9px]"
                        style={{ color: perk.color }}
                      >
                        {perk.name}
                        {owned ? ` Lv.${owned}` : ""}
                      </div>
                      <div className="font-display text-[13px] text-[color:var(--color-bone)] leading-tight">
                        {perk.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="font-display text-[12px] text-[color:var(--color-muted-foreground)]">
                {(h.pending ?? 0) > 1 ? `${h.pending} choices left` : "Optional — choose from MENU"}
              </div>
            </div>
          )}


          {screen === "play" && bagOpen && h && (
            <BagPanel
              hero={h}
              autoSellEnabled={autoSellEnabled}
              onBulkSell={sellBagGearBelowRarity}
              onEquipBest={equipBestBagGear}
              bestGearCount={bestGearUpgrades.length}
              onToggleAutoSell={() => {
                const enabled = !autoSellEnabledRef.current;
                autoSellEnabledRef.current = enabled;
                setAutoSellEnabled(enabled);
                saveAutoSellPreference(enabled);
              }}
              closeButtonRef={bagCloseRef}
              inMerchant={Boolean(s?.shop)}
              onClose={closeInventory}
              onCloseKeyDown={(event) => keyboardActivate(event, closeInventory)}
              drag={drag}
              onBeginDrag={beginDrag}
              onEquipSelected={() => {
                if (selectedBagUid !== null) equipFromBag(selectedBagUid);
              }}
              onUseConsumable={consumeBagItem}
              onSetQuickConsumable={assignQuickConsumable}
              quickConsumableUid={h.quickConsumableUid ?? null}
              onUnequip={unequip}
              onSort={sortBackpack}
              selectedBagUid={selectedBagUid}
              onSelectItem={selectBagItem}
              attack={effAtk(h)}
              defense={effDef(h)}
              maxHp={effMaxHp(h)}
              gearLuckBar={renderGearLuckBar("bag")}
              selectedBagItem={selectedBagItem}
              selectedBagCanReroll={selectedBagCanReroll}
              selectedRerollCost={selectedRerollCost}
              onRerollAffixes={rerollSelectedBagAffixes}
              selectedBagAffixes={selectedBagAffixes}
              selectedEquippedItem={selectedEquippedItem}
              selectedGearStats={selectedGearStats}
              selectedGearVerdict={selectedGearVerdict}
            />
          )}

          </div>
        </div>


        {screen === "play" && !isLandscape && (
          <nav
            data-gear={gearTick}
            aria-label="Game navigation"
            className="gui-bottom-bar flex w-full items-center justify-between"
            style={{
              borderImageSource: `url("${guiAssetUrl("status-strip-9slice.png")}")`,
              borderImageSlice: 2,
              borderImageWidth: "0.578cqw",
              borderImageRepeat: "repeat",
            }}
            data-testid="game-bottom-navigation"
          >
            <span
              className="flex h-full min-w-0 flex-1 items-center overflow-hidden leading-none text-[#D7CDB9]"
              data-testid="game-location-label"
            >
              <PixelText
                text={bottomLocation}
                pixelSize="3.1cqw"
                testId="game-location-pixel-text"
              />
            </span>
            {screen === "play" && (
              <button
                type="button"
                className="gui-menu-button gui-bottom-menu relative flex shrink-0 p-0 active:translate-y-px"
                style={{
                  border: "0.867cqw solid transparent",
                  borderImageSource: `url("${guiAssetUrl("button-menu-9slice.png")}")`,
                  borderImageSlice: 3,
                  borderImageWidth: "0.867cqw",
                  borderImageRepeat: "repeat",
                  pointerEvents: topMenuBlocked ? "none" : "auto",
                }}
                title="Menu"
                aria-label="Open or close game menu"
                data-testid="bottom-nav-menu-button"
                data-control-layout-id="menu"
                disabled={topMenuBlocked}
                onPointerDown={(event) => event.stopPropagation()}
                onPointerDownCapture={(event) => {
                  event.currentTarget.style.borderImageSource =
                    `url("${guiAssetUrl("button-menu-pressed-9slice.png")}")`;
                }}
                onPointerUp={(event) => {
                  event.currentTarget.style.borderImageSource =
                    `url("${guiAssetUrl("button-menu-9slice.png")}")`;
                }}
                onPointerLeave={(event) => {
                  event.currentTarget.style.borderImageSource =
                    `url("${guiAssetUrl("button-menu-9slice.png")}")`;
                }}
                onPointerCancel={(event) => {
                  event.currentTarget.style.borderImageSource =
                    `url("${guiAssetUrl("button-menu-9slice.png")}")`;
                }}
                onKeyDown={(event) =>
                  keyboardActivate(event, () => {
                    audio.init();
                    toggleGameMenu();
                  })
                }
                onClick={(event) => {
                  event.stopPropagation();
                  audio.init();
                  toggleGameMenu();
                }}
              >
                <span className="gui-menu-label">MENU</span>
              </button>
            )}
            {navigationButtons.map((button) => (
              <button
                key={button.id}
                type="button"
                className={`relative flex shrink-0 items-center justify-center bg-transparent p-0 text-[#FFFAEB] active:translate-y-px ${
                  button.id === "inventory" && pulseInventoryForNewItems
                    ? "inventory-new-items-pulsing"
                    : ""
                }`}
                title={button.id === "quests" ? "Quests" : button.id === "inventory" ? "Inventory" : button.id === "stats" ? "Stats" : "Skills"}
                aria-label={button.id === "quests" ? "Quests" : button.id === "inventory" ? "Inventory" : button.id === "stats" ? "Stats" : "Skills"}
                data-testid={button.id === "inventory" ? "inventory-open-button" : `bottom-nav-${button.id}`}
                data-control-layout-id={`nav-${button.id}`}
                disabled={bottomNavBlocked}
                onClick={button.action}
              >
                <span
                  className="gui-bottom-tab relative flex shrink-0 items-center justify-center"
                  style={{
                    borderImageSource: `url("${guiAssetUrl(button.active ? "tab-active-9slice.png" : "tab-9slice.png")}")`,
                    borderImageSlice: 3,
                    borderImageWidth: "0.867cqw",
                    borderImageRepeat: "repeat",
                  }}
                  data-testid={`bottom-nav-${button.id}-surface`}
                >
                  <img
                    className="gui-bottom-icon"
                    src={guiAssetUrl(`icon-${button.id}.png`)}
                    alt=""
                    aria-hidden="true"
                  />
                  {button.badge && (
                    <span
                      className="gui-bottom-badge absolute"
                      aria-hidden="true"
                      data-testid={button.id === "quests" ? "quest-update-badge" : undefined}
                    >
                      <img src={guiAssetUrl("badge-gem.png")} alt="" aria-hidden="true" />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </nav>
        )}

      </div>

      {isLandscape && screen === "play" && (s?.msgT ?? 0) > 0 && s?.msg && (
        <div
          key={s.msg}
          className="phone-game-landscape-hint"
          data-testid="landscape-hint"
          style={{ opacity: Math.min(1, Math.max(0, s.msgT)) }}
          role="status"
          aria-live="polite"
        >
          {formatVt323Text(s.msg)}
        </div>
      )}

      {rotateHintVisible && (
        <div className="phone-game-rotate-hint" data-testid="rotate-hint">
          <span>TURN YOUR PHONE FOR A BIGGER VIEW</span>
          <button
            type="button"
            aria-label="Dismiss rotation hint"
            data-testid="dismiss-rotate-hint"
            onClick={() => {
              try {
                window.localStorage.setItem("crypt-malakar-rotate-hint-dismissed", "1");
              } catch {
                // Keep the hint dismissible when storage is unavailable.
              }
              setRotateHintVisible(false);
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Touch controls */}
      {screen === "play" &&
        (!isLandscape || (!introOpen && (!ashfenVillageOpen || s?.walkableVillage))) && (
        <TouchControlsLayout
        leftHanded={settings.leftHanded}
        portraitDefaultPositions={
          !settings.touchControlPositionsCustomized && !controlEditOpen
        }
        movementEnabled={settings.touchMovementEnabled}
        actionsEnabled={settings.touchActionsEnabled}
        containerRef={touchControlsRef}
        className="phone-game-controls"
        style={{
          "--touch-world-z": screen === "play" && !ashfenBackgroundMenuOpenRef.current && !villageDialogue ? 61 : 40,
          "--touch-size-factor": {
            small: 0.88,
            medium: 1,
            large: 1.12,
          }[settings.touchControlSize],
          "--touch-control-opacity": {
            full: 1,
            reduced: 0.82,
            low: 0.65,
          }[settings.touchControlVisibility],
          "--control-art-px": `${gamePxScale * 160 / 167}px`,
        } as CSSProperties}
      >
        <div className="phone-game-utility-row" aria-hidden="true" />
        {screen === "play" && (
          <>
            <div
              className="landscape-hud-bars"
              data-control-layout-id="hud-bars"
              aria-hidden="true"
              style={{
                left: gameScreenBox.left + 3 * gamePxScale,
                top: gameScreenBox.top + 2 * gamePxScale,
                width: 80 * gamePxScale,
                height: 22 * gamePxScale,
                 visibility: landscapeHudVisible ? "visible" : "hidden",
              }}
            >
              {([
                ["hp", "hp-frame.png", "hp-fill.png", 0, 2, 8, h && effMaxHp(h) > 0 ? h.hp / effMaxHp(h) : 0],
                ["mp", "mp-frame.png", "mp-fill.png", 9, 11, 7, h && effMaxMp(h) > 0 ? h.mp / effMaxMp(h) : 0],
                ["xp", "xp-frame.png", "xp-fill.png", 17, 19, 5, h && h.nextXp > 0 ? h.xp / h.nextXp : 0],
              ] as const).map(([kind, frame, fill, frameTop, fillTop, fillHeight, ratio]) => (
                <div key={kind} className={`landscape-hud-bar landscape-hud-bar-${kind}`}>
                  <img
                    className="landscape-hud-bar-frame"
                    src={guiAssetUrl(frame)}
                    alt=""
                    draggable={false}
                    style={{ top: frameTop * gamePxScale }}
                  />
                  <span
                    className="landscape-hud-bar-fill-clip"
                    style={{
                      left: 9 * gamePxScale,
                      top: fillTop * gamePxScale - 2 * gamePxScale,
                      width: Math.max(0, Math.min(69, Math.floor(69 * ratio))) * gamePxScale,
                      height: fillHeight * gamePxScale,
                    }}
                  >
                    <img
                      src={guiAssetUrl(fill)}
                      alt=""
                      draggable={false}
                      style={{
                        width: 69 * gamePxScale,
                        height: fillHeight * gamePxScale,
                      }}
                    />
                  </span>
                </div>
              ))}
            </div>
            <canvas
              ref={landscapeMinimapCanvasRef}
              className="landscape-minimap-canvas"
              width={44}
              height={28}
              data-control-layout-id="minimap"
              aria-hidden="true"
              style={{
                left: gameScreenBox.left +
                  getMinimapPlacement(s?.level?.w ?? 20, s?.level?.h ?? 15, isLandscape).frame.x * gamePxScale,
                top: gameScreenBox.top +
                  getMinimapPlacement(s?.level?.w ?? 20, s?.level?.h ?? 15, isLandscape).frame.y * gamePxScale,
                width: getMinimapPlacement(s?.level?.w ?? 20, s?.level?.h ?? 15, isLandscape).frame.width * gamePxScale,
                height: getMinimapPlacement(s?.level?.w ?? 20, s?.level?.h ?? 15, isLandscape).frame.height * gamePxScale,
                 visibility: landscapeHudVisible ? "visible" : "hidden",
              }}
            />
          </>
        )}
        <span
          key={touchControlMoveAnnouncement.id}
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="touch-control-move-announcement"
        >
          {touchControlMoveAnnouncement.text}
        </span>
        {settings.touchMovementEnabled && <div
          ref={(node) => { touchGroupRefs.current.movement = node; }}
          className={`phone-game-movement flex flex-col gap-2${movingTouchGroup === "movement" ? " is-moving" : ""}`}
          style={{
            left: `${settings.touchControlPositions.movement.x * 100}%`,
            top: `${settings.touchControlPositions.movement.y * 100}%`,
          }}
        >
          {controlEditOpen && <div className="touch-control-move-wrap">
            <button
              className="touch-control-move-handle gba-panel rounded font-pixel"
              aria-label="Move movement controls"
              aria-describedby="movement-control-move-help"
              title="Drag to move, or focus and use the arrow keys. Hold Shift for larger steps."
              onPointerDown={(event) => beginTouchControlMove("movement", event)}
              onPointerMove={moveTouchControl}
              onPointerUp={finishTouchControlMove}
              onPointerCancel={finishTouchControlMove}
              onKeyDown={(event) => moveTouchControlByKeyboard("movement", event)}
            >
              MOVE
            </button>
            <span id="movement-control-move-help" className="touch-control-move-help">
              Arrow keys move · hold Shift for larger steps
            </span>
          </div>}
        <div className="touch-control-dpad relative" data-control-layout-id="dpad">
          <button
            className="touch-control-direction touch-control-north absolute top-0 gba-panel rounded font-pixel text-xs active:bg-primary/40 touch-none"
            aria-label="Move up"
            onPointerDown={(e) => { captureTouchPointer(e); dpadDown(0, -1)(e); }}
            onPointerUp={dpadUp}
            onPointerCancel={dpadCancel}
            onKeyDown={(event) => keyboardActivate(event, () => pressDirection(keyboardPointerIds.up, 0, -1))}
            onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerIds.up)}
            onBlur={() => touchInputsRef.current.releasePointer(keyboardPointerIds.up)}
          >
            <span className="touch-control-art-layer" aria-hidden="true">
              <img
                className="touch-control-art-base"
                src={guiAssetUrl("controls/dpad-button-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-button"
              />
              <img
                className="touch-control-art-detail"
                src={guiAssetUrl("controls/dpad-arrow-up-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-arrow-up"
              />
            </span>
            <span className="touch-control-fallback-glyph" aria-hidden="true">▲</span>
          </button>
          <button
            className="touch-control-direction touch-control-south absolute bottom-0 gba-panel rounded font-pixel text-xs active:bg-primary/40 touch-none"
            aria-label="Move down"
            onPointerDown={(e) => { captureTouchPointer(e); dpadDown(0, 1)(e); }}
            onPointerUp={dpadUp}
            onPointerCancel={dpadCancel}
            onKeyDown={(event) => keyboardActivate(event, () => pressDirection(keyboardPointerIds.down, 0, 1))}
            onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerIds.down)}
            onBlur={() => touchInputsRef.current.releasePointer(keyboardPointerIds.down)}
          >
            <span className="touch-control-art-layer" aria-hidden="true">
              <img
                className="touch-control-art-base"
                src={guiAssetUrl("controls/dpad-button-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-button"
              />
              <img
                className="touch-control-art-detail"
                src={guiAssetUrl("controls/dpad-arrow-down-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-arrow-down"
              />
            </span>
            <span className="touch-control-fallback-glyph" aria-hidden="true">▼</span>
          </button>
          <button
            className="touch-control-direction touch-control-west absolute left-0 gba-panel rounded font-pixel text-xs active:bg-primary/40 touch-none"
            aria-label="Move left"
            onPointerDown={(e) => { captureTouchPointer(e); dpadDown(-1, 0)(e); }}
            onPointerUp={dpadUp}
            onPointerCancel={dpadCancel}
            onKeyDown={(event) => keyboardActivate(event, () => pressDirection(keyboardPointerIds.left, -1, 0))}
            onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerIds.left)}
            onBlur={() => touchInputsRef.current.releasePointer(keyboardPointerIds.left)}
          >
            <span className="touch-control-art-layer" aria-hidden="true">
              <img
                className="touch-control-art-base"
                src={guiAssetUrl("controls/dpad-button-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-button"
              />
              <img
                className="touch-control-art-detail"
                src={guiAssetUrl("controls/dpad-arrow-left-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-arrow-left"
              />
            </span>
            <span className="touch-control-fallback-glyph" aria-hidden="true">◀</span>
          </button>
          <button
            className="touch-control-direction touch-control-east absolute right-0 gba-panel rounded font-pixel text-xs active:bg-primary/40 touch-none"
            aria-label="Move right"
            onPointerDown={(e) => { captureTouchPointer(e); dpadDown(1, 0)(e); }}
            onPointerUp={dpadUp}
            onPointerCancel={dpadCancel}
            onKeyDown={(event) => keyboardActivate(event, () => pressDirection(keyboardPointerIds.right, 1, 0))}
            onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerIds.right)}
            onBlur={() => touchInputsRef.current.releasePointer(keyboardPointerIds.right)}
          >
            <span className="touch-control-art-layer" aria-hidden="true">
              <img
                className="touch-control-art-base"
                src={guiAssetUrl("controls/dpad-button-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-button"
              />
              <img
                className="touch-control-art-detail"
                src={guiAssetUrl("controls/dpad-arrow-right-19.png")}
                alt=""
                draggable={false}
                data-control-art="dpad-arrow-right"
              />
            </span>
            <span className="touch-control-fallback-glyph" aria-hidden="true">▶</span>
          </button>
        </div>
        </div>}

        {settings.touchActionsEnabled && <div
          ref={(node) => { touchGroupRefs.current.actions = node; }}
          className={`phone-game-actions flex flex-col items-center gap-2${movingTouchGroup === "actions" ? " is-moving" : ""}`}
          style={{
            left: `${settings.touchControlPositions.actions.x * 100}%`,
            top: `${settings.touchControlPositions.actions.y * 100}%`,
          }}
        >
          {controlEditOpen && <div className="touch-control-move-wrap">
            <button
              className="touch-control-move-handle gba-panel rounded font-pixel"
              aria-label="Move action controls"
              aria-describedby="action-control-move-help"
              title="Drag to move, or focus and use the arrow keys. Hold Shift for larger steps."
              onPointerDown={(event) => beginTouchControlMove("actions", event)}
              onPointerMove={moveTouchControl}
              onPointerUp={finishTouchControlMove}
              onPointerCancel={finishTouchControlMove}
              onKeyDown={(event) => moveTouchControlByKeyboard("actions", event)}
            >
              MOVE
            </button>
            <span id="action-control-move-help" className="touch-control-move-help">
              Arrow keys move · hold Shift for larger steps
            </span>
          </div>}
          <div className="touch-control-skill-row flex gap-2">
            {getPlayerClass(h?.classId).skills.map((sk, i) => {
              // Latch until the game loop consumes it — a quick tap would
              // otherwise set+clear the flag between frames and never fire.
              const skillFlag = `sk${i + 1}` as "sk1" | "sk2" | "sk3";
              const keyboardPointerId = keyboardPointerIds[`skill${i + 1}` as "skill1" | "skill2" | "skill3"];
              const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
                if (skillRank(h?.skillRanks, sk.id) < 1) return;
                captureTouchPointer(e);
                touchInputsRef.current.pressSkill(e.pointerId, skillFlag);
              };
              const rank = skillRank(h?.skillRanks, sk.id);
              const stats = rank > 0 ? rankedSkillStats(sk, rank) : null;
              const cd = h?.cds?.[i] ?? 0;
              const cooldownProgress = stats
                ? Math.max(0, Math.min(1, cd / Math.max(0.01, stats.cooldown)))
                : 0;
              const cooldownSweep = cooldownProgress * 360;
              const mpCost = stats?.mp ?? sk.mp;
              const lowMp = rank > 0 && cd <= 0 && (h?.mp ?? 0) < mpCost;
              const ready = rank > 0 && cd <= 0 && !lowMp;
              return (
                <button
                  key={sk.key}
                  data-control-layout-id={`skill-${i + 1}`}
                  className="touch-control-skill relative flex flex-col items-center justify-center rounded-full font-pixel text-[7px] leading-tight gba-panel active:translate-y-[2px] disabled:opacity-100 touch-none"
                  style={{ color: ready ? sk.color : "#6b6156" }}
                  disabled={rank < 1}
                  aria-label={rank < 1
                    ? `${sk.name} locked / unlock or improve skills when you level up`
                    : `${sk.name} skill / rank ${rank} / costs ${stats?.mp} mana${cd > 0 ? ` / ready in ${cd.toFixed(1)} seconds` : ready ? " / ready" : " / not enough mana"}`}
                  onPointerDown={down}
                  onPointerUp={dpadUp}
                  onPointerCancel={dpadCancel}
                  onKeyDown={(event) => keyboardActivate(event, () => touchInputsRef.current.pressSkill(keyboardPointerId, skillFlag))}
                  onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerId)}
                  onBlur={() => touchInputsRef.current.cancelPointer(keyboardPointerId)}
                >
                  <img
                    className="touch-skill-ring"
                    src={guiAssetUrl("controls/atk-button-40.png")}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    style={{ opacity: rank < 1 ? 0.4 : 1 }}
                    data-control-art="skill-ring"
                  />
                  <span className="touch-skill-content" aria-hidden="true">
                    <span className="touch-skill-icon-wrap">
                      <img
                        src={getSkillIconUrl(sk.id, h?.classId)}
                        width={32}
                        height={32}
                        alt=""
                        draggable={false}
                        className="touch-skill-icon"
                        style={{
                          opacity: rank < 1 ? 0.4 : lowMp ? 0.45 : 1,
                          filter: rank < 1 ? "grayscale(1)" : "none",
                          imageRendering: "pixelated",
                        }}
                        data-testid={`touch-skill-icon-${sk.id}`}
                      />
                      {cd > 0 && rank > 0 && (
                        <span
                          className="touch-skill-cooldown-overlay"
                          data-testid={`touch-skill-cooldown-${sk.id}`}
                          style={{
                            background: `conic-gradient(from -90deg, rgba(7, 5, 4, 0.8) 0deg ${cooldownSweep}deg, rgba(7, 5, 4, 0.18) ${cooldownSweep}deg 360deg)`,
                          }}
                        >
                          {cd.toFixed(1)}s
                        </span>
                      )}
                    </span>
                    {rank < 1 && (
                      <span
                        className="touch-skill-lock"
                        data-testid={`touch-skill-lock-${sk.id}`}
                        aria-hidden="true"
                      >
                        <svg viewBox="0 0 16 16" focusable="false">
                          <path d="M4.5 7V5.5a3.5 3.5 0 0 1 7 0V7" />
                          <rect x="3" y="7" width="10" height="7" rx="1" />
                          <path d="M8 9.5v2" />
                        </svg>
                      </span>
                    )}
                    <span
                      className="touch-skill-cost"
                      style={{
                        color: rank < 1
                          ? "#897d65"
                          : lowMp
                            ? "#e05a5a"
                            : ready
                              ? sk.color
                              : "#cfbea0",
                      }}
                      data-testid={`touch-skill-cost-${sk.id}`}
                    >
                      {rank > 0 ? `${mpCost} MP` : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            className="touch-control-attack rounded-full font-pixel text-[10px] text-primary-foreground bg-[color:var(--color-blood)] border-2 border-[color:var(--color-uiBorder,#8a6238)] shadow-[inset_0_-4px_0_rgba(0,0,0,0.35)] active:translate-y-[2px] active:shadow-none touch-none"
            data-control-layout-id="attack"
            aria-label={attackButtonAriaLabel}
            onPointerDown={atkDown}
            onPointerUp={dpadUp}
            onPointerCancel={dpadCancel}
            onKeyDown={(event) => keyboardActivate(event, () => pressAttack(keyboardPointerIds.attack))}
            onKeyUp={(event) => releaseKeyboardPointer(event, keyboardPointerIds.attack)}
            onBlur={() => touchInputsRef.current.releasePointer(keyboardPointerIds.attack)}
          >
            <img
              className="touch-control-attack-art"
              src={guiAssetUrl("controls/atk-button-40.png")}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-control-art="attack-button"
            />
            <span
              className="touch-control-attack-label"
            >
              <svg viewBox="0 0 100 40" width="100%" height="100%" aria-hidden="true">
                <text
                  x="50"
                  y="22"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="currentColor"
                  fontFamily="VT323, monospace"
                  fontWeight="400"
                  fontSize={attackButtonLabel.length > 5 ? 25 : attackButtonLabel.length > 3 ? 32 : 42}
                >{attackButtonLabel}</text>
              </svg>
            </span>
          </button>
          <div className="touch-control-potion-row flex gap-2">
            {([
              ["hp", "HP", h?.potHp ?? 0, "var(--color-hp,#d43a2a)"],
              ["mp", "MP", h?.potMp ?? 0, "var(--color-mana,#4a7fd6)"],
            ] as const).map(([kind, label, count, color]) => {
              const press = (e: SyntheticEvent) => {
                e.preventDefault();
                if (e.type === "mousedown" && Date.now() - lastDpadTouchRef.current < 700) return;
                if (e.type === "touchstart") lastDpadTouchRef.current = Date.now();
                drinkPotion(kind);
              };
              return (
                <button
                  key={kind}
                  data-control-layout-id={`potion-${kind}`}
                  className="touch-control-potion rounded-md font-pixel text-[7px] leading-tight gba-panel active:translate-y-[2px] touch-none"
                  style={{ color: count > 0 ? color : "#6b6156" }}
                  aria-label={`Use ${kind === "hp" ? "health" : "mana"} potion / ${count} remaining`}
                  onTouchStart={press}
                  onMouseDown={press}
                  onKeyDown={(event) => keyboardActivate(event, () => drinkPotion(kind))}
                >
                  <span className="touch-control-potion-art" aria-hidden="true">
                    <img
                      className="touch-control-potion-slot"
                      src={guiAssetUrl("controls/potion-slot-17.png")}
                      alt=""
                      draggable={false}
                      data-control-art="potion-slot"
                    />
                    <img
                      className="touch-control-potion-flask"
                      src={guiAssetUrl(`controls/potion-${kind}-11x13.png`)}
                      alt=""
                      draggable={false}
                      style={{ opacity: count > 0 ? 1 : 0.4 }}
                      data-control-art={`potion-${kind}`}
                    />
                    <span className="touch-control-potion-count">{count}</span>
                  </span>
                  <span className="touch-control-potion-fallback">
                    {label}
                    <br />
                    {count}/5
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              data-control-layout-id="potion-buff"
              data-testid="quick-consumable-slot"
              className="touch-control-potion touch-control-quick-consumable rounded-md font-pixel text-[7px] leading-tight gba-panel active:translate-y-[2px] touch-none"
              aria-label={quickConsumable
                ? `Use quick consumable ${getItemDisplayName(quickConsumable)}, ${quickConsumable.count ?? 1} remaining`
                : "No quick consumable assigned"}
              title={quickConsumable ? getItemDisplayName(quickConsumable) : "Assign a buff in the bag"}
              style={{ color: quickConsumable ? "var(--color-gold)" : "#6b6156" }}
              onTouchStart={(event) => {
                event.preventDefault();
                if (event.type === "touchstart") lastDpadTouchRef.current = Date.now();
                useQuickBuff();
              }}
              onMouseDown={(event) => {
                event.preventDefault();
                if (Date.now() - lastDpadTouchRef.current < 700) return;
                useQuickBuff();
              }}
              onKeyDown={(event) => keyboardActivate(event, useQuickBuff)}
            >
              <span className="touch-control-quick-consumable-label">
                {quickConsumable
                  ? getItemDisplayName(quickConsumable).split(" ").slice(-2).join(" ")
                  : "SET BUFF"}
                <br />
                {quickConsumable ? quickConsumable.count ?? 1 : "BAG"}
              </span>
            </button>
          </div>
        </div>}
        {controlEditOpen && controlLayoutDraft && (
          <div
            className="control-layout-editor-overlay"
            data-testid="control-layout-editor"
            onPointerMove={handleLayoutPointerMove}
            onPointerUp={handleLayoutPointerEnd}
            onPointerCancel={handleLayoutPointerEnd}
          >
            {CONTROL_LAYOUT_IDS.map((id) => {
              const rect = controlLayoutRects[id];
              if (!rect) return null;
              const selected = id === controlLayoutSelectedId;
              const label = id.replace(/^nav-/, "").replace(/-/g, " ").toUpperCase();
              return (
                <div
                  key={id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Move ${label}`}
                  className={`control-layout-outline${selected ? " is-selected" : ""}`}
                  data-testid={`control-layout-outline-${id}`}
                  style={{
                    left: rect.x,
                    top: rect.y,
                    width: rect.width,
                    height: rect.height,
                    borderStyle: selected ? "solid" : "dashed",
                  }}
                  onPointerDown={(event) => handleLayoutPointerDown(id, event)}
                  onPointerMove={handleLayoutPointerMove}
                  onPointerUp={handleLayoutPointerEnd}
                  onPointerCancel={handleLayoutPointerEnd}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      setControlLayoutSelectedId(id);
                      event.preventDefault();
                    }
                  }}
                >
                  {selected && (
                    <span className="control-layout-outline-label">{label}</span>
                  )}
                </div>
              );
            })}
            {controlLayoutClipboardOpen && (
              <textarea
                className="control-layout-clipboard-fallback"
                aria-label="Control layout JSON"
                data-testid="control-layout-clipboard-fallback"
                value={controlLayoutClipboardText}
                onChange={(event) => setControlLayoutClipboardText(event.target.value)}
                spellCheck={false}
              />
            )}
            <ControlLayoutToolbar {...controlLayoutToolbarProps} />
          </div>
        )}
        </TouchControlsLayout>
      )}

      {isLandscape && screen === "play" && !introOpen && (
        <div
          className="landscape-panel-navigation"
          data-left-handed={settings.leftHanded ? "true" : "false"}
          data-testid="landscape-panel-navigation"
        >
          <button
            type="button"
            className="gui-menu-button landscape-panel-menu"
            style={{
              border: "calc(3 * var(--handheld-u)) solid transparent",
              borderImageSource: `url("${guiAssetUrl("button-menu-9slice.png")}")`,
              borderImageSlice: 3,
              borderImageWidth: "calc(3 * var(--handheld-u))",
              borderImageRepeat: "repeat",
              pointerEvents: topMenuBlocked ? "none" : "auto",
            }}
            title="Menu"
            aria-label="Open or close game menu"
            data-testid="bottom-nav-menu-button"
            data-control-layout-id="menu"
            disabled={topMenuBlocked || controlEditOpen}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerDownCapture={(event) => {
              event.currentTarget.style.borderImageSource =
                `url("${guiAssetUrl("button-menu-pressed-9slice.png")}")`;
            }}
            onPointerUp={(event) => {
              event.currentTarget.style.borderImageSource =
                `url("${guiAssetUrl("button-menu-9slice.png")}")`;
            }}
            onPointerLeave={(event) => {
              event.currentTarget.style.borderImageSource =
                `url("${guiAssetUrl("button-menu-9slice.png")}")`;
            }}
            onPointerCancel={(event) => {
              event.currentTarget.style.borderImageSource =
                `url("${guiAssetUrl("button-menu-9slice.png")}")`;
            }}
            onKeyDown={(event) =>
              keyboardActivate(event, () => {
                audio.init();
                toggleGameMenu();
              })
            }
            onClick={(event) => {
              event.stopPropagation();
              audio.init();
              toggleGameMenu();
            }}
          >
            <span className="gui-menu-label">MENU</span>
          </button>
          <nav
            data-gear={gearTick}
            aria-label="Game navigation"
            className="landscape-panel-icons"
            data-testid="game-bottom-navigation"
          >
            {navigationButtons.map((button) => (
              <button
                key={button.id}
                type="button"
                className={`relative flex shrink-0 items-center justify-center bg-transparent p-0 text-[#FFFAEB] active:translate-y-px ${
                  button.id === "inventory" && pulseInventoryForNewItems
                    ? "inventory-new-items-pulsing"
                    : ""
                }`}
                title={button.id === "quests" ? "Quests" : button.id === "inventory" ? "Inventory" : button.id === "stats" ? "Stats" : "Skills"}
                aria-label={button.id === "quests" ? "Quests" : button.id === "inventory" ? "Inventory" : button.id === "stats" ? "Stats" : "Skills"}
                data-testid={button.id === "inventory" ? "inventory-open-button" : `bottom-nav-${button.id}`}
                data-control-layout-id={`nav-${button.id}`}
                disabled={bottomNavBlocked || controlEditOpen}
                onClick={button.action}
              >
                <span
                  className="gui-bottom-tab relative flex shrink-0 items-center justify-center"
                  style={{
                    borderImageSource: `url("${guiAssetUrl(button.active ? "tab-active-9slice.png" : "tab-9slice.png")}")`,
                    borderImageSlice: 3,
                    borderImageWidth: "calc(3 * var(--handheld-u))",
                    borderImageRepeat: "repeat",
                  }}
                  data-testid={`bottom-nav-${button.id}-surface`}
                >
                  <img
                    className="gui-bottom-icon"
                    src={guiAssetUrl(`icon-${button.id}.png`)}
                    alt=""
                    aria-hidden="true"
                  />
                  {button.badge && (
                    <span
                      className="gui-bottom-badge absolute"
                      aria-hidden="true"
                      data-testid={button.id === "quests" ? "quest-update-badge" : undefined}
                    >
                      <img src={guiAssetUrl("badge-gem.png")} alt="" aria-hidden="true" />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </nav>
        </div>
      )}
      {!isLandscape && phoneGameFooter}
      </div>


      {isLandscape && phoneGameFooter}

      {import.meta.env.DEV && (
        <footer
          className="desktop-preview-controls"
          data-testid="desktop-preview-controls"
          aria-label="Keyboard controls"
        >
          <span>
            START: ENTER / SPACE · MOVE: {settings.keyBindingLabels.moveUp} {settings.keyBindingLabels.moveLeft}{" "}
            {settings.keyBindingLabels.moveDown} {settings.keyBindingLabels.moveRight} · ATTACK: {settings.keyBindingLabels.attack} · SKILLS:{" "}
            {settings.keyBindingLabels.skill1}/{settings.keyBindingLabels.skill2}/{settings.keyBindingLabels.skill3}
          </span>
          <span>
            POTIONS: {settings.keyBindingLabels.potionHp}/{settings.keyBindingLabels.potionMp} · BAG: {settings.keyBindingLabels.inventory} · MENU: {settings.keyBindingLabels.menu}
          </span>
        </footer>
      )}

      {screen === "play" && !bagOpen && merchantItem && h && merchantPlan && (
        <LootComparison
          key={`merchant-${merchantItem.uid}`}
          item={merchantItem}
          equipped={h.equip[merchantItem.slot] ?? null}
          onKeep={() => setMerchantComparisonUid(null)}
          purchase={{
            price: merchantPrice,
            gold: h.gold,
            bagCount: h.bag.length,
            capacity: BAG_CAPACITY,
            blockedReason: merchantPlan.blockedReason,
            saleNotice: merchantSaleNotice,
            onBuy: buyComparedGear,
            onManageBag: openInventory,
          }}
        />
      )}

      {settings.touchControlPositionsMigrationPending &&
        touchLayoutMeasuredForMigration && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 p-3"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="legacy-touch-layout-title"
            aria-describedby="legacy-touch-layout-description"
            className="gba-panel w-full max-w-sm p-3 text-center text-[#efe3c4]"
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>(
                "button:not(:disabled)",
              );
              const first = buttons.item(0);
              const last = buttons.item(buttons.length - 1);
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }}
          >
            <h2
              id="legacy-touch-layout-title"
              className="mb-2 font-pixel text-[10px] leading-relaxed text-[#e8bf4a]"
            >
              CHECK YOUR TOUCH LAYOUT
            </h2>
            <p
              id="legacy-touch-layout-description"
              className="mb-3 font-display text-lg leading-tight text-[#cdbf9c]"
            >
              This saved layout may have been moved or adjusted to fit an older screen.
              Keep its exact positions, or use defaults for your selected hand.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                autoFocus
                className="rounded-sm border-2 border-[color:var(--color-gold)] bg-[color:var(--color-blood)] px-2 py-2 font-pixel text-[8px] text-primary-foreground"
                onClick={() => resolveLegacyTouchLayout(false)}
              >
                KEEP SAVED POSITIONS
              </button>
              <button
                type="button"
                className="rounded-sm border border-[color:var(--color-gold)] bg-black/60 px-2 py-2 font-pixel text-[8px] text-[color:var(--color-gold)]"
                onClick={() => resolveLegacyTouchLayout(true)}
              >
                USE SELECTED HAND DEFAULTS
              </button>
            </div>
          </section>
        </div>
      )}

      {/* trigger hud re-render */}
      <span className="sr-only">{hudTick}</span>
    </div>
  );
}
