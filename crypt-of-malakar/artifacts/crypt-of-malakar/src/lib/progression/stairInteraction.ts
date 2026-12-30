import type { BossFloorStage } from "../bossFloorFlow";
import { NEW_AREA_LAYOUT_VERSION } from "../areaDefinitions";

export type StairInteractionResult =
  | { kind: "none" }
  | { kind: "travel"; depth: number; enteredForest: boolean }
  | { kind: "village-walkable"; bossKind: "malakar" | "thornlord" | "reaper" }
  | { kind: "village-marker"; bossKind: "malakar" | "thornlord" | "reaper" }
  | { kind: "victory" }
  | { kind: "boss-blocked" };

export function handleStairTile(
  state: any,
  tile: number,
  dependencies: {
    stairsUp: number;
    villageHubVersion: number;
    finalDepthForMapCatalog: (mapCatalogVersion: number) => number;
    getBossForDepth: (depth: number, mapCatalogVersion: number) => string | null;
    isWild: (depth: number, mapCatalogVersion: number) => boolean;
    travelToFloor: (state: any, depth: number) => void;
    returnFromBossToVillage: (
      state: any,
      bossKind: "malakar" | "thornlord" | "reaper",
      walkable: boolean,
    ) => void;
    random: () => number;
  },
): StairInteractionResult {
  if (state.bossAlive) {
    if (state.msgT <= 0) {
      state.msg =
        dependencies.getBossForDepth(state.depth, state.mapCatalogVersion) === "thornlord"
          ? "THE THORNLORD BARS THE WAY"
          : dependencies.getBossForDepth(state.depth, state.mapCatalogVersion) === "reaper"
            ? "THE REAPER BARS THE WAY"
            : "MALAKAR BARS THE WAY";
      state.msgT = 1.2;
    }
    return { kind: "boss-blocked" };
  }

  if (
    state.villageHubVersion === dependencies.villageHubVersion &&
    state.bossStage === "arena" &&
    (state.depth === 4 || (
      state.depth === 8 &&
      dependencies.finalDepthForMapCatalog(state.mapCatalogVersion) <= 8
    ))
  ) {
    const bossKind = dependencies.getBossForDepth(state.depth, state.mapCatalogVersion);
    if (bossKind === "malakar" || bossKind === "thornlord") {
      const walkable = Boolean(state.walkableVillage);
      dependencies.returnFromBossToVillage(state, bossKind, walkable);
      return { kind: walkable ? "village-walkable" : "village-marker", bossKind };
    }
  }

  if (tile === 4) {
    const bossKind = dependencies.getBossForDepth(state.depth, state.mapCatalogVersion);
    const quests = state.ashfenQuests;
    const defeated =
      bossKind === "thornlord" && quests?.thornlordDefeated === true ||
      bossKind === "reaper" && quests?.reaperDefeated === true;
    if (defeated && (bossKind === "thornlord" || bossKind === "reaper")) {
      const walkable = Boolean(state.walkableVillage);
      dependencies.returnFromBossToVillage(state, bossKind, walkable);
      return { kind: walkable ? "village-walkable" : "village-marker", bossKind };
    }
  }

  if (
    state.mapCatalogVersion >= NEW_AREA_LAYOUT_VERSION &&
    state.depth === 8 &&
    dependencies.finalDepthForMapCatalog(state.mapCatalogVersion) > 8 &&
    state.ashfenQuests?.thornlordDefeated !== true &&
    (state.deepestDepth ?? 0) < 9
  ) {
    state.msg = "THE FLOODED STAIR REMAINS SEALED";
    state.msgT = 2;
    return { kind: "boss-blocked" };
  }

  if (state.depth >= dependencies.finalDepthForMapCatalog(state.mapCatalogVersion)) {
    state.completed = true;
    return { kind: "victory" };
  }
  const previousDepth = state.depth;
  dependencies.travelToFloor(state, state.depth + 1);
  const enteredForest =
    dependencies.isWild(state.depth, state.mapCatalogVersion) &&
    !dependencies.isWild(previousDepth, state.mapCatalogVersion);
  if (enteredForest) {
    state.shake = Math.max(state.shake, 0.35);
    for (let i = 0; i < 44; i++) {
      const angle = dependencies.random() * Math.PI * 2;
      const speed = 20 + dependencies.random() * 70;
      state.particles.push({
        x: state.hero.x,
        y: state.hero.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        life: 0.5 + dependencies.random() * 0.6,
        color: dependencies.random() < 0.5 ? "#c07bff" : "#7ce06a",
      });
    }
    state.floats.push({
      x: state.hero.x,
      y: state.hero.y - 14,
      text: "WHOOSH",
      life: 1,
      color: "#c07bff",
    });
    state.msg = "THE FOREST";
    state.msgT = 2.2;
  }
  return { kind: "travel", depth: state.depth, enteredForest };
}

export function processStairTile(
  state: any,
  tile: number,
  dependencies: Parameters<typeof handleStairTile>[2] & {
    stairsUp: number;
    travelToFloor: (state: any, depth: number) => void;
  },
): StairInteractionResult {
  if (tile === dependencies.stairsUp && state.depth > 1 && state.travelArrivalIndex === -1) {
    dependencies.travelToFloor(state, state.depth - 1);
    return { kind: "travel", depth: state.depth, enteredForest: false };
  }
  if ((tile !== 2 && tile !== 4) || state.travelArrivalIndex !== -1) {
    return { kind: "none" };
  }
  return handleStairTile(state, tile, dependencies);
}
