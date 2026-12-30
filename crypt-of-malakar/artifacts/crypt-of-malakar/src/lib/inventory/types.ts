import type { GearAffixId } from "../gearAffixes";
import type { PlayerClassId } from "../playerClasses";

export type EquipmentSlot =
  | "weapon"
  | "armor"
  | "helmet"
  | "amulet"
  | "ring"
  | "boots"
  | "gloves";
export type ItemSlot = EquipmentSlot | "material" | "consumable";
export type Rarity = "common" | "magic" | "rare" | "epic" | "legendary";
export type BackpackSortMode = "slot" | "rarity" | "strongest";

export type InventoryItem = {
  uid: number;
  slot: ItemSlot;
  kind?: "material" | "consumable";
  count?: number;
  sellPrice?: number;
  name: string;
  base?: string;
  rarity: Rarity;
  atk: number;
  def: number;
  hp: number;
  mp?: number;
  critChance?: number;
  classId?: PlayerClassId;
  affixes?: GearAffixId[];
  isNew?: boolean;
};

export type LootDrop = {
  id: number;
  x: number;
  y: number;
  kind: "gold" | "hp" | "mp" | "item" | "relic" | "seal";
  amount: number;
  bob: number;
  puzzleDepth?: number;
  item?: InventoryItem;
};

export type InventoryHero = {
  gold: number;
  bag: InventoryItem[];
  equip: Record<EquipmentSlot, InventoryItem | null>;
  potHp?: number;
  potMp?: number;
};
