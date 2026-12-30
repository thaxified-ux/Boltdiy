import {
  getAreaForDepth,
  getBossForDepth,
  getRelicSourceHint,
} from "../areaDefinitions";
import { malakarDepthForMapCatalog } from "../bossLevels";
import { isTeleportPitLayout } from "../bossFloorFlow";
import { getPlayerClass, rankedSkillStats, skillRank } from "../playerClasses";
import { DEFAULT_GAME_VIEW_HEIGHT, GBA_H, getGameViewWidth, PAL, TILE } from "./constants";
import { RARITY_COLOR, rarityFromLabel } from "../rarityColors";
import { formatVt323Text, setCanvasUiFont } from "./uiText";
import { getAshfenOnboardingProgress, getAshfenTowerBlockedMessage } from "../ashfenVillage";
import { getAshfenTargetAction } from "../ashfenWalkableVillage";
import { getAshfenArrivalGuide } from "../village/villageRuntime";
import { getGuiAsset } from "../guiAssets";
import { getPendingWarlockSeal } from "../progression/relicSeal";
import { DROWNED_BELLWARDEN_NAME } from "../combat/drownedBellwarden";
import { normalizeBellwaterAreaId, BELLWATER_AREA_NAMES } from "../bellwaterVillage";

export type HudDomOverlayRefs = {
  root: HTMLDivElement | null;
  level: HTMLSpanElement | null;
  gold: HTMLSpanElement | null;
  relic: HTMLSpanElement | null;
  statusContainer: HTMLDivElement | null;
  status: HTMLSpanElement | null;
  target: HTMLSpanElement | null;
  villageStatus: HTMLSpanElement | null;
  fps: HTMLSpanElement | null;
  blessingPanel: HTMLDivElement | null;
  blessingLabel: HTMLSpanElement | null;
  blessingTimer: HTMLSpanElement | null;
};

export type HudRenderOptions = {
  touchActionsEnabled: boolean;
  bossRoomSealed: (state: any) => boolean;
  showFps?: boolean;
  fps?: number;
  domOverlay?: HudDomOverlayRefs;
  drawBars?: boolean;
  hudBarsPosition?: { x: number; y: number };
};

export function measureHudPixelText(text: string, sizeCqw = 4.2) {
  const cleanText = formatVt323Text(text);
  return cleanText.length === 0
    ? 0
    : Math.ceil(cleanText.length * ((getGameViewWidth() * sizeCqw) / 100) * 0.45);
}

export function drawHudPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  sizeCqw = 4.2,
) {
  ctx.save();
  setCanvasUiFont(ctx, sizeCqw);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  ctx.fillText(formatVt323Text(text), x, y);
  ctx.restore();
}

let cachedVillageGuideStage = -1;
let cachedVillageGuideDepth: number | null | undefined;
let cachedVillageGuideMapVersion: number | undefined;
let cachedVillageGuideHubVersion: number | undefined;
let cachedVillageGuideLayoutVersion: number | undefined;
let cachedVillageGuideVictoryPending: boolean | undefined;
let cachedVillageGuideElderSpokenTo: boolean | undefined;
let cachedVillageGuideClassChosen: boolean | undefined;
let cachedVillageGuideWildsBriefing: boolean | undefined;
let cachedVillageGuideCathedralBriefing: boolean | undefined;
let cachedVillageGuide = "";

export function getHudVillageObjective(state: any) {
  if (state?.villageTownId === "bellwater") {
    const areaId = normalizeBellwaterAreaId(state.bellwaterAreaId);
    if (areaId === "moonfen") {
      if (!state.bellwaterFenQuestAccepted) return "ASK MIRA ABOUT THE FEN";
      if (state.bellwaterFenQuestClaimed) {
        return state.bellwaterShrineQuestAccepted
          ? "GO EAST TO THE SUNKEN SHRINE"
          : "RETURN TO TOWN AND FIND IVEN";
      }
      const found = Array.isArray(state.bellwaterMoonmintsFound)
        ? new Set(state.bellwaterMoonmintsFound.filter((id: unknown) =>
            id === "moonmint-a" || id === "moonmint-b" || id === "moonmint-c"
          )).size
        : 0;
      if (found >= 3) return "RETURN 3 MOONMINTS TO MIRA";
      return `GATHER MOONMINT IN THE FEN ${found}/3`;
    }
    if (areaId === "bellShrine") {
      if (state.bellwaterShrineQuestClaimed) return "THE SUNKEN BELL RINGS AGAIN";
      if (!state.bellwaterShrineQuestAccepted) return "ASK IVEN ABOUT THE SUNKEN BELL";
      if (!state.bellwaterShrineBattleCleared) return "DEFEAT THE DROWNED BELLWARDEN";
      return state.bellwaterClapperFound
        ? "RETURN THE CLAPPER TO IVEN"
        : "FIND THE BELL CLAPPER";
    }
    if (!state.bellwaterQuestAccepted) return "TALK TO IVEN AT THE ARCHIVE";
    if (state.bellwaterQuestClaimed && !state.bellwaterFenQuestAccepted) {
      return "ASK MIRA TO OPEN MOSSLIGHT FEN";
    }
    if (state.bellwaterFenQuestAccepted && !state.bellwaterFenQuestClaimed) {
      const found = Array.isArray(state.bellwaterMoonmintsFound)
        ? state.bellwaterMoonmintsFound.length
        : 0;
      return found >= 3 ? "RETURN MOONMINTS TO MIRA" : "FIND 3 MOONMINTS IN THE FEN";
    }
    if (state.bellwaterFenQuestClaimed && !state.bellwaterShrineQuestAccepted) {
      return "ASK IVEN ABOUT THE SUNKEN BELL";
    }
    if (state.bellwaterShrineQuestAccepted && !state.bellwaterShrineQuestClaimed) {
      return state.bellwaterClapperFound
        ? "RETURN THE CLAPPER TO IVEN"
        : "ENTER THE SUNKEN BELL SHRINE";
    }
    if (state.bellwaterShrineQuestClaimed) return "THE DROWNED BELL RINGS AGAIN";
    if (state.bellwaterLanternFound && !state.bellwaterQuestClaimed) {
      return "RETURN THE LANTERN TO EDA";
    }
    if (!state.bellwaterQuestClaimed) return "FIND THE BRASS LANTERN";
    return "THE FERRY LANTERN IS RESTORED";
  }
  const quests = state?.ashfenQuests;
  const stage = quests?.thornlordDefeated === true
    ? 2
    : quests?.malakarDefeated === true
      ? 1
      : 0;
  const depth = Number.isInteger(state?.villageNextDepth)
    ? state.villageNextDepth as number
    : null;
  const onboarding = getAshfenOnboardingProgress(state);
  if (
    stage === cachedVillageGuideStage &&
    depth === cachedVillageGuideDepth &&
    state?.mapCatalogVersion === cachedVillageGuideMapVersion &&
    state?.villageHubVersion === cachedVillageGuideHubVersion &&
    state?.walkableVillageVersion === cachedVillageGuideLayoutVersion &&
    Boolean(state?.villageVictoryPending) === cachedVillageGuideVictoryPending &&
    onboarding.elderSpokenTo === cachedVillageGuideElderSpokenTo &&
    onboarding.classChosen === cachedVillageGuideClassChosen &&
    quests?.wildsBriefingHeard === cachedVillageGuideWildsBriefing &&
    quests?.cathedralBriefingHeard === cachedVillageGuideCathedralBriefing
  ) return cachedVillageGuide;

  cachedVillageGuideStage = stage;
  cachedVillageGuideDepth = depth;
  cachedVillageGuideMapVersion = state?.mapCatalogVersion;
  cachedVillageGuideHubVersion = state?.villageHubVersion;
  cachedVillageGuideLayoutVersion = state?.walkableVillageVersion;
  cachedVillageGuideVictoryPending = Boolean(state?.villageVictoryPending);
  cachedVillageGuideElderSpokenTo = onboarding.elderSpokenTo;
  cachedVillageGuideClassChosen = onboarding.classChosen;
  cachedVillageGuideWildsBriefing = quests?.wildsBriefingHeard;
  cachedVillageGuideCathedralBriefing = quests?.cathedralBriefingHeard;
  const guide = getAshfenArrivalGuide(state);
  if (!guide) cachedVillageGuide = "";
  else if (guide.startsWith("START: TALK TO ELDER MAREN")) {
    cachedVillageGuide = "START: TALK TO ELDER MAREN.";
  } else if (guide.startsWith("NEXT: SPEAK TO SMITH BRANNOCH")) {
    cachedVillageGuide = "NEXT: SPEAK TO SMITH BRANNOCH TO CHOOSE YOUR CLASS.";
  } else if (guide.startsWith("NEXT: DESCEND BENEATH THE BELL TOWER")) {
    cachedVillageGuide = "NEXT: DESCEND BENEATH THE BELL TOWER.";
  } else if (guide.startsWith("START:")) cachedVillageGuide = "START TALK TO ELDER MAREN";
  else if (guide.includes("WALK SOUTH TO ENTER THE WILDS")) {
    if (guide.includes("(D5)")) cachedVillageGuide = "NEXT WALK SOUTH TO ENTER THE WILDS D5";
    else if (guide.includes("(D6)")) cachedVillageGuide = "NEXT WALK SOUTH TO ENTER THE WILDS D6";
    else if (guide.includes("(D7)")) cachedVillageGuide = "NEXT WALK SOUTH TO ENTER THE WILDS D7";
    else if (guide.includes("(D8)")) cachedVillageGuide = "NEXT WALK SOUTH TO ENTER THE WILDS D8";
    else cachedVillageGuide = "NEXT WALK SOUTH TO ENTER THE WILDS";
  } else if (guide.includes("THE WILDS ARE OPEN")) {
    cachedVillageGuide = "NEXT WILDS OPEN CHECK SOUTH ROAD";
  } else if (guide.includes("GRAVE CHAPEL STAIR TO ACT III")) {
    cachedVillageGuide = "NEXT GRAVE CHAPEL STAIR D9 · BELLWATER EAST";
  } else if (guide.includes("TALK TO ELDER MAREN.")) {
    cachedVillageGuide = "NEXT TALK TO ELDER MAREN · BELLWATER EAST";
  } else {
    cachedVillageGuide = "NEXT SPEAK TO GHOST AT WELL";
  }
  return cachedVillageGuide;
}

function monsterName(kind?: string) {
  if (kind === "boneArcher") return "BONE ARCHER";
  if (kind === "advancedGoblin") return "ADVANCED GOBLIN";
  if (kind === "eliteGoblin") return "ELITE GOBLIN";
  if (kind === "warlock") return "WARLOCK";
  return kind ? kind.toUpperCase() : "ELITE";
}

export function drawGameHud(
  ctx: CanvasRenderingContext2D,
  state: any,
  options: HudRenderOptions,
) {
  const viewWidth = getGameViewWidth();
  const h = state.hero;
  const inWalkableVillage = Boolean(state.villageOpen && state.walkableVillage);
  const effectiveMaxHp = h.maxHp + Object.values(h.equip ?? {}).reduce(
    (total: number, item: any) => total + (item?.hp ?? 0),
    0,
  );
  const barsX = options.hudBarsPosition?.x ?? 0;
  const barsY = options.hudBarsPosition?.y ?? 0;
  ctx.imageSmoothingEnabled = false;
  const drawGui = (name: string, x: number, y: number) => {
    const image = getGuiAsset(name);
    if (image) ctx.drawImage(image, Math.round(x), Math.round(y));
  };
  if (options.drawBars !== false) {
    drawGui("hp-frame.png", barsX + 3, barsY + 2);
    drawGui("mp-frame.png", barsX + 3, barsY + 11);
    drawGui("xp-frame.png", barsX + 3, barsY + 19);
  }
  const fillBar = (name: string, ratio: number, x: number, y: number) => {
    if (options.drawBars === false) return;
    const image = getGuiAsset(name);
    if (!image) return;
    const width = Math.max(0, Math.min(69, Math.floor(69 * ratio)));
    if (width > 0) {
      ctx.drawImage(
        image,
        0,
        0,
        width,
        image.naturalHeight,
        barsX + x,
        barsY + y,
        width,
        image.naturalHeight,
      );
    }
  };
  fillBar("hp-fill.png", effectiveMaxHp > 0 ? h.hp / effectiveMaxHp : 0, 12, 4);
  fillBar("mp-fill.png", h.maxMp > 0 ? h.mp / h.maxMp : 0, 12, 13);
  fillBar("xp-fill.png", h.nextXp > 0 ? h.xp / h.nextXp : 0, 12, 20);
  updateHudDomOverlay(state, options, inWalkableVillage);

  // Keep feedback available for keyboard players who hide action controls.
  if (!options.touchActionsEnabled && !inWalkableVillage) {
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(2, 143, 105, 12);
    setCanvasUiFont(ctx, 4);
    getPlayerClass(h.classId).skills.forEach((skill, i) => {
      const rank = skillRank(h.skillRanks, skill.id);
      const cooldown = h.cds?.[i] ?? 0;
      const skillMp = rank > 0 ? rankedSkillStats(skill, rank).mp : Infinity;
      ctx.fillStyle = rank < 1 || cooldown > 0 || h.mp < skillMp ? "#8a7c6d" : skill.color;
      ctx.fillText(`${skill.key}:${rank < 1 ? "LOCK" : cooldown > 0 ? Math.ceil(cooldown) : "OK"}`, 5 + i * 34, 151);
    });
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(177, 143, 61, 12);
    ctx.fillStyle = PAL.potionRed;
    ctx.fillText(`H:${h.potHp ?? 0}`, 180, 151);
    ctx.fillStyle = PAL.potionBlue;
    ctx.fillText(`M:${h.potMp ?? 0}`, 210, 151);
  }
  if (!options.touchActionsEnabled && inWalkableVillage && state.nearbyVillageTarget) {
    ctx.fillStyle = "rgba(0,0,0,0.76)";
    ctx.fillRect(185, 140, 51, 12);
    setCanvasUiFont(ctx, 4);
    ctx.fillStyle = "#f6d64e";
    const action = state.villageTownId === "bellwater"
      ? state.nearbyVillageTarget === "westRoad"
        ? "RETURN"
        : ["lostLantern", "moonmint", "bellClapper"].includes(state.nearbyVillageTarget)
          ? "SEARCH"
          : ["fenGate", "shrineGate"].includes(state.nearbyVillageTarget)
            ? "ENTER"
            : ["fenExit", "shrineExit"].includes(state.nearbyVillageTarget)
              ? "RETURN"
              : "TALK"
      : getAshfenTargetAction(
          state.nearbyVillageTarget,
          Boolean(getAshfenTowerBlockedMessage(state)),
        );
    ctx.fillText(action ?? "", 187, 148);
  } else if (!options.touchActionsEnabled && state.nearbyTomas) {
    ctx.fillStyle = "rgba(0,0,0,0.76)";
    ctx.fillRect(185, 140, 51, 12);
    setCanvasUiFont(ctx, 4);
    ctx.fillStyle = "#f6d64e";
    ctx.fillText("TALK", 190, 148);
  }

  // Boss health sits in the gap between the hero's bars and the minimap, below
  // the level and gold line and above the objective text.
  const boss = state.enemies.find((enemy: any) =>
    enemy.boss || (enemy.bellwaterShrineBoss && enemy.hp > 0)
  );
  if (boss && !options.bossRoomSealed(state)) {
    const { x, y, width } = BOSS_HUD_BAR;
    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect(x - 2, y, width + 4, 13);
    ctx.fillStyle = "#5a1010";
    ctx.fillRect(x, y + 9, width, 3);
    ctx.fillStyle = "#ff3a2a";
    ctx.fillRect(x, y + 9, Math.max(0, Math.floor((boss.hp / boss.maxHp) * width)), 3);
    drawHudPixelText(
      ctx,
      boss.bellwaterShrineBoss ? DROWNED_BELLWARDEN_NAME
        : boss.kind === "thornlord" ? "THORNLORD"
        : boss.kind === "reaper" ? "THE REAPER"
        : boss.kind === "warlock" ? "THE WARLOCK"
        : "MALAKAR",
      x,
      y,
      PAL.gold,
    );
  }
}

export const BOSS_HUD_BAR = { x: 98, y: 14, width: 88 } as const;

function updateHudDomOverlay(
  state: any,
  options: HudRenderOptions,
  inWalkableVillage: boolean,
) {
  const refs = options.domOverlay;
  if (!refs) return;
  const hero = state.hero;
  const level = state.level;
  const villageConversation = Boolean(state.villageConversationOpen || state.villagePromptOpen);
  if (refs.root) refs.root.style.display = villageConversation ? "none" : "block";
  if (refs.level) refs.level.textContent = `LV${hero.level}`;
  if (refs.gold) refs.gold.textContent = `${hero.gold}G`;

  let relicText = "";
  let status = "";
  let target = "";
  let statusColor = "#ffd16b";
  let villageStatus = "";
  if (inWalkableVillage) {
      villageStatus = (state.villageBannerT ?? 0) > 0
      ? state.villageTownId === "bellwater"
        ? BELLWATER_AREA_NAMES[normalizeBellwaterAreaId(state.bellwaterAreaId)]
        : "ASHFEN VILLAGE — SAFE HAVEN"
      : "";
    status = getHudVillageObjective(state);
    statusColor = "#d4b96e";
  } else {
    relicText = state.ancientRelics > 0 ? `R${state.ancientRelics}` : "";
    const eliteIsNext = Boolean(
      level.stairsEliteRequired &&
      !level.stairsUnlocked &&
      !level.stairsTargetKilled &&
      (level.stairsKillCount ?? 0) >= (level.stairsKillGoal ?? 0) - 1,
    );
    const pendingWarlockSeal = getPendingWarlockSeal(state);
    status = pendingWarlockSeal
      ? "COLLECT THE WARLOCK SEAL"
      : level.stairsEliteRequired && !level.stairsUnlocked
      ? eliteIsNext
        ? level.stairsTargetKind === "warlock"
          ? "DEFEAT THE WARLOCK"
          : level.stairsTargetKind === "eliteGoblin"
            ? "SLAY THE ELITE GOBLIN"
            : "SLAY THE ELITE"
        : `KILLS ${level.stairsKillCount ?? 0}/${level.stairsKillGoal ?? 0}`
      : level.teleportPit
      ? !level.stairsUnlocked
        ? `KILLS ${level.stairsKillCount ?? 0}/${level.stairsKillGoal ?? 0}`
        : level.teleportPit.open
          ? "PIT OPEN"
          : level.teleportPit.requiresRelic
            ? "SEALED PIT"
            : "ROT PIT"
      : !level.stairsUnlocked
        ? `KILLS ${level.stairsKillCount ?? 0}/${level.stairsKillGoal ?? 0}`
        : isTeleportPitLayout(state.mapCatalogVersion) && state.bossStage === "arena"
          ? "BOSS ACTIVE"
          : state.depth === malakarDepthForMapCatalog(state.mapCatalogVersion) &&
              state.bossAlive && !state.malakarGateOpen
            ? "GATE: RELIC"
            : "STAIRS OPEN";
    target = pendingWarlockSeal
      ? ""
      : level.stairsEliteRequired
      ? level.stairsTargetKilled
        ? "ELITE SLAIN"
        : monsterName(level.stairsTargetKind)
      : level.stairsTargetKilled
        ? state.depth === 1 ? "TARGET DOWN" : "ELITE DOWN"
        : `${state.depth === 1 ? "" : "ELITE "}${monsterName(level.stairsTargetKind)}`;
    if (
      status === "STAIRS OPEN" ||
      status === "PIT OPEN" ||
      status === "ROT PIT"
    ) statusColor = "#a5e4b8";
  }
  if (refs.relic) refs.relic.textContent = relicText;
  if (refs.status) {
    refs.status.textContent = status;
    refs.status.style.color = statusColor;
  }
  if (refs.statusContainer) {
    refs.statusContainer.style.top = inWalkableVillage ? "14.583cqw" : "10.417cqw";
    if (refs.statusContainer.dataset) {
      refs.statusContainer.dataset.villageStatus = String(inWalkableVillage);
    }
  }
  if (refs.target) {
    refs.target.textContent = target;
    refs.target.style.color = level.stairsTargetKilled ? "#a5e4b8" : "#ffd16b";
  }
  if (refs.villageStatus) {
    refs.villageStatus.textContent = villageStatus;
    refs.villageStatus.style.display = villageStatus ? "block" : "none";
  }
  if (refs.fps) {
    refs.fps.style.display = options.showFps ? "block" : "none";
    refs.fps.textContent = `FPS ${Math.max(0, Math.round(options.fps ?? 0))}`;
  }
  const blessing = hero.bless?.t > 0 ? hero.bless : null;
  if (refs.blessingPanel) {
    refs.blessingPanel.style.display = blessing ? "block" : "none";
    refs.blessingPanel.style.borderTopColor = blessing?.color ?? "transparent";
  }
  if (refs.blessingLabel) {
    refs.blessingLabel.textContent = blessing
      ? formatVt323Text(`${String(blessing.name).slice(0, 12)} ${Math.ceil(blessing.t)}s`)
      : "";
    refs.blessingLabel.style.color = blessing?.color ?? "transparent";
  }
  if (refs.blessingTimer) {
    const ratio = blessing
      ? Math.max(0, Math.min(1, blessing.t / (blessing.max || 1)))
      : 0;
    refs.blessingTimer.style.width = `${ratio * 100}%`;
    refs.blessingTimer.style.backgroundColor = blessing?.color ?? "transparent";
  }
}

export function drawContextualMessages(
  ctx: CanvasRenderingContext2D,
  state: any,
  options: Pick<HudRenderOptions, "bossRoomSealed"> & {
    cameraX?: number;
    cameraY?: number;
  },
) {
  const viewWidth = getGameViewWidth();
  if (state.msgT > 0) {
    const message = formatVt323Text(state.msg);
    if (
      state.msg !== "THE WAY DOWN IS OPEN" &&
      !(Number(state.level?.stairsKillGoal) > 0 &&
        /^(?:FIND\b|SLAY \d+ MORE\b)/i.test(String(state.msg)))
    ) {
      setCanvasUiFont(ctx, 4);
      const width = ctx.measureText(message).width;
      const bannerY = getContextualMessageBannerY(String(state.msg ?? ""), GBA_H);
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect((viewWidth - width) / 2 - 4, bannerY, width + 8, 12);
      const lootRarity = /^FOUND (COMMON|MAGIC|RARE|EPIC|LEGENDARY):/i.exec(String(state.msg))?.[1];
      const rarity = lootRarity ? rarityFromLabel(lootRarity) : null;
      ctx.fillStyle = rarity ? RARITY_COLOR[rarity] : PAL.gold;
      ctx.fillText(message, (viewWidth - width) / 2, bannerY + 9);
    }
  }
  const openedAt = state.stairsOpenedAt;
  const bannerElapsed = Number(state.t) - Number(openedAt);
  if (
    openedAt !== undefined &&
    openedAt !== null &&
    state.stairsOpenedAtDepth === state.depth &&
    bannerElapsed >= 0 &&
    bannerElapsed < 2.2
  ) {
    drawStairOpenBanner(ctx, state, options.cameraX ?? 0, options.cameraY ?? 0);
  }
  if (state.nearbyTeleportPit) {
    const pit = state.level.teleportPit;
    const heading = pit?.style === "wilds" ? "WILDS ROT PIT" : "CRYPT TELEPORT PIT";
    const prompt = pit?.open
      ? "ATTACK: JUMP IN"
      : pit?.requiresRelic
        ? pit.awaitingRelicConfirmation
          ? "ATTACK AGAIN: USE 1 RELIC"
          : state.ancientRelics > 0
            ? "ATTACK: READ SEAL, THEN USE RELIC"
            : "THE RUNES WANT ANCIENT RELIC"
        : "ATTACK: OPEN THE PIT";
    ctx.fillStyle = "rgba(0,0,0,0.9)";
    ctx.fillRect(4, 54, viewWidth - 8, 26);
    setCanvasUiFont(ctx, 4);
    ctx.fillStyle = pit?.style === "wilds" ? "#8be1bd" : "#afa9ec";
    ctx.fillText(formatVt323Text(heading), 12, 64);
    ctx.fillStyle = PAL.bone;
    ctx.fillText(formatVt323Text(prompt), 12, 75);
  } else if (state.nearbyMalakarSeal) {
    ctx.fillStyle = "rgba(0,0,0,0.9)";
    ctx.fillRect(4, 54, viewWidth - 8, 26);
    setCanvasUiFont(ctx, 4);
    ctx.fillStyle = "#9fffe2";
    const door = state.level.bossDoor;
    const finalBossRoom = door
      ? door.bossKind === "thornlord"
      : getBossForDepth(state.depth, state.mapCatalogVersion) === "thornlord";
    ctx.fillText(
      formatVt323Text(door
        ? finalBossRoom ? "THORNLORD'S DOOR" : "MALAKAR'S SEAL"
        : finalBossRoom ? "THORNLORD'S GATE" : "MALAKAR'S SEAL — 1 RELIC"),
      12,
      64,
    );
    ctx.fillStyle = PAL.bone;
    const remainingKills = Math.max(
      0,
      (state.level.stairsKillGoal ?? 0) - (state.level.stairsKillCount ?? 0),
    );
    const gateHint = door
      ? door.bossKind === "malakar" && !state.malakarGateOpen
        ? state.ancientRelics > 0
          ? "ATTACK: USE 1 RELIC"
          : "THE SEAL WAITS. USE 1 RELIC?"
        : "ATTACK: ENTER ARENA"
      : !state.level.stairsUnlocked
        ? `SLAY ${remainingKills} MORE TO OPEN`
        : finalBossRoom
          ? "BOSS ROOM OPENS"
          : state.ancientRelics > 0
            ? "ATTACK: USE RELIC & ENTER"
            : `NO RELIC: SEARCH ${getRelicSourceHint(state.mapCatalogVersion)}`;
    ctx.fillText(formatVt323Text(gateHint), 12, 75);
  } else if (state.nearbyPuzzleClue) {
    const { gate, cluePosition } = state.nearbyPuzzleClue;
    const clueCount = gate.runeClueIndices?.length ?? 0;
    const clueReadCount = gate.runeClueRead?.filter(Boolean).length ?? 0;
    const alreadyRead = gate.runeClueRead?.[cluePosition] === true;
    const line1 = `ROOTBOUND CLUES: ${clueReadCount}/${clueCount}`;
    const line2 = alreadyRead ? "FRAGMENT REMEMBERED" : "ATK TO READ FRAGMENT";
    setCanvasUiFont(ctx, 4);
    const cleanLine1 = formatVt323Text(line1);
    const cleanLine2 = formatVt323Text(line2);
    const hintWidth = Math.max(ctx.measureText(cleanLine1).width, ctx.measureText(cleanLine2).width);
    const hintX = (viewWidth - hintWidth) / 2;
    ctx.fillStyle = "rgba(10,7,4,0.92)";
    ctx.fillRect(hintX - 6, 116, hintWidth + 12, 26);
    ctx.fillStyle = "#d7ad5f";
    ctx.fillRect(hintX - 6, 116, hintWidth + 12, 2);
    ctx.fillStyle = "#fff0b2";
    ctx.fillText(cleanLine1, hintX, 127);
    ctx.fillStyle = "#a5e4b8";
    ctx.fillText(cleanLine2, hintX, 138);
  } else if (state.nearbyPuzzleControl) {
    const { gate } = state.nearbyPuzzleControl;
    const inWilds = getAreaForDepth(state.depth, state.mapCatalogVersion)?.id === "wilds";
    const line1 = inWilds
      ? `ROOTBOUND WAY: ${gate.progress}/3`
      : `SEAL MARKS: ${gate.progress}/3`;
    const line2 = "ATK TO AWAKEN THIS MARK";
    setCanvasUiFont(ctx, 4);
    const cleanLine1 = formatVt323Text(line1);
    const cleanLine2 = formatVt323Text(line2);
    const hintWidth = Math.max(ctx.measureText(cleanLine1).width, ctx.measureText(cleanLine2).width);
    const hintX = (viewWidth - hintWidth) / 2;
    ctx.fillStyle = "rgba(10,7,4,0.92)";
    ctx.fillRect(hintX - 6, 116, hintWidth + 12, 26);
    ctx.fillStyle = "#d7ad5f";
    ctx.fillRect(hintX - 6, 116, hintWidth + 12, 2);
    ctx.fillStyle = "#fff0b2";
    ctx.fillText(cleanLine1, hintX, 127);
    ctx.fillStyle = gate.progress > 0 ? "#a5e4b8" : PAL.bone;
    ctx.fillText(cleanLine2, hintX, 138);
  }
}

export function getContextualMessageBannerY(message: string, viewHeight = GBA_H) {
  const isAreaTransition = /\bD\d+\s+[—-]\s+(?:UPSTAIRS|DOWNSTAIRS)\s*$/i.test(message);
  return isAreaTransition && viewHeight > DEFAULT_GAME_VIEW_HEIGHT
    ? Math.round((viewHeight - 12) / 2)
    : 40;
}

type StairBannerRect = { x: number; y: number; width: number; height: number };

function rectanglesOverlap(a: StairBannerRect, b: StairBannerRect) {
  return a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;
}

export function findSafeStairBannerPosition(
  state: any,
  cameraX: number,
  cameraY: number,
  textWidth: number,
  viewWidth = getGameViewWidth(),
) {
  const stairs = state.level?.stairs;
  if (!stairs || !state.hero) return null;
  const centerX = (stairs.x + 0.5) * TILE - cameraX;
  const centerY = (stairs.y + 0.5) * TILE - cameraY;
  const bannerWidth = textWidth + 6;
  const bannerHeight = 9;
  const viewHeight = GBA_H;
  const x = centerX - bannerWidth / 2;
  const above = centerY - TILE / 2 - bannerHeight - 2;
  const below = centerY + TILE / 2 + 2;
  const actors: StairBannerRect[] = [
    {
      x: state.hero.x - cameraX - 10,
      y: state.hero.y - cameraY - 26,
      width: 20,
      height: 30,
    },
    ...(state.enemies ?? [])
      .filter((enemy: any) => enemy.hp > 0)
      .map((enemy: any) => ({
        x: enemy.x - cameraX - (enemy.boss ? 34 : 12),
        y: enemy.y - cameraY - (enemy.boss ? 72 : 30),
        width: enemy.boss ? 68 : 24,
        height: enemy.boss ? 76 : 34,
      })),
  ];
  for (const y of [above, below]) {
    const label = { x, y, width: bannerWidth, height: bannerHeight };
    const intersectsHud = y < 27;
    const inView = x >= 1 && x + bannerWidth <= viewWidth - 1 &&
      y >= 1 && y + bannerHeight <= viewHeight - 1;
    if (
      inView &&
      !intersectsHud &&
      actors.every((actor) => !rectanglesOverlap(label, actor))
    ) return { x: centerX, y };
  }
  return null;
}

function drawStairOpenBanner(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
) {
  const message = "THE WAY DOWN IS OPEN";
  ctx.save();
  setCanvasUiFont(ctx, 3.5);
  const textWidth = ctx.measureText(message).width;
  const position = findSafeStairBannerPosition(state, cameraX, cameraY, textWidth);
  const stairs = state.level?.stairs;
  const elapsed = Number(state.t ?? 0) - Number(state.stairsOpenedAt ?? state.t ?? 0);
  if (stairs && elapsed >= 0 && elapsed < 0.8) {
    const pulse = 1 - elapsed / 0.8;
    const centerX = (stairs.x + 0.5) * TILE - cameraX;
    const centerY = (stairs.y + 0.5) * TILE - cameraY;
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = "#ffe28a";
    ctx.lineWidth = 2;
    ctx.strokeRect(centerX - 10, centerY - 10, 20, 20);
    ctx.globalAlpha = 1;
  }
  if (position) {
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(8, 6, 10, 0.9)";
    ctx.fillRect(position.x - textWidth / 2 - 3, position.y, textWidth + 6, 9);
    ctx.strokeStyle = "#a98649";
    ctx.lineWidth = 1;
    ctx.strokeRect(position.x - textWidth / 2 - 3, position.y, textWidth + 6, 9);
    ctx.fillStyle = "#f0cf83";
    ctx.fillText(message, position.x, position.y + 1);
  }
  ctx.restore();
}

export function drawScreenOverlay(
  ctx: CanvasRenderingContext2D,
  message: string,
  strength = 1,
) {
  if (strength <= 0) return;
  const viewWidth = getGameViewWidth();
  // The words sit above the middle of the view, where the hero is.
  const titleY = Math.round(GBA_H * 0.3);
  ctx.save();
  ctx.globalAlpha = Math.min(1, strength);
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, viewWidth, GBA_H);
  const cleanMessage = formatVt323Text(message);
  setCanvasUiFont(ctx, 8);
  const width = ctx.measureText(cleanMessage).width;
  ctx.fillStyle = "#000";
  ctx.fillText(cleanMessage, (viewWidth - width) / 2 + 1, titleY + 1);
  ctx.fillStyle = message === "YOU DIED" ? PAL.blood : PAL.gold;
  ctx.fillText(cleanMessage, (viewWidth - width) / 2, titleY);
  setCanvasUiFont(ctx, 4.2);
  const prompt = "TAP RETRY TO TRY AGAIN";
  const promptWidth = ctx.measureText(prompt).width;
  ctx.fillStyle = PAL.uiText;
  ctx.fillText(formatVt323Text(prompt), (viewWidth - promptWidth) / 2, titleY + 16);
  ctx.restore();
}
