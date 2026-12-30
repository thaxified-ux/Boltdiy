import type { FloorLevel } from "./floorHistory";
import {
  ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
  ASHFEN_PAINTED_VILLAGE_TILE_WIDTH,
} from "./ashfenWalkableVillage";
import { GBA_H, getGameViewWidth, snapToScenePixel } from "./render/constants";
import {
  CHARACTER_CELL_HEIGHT,
  CHARACTER_CELL_WIDTH,
  drawCharacterShadow,
  drawCharacterCell,
  getCharacterSpriteSheet,
  getVillagerSpriteCell,
  VILLAGER_SPRITE_HEIGHT,
} from "./render/characterSprites";
import { drawHero, getHeroSkillPose } from "./render/sprites";
import { getBossPose } from "./render/bossPose";
import type { SpriteEnemy } from "./render/types";
import { getEnemyAtlasDeathProgress } from "./render/enemyAtlases";
import {
  getRegularEnemyCombatStats,
  getRegularEnemyMoveSpeed,
  getRegularEnemyMoveSpeedScale,
} from "./combatBalance";
import type { Enemy } from "./combat/types";
import { BOSS_RIPPLE_WARNING_SECONDS } from "./bossTelegraphs";
import { DROWNED_BELLWARDEN_STATS } from "./combat/drownedBellwarden";
import { claimBellwaterShrineReward } from "./inventory/questRewards";

export const BELLWATER_TOWN_ID = "bellwater" as const;
export const BELLWATER_MAP_WIDTH = 384;
export const BELLWATER_MAP_HEIGHT = 258;
export const BELLWATER_MAP_URL = `${import.meta.env?.BASE_URL ?? "/"}bellwater-town.jpg`;
export const BELLWATER_AREA_IDS = ["town", "moonfen", "bellShrine"] as const;
export type BellwaterAreaId = (typeof BELLWATER_AREA_IDS)[number];
export const BELLWATER_AREA_NAMES: Record<BellwaterAreaId, string> = {
  town: "BELLWATER — RIVER TOWN",
  moonfen: "MOSSLIGHT FEN",
  bellShrine: "THE SUNKEN BELL SHRINE",
};
const BELLWATER_AREA_MAP_URLS: Record<BellwaterAreaId, string> = {
  town: BELLWATER_MAP_URL,
  moonfen: `${import.meta.env?.BASE_URL ?? "/"}mosslight-fen.png`,
  bellShrine: `${import.meta.env?.BASE_URL ?? "/"}sunken-bell-shrine.png`,
};
type BellwaterNpcArtId = "nera" | "orin";
const BELLWATER_NPC_ART_URLS: Record<BellwaterNpcArtId, string> = {
  nera: `${import.meta.env?.BASE_URL ?? "/"}nera.png`,
  orin: `${import.meta.env?.BASE_URL ?? "/"}orin.png`,
};

const BELLWARDEN_ART_URL = `${import.meta.env?.BASE_URL ?? "/"}drowned-bellwarden.png`;
const BELLWARDEN_SPRITE_HEIGHT = 46;

export type BellwaterTargetId =
  | "ferryman"
  | "herbalist"
  | "archivist"
  | "boatwright"
  | "lostLantern"
  | "westRoad"
  | "fenGate"
  | "fenExit"
  | "fenkeeper"
  | "moonmint"
  | "shrineGate"
  | "shrineExit"
  | "bellkeeper"
  | "bellClapper";

type BellwaterNpc = {
  id: "ferryman" | "herbalist" | "archivist" | "boatwright" | "fenkeeper" | "bellkeeper";
  name: string;
  x: number;
  y: number;
  spriteId: "merchant" | "sister" | "elder" | "smith" | "ghost";
  artId?: BellwaterNpcArtId;
  area: BellwaterAreaId;
};

export const BELLWATER_NPCS: readonly BellwaterNpc[] = [
  { id: "ferryman", name: "FERRYMAN EDA", x: 55, y: 84, spriteId: "merchant", area: "town" },
  { id: "herbalist", name: "MIRA", x: 196, y: 110, spriteId: "sister", area: "town" },
  { id: "archivist", name: "IVEN", x: 316, y: 98, spriteId: "elder", area: "town" },
  { id: "boatwright", name: "ORRO", x: 235, y: 229, spriteId: "smith", area: "town" },
  { id: "fenkeeper", name: "NERA, FEN WARDEN", x: 183, y: 102, spriteId: "sister", artId: "nera", area: "moonfen" },
  { id: "bellkeeper", name: "ORIN, BELLKEEPER", x: 192, y: 108, spriteId: "ghost", artId: "orin", area: "bellShrine" },
];

/**
 * Walkable stone, planks and earth, traced over the painted maps in game pixels
 * ([x, y, width, height]). Everything else is water, wall or scenery, so new
 * area art needs new rectangles here.
 */
const WALKABLE_RECTS: Record<BellwaterAreaId, readonly (readonly [number, number, number, number])[]> = {
  town: [
    [0, 125, 384, 22], // street
    [38, 78, 32, 50], // ferry house path
    [140, 104, 115, 24], // herb yard
    [306, 84, 36, 42], // archive steps
    [52, 145, 24, 108], // ferry jetty
    [183, 146, 29, 21], [187, 166, 23, 20], // boatyard stairs
    [185, 184, 20, 38], [185, 211, 36, 10], [185, 220, 73, 16], // boatyard deck
    [319, 146, 30, 44], [303, 189, 55, 37], // reedbank
  ],
  moonfen: [
    [0, 162, 384, 20], // boardwalk
    [103, 96, 20, 68], [74, 96, 30, 16], [47, 92, 32, 24], // north-west isle
    [192, 102, 19, 61], [175, 95, 64, 9], // Nera's porch
    [271, 115, 19, 48], [289, 115, 30, 16], [315, 110, 32, 28], // north-east isle
    [139, 180, 19, 48], [110, 212, 48, 16], [83, 208, 32, 28], // southern isle
  ],
  bellShrine: [
    [0, 147, 384, 23], // causeway
    [182, 108, 24, 41], [148, 108, 90, 6], // bell court
    [68, 90, 46, 23], [79, 112, 23, 36], // western ruin
    [180, 169, 24, 57], [180, 203, 82, 23], // southern walk
    [259, 204, 17, 18], [271, 194, 6, 43], [271, 222, 35, 15], [301, 194, 5, 43], // altar
  ],
};

const MAP_IMAGES: Partial<Record<BellwaterAreaId, HTMLImageElement>> = {};
const NPC_ART_IMAGES: Partial<Record<BellwaterNpcArtId, HTMLImageElement>> = {};
let bellwardenImage: HTMLImageElement | null = null;
if (typeof Image !== "undefined") {
  bellwardenImage = new Image();
  bellwardenImage.decoding = "async";
  bellwardenImage.src = BELLWARDEN_ART_URL;
  for (const areaId of BELLWATER_AREA_IDS) {
    const image = new Image();
    image.decoding = "async";
    image.src = BELLWATER_AREA_MAP_URLS[areaId];
    MAP_IMAGES[areaId] = image;
  }
  for (const artId of Object.keys(BELLWATER_NPC_ART_URLS) as BellwaterNpcArtId[]) {
    const image = new Image();
    image.decoding = "async";
    image.src = BELLWATER_NPC_ART_URLS[artId];
    NPC_ART_IMAGES[artId] = image;
  }
}

export function normalizeBellwaterAreaId(value: unknown): BellwaterAreaId {
  return BELLWATER_AREA_IDS.includes(value as BellwaterAreaId)
    ? value as BellwaterAreaId
    : "town";
}

export function getBellwaterQuestEntries(state: any) {
  const found = normalizeMoonmints(state?.bellwaterMoonmintsFound);
  const fenAccepted = state?.bellwaterFenQuestAccepted === true;
  const fenClaimed = state?.bellwaterFenQuestClaimed === true;
  const shrineAccepted = state?.bellwaterShrineQuestAccepted === true;
  const shrineClaimed = state?.bellwaterShrineQuestClaimed === true;
  const shrineBattleCleared = state?.bellwaterShrineBattleCleared === true;
  const shrineRewardClaimed = state?.bellwaterShrineRewardClaimed === true;
  return [
    {
      id: "bellwater-lantern",
      title: "A Light for the Crossing",
      detail: state?.bellwaterLanternFound
        ? "Return Iven's brass lantern to Eda"
        : "Find the brass signal lantern in the eastern reeds",
      complete: state?.bellwaterQuestClaimed === true,
      claimed: state?.bellwaterQuestClaimed === true,
      reward: "75 gold",
      offerNpc: "bellwater" as const,
    },
    {
      id: "bellwater-moonmints",
      title: "Mira's Moonmints",
      detail: !fenAccepted
        ? "Restore the ferry lantern, then ask Mira about the fen"
        : fenClaimed
          ? "Moonmints delivered to Mira"
          : found.length >= 3
            ? "Return 3 moonmints to Mira"
            : `Find moonmints in Mosslight Fen (${found.length}/3)`,
      complete: fenClaimed,
      claimed: fenClaimed,
      reward: "125 gold and access to the Sunken Bell Shrine",
      offerNpc: "bellwater" as const,
    },
    {
      id: "bellwater-sunken-bell",
      title: "The Bell Beneath the Lake",
      detail: !shrineAccepted
        ? "After helping Mira, ask Iven about the drowned shrine"
        : shrineClaimed
          ? "Return the bell clapper to Iven"
          : state?.bellwaterClapperFound
            ? "Bring the bell clapper back to Iven"
            : "Find the lost clapper in the Sunken Bell Shrine",
      complete: shrineClaimed,
      claimed: shrineClaimed,
      reward: "225 gold",
      offerNpc: "bellwater" as const,
    },
    ...(shrineAccepted
      ? [{
          id: "bellwater-shrine-guardians",
          title: "Echoes Beneath the Bell",
          detail: shrineRewardClaimed
            ? "Bellkeeper's Echo claimed"
            : shrineBattleCleared
              ? "Claim Bellkeeper's Echo from Orin"
              : "Defeat the Drowned Bellwarden and its guardians",
          complete: shrineBattleCleared,
          claimed: shrineRewardClaimed,
          reward: "Bellkeeper's Echo, an epic amulet",
          offerNpc: "bellwater" as const,
        }]
      : []),
  ];
}

function normalizeMoonmints(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string =>
    id === "moonmint-a" || id === "moonmint-b" || id === "moonmint-c"
  ))];
}

export function createBellwaterVillageLevel(): FloorLevel {
  return {
    w: ASHFEN_PAINTED_VILLAGE_TILE_WIDTH,
    h: ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
    tiles: new Uint8Array(
      ASHFEN_PAINTED_VILLAGE_TILE_WIDTH * ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
    ),
    scenery: new Uint8Array(
      ASHFEN_PAINTED_VILLAGE_TILE_WIDTH * ASHFEN_PAINTED_VILLAGE_TILE_HEIGHT,
    ),
    gates: [],
    spawn: { x: 2, y: 8 },
    stairs: { x: 2, y: 8 },
    stairsUnlocked: true,
    stairsKillGoal: 0,
    stairsKillCount: 0,
    stairsTargetKilled: true,
  };
}

export function startBellwaterShrineEncounter(state: any): boolean {
  if (
    !state?.bellwaterShrineQuestAccepted ||
    state.bellwaterShrineBattleCleared ||
    normalizeBellwaterAreaId(state.bellwaterAreaId) !== "bellShrine"
  ) return false;
  const depth = Math.max(1, Math.min(8, Math.floor(state.depth ?? 1)));
  const spawnDefinitions: Array<{
    kind: "skeleton" | "wisp";
    x: number;
    y: number;
    xp: number;
  }> = [
    { kind: "wisp", x: 91, y: 106, xp: 14 },
    { kind: "skeleton", x: 192, y: 214, xp: 12 },
  ];
  state.lastId = Number.isSafeInteger(state.lastId) ? state.lastId : 1;
  const boss: Enemy = {
    id: state.lastId++,
    // The skeleton kind supplies sounds and death timing; the flag below gives
    // this enemy its own art, attacks and health bar.
    kind: "skeleton",
    x: 192,
    y: 160,
    hp: DROWNED_BELLWARDEN_STATS.hp,
    maxHp: DROWNED_BELLWARDEN_STATS.hp,
    dmg: DROWNED_BELLWARDEN_STATS.dmg,
    spd: DROWNED_BELLWARDEN_STATS.spd,
    atkCd: 1,
    castCd: 2.2,
    reaperBlinkCooldown: 4,
    hurtT: 0,
    dir: "left",
    xp: DROWNED_BELLWARDEN_STATS.xp,
    gold: 0,
    bellwaterShrineEnemy: true,
    bellwaterShrineBoss: true,
  };
  state.enemies = [boss, ...spawnDefinitions.map(({ kind, x, y, xp }) => {
    const stats = getRegularEnemyCombatStats(kind, depth);
    return {
      id: state.lastId++,
      kind,
      x,
      y,
      hp: stats.hp,
      maxHp: stats.hp,
      dmg: stats.dmg,
      spd: Math.round(getRegularEnemyMoveSpeed(kind) * getRegularEnemyMoveSpeedScale(depth)),
      atkCd: 0.8,
      hurtT: 0,
      dir: "down",
      xp,
      gold: 0,
      bellwaterShrineEnemy: true,
    } satisfies Enemy;
  })];
  state.shots = [];
  state.bellwaterShrineBattleStarted = true;
  state.msg = "THE DROWNED BELLWARDEN WAKES";
  state.msgT = 2.6;
  state.savePending = true;
  return true;
}

const QUEST_TARGET_POSITIONS: Record<
  Exclude<BellwaterTargetId, "ferryman" | "herbalist" | "archivist" | "boatwright" | "fenkeeper" | "bellkeeper" | "moonmint">,
  { x: number; y: number }
> = {
  lostLantern: { x: 335, y: 216 },
  westRoad: { x: 20, y: 137 },
  fenGate: { x: 364, y: 137 },
  fenExit: { x: 20, y: 172 },
  shrineGate: { x: 364, y: 172 },
  shrineExit: { x: 20, y: 160 },
  bellClapper: { x: 288, y: 212 },
};

const MOONMINT_TARGETS = [
  { id: "moonmint-a", x: 62, y: 101 },
  { id: "moonmint-b", x: 331, y: 118 },
  { id: "moonmint-c", x: 98, y: 217 },
] as const;

/** Where the hero stands after arriving in Bellwater from Ashfen. */
export const BELLWATER_ARRIVAL_POSITION = QUEST_TARGET_POSITIONS.westRoad;

function isOnBellwaterGround(x: number, y: number, areaId: BellwaterAreaId) {
  return WALKABLE_RECTS[areaId].some(([rx, ry, rw, rh]) =>
    x >= rx && x <= rx + rw && y >= ry && y <= ry + rh
  );
}

export function isBellwaterPositionBlocked(
  x: number,
  y: number,
  areaValue: unknown = "town",
): boolean {
  const areaId = normalizeBellwaterAreaId(areaValue);
  const footing = [[x - 3, y - 3], [x + 3, y - 3], [x - 3, y], [x + 3, y]] as const;
  if (footing.some(([footX, footY]) =>
    footX < 0 || footX > BELLWATER_MAP_WIDTH || !isOnBellwaterGround(footX, footY, areaId)
  )) return true;
  return BELLWATER_NPCS.some((npc) =>
    npc.area === areaId &&
    Math.hypot(x - npc.x, y - npc.y) < 10
  );
}

/** Knockback ignores the map, so put any shrine enemy shoved over water back on stone. */
export function keepShrineEnemiesOnStone(state: any) {
  for (const enemy of state.enemies as Enemy[]) {
    if (!enemy.bellwaterShrineEnemy) continue;
    if (isBellwaterPositionBlocked(enemy.x, enemy.y, "bellShrine")) {
      if (enemy.lastDryX === undefined || enemy.lastDryY === undefined) continue;
      enemy.x = enemy.lastDryX;
      enemy.y = enemy.lastDryY;
    } else {
      enemy.lastDryX = enemy.x;
      enemy.lastDryY = enemy.y;
    }
  }
}

/** The next Bellwater errand, in this area or through the road that leads to it. */
export function getBellwaterGuideTarget(state: any): { id: BellwaterTargetId; x: number; y: number } | null {
  if (state?.villageTownId !== BELLWATER_TOWN_ID) return null;
  const areaId = normalizeBellwaterAreaId(state.bellwaterAreaId);
  const at = (id: keyof typeof QUEST_TARGET_POSITIONS) => ({ id, ...QUEST_TARGET_POSITIONS[id] });
  const npc = (id: BellwaterNpc["id"]) => {
    const { x, y } = BELLWATER_NPCS.find((entry) => entry.id === id)!;
    return { id, x, y };
  };
  const mints = normalizeMoonmints(state.bellwaterMoonmintsFound);
  const gatheringMints = state.bellwaterFenQuestAccepted && !state.bellwaterFenQuestClaimed && mints.length < 3;
  const shrineOpen = Boolean(state.bellwaterShrineQuestAccepted);
  const shrineUnfinished = shrineOpen &&
    (!state.bellwaterShrineBattleCleared || !state.bellwaterClapperFound || !state.bellwaterShrineRewardClaimed);

  if (areaId === "bellShrine") {
    if (!shrineOpen) return at("shrineExit");
    if (!state.bellwaterShrineBattleCleared) return null;
    if (!state.bellwaterClapperFound) return at("bellClapper");
    return state.bellwaterShrineRewardClaimed ? at("shrineExit") : npc("bellkeeper");
  }
  if (areaId === "moonfen") {
    if (gatheringMints) {
      const nearest = MOONMINT_TARGETS
        .filter((mint) => !mints.includes(mint.id))
        .sort((a, b) =>
          Math.hypot(a.x - state.hero.x, a.y - state.hero.y) -
          Math.hypot(b.x - state.hero.x, b.y - state.hero.y)
        )[0];
      return { id: "moonmint", x: nearest.x, y: nearest.y };
    }
    return at(shrineUnfinished ? "shrineGate" : "fenExit");
  }
  if (!state.bellwaterQuestAccepted) return npc("archivist");
  if (!state.bellwaterQuestClaimed) {
    return state.bellwaterLanternFound ? npc("ferryman") : at("lostLantern");
  }
  if (!state.bellwaterFenQuestAccepted) return npc("herbalist");
  if (!state.bellwaterFenQuestClaimed) return gatheringMints ? at("fenGate") : npc("herbalist");
  if (!shrineOpen) return npc("archivist");
  if (shrineUnfinished) return at("fenGate");
  return state.bellwaterShrineQuestClaimed ? null : npc("archivist");
}

export function findNearbyBellwaterTarget(
  x: number,
  y: number,
  lanternOrState: boolean | any = true,
): BellwaterTargetId | null {
  const state = typeof lanternOrState === "object" && lanternOrState !== null
    ? lanternOrState
    : null;
  const areaId = normalizeBellwaterAreaId(state?.bellwaterAreaId);
  const lanternVisible = state
    ? state.bellwaterQuestAccepted &&
      !state.bellwaterLanternFound &&
      !state.bellwaterQuestClaimed
    : lanternOrState !== false;
  let nearest: { id: BellwaterTargetId; distance: number } | null = null;
  const candidates: Array<{ id: BellwaterTargetId; x: number; y: number }> = [
    ...BELLWATER_NPCS.filter((npc) => npc.area === areaId),
  ];
  if (areaId === "town") {
    if (lanternVisible) candidates.push({ id: "lostLantern", ...QUEST_TARGET_POSITIONS.lostLantern });
    candidates.push(
      { id: "westRoad", ...QUEST_TARGET_POSITIONS.westRoad },
      { id: "fenGate", ...QUEST_TARGET_POSITIONS.fenGate },
    );
  } else if (areaId === "moonfen") {
    candidates.push(
      { id: "fenExit", ...QUEST_TARGET_POSITIONS.fenExit },
      { id: "shrineGate", ...QUEST_TARGET_POSITIONS.shrineGate },
    );
    if (state?.bellwaterFenQuestAccepted && !state?.bellwaterFenQuestClaimed) {
      const found = new Set(normalizeMoonmints(state.bellwaterMoonmintsFound));
      for (const moonmint of MOONMINT_TARGETS) {
        if (!found.has(moonmint.id)) {
          candidates.push({
            id: "moonmint",
            x: moonmint.x,
            y: moonmint.y,
          });
        }
      }
    }
  } else {
    candidates.push({ id: "shrineExit", ...QUEST_TARGET_POSITIONS.shrineExit });
    if (
      state?.bellwaterShrineQuestAccepted &&
      state?.bellwaterShrineBattleCleared &&
      !state?.bellwaterClapperFound
    ) {
      candidates.push({ id: "bellClapper", ...QUEST_TARGET_POSITIONS.bellClapper });
    }
  }
  for (const target of candidates) {
    const distance = Math.hypot(x - target.x, y - target.y);
    if (distance <= 24 && (!nearest || distance < nearest.distance)) {
      nearest = { id: target.id, distance };
    }
  }
  return nearest?.id ?? null;
}

export function tickBellwaterVillage(state: any, dt: number, actionDown: boolean) {
  state.nearbyVillageTarget = findNearbyBellwaterTarget(
    state.hero.x,
    state.hero.y,
    state,
  );
  const arrivalWasActive = state.villageArrivalT > 0;
  let arrivalEnded = false;
  if (arrivalWasActive) {
    state.villageArrivalT = Math.max(0, state.villageArrivalT - dt);
    arrivalEnded = state.villageArrivalT === 0;
  }
  state.msgT = Math.max(0, (state.msgT ?? 0) - dt);
  let actionRequested = false;
  if (!actionDown) state.villageActionLatch = false;
  else if (!state.villageActionLatch) {
    state.villageActionLatch = true;
    actionRequested = true;
  }
  return { arrivalWasActive, arrivalEnded, actionRequested };
}

export type BellwaterActionResult =
  | { kind: "none" }
  | { kind: "return-to-ashfen" }
  | { kind: "return-to-area"; areaId: BellwaterAreaId }
  | { kind: "travel-to-area"; areaId: BellwaterAreaId }
  | { kind: "dialogue"; speaker: string; text: string; portrait?: BellwaterNpcArtId };

export function resolveBellwaterAction(state: any): BellwaterActionResult {
  if (!state?.villageOpen || state.villageTownId !== BELLWATER_TOWN_ID) {
    return { kind: "none" };
  }
  if (state.villageArrivalT > 0) {
    state.villageArrivalT = 0;
    return { kind: "none" };
  }
  const areaId = normalizeBellwaterAreaId(state.bellwaterAreaId);
  const target = findNearbyBellwaterTarget(state.hero.x, state.hero.y, state);
  state.nearbyVillageTarget = target;
  if (!target) return { kind: "none" };
  if (target === "westRoad") return { kind: "return-to-ashfen" };
  if (target === "fenExit") return { kind: "return-to-area", areaId: "town" };
  if (target === "shrineExit") return { kind: "return-to-area", areaId: "moonfen" };
  if (target === "fenGate") {
    if (!state.bellwaterFenQuestAccepted) {
      return {
        kind: "dialogue",
        speaker: "MOSSLIGHT FEN",
        text: "The reed path sinks into the marsh. Mira, outside the herb house in town, knows how to make it safe.",
      };
    }
    return { kind: "travel-to-area", areaId: "moonfen" };
  }
  if (target === "shrineGate") {
    if (!state.bellwaterShrineQuestAccepted) {
      return {
        kind: "dialogue",
        speaker: "SUNKEN BELL SHRINE",
        text: "A drowned stair disappears beneath the fen. Iven's archive may hold the old bell records.",
      };
    }
    return { kind: "travel-to-area", areaId: "bellShrine" };
  }
  if (target === "moonmint") {
    const found = normalizeMoonmints(state.bellwaterMoonmintsFound);
    const nearest = [...MOONMINT_TARGETS]
      .filter((node) => !found.includes(node.id))
      .sort((a, b) =>
        Math.hypot(a.x - state.hero.x, a.y - state.hero.y) -
        Math.hypot(b.x - state.hero.x, b.y - state.hero.y)
      )[0];
    if (!nearest) return { kind: "none" };
    state.bellwaterMoonmintsFound = [...found, nearest.id];
    state.nearbyVillageTarget = null;
    state.unseenQuestUpdate = true;
    state.savePending = true;
    return {
      kind: "dialogue",
      speaker: "MOONMINT",
      text: `You gathered moonmint (${state.bellwaterMoonmintsFound.length}/3).`,
    };
  }
  if (target === "bellClapper") {
    if (
      !state.bellwaterShrineQuestAccepted ||
      !state.bellwaterShrineBattleCleared ||
      state.bellwaterClapperFound
    ) return { kind: "none" };
    state.bellwaterClapperFound = true;
    state.nearbyVillageTarget = null;
    state.unseenQuestUpdate = true;
    state.savePending = true;
    return {
      kind: "dialogue",
      speaker: "THE BELL CLAPPER",
      text: "You lifted the bronze clapper from the water. The drowned bell gives one low, grateful note.",
    };
  }
  if (target === "fenkeeper") {
    return {
      kind: "dialogue",
      speaker: "NERA, FEN WARDEN",
      text: "Take only the pale moonmints. Their glow is a marker, not a treasure. The drowned stair lies east.",
      portrait: "nera",
    };
  }
  if (target === "bellkeeper") {
    if (state.bellwaterShrineQuestAccepted && state.bellwaterShrineBattleCleared) {
      const reward = claimBellwaterShrineReward({
        hero: state.hero,
        questAccepted: state.bellwaterShrineQuestAccepted,
        battleCleared: state.bellwaterShrineBattleCleared,
        alreadyClaimed: state.bellwaterShrineRewardClaimed,
      });
      if (reward.kind === "claimed") {
        state.bellwaterShrineRewardClaimed = true;
        state.unseenQuestUpdate = true;
        state.savePending = true;
        return {
          kind: "dialogue",
          speaker: "ORIN, BELLKEEPER",
          text: "The Bellwarden is at rest. Take Bellkeeper's Echo; it will carry the old bell's strength.",
          portrait: "orin",
        };
      }
      if (reward.kind === "bag-full") {
        return {
          kind: "dialogue",
          speaker: "ORIN, BELLKEEPER",
          text: "You have earned Bellkeeper's Echo, but your pack is full. Make room, then return for it.",
          portrait: "orin",
        };
      }
    }
    return {
      kind: "dialogue",
      speaker: "ORIN, BELLKEEPER",
      text: state.bellwaterShrineBattleStarted
        ? "The Drowned Bellwarden guards the clapper. Silence it, then take the bronze clapper to Iven."
        : "I kept the bell through flood and silence. Bring its clapper back to Iven, and the crossing will ring true again.",
      portrait: "orin",
    };
  }
  if (target === "lostLantern") {
    if (!state.bellwaterQuestAccepted || state.bellwaterQuestClaimed) {
      return {
        kind: "dialogue",
        speaker: "REEDBANK",
        text: "Only reeds and river stones lie here. The archivist mentioned a missing brass lantern.",
      };
    }
    if (state.bellwaterLanternFound) {
      return {
        kind: "dialogue",
        speaker: "REEDBANK",
        text: "The lantern's place is empty. You already have it.",
      };
    }
    state.bellwaterLanternFound = true;
    state.savePending = true;
    return {
      kind: "dialogue",
      speaker: "BRASS SIGNAL LANTERN",
      text: "You found Iven's lantern tangled in the reeds. Take it back to the ferry.",
    };
  }
  if (target === "ferryman") {
    if (state.bellwaterLanternFound && !state.bellwaterQuestClaimed) {
      state.bellwaterQuestClaimed = true;
      state.hero.gold += 75;
      state.savePending = true;
      return {
        kind: "dialogue",
        speaker: "FERRYMAN EDA",
        text: "Iven's signal lantern! The evening crossing is safe again. Take these 75 gold for bringing it home.",
      };
    }
    return {
      kind: "dialogue",
      speaker: "FERRYMAN EDA",
      text: "The west road leads back to Ashfen. The cathedral bells carry farther over water.",
    };
  }
  if (target === "herbalist") {
    if (state.bellwaterQuestClaimed && !state.bellwaterFenQuestAccepted) {
      state.bellwaterFenQuestAccepted = true;
      state.unseenQuestUpdate = true;
      state.savePending = true;
      return {
        kind: "dialogue",
        speaker: "MIRA THE HERBALIST",
        text: "The flood left the fen full of fever. Bring me three moonmints from Mosslight Fen. The reed path is east of town.",
      };
    }
    if (state.bellwaterFenQuestAccepted && !state.bellwaterFenQuestClaimed) {
      const count = normalizeMoonmints(state.bellwaterMoonmintsFound).length;
      if (count >= 3) {
        state.bellwaterFenQuestClaimed = true;
        state.hero.gold += 125;
        state.unseenQuestUpdate = true;
        state.savePending = true;
        return {
          kind: "dialogue",
          speaker: "MIRA THE HERBALIST",
          text: "These are the right leaves. The fen can breathe again. Take 125 gold, and ask Iven about the drowned bell stair.",
        };
      }
      return {
        kind: "dialogue",
        speaker: "MIRA THE HERBALIST",
        text: `The fen still needs three moonmints. You have ${count}/3. Follow the eastern reed path.`,
      };
    }
    if (state.bellwaterFenQuestClaimed) {
      return {
        kind: "dialogue",
        speaker: "MIRA THE HERBALIST",
        text: "The moonmints have eased the river-fever. Iven may know what the drowned bell needs.",
      };
    }
    return {
      kind: "dialogue",
      speaker: "MIRA THE HERBALIST",
      text: "I dry river mint and silverleaf here. Rest by the warm lamps a while; the ferry runs at first light.",
    };
  }
  if (target === "archivist") {
    if (state.bellwaterFenQuestClaimed && !state.bellwaterShrineQuestAccepted) {
      state.bellwaterShrineQuestAccepted = true;
      state.unseenQuestUpdate = true;
      state.savePending = true;
      return {
        kind: "dialogue",
        speaker: "IVEN THE ARCHIVIST",
        text: "Mira's moonmints cleared the fever. Now recover the bronze clapper from the Sunken Bell Shrine. Its stair is hidden east of the fen.",
      };
    }
    if (state.bellwaterShrineQuestAccepted && !state.bellwaterShrineQuestClaimed) {
      if (state.bellwaterClapperFound) {
        state.bellwaterShrineQuestClaimed = true;
        state.hero.gold += 225;
        state.unseenQuestUpdate = true;
        state.savePending = true;
        return {
          kind: "dialogue",
          speaker: "IVEN THE ARCHIVIST",
          text: "The clapper is home. Bellwater can call boats through the fog again. Take 225 gold for your service.",
        };
      }
      return {
        kind: "dialogue",
        speaker: "IVEN THE ARCHIVIST",
        text: "The bronze clapper rests somewhere in the Sunken Bell Shrine. Return it here when you find it.",
      };
    }
    if (state.bellwaterShrineQuestClaimed) {
      return {
        kind: "dialogue",
        speaker: "IVEN THE ARCHIVIST",
        text: "The old bell rings at low tide again. Bellwater will remember what you did.",
      };
    }
    if (!state.bellwaterQuestAccepted) {
      state.bellwaterQuestAccepted = true;
      state.savePending = true;
      return {
        kind: "dialogue",
        speaker: "IVEN THE ARCHIVIST",
        text: "I lost my brass signal lantern by the eastern reedbank. If you find it, bring it to Eda at the ferry. The crossing will be safer for everyone.",
      };
    }
    return {
      kind: "dialogue",
      speaker: "IVEN THE ARCHIVIST",
      text: state.bellwaterQuestClaimed
        ? "The ferry lantern is back where it belongs. Thank you for helping our little town."
        : state.bellwaterLanternFound
          ? "You found it! Eda at the ferry is waiting to take the lantern back."
          : "The brass lantern should still be somewhere among the eastern reeds.",
    };
  }
  return {
    kind: "dialogue",
    speaker: "ORRO THE BOATWRIGHT",
    text: "Every plank here came from a tree the flood spared. Keep to the raised paths when the river swells.",
  };
}

export function travelBetweenAshfenAndBellwater(state: any, town: "ashfen" | "bellwater") {
  state.villageTownId = town;
  state.bellwaterAreaId = "town";
  state.villageOpen = true;
  state.walkableVillage = true;
  state.level = town === BELLWATER_TOWN_ID
    ? createBellwaterVillageLevel()
    : state.level;
  if (town === BELLWATER_TOWN_ID) {
    state.hero.x = BELLWATER_ARRIVAL_POSITION.x;
    state.hero.y = BELLWATER_ARRIVAL_POSITION.y;
    state.hero.dir = "right";
  } else {
    state.hero.x = 300;
    state.hero.y = 128;
    state.hero.dir = "left";
  }
  state.msg = "";
  state.msgT = 0;
  state.villageBannerT = 0;
  state.villageArrivalT = 0;
  state.villageConversationOpen = false;
  state.villagePromptOpen = false;
  state.villageActionLatch = false;
  state.nearbyVillageTarget = null;
  state.enemies = [];
  state.shots = [];
  state.loot = [];
  state.bossAlive = false;
  state.explored = new Uint8Array(state.level.w * state.level.h).fill(1);
  const viewWidth = getGameViewWidth();
  state.cam.x = Math.max(0, Math.min(
    BELLWATER_MAP_WIDTH - viewWidth,
    state.hero.x - viewWidth / 2,
  ));
  state.cam.y = Math.max(0, Math.min(
    BELLWATER_MAP_HEIGHT - GBA_H,
    state.hero.y - GBA_H / 2,
  ));
}

export function travelBellwaterArea(state: any, areaId: BellwaterAreaId) {
  const previousArea = normalizeBellwaterAreaId(state.bellwaterAreaId);
  state.villageTownId = BELLWATER_TOWN_ID;
  state.bellwaterAreaId = areaId;
  state.villageOpen = true;
  state.walkableVillage = true;
  state.level = createBellwaterVillageLevel();
  const entry = areaId === "town"
    ? { ...QUEST_TARGET_POSITIONS.fenGate, dir: "left" }
    : areaId === "moonfen"
      ? previousArea === "bellShrine"
        ? { ...QUEST_TARGET_POSITIONS.shrineGate, dir: "left" }
        : { ...QUEST_TARGET_POSITIONS.fenExit, dir: "right" }
      : { ...QUEST_TARGET_POSITIONS.shrineExit, dir: "right" };
  state.hero.x = entry.x;
  state.hero.y = entry.y;
  state.hero.dir = entry.dir;
  state.msg = "";
  state.msgT = 0;
  state.villageBannerT = 0;
  state.villageArrivalT = 0;
  state.villageConversationOpen = false;
  state.villagePromptOpen = false;
  state.villageActionLatch = false;
  state.nearbyVillageTarget = null;
  state.enemies = [];
  state.shots = [];
  state.loot = [];
  state.bossAlive = false;
  if (areaId === "bellShrine") startBellwaterShrineEncounter(state);
  state.explored = new Uint8Array(state.level.w * state.level.h).fill(1);
  const viewWidth = getGameViewWidth();
  state.cam.x = Math.max(0, Math.min(
    BELLWATER_MAP_WIDTH - viewWidth,
    state.hero.x - viewWidth / 2,
  ));
  state.cam.y = Math.max(0, Math.min(
    BELLWATER_MAP_HEIGHT - GBA_H,
    state.hero.y - GBA_H / 2,
  ));
}

export function drawBellwaterMapBackground(
  backgroundCanvas: HTMLCanvasElement,
  gameCanvas: HTMLCanvasElement,
  state: any,
  camera: { cameraX: number; cameraY: number },
  screen: string,
  menuOpen: boolean,
  heroOpacity = 1,
) {
  const areaId = normalizeBellwaterAreaId(state?.bellwaterAreaId);
  const image = MAP_IMAGES[areaId]?.complete && MAP_IMAGES[areaId]!.naturalWidth > 0
    ? MAP_IMAGES[areaId]!
    : null;
  if (
    !image ||
    screen === "title" ||
    menuOpen ||
    state?.villageOpen !== true ||
    state?.villageTownId !== BELLWATER_TOWN_ID
  ) {
    backgroundCanvas.style.display = "none";
    delete backgroundCanvas.dataset.mapReady;
    delete backgroundCanvas.dataset.charactersDrawn;
    delete backgroundCanvas.dataset.customNpcAssets;
    return false;
  }
  const rect = gameCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (backgroundCanvas.width !== width || backgroundCanvas.height !== height) {
    backgroundCanvas.width = width;
    backgroundCanvas.height = height;
  }
  const ctx = backgroundCanvas.getContext("2d");
  if (!ctx) return false;
  const viewWidth = getGameViewWidth();
  const worldX = Math.max(0, Math.min(BELLWATER_MAP_WIDTH - viewWidth, camera.cameraX));
  const worldY = Math.max(0, Math.min(BELLWATER_MAP_HEIGHT - GBA_H, camera.cameraY));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = image.naturalWidth > width;
  // Area art may be painted at a higher resolution than the game world.
  const sourceScale = image.naturalWidth / BELLWATER_MAP_WIDTH;
  ctx.drawImage(
    image,
    worldX * sourceScale,
    worldY * sourceScale,
    viewWidth * sourceScale,
    GBA_H * sourceScale,
    0,
    0,
    width,
    height,
  );

  if (areaId === "town" && state.bellwaterQuestAccepted &&
    !state.bellwaterLanternFound && !state.bellwaterQuestClaimed) {
    const scaleX = width / viewWidth;
    const scaleY = height / GBA_H;
    const x = QUEST_TARGET_POSITIONS.lostLantern.x - camera.cameraX;
    const y = QUEST_TARGET_POSITIONS.lostLantern.y - camera.cameraY;
    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    const glow = ctx.createRadialGradient(x, y - 3, 1, x, y - 3, 13);
    glow.addColorStop(0, "rgba(255, 213, 112, 0.48)");
    glow.addColorStop(1, "rgba(255, 213, 112, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 13, y - 16, 26, 26);
    ctx.fillStyle = "#493526";
    ctx.fillRect(x - 4, y - 9, 8, 3);
    ctx.fillRect(x - 5, y - 6, 10, 10);
    ctx.fillStyle = "#d9ae59";
    ctx.fillRect(x - 3, y - 5, 6, 8);
    ctx.fillStyle = "#f8e4a2";
    ctx.fillRect(x - 1, y - 3, 2, 4);
    ctx.restore();
  }

  const sheet = getCharacterSpriteSheet();
  const drawables: Array<{ y: number; draw: () => void }> = [];
  const customNpcAssetsDrawn: string[] = [];
  if (sheet) {
    for (const npc of BELLWATER_NPCS.filter((entry) => entry.area === areaId)) {
      const customImage = npc.artId ? NPC_ART_IMAGES[npc.artId] : null;
      const hasCustomArt = Boolean(
        customImage?.complete && customImage.naturalWidth > 0,
      );
      const cell = hasCustomArt ? null : getVillagerSpriteCell(npc.spriteId);
      if (hasCustomArt) customNpcAssetsDrawn.push(npc.id);
      drawables.push({
        y: npc.y,
        draw: () => {
          if (hasCustomArt && customImage) {
            drawBellwaterNpcArt(
              ctx,
              customImage,
              npc.x - camera.cameraX,
              npc.y - camera.cameraY,
            );
            return;
          }
          if (!cell) return;
          drawCharacterCell(
            ctx,
            sheet,
            cell.row,
            cell.column,
            npc.x - camera.cameraX,
            npc.y - camera.cameraY,
            VILLAGER_SPRITE_HEIGHT,
            { nightTint: false, shadowRadiusX: 7, shadowRadiusY: 2 },
          );
        },
      });
    }
    const boss = areaId === "bellShrine"
      ? (state.enemies as Enemy[] | undefined)?.find((enemy) => enemy.bellwaterShrineBoss)
      : undefined;
    if (boss) {
      drawables.push({
        y: boss.y,
        draw: () => drawBellwarden(ctx, boss, state, camera),
      });
    }
    const hero = state.hero;
    if (hero) {
      drawables.push({
        y: hero.y,
        draw: () => drawHero(
          ctx,
          snapToScenePixel(hero.x - camera.cameraX),
          snapToScenePixel(hero.y - camera.cameraY),
          hero.attacking > 0 && hero.attackDir ? hero.attackDir : hero.dir ?? "down",
          hero.step ?? 0,
          hero.attacking > 0,
          hero.hurtT ?? 0,
          hero.equip,
          hero.animT ?? state.t ?? 0,
          heroOpacity,
          hero.classId ?? "warrior",
          hero.walkedDistance ?? 0,
          Boolean(hero.moving),
          true,
          true,
          {
            classChosen: Boolean(state.classChosen),
            running: Boolean(hero.dashT > 0),
            dead: (hero.hp ?? 1) <= 0,
            deathT: hero.deathT ?? 0,
            attackRemaining: hero.attacking ?? 0,
            ...getHeroSkillPose(hero),
          },
        ),
      });
    }
    drawables.sort((a, b) => a.y - b.y);
    ctx.save();
    ctx.setTransform(width / viewWidth, 0, 0, height / GBA_H, 0, 0);
    for (const drawable of drawables) drawable.draw();
    ctx.restore();
  }
  if (areaId === "moonfen" && state.bellwaterFenQuestAccepted &&
    !state.bellwaterFenQuestClaimed) {
    for (const node of MOONMINT_TARGETS) {
      if (normalizeMoonmints(state.bellwaterMoonmintsFound).includes(node.id)) continue;
      drawBellwaterQuestItem(ctx, node.x - camera.cameraX, node.y - camera.cameraY, width / viewWidth, height / GBA_H, "leaf");
    }
  }
  if (areaId === "bellShrine" && state.bellwaterShrineQuestAccepted &&
    !state.bellwaterClapperFound) {
    drawBellwaterQuestItem(
      ctx,
      QUEST_TARGET_POSITIONS.bellClapper.x - camera.cameraX,
      // It rests on top of the altar block, just above where the hero reaches it.
      QUEST_TARGET_POSITIONS.bellClapper.y - 13 - camera.cameraY,
      width / viewWidth,
      height / GBA_H,
      "clapper",
    );
  }
  backgroundCanvas.style.display = "block";
  backgroundCanvas.dataset.mapReady = "true";
  backgroundCanvas.dataset.sourceImage = BELLWATER_AREA_MAP_URLS[areaId].split("/").pop() ?? "";
  backgroundCanvas.dataset.charactersDrawn = String(Boolean(sheet));
  backgroundCanvas.dataset.characterLayer = sheet ? "sharp-village" : "game-canvas";
  backgroundCanvas.dataset.customNpcAssets = customNpcAssetsDrawn.join(",");
  gameCanvas.style.backgroundColor = "transparent";
  return true;
}

function drawBellwarden(
  ctx: CanvasRenderingContext2D,
  boss: Enemy,
  state: any,
  camera: { cameraX: number; cameraY: number },
) {
  if (!bellwardenImage?.complete || bellwardenImage.naturalWidth <= 0) return;
  const death = boss.hp <= 0 ? getEnemyAtlasDeathProgress(boss, state.t) : null;
  if (boss.hp <= 0 && !death?.active) return;
  const x = boss.x - camera.cameraX;
  const y = boss.y - camera.cameraY;
  const height = BELLWARDEN_SPRITE_HEIGHT;
  const width = height * bellwardenImage.naturalWidth / bellwardenImage.naturalHeight;
  // It sinks into the stone while travelling, and for good when it falls.
  const sinking = boss.bossTelegraphKind === "ripple"
    ? 1 - (boss.bossTelegraphT ?? 0) / BOSS_RIPPLE_WARNING_SECONDS
    : death
      ? 1 - death.opacity
      : 0;
  const pose = getBossPose(boss as SpriteEnemy, state.t, state.hero.x - boss.x);
  // Sinking already hides it, so the shared fade and stretch are left out.
  const stretch = sinking > 0 ? 1 : pose.scaleX;
  drawCharacterShadow(ctx, x, y, 14, 4);
  ctx.save();
  ctx.globalAlpha = 1 - sinking * 0.75;
  if ((boss.hitFlashT ?? 0) > 0) ctx.filter = "brightness(2.2)";
  else if (boss.hp / boss.maxHp < DROWNED_BELLWARDEN_STATS.rageThreshold) {
    ctx.filter = "saturate(1.35) brightness(1.12)";
  }
  ctx.translate(x + pose.offsetX, y + 2 + pose.offsetY);
  ctx.rotate(pose.rotation);
  // The art holds its bell hammer on the left.
  ctx.scale(pose.flipX ? stretch : -stretch, sinking > 0 ? 1 : pose.scaleY);
  const visible = 1 - sinking;
  if (visible > 0.02) {
    ctx.drawImage(
      bellwardenImage,
      0, 0, bellwardenImage.naturalWidth, bellwardenImage.naturalHeight * visible,
      -width / 2, -height * visible, width, height * visible,
    );
  }
  ctx.restore();
}

function drawBellwaterNpcArt(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  feetX: number,
  feetY: number,
) {
  const height = VILLAGER_SPRITE_HEIGHT;
  const width = height * CHARACTER_CELL_WIDTH / CHARACTER_CELL_HEIGHT;
  drawCharacterShadow(ctx, feetX, feetY, 7, 2);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    feetX - width / 2,
    feetY - height * 0.96,
    width,
    height,
  );
  ctx.restore();
}

function drawBellwaterQuestItem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  kind: "leaf" | "clapper",
) {
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  const glow = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, 11);
  glow.addColorStop(0, kind === "leaf" ? "rgba(189,255,155,0.6)" : "rgba(255,213,112,0.58)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 11, y - 13, 22, 22);
  if (kind === "leaf") {
    ctx.fillStyle = "#b6df82";
    ctx.fillRect(x - 1, y - 6, 3, 8);
    ctx.fillRect(x - 5, y - 4, 4, 2);
    ctx.fillRect(x + 2, y - 3, 4, 2);
    ctx.fillRect(x - 5, y + 1, 4, 2);
    ctx.fillRect(x + 2, y, 4, 2);
    ctx.fillStyle = "#f3f0aa";
    ctx.fillRect(x, y - 2, 2, 3);
  } else {
    ctx.fillStyle = "#624722";
    ctx.fillRect(x - 2, y - 7, 4, 11);
    ctx.fillRect(x - 4, y - 8, 8, 3);
    ctx.fillRect(x - 4, y + 3, 8, 3);
    ctx.fillStyle = "#edc75e";
    ctx.fillRect(x - 1, y - 5, 2, 7);
  }
  ctx.restore();
}
