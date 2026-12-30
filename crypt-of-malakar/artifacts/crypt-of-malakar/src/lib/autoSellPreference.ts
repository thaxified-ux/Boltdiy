export const AUTO_SELL_STORAGE_KEY = "crypt-of-malakar-auto-sell-v1";

export type AutoSellStorage = Pick<Storage, "getItem" | "setItem">;

function getDefaultStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadAutoSellPreference(storage: AutoSellStorage | null = getDefaultStorage()) {
  try {
    const saved = storage?.getItem(AUTO_SELL_STORAGE_KEY);
    return saved === null || saved === undefined ? true : saved === "true";
  } catch {
    return true;
  }
}

export function saveAutoSellPreference(
  enabled: boolean,
  storage: AutoSellStorage | null = getDefaultStorage(),
) {
  try {
    storage?.setItem(AUTO_SELL_STORAGE_KEY, String(enabled));
  } catch {
    // A blocked or full localStorage must not prevent the game from running.
  }
}
