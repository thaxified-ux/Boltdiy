import {
  maySpawnSavageChampion,
  type ChampionAffix,
} from "../combatBalance";
import type { Enemy } from "./types";

export const CHAMPION_AFFIXES: readonly ChampionAffix[] = [
  "SAVAGE",
  "SWIFT",
  "ARMORED",
  "CURSED",
];

export function rollAnyChampionAffix(random: () => number): ChampionAffix {
  return CHAMPION_AFFIXES[Math.floor(random() * CHAMPION_AFFIXES.length)];
}

export function rollFloorChampionAffix(
  depth: number,
  mapCatalogVersion: number,
  random: () => number,
  floorEnemies: readonly Enemy[],
): ChampionAffix {
  const savageAlreadySpawned = floorEnemies.some((enemy) => enemy.elite === "SAVAGE");
  const available = maySpawnSavageChampion(
    depth,
    mapCatalogVersion,
    savageAlreadySpawned,
  )
    ? CHAMPION_AFFIXES
    : CHAMPION_AFFIXES.filter((affix) => affix !== "SAVAGE");
  return available[Math.floor(random() * available.length)];
}
