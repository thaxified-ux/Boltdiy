import { CONSUMABLE_CATALOG, type ConsumableId } from "./itemGeneration";
import type { InventoryItem } from "./types";

export type ConsumableEffect = "defense" | "attack" | "speed";
export type ConsumableBuffs = Partial<Record<ConsumableEffect, number>>;

export type ConsumableHero = {
  bag: InventoryItem[];
  quickConsumableUid?: number | null;
  consumableBuffs?: ConsumableBuffs;
};

function consumableId(item: InventoryItem): ConsumableId | null {
  const name = item.base ?? item.name;
  return name in CONSUMABLE_CATALOG ? name as ConsumableId : null;
}

export function isConsumableItem(item: InventoryItem | null | undefined): item is InventoryItem {
  return Boolean(item && item.kind === "consumable" && item.slot === "consumable");
}

export function setQuickConsumable(hero: ConsumableHero, uid: number): boolean {
  const item = hero.bag.find((candidate) => candidate.uid === uid);
  if (!isConsumableItem(item)) return false;
  hero.quickConsumableUid = uid;
  return true;
}

export function getQuickConsumable(hero: ConsumableHero): InventoryItem | null {
  const item = hero.bag.find((candidate) => candidate.uid === hero.quickConsumableUid);
  if (isConsumableItem(item)) return item;
  hero.quickConsumableUid = null;
  return null;
}

export function useConsumable(hero: ConsumableHero, uid: number): ConsumableId | null {
  const index = hero.bag.findIndex((candidate) => candidate.uid === uid);
  const item = hero.bag[index];
  if (index < 0 || !isConsumableItem(item)) return null;
  const id = consumableId(item);
  if (!id) return null;
  const definition = CONSUMABLE_CATALOG[id];
  hero.consumableBuffs ??= {};
  hero.consumableBuffs[definition.effect] = definition.duration;
  const count = Math.max(1, Math.floor(item.count ?? 1));
  if (count > 1) item.count = count - 1;
  else {
    hero.bag.splice(index, 1);
    if (hero.quickConsumableUid === uid) hero.quickConsumableUid = null;
  }
  return id;
}

export function useQuickConsumable(hero: ConsumableHero): ConsumableId | null {
  const item = getQuickConsumable(hero);
  return item ? useConsumable(hero, item.uid) : null;
}

export function tickConsumableBuffs(hero: ConsumableHero, dt: number): void {
  if (!(dt > 0) || !hero.consumableBuffs) return;
  for (const effect of ["defense", "attack", "speed"] as const) {
    const remaining = hero.consumableBuffs[effect];
    if (typeof remaining !== "number") continue;
    const next = Math.max(0, remaining - dt);
    if (next === 0) delete hero.consumableBuffs[effect];
    else hero.consumableBuffs[effect] = next;
  }
}

export function clearConsumableBuffs(hero: ConsumableHero): void {
  hero.consumableBuffs = {};
}

