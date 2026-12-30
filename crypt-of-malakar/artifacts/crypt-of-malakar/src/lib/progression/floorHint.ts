import { TELEPORT_PIT_LAYOUT_VERSION } from "../areaDefinitions";

export function getBottomFloorHint(depth: number, mapCatalogVersion: number) {
  if (mapCatalogVersion >= TELEPORT_PIT_LAYOUT_VERSION && depth === 3) {
    return "Use a relic on the pit to reach the boss.";
  }
  if (mapCatalogVersion >= TELEPORT_PIT_LAYOUT_VERSION && depth === 7) {
    return "Open the rot pit to reach the boss.";
  }
  if (mapCatalogVersion >= TELEPORT_PIT_LAYOUT_VERSION && depth === 4) {
    return "Defeat Malakar to reach the Wilds.";
  }
  if (mapCatalogVersion >= TELEPORT_PIT_LAYOUT_VERSION && depth === 8) {
    return "Defeat the Thornlord to enter the Drowned Cathedral.";
  }
  return "Stairs ↑ return · ↓ descend. Forgotten loot stays on its floor.";
}
