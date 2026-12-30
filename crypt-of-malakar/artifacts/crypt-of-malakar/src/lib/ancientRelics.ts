import {
  getFinalDepthForLayout,
  getRelicPuzzleDepths,
  isNewAreaLayout,
  NEW_AREA_LAYOUT_VERSION,
} from "./areaDefinitions";

/** Relic pickup depths retained for legacy save migration. */
export const RELIC_DEPTHS = [2, 4, 5, 6] as const;

type RelicSave = {
  ancientRelics?: number;
  malakarGateOpen?: boolean;
  claimedPuzzleRewards?: number[];
  depth: number;
  deepestDepth?: number;
  mapCatalogVersion?: number;
};

export function restoreRelicProgress(
  save: RelicSave | null,
  mapCatalogVersion = save?.mapCatalogVersion ?? 0,
) {
  // Old pickups only paid gold. Credit those recorded claims once, then persist
  // an explicit balance so spending a key never gets undone on Continue.
  const relicDepths = getRelicPuzzleDepths(mapCatalogVersion);
  const legacyClaims = new Set(
    save?.claimedPuzzleRewards?.filter((depth) =>
      relicDepths.includes(depth),
    ) ?? [],
  );
  const balance = save?.ancientRelics;
  return {
    ancientRelics: balance === undefined
      ? legacyClaims.size
      : Number.isSafeInteger(balance) && balance >= 0 ? balance : 0,
    // Don't interrupt an encounter or re-lock a route reached by an older run.
    malakarGateOpen: save?.malakarGateOpen ??
      (!!save && Math.max(save.depth, save.deepestDepth ?? 0) >=
        (isNewAreaLayout(mapCatalogVersion)
          ? Math.min(5, getFinalDepthForLayout(mapCatalogVersion) - 3)
          : 6)),
  };
}

export function spendRelicAtMalakarGate(state: {
  ancientRelics: number;
  malakarGateOpen: boolean;
}) {
  if (state.malakarGateOpen || state.ancientRelics < 1) return false;
  state.ancientRelics--;
  state.malakarGateOpen = true;
  return true;
}
