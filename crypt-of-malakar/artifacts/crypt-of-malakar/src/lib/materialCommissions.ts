import { BAG_CAPACITY } from "./gearComparison";
import {
  normalizeAshfenQuestProgress,
  type AshfenQuestEntry,
  type AshfenQuestProgress,
} from "./ashfenVillage";
import { rollItem } from "./inventory/itemGeneration";
import type { InventoryHero, InventoryItem } from "./inventory/types";
import type { PlayerClassId } from "./playerClasses";

export type SmithMaterialCommissionId = "smith-grave-salvage" | "smith-wilds-hunt";
export const WARDEN_CHARM_RECIPE_ID = "warden-charm" as const;

export type SmithMaterialCommission = {
  id: SmithMaterialCommissionId;
  title: string;
  detail: string;
  materials: Readonly<Record<string, number>>;
  reward: string;
  stage: "crypt" | "wilds";
};

export const SMITH_MATERIAL_COMMISSIONS: readonly SmithMaterialCommission[] = [
  {
    id: "smith-grave-salvage",
    title: "Grave Salvage",
    detail: "Bring Brannoch bone dust and slime gel from the Crypt.",
    materials: { "Bone Dust": 4, "Slime Gel": 3 },
    reward: "One guaranteed rare class item",
    stage: "crypt",
  },
  {
    id: "smith-wilds-hunt",
    title: "Warden's Hunt",
    detail: "Bring Brannoch trophies from the deeper Wilds.",
    materials: {
      "Goblin Tooth": 4,
      "Wolf Fang": 3,
      "Boar Tusk": 2,
      "Wisp Essence": 1,
    },
    reward: "Unlock the Warden's Charm recipe",
    stage: "wilds",
  },
];

export type SmithMaterialCommissionStatus = SmithMaterialCommission & {
  available: boolean;
  accepted: boolean;
  claimed: boolean;
  canTurnIn: boolean;
  requirements: Array<{ name: string; need: number; have: number }>;
};

export function getSmithMaterialCommissionStatuses(
  progressValue: AshfenQuestProgress,
  materials: Readonly<Record<string, number>>,
): SmithMaterialCommissionStatus[] {
  const progress = normalizeAshfenQuestProgress(progressValue);
  return SMITH_MATERIAL_COMMISSIONS.map((commission, index) => {
    const accepted = progress.acceptedQuestIds.includes(commission.id);
    const claimed = progress.claimedMaterialCommissionIds.includes(commission.id);
    const previousComplete = index === 0 ||
      progress.claimedMaterialCommissionIds.includes(SMITH_MATERIAL_COMMISSIONS[index - 1]!.id);
    const available = !claimed &&
      previousComplete &&
      (commission.stage !== "wilds" || progress.wildsReached);
    const requirements = Object.entries(commission.materials).map(([name, need]) => ({
      name,
      need,
      have: Math.max(0, Math.floor(materials[name] ?? 0)),
    }));
    const canTurnIn = accepted && !claimed && requirements.every(({ have, need }) => have >= need);
    return { ...commission, available, accepted, claimed, canTurnIn, requirements };
  });
}

export function getSmithMaterialCommissionQuestEntries(
  progress: AshfenQuestProgress,
  materials: Readonly<Record<string, number>>,
): AshfenQuestEntry[] {
  return getSmithMaterialCommissionStatuses(progress, materials)
    .filter((commission) => commission.accepted || commission.claimed)
    .map((commission) => ({
      id: commission.id,
      title: commission.title,
      detail: `${commission.detail} ${commission.requirements
        .map(({ name, have, need }) => `${name} ${Math.min(have, need)}/${need}`)
        .join(" · ")}`,
      complete: commission.claimed || commission.canTurnIn,
      claimed: commission.claimed,
      reward: commission.reward,
      offerNpc: "smith",
      turnInAtSmith: true,
    }));
}

export function acceptSmithMaterialCommission(
  progressValue: AshfenQuestProgress,
  id: string,
): AshfenQuestProgress | null {
  const progress = normalizeAshfenQuestProgress(progressValue);
  const commission = getSmithMaterialCommissionStatuses(progress, {}).find((entry) => entry.id === id);
  if (!commission?.available || commission.accepted) return null;
  progress.acceptedQuestIds = [...new Set([...progress.acceptedQuestIds, commission.id])];
  return progress;
}

function consumeRequiredMaterials(
  bag: InventoryItem[],
  required: Readonly<Record<string, number>>,
) {
  for (const [name, needed] of Object.entries(required)) {
    let remaining = needed;
    for (const item of bag) {
      if (
        remaining <= 0 ||
        (item.kind !== "material" && item.slot !== "material") ||
        (item.base ?? item.name) !== name
      ) continue;
      const count = Math.max(1, Math.floor(item.count ?? 1));
      const consumed = Math.min(count, remaining);
      item.count = count - consumed;
      remaining -= consumed;
    }
  }
  for (let index = bag.length - 1; index >= 0; index -= 1) {
    const item = bag[index]!;
    if ((item.kind === "material" || item.slot === "material") && (item.count ?? 0) <= 0) {
      bag.splice(index, 1);
    }
  }
}

export type TurnInSmithCommissionResult =
  | { ok: true; progress: AshfenQuestProgress; reward: "gear"; item: InventoryItem }
  | { ok: true; progress: AshfenQuestProgress; reward: "recipe"; recipeId: typeof WARDEN_CHARM_RECIPE_ID }
  | { ok: false; reason: "unavailable" | "materials" | "bag" };

export function turnInSmithMaterialCommission(input: {
  id: SmithMaterialCommissionId;
  progress: AshfenQuestProgress;
  hero: InventoryHero;
  depth: number;
  classId: PlayerClassId;
  mapCatalogVersion?: number;
  random?: () => number;
}): TurnInSmithCommissionResult {
  const progress = normalizeAshfenQuestProgress(input.progress);
  const materials: Record<string, number> = {};
  for (const item of input.hero.bag) {
    if (item.kind !== "material" && item.slot !== "material") continue;
    const name = item.base ?? item.name;
    materials[name] = (materials[name] ?? 0) + Math.max(1, Math.floor(item.count ?? 1));
  }
  const commission = getSmithMaterialCommissionStatuses(progress, materials)
    .find((entry) => entry.id === input.id && entry.accepted && !entry.claimed);
  if (!commission) return { ok: false, reason: "unavailable" };
  if (!commission.canTurnIn) return { ok: false, reason: "materials" };

  const nextBag = input.hero.bag.map((item) => ({ ...item }));
  consumeRequiredMaterials(nextBag, commission.materials);
  let rewardItem: InventoryItem | null = null;
  if (commission.id === "smith-grave-salvage") {
    if (nextBag.length >= BAG_CAPACITY) return { ok: false, reason: "bag" };
    rewardItem = rollItem(
      input.depth,
      input.random ?? Math.random,
      input.classId,
      "rare",
      input.mapCatalogVersion,
    );
    nextBag.push(rewardItem);
  }

  progress.claimedMaterialCommissionIds = [
    ...new Set([...progress.claimedMaterialCommissionIds, commission.id]),
  ];
  if (commission.id === "smith-wilds-hunt") {
    progress.unlockedCraftingRecipeIds = [
      ...new Set([...progress.unlockedCraftingRecipeIds, WARDEN_CHARM_RECIPE_ID]),
    ];
  }
  input.hero.bag = nextBag;
  return rewardItem
    ? { ok: true, progress, reward: "gear", item: rewardItem }
    : { ok: true, progress, reward: "recipe", recipeId: WARDEN_CHARM_RECIPE_ID };
}
