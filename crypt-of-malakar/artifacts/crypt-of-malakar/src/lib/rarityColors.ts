import type { Rarity } from "./inventory/types";

export const RARITY_LABEL: Record<Rarity, string> = {
  common: "Common",
  magic: "Magic",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#9d9d9d",
  magic: "#4fd14f",
  rare: "#3d8bff",
  epic: "#b25cff",
  legendary: "#ff8a1e",
};

/** Preserves the existing painted item-icon tint; rarity frames use RARITY_COLOR. */
export const RARITY_ICON_TINT: Record<Rarity, string> = {
  common: "#cfc3a6",
  magic: "#6ea8ff",
  rare: "#ffd24a",
  epic: "#c07bff",
  legendary: "#ff8a42",
};

export const RARITIES: readonly Rarity[] = [
  "common",
  "magic",
  "rare",
  "epic",
  "legendary",
];

export function rarityFromLabel(label: string): Rarity | null {
  const normalized = label.trim().toLowerCase();
  return RARITIES.find((rarity) => RARITY_LABEL[rarity].toLowerCase() === normalized) ?? null;
}
