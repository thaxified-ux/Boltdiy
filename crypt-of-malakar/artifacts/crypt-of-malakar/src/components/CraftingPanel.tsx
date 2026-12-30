import { useState } from "react";
import { getCraftingRecipeStatus, CRAFTING_RECIPES, getCraftingResources, getReforgeCandidates, canReforgeAffix, type CraftingRecipeId, type CraftedAccessorySlot } from "@/lib/crafting";
import { getSmithMaterialCommissionStatuses, type SmithMaterialCommissionId } from "@/lib/materialCommissions";
import type { AshfenQuestProgress } from "@/lib/ashfenVillage";
import { CLASS_ACCESSORY_CATALOG, CLASS_BOOT_CATALOG, CLASS_GLOVE_CATALOG } from "@/lib/inventory/itemGeneration";
import { getItemDisplayName } from "@/lib/inventory/itemNames";
import type { PlayerClassId } from "@/lib/playerClasses";
import type { InventoryHero, InventoryItem } from "@/lib/inventory/types";
import type { GearAffixId } from "@/lib/gearAffixes";
import { RARITY_COLOR, RARITY_LABEL } from "@/lib/rarityColors";
import { ItemIcon } from "./itemIcons";

type CraftingPanelProps = {
  hero: InventoryHero;
  classId: PlayerClassId;
  depth: number;
  questProgress: AshfenQuestProgress;
  onCraft: (recipeId: CraftingRecipeId, slot?: CraftedAccessorySlot) => void;
  onReforge: (uid: number, affix: GearAffixId) => void;
  onAcceptCommission: (id: SmithMaterialCommissionId) => void;
  onTurnInCommission: (id: SmithMaterialCommissionId) => void;
  onClose: () => void;
};

function previewItem(
  recipeId: CraftingRecipeId,
  classId: PlayerClassId,
  slot: CraftedAccessorySlot,
): InventoryItem {
  if (recipeId === "ironskin-tonic" || recipeId === "fury-brew" || recipeId === "swiftstep-elixir") {
    const name = recipeId === "ironskin-tonic"
      ? "Ironskin Tonic"
      : recipeId === "fury-brew"
        ? "Fury Brew"
        : "Swiftstep Elixir";
    return { uid: -1, slot: "consumable", kind: "consumable", name, base: name, rarity: "common", atk: 0, def: 0, hp: 0 };
  }
  const area = recipeId === "wilds-accessory" || recipeId === "warden-charm" ? "wilds" : "crypt";
  const name = slot === "boots"
    ? CLASS_BOOT_CATALOG.find((item) => item.classId === classId && item.area === area)?.name ?? "Worn Boots"
    : slot === "gloves"
      ? CLASS_GLOVE_CATALOG.find((item) => item.classId === classId && item.area === area)?.name ?? "Gloves"
      : CLASS_ACCESSORY_CATALOG.find((item) => item.classId === classId && item.slot === "ring")?.name ?? "Tarnished Band";
  return {
    uid: -1,
    slot,
    name,
    base: name,
    rarity: recipeId === "crypt-accessory" ? "magic" : recipeId === "warden-charm" ? "epic" : "rare",
    atk: 0,
    def: 0,
    hp: 0,
    classId,
  };
}

export function CraftingPanel({
  hero,
  classId,
  depth,
  questProgress,
  onCraft,
  onReforge,
  onAcceptCommission,
  onTurnInCommission,
  onClose,
}: CraftingPanelProps) {
  const [page, setPage] = useState<"recipes" | "reforge" | "commissions">("recipes");
  const [accessorySlot, setAccessorySlot] = useState<CraftedAccessorySlot>("boots");
  const [selectedUid, setSelectedUid] = useState<number | null>(null);
  const [selectedAffix, setSelectedAffix] = useState<GearAffixId | null>(null);
  const resources = getCraftingResources(hero);
  const unlockedRecipeIds = questProgress.unlockedCraftingRecipeIds;
  const commissions = getSmithMaterialCommissionStatuses(questProgress, resources.materials);
  const reforgeCandidates = getReforgeCandidates(hero);
  const selectedCandidate = reforgeCandidates.find(({ item }) => item.uid === selectedUid);
  const selectedCanReforge = Boolean(
    selectedCandidate && selectedAffix && canReforgeAffix(hero, selectedUid!, selectedAffix),
  );

  return (
    <div
      className="absolute inset-0 z-[145] flex items-center justify-center bg-black/85 p-[2%]"
      role="dialog"
      aria-modal="true"
      aria-label="Crafting bench"
      data-testid="crafting-bench-panel"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <section className="gba-panel flex h-full min-h-0 w-full max-w-[235px] flex-col border border-[color:var(--color-gold)] bg-[#100a07] p-1">
        <header className="flex shrink-0 items-center justify-between gap-1 border-b border-[color:var(--color-gold)] pb-1">
          <h2 className="min-w-0 truncate font-pixel text-[9px] text-[color:var(--color-gold)]">
            {page === "recipes" ? "CRAFTING BENCH" : page === "reforge" ? "REFORGE AFFIX" : "SMITH'S COMMISSIONS"}
          </h2>
          <div className="shrink-0 font-pixel text-[7px] text-[color:var(--color-gold)]">
            {hero.gold}G
          </div>
          <button type="button" onClick={onClose} className="gba-panel shrink-0 px-1 py-1 font-pixel text-[7px]">
            CLOSE
          </button>
        </header>

        <nav className="flex shrink-0 gap-1 py-1">
          <button
            type="button"
            aria-pressed={page === "recipes"}
            onClick={() => setPage("recipes")}
            className={`gba-panel flex-1 px-1 py-1 font-pixel text-[7px] ${page === "recipes" ? "text-[color:var(--color-gold)]" : "text-muted-foreground"}`}
          >
            RECIPES
          </button>
          <button
            type="button"
            aria-pressed={page === "commissions"}
            onClick={() => setPage("commissions")}
            className={`gba-panel flex-1 px-1 py-1 font-pixel text-[6px] ${page === "commissions" ? "text-[color:var(--color-gold)]" : "text-muted-foreground"}`}
          >
            JOBS
          </button>
          <button
            type="button"
            aria-pressed={page === "reforge"}
            onClick={() => setPage("reforge")}
            className={`gba-panel flex-1 px-1 py-1 font-pixel text-[6px] ${page === "reforge" ? "text-[color:var(--color-gold)]" : "text-muted-foreground"}`}
          >
            REFORGE
          </button>
        </nav>

        {page === "recipes" ? (
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-[2px]" data-testid="crafting-recipe-list">
            {CRAFTING_RECIPES.map((recipe) => {
              const isAccessory = recipe.result === "accessory";
              const preview = previewItem(recipe.id, classId, accessorySlot);
              const status = getCraftingRecipeStatus(hero, recipe.id, unlockedRecipeIds);
              const needs = Object.entries(recipe.materials).map(([name, need]) => {
                const have = resources.materials[name] ?? 0;
                return { name, need, have, enough: have >= need };
              });
              return (
                <article
                  key={recipe.id}
                  className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-1 border border-[#594224] bg-[#100a07]/90 p-1"
                  data-testid={`crafting-recipe-${recipe.id}`}
                >
                  <ItemIcon item={preview} size={22} tint={preview.rarity === "rare" ? "#ffd24a" : preview.rarity === "epic" ? "#d28cff" : undefined} />
                  <div className="min-w-0">
                    <div className="truncate font-pixel text-[7px] text-[color:var(--color-bone)]">
                      {recipe.name}
                      {isAccessory && recipe.rarity && (
                        <span style={{ color: RARITY_COLOR[recipe.rarity] }}>
                          {" · "}{RARITY_LABEL[recipe.rarity]}
                        </span>
                      )}
                    </div>
                    {isAccessory && (
                      <select
                        aria-label={`${recipe.name} slot`}
                        value={accessorySlot}
                        onChange={(event) => setAccessorySlot(event.target.value as CraftedAccessorySlot)}
                        className="mt-[2px] w-full border border-[#594224] bg-[#170d07] px-1 py-[2px] font-pixel text-[6px] text-[color:var(--color-bone)]"
                      >
                        <option value="boots">BOOTS</option>
                        <option value="gloves">GLOVES</option>
                        <option value="ring">RING</option>
                      </select>
                    )}
                    <div className="mt-[2px] flex flex-wrap gap-x-1 font-pixel text-[5px] leading-tight">
                      {needs.map(({ name, need, have, enough }) => (
                        <span key={name} className={enough ? "text-[#a8c17b]" : "text-[#e16c61]"}>
                          {name} {have}/{need}
                        </span>
                      ))}
                    </div>
                    <div className="font-pixel text-[5px] text-[color:var(--color-gold)]">
                      COST {recipe.gold}G
                    </div>
                    {status.reason === "locked" && (
                      <div className="font-pixel text-[5px] leading-tight text-[#e16c61]">
                        COMPLETE WARDEN'S HUNT TO UNLOCK
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid={`craft-${recipe.id}`}
                    disabled={!status.canCraft}
                    onClick={() => onCraft(recipe.id, isAccessory ? accessorySlot : undefined)}
                    className="gba-panel self-center px-1 py-2 font-pixel text-[6px] text-[color:var(--color-gold)] disabled:cursor-not-allowed disabled:opacity-35"
                    title={
                      status.reason === "gold" ? "Not enough gold"
                        : status.reason === "bag" ? "Make room in the bag"
                          : status.reason === "locked" ? "Complete Warden's Hunt to unlock"
                          : status.reason === "materials" ? "Missing materials"
                            : `Craft ${recipe.name}`
                    }
                  >
                    CRAFT
                  </button>
                </article>
              );
            })}
          </div>
        ) : page === "reforge" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-1">
            <p className="shrink-0 font-pixel text-[6px] leading-tight text-[color:var(--color-muted-foreground)]">
              3 WISP ESSENCE · 1 OGRE HIDE · 100G
            </p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-[2px]" data-testid="reforge-item-list">
              {reforgeCandidates.length === 0 && (
                <p className="p-2 text-center font-pixel text-[7px] text-muted-foreground">
                  NO GEAR WITH AFFIXES TO REFORGE
                </p>
              )}
              {reforgeCandidates.map(({ item, affixes, equipped }) => (
                <article
                  key={item.uid}
                  className={`border p-1 ${selectedUid === item.uid ? "border-[color:var(--color-gold)] bg-[#2a1a0d]" : "border-[#594224]"}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUid(item.uid);
                      setSelectedAffix(null);
                    }}
                    className="flex w-full items-center gap-1 text-left"
                  >
                    <ItemIcon item={item} size={19} />
                    <span className="min-w-0 flex-1 truncate font-pixel text-[7px] text-[color:var(--color-bone)]">
                      {getItemDisplayName(item)}{equipped ? " · EQUIPPED" : ""}
                    </span>
                  </button>
                  {selectedUid === item.uid && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {affixes.map((affix) => (
                        <button
                          type="button"
                          key={affix}
                          aria-pressed={selectedAffix === affix}
                          onClick={() => setSelectedAffix(affix)}
                          className={`gba-panel px-1 py-[2px] font-pixel text-[6px] ${selectedAffix === affix ? "text-[color:var(--color-gold)]" : "text-[color:var(--color-bone)]"}`}
                        >
                          {affix.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
            <button
              type="button"
              data-testid="craft-reforge-affix"
              disabled={!selectedCanReforge}
              onClick={() => {
                if (selectedUid === null || !selectedAffix) return;
                onReforge(selectedUid, selectedAffix);
                setSelectedUid(null);
                setSelectedAffix(null);
              }}
              className="gba-panel shrink-0 px-1 py-2 font-pixel text-[7px] text-[color:var(--color-gold)] disabled:opacity-35"
            >
              REFORGE {selectedAffix ? selectedAffix.toUpperCase() : "SELECT AFFIX"}
            </button>
            {selectedCandidate && selectedAffix && !selectedCanReforge && (
              <span className="shrink-0 text-center font-pixel text-[5px] text-[#e16c61]">
                NEED 3 WISP ESSENCE, 1 OGRE HIDE AND 100G
              </span>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-[2px]" data-testid="smith-commission-list">
            {commissions.map((commission) => {
              const buttonLabel = commission.claimed
                ? "DONE"
                : commission.accepted
                  ? commission.canTurnIn ? "TURN IN" : "GATHER"
                  : commission.available ? "ACCEPT" : "LOCKED";
              const buttonAction = commission.accepted
                ? () => onTurnInCommission(commission.id)
                : () => onAcceptCommission(commission.id);
              const disabled = commission.claimed ||
                (!commission.accepted && !commission.available) ||
                (commission.accepted && !commission.canTurnIn);
              return (
                <article
                  key={commission.id}
                  data-testid={`smith-commission-${commission.id}`}
                  className="border border-[#594224] bg-[#100a07]/90 p-1"
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <h3 className="truncate font-pixel text-[7px] text-[color:var(--color-gold)]">
                        {commission.title}
                      </h3>
                      <p className="font-pixel text-[5px] leading-tight text-[color:var(--color-bone)]">
                        {commission.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`smith-commission-action-${commission.id}`}
                      disabled={disabled}
                      onClick={buttonAction}
                      className="gba-panel shrink-0 px-1 py-1 font-pixel text-[5px] text-[color:var(--color-gold)] disabled:opacity-40"
                    >
                      {buttonLabel}
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-1 font-pixel text-[5px] leading-tight">
                    {commission.requirements.map(({ name, have, need }) => (
                      <span key={name} className={have >= need ? "text-[#a8c17b]" : "text-[#e16c61]"}>
                        {name} {Math.min(have, need)}/{need}
                      </span>
                    ))}
                  </div>
                  <div className="mt-[2px] font-pixel text-[5px] text-[color:var(--color-muted-foreground)]">
                    REWARD: {commission.reward}
                    {!commission.available && !commission.accepted && !commission.claimed && commission.stage === "wilds"
                      ? " · REACH THE WILDS FIRST"
                      : ""}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <footer className="mt-1 shrink-0 border-t border-[#594224] pt-1 font-pixel text-[5px] text-[color:var(--color-muted-foreground)]">
          MATERIALS IN BAG · DEPTH {depth}
        </footer>
      </section>
    </div>
  );
}
