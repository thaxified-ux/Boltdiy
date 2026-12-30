import { useLayoutEffect, useRef, useState } from "react";
import type {
  KeyboardEventHandler,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  Ref,
} from "react";
import { BAG_CAPACITY } from "@/lib/gearComparison";
import { uniqueGearEffect, type GearAffixId } from "@/lib/gearAffixes";
import { getItemDisplayName } from "@/lib/inventory/itemNames";
import { RARITY_COLOR, RARITY_ICON_TINT, RARITY_LABEL } from "@/lib/rarityColors";
import type {
  BackpackSortMode,
  EquipmentSlot,
  InventoryItem,
  Rarity,
} from "@/lib/inventory/types";
import { ItemIcon } from "./itemIcons";
import { SmithPanel } from "./SmithPanel";
import { getLegendaryDefinition } from "@/lib/legendaryItems";
import { planBackpackBulkSale } from "@/lib/inventory/bagActions";

export type BagDrag = {
  item: InventoryItem;
  from: "bag" | EquipmentSlot;
  x: number;
  y: number;
};

type ComparisonStat = {
  id: string;
  label: string;
  value: number;
  difference: number;
};

type BagVerdict = "NEW SLOT" | "MIXED" | "BETTER" | "WORSE" | "EVEN" | null;

type BagPanelProps = {
  hero: {
    bag: InventoryItem[];
    equip: Record<EquipmentSlot, InventoryItem | null>;
    gold: number;
    hp: number;
  };
  autoSellEnabled: boolean;
  onToggleAutoSell: () => void;
  onBulkSell: (belowRarity: Rarity) => void;
  onEquipBest: () => void;
  bestGearCount: number;
  closeButtonRef: Ref<HTMLButtonElement>;
  inMerchant: boolean;
  onClose: () => void;
  onCloseKeyDown: KeyboardEventHandler<HTMLButtonElement>;
  drag: BagDrag | null;
  onBeginDrag: (
    event: ReactPointerEvent<HTMLElement>,
    item: InventoryItem,
    from: "bag" | EquipmentSlot,
  ) => void;
  onEquipSelected: () => void;
  onUseConsumable: (uid: number) => void;
  onSetQuickConsumable: (uid: number) => void;
  quickConsumableUid: number | null;
  onUnequip: (slot: EquipmentSlot) => void;
  onSort: (mode: BackpackSortMode) => void;
  selectedBagUid: number | null;
  onSelectItem: (uid: number) => void;
  attack: number;
  defense: number;
  maxHp: number;
  gearLuckBar: ReactNode;
  selectedBagItem?: InventoryItem;
  selectedBagCanReroll: boolean;
  selectedRerollCost: number;
  onRerollAffixes: () => void;
  selectedBagAffixes: Array<{
    id: GearAffixId;
    name: string;
    description: string;
  }>;
  selectedEquippedItem: InventoryItem | null;
  selectedGearStats: ComparisonStat[];
  selectedGearVerdict: BagVerdict;
};

export function BagPanel({
  hero,
  autoSellEnabled,
  onToggleAutoSell,
  onBulkSell,
  onEquipBest,
  bestGearCount,
  closeButtonRef,
  inMerchant,
  onClose,
  onCloseKeyDown,
  drag,
  onBeginDrag,
  onEquipSelected,
  onUseConsumable,
  onSetQuickConsumable,
  quickConsumableUid,
  onUnequip,
  onSort,
  selectedBagUid,
  onSelectItem,
  attack,
  defense,
  maxHp,
  gearLuckBar,
  selectedBagItem,
  selectedBagCanReroll,
  selectedRerollCost,
  onRerollAffixes,
  selectedBagAffixes,
  selectedEquippedItem,
  selectedGearStats,
  selectedGearVerdict,
}: BagPanelProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [dragPosition, setDragPosition] = useState({ left: 0, top: 0 });
  const [bulkSellOpen, setBulkSellOpen] = useState(false);
  const [bulkSellBelow, setBulkSellBelow] = useState<Rarity>("rare");
  const bulkSalePlan = planBackpackBulkSale(hero.bag, bulkSellBelow);
  const selectedUniqueEffect = selectedBagItem
    ? uniqueGearEffect(selectedBagItem) ?? getLegendaryDefinition(selectedBagItem)?.effect
    : undefined;
  const selectedItemIsEquipped = Boolean(
    selectedBagItem &&
    selectedBagItem.slot !== "consumable" &&
    selectedBagItem.slot !== "material" &&
    hero.equip[selectedBagItem.slot]?.uid === selectedBagItem.uid,
  );
  const selectedBonus = selectedBagItem?.kind === "material" || selectedBagItem?.kind === "consumable"
    ? `STACK ×${selectedBagItem.count ?? 1} · ${selectedBagItem.sellPrice ?? 0}G EACH`
    : selectedBagItem
    ? [
        selectedBagItem.atk > 0 ? `ATK +${selectedBagItem.atk}` : "",
        selectedBagItem.def > 0 ? `DEF +${selectedBagItem.def}` : "",
        selectedBagItem.hp > 0 ? `HP +${selectedBagItem.hp}` : "",
      (selectedBagItem.mp ?? 0) > 0 ? `MP +${selectedBagItem.mp}` : "",
      (selectedBagItem.critChance ?? 0) > 0
        ? `CRIT +${Math.round((selectedBagItem.critChance ?? 0) * 100)}%`
        : "",
      ].filter(Boolean).join(" / ") || "NO STAT BONUS"
    : "";

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell || !drag) return;
    const bounds = shell.getBoundingClientRect();
    setDragPosition({
      left: Math.max(0, Math.min(bounds.width - 72, drag.x - bounds.left + 8)),
      top: Math.max(0, Math.min(bounds.height - 44, drag.y - bounds.top + 8)),
    });
  }, [drag]);

  return (
    <div
      ref={shellRef}
      className="inventory-gba-shell absolute inset-[2%] z-20 flex flex-col select-none"
      data-testid="inventory-panel"
      onClick={(e) => e.stopPropagation()}
    >
      <header className="inventory-gba-title flex shrink-0 items-center justify-between">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="font-pixel text-[color:var(--color-gold)]">BAG</span>
          <span className="font-pixel text-muted-foreground">
            {hero.bag.length}/{BAG_CAPACITY}
          </span>
        </div>
        <div className="inventory-gba-toggle-group flex min-w-0 flex-1 items-center justify-evenly gap-[2px]">
          <button
            type="button"
            aria-label={`AUTO-SELL: ${autoSellEnabled ? "ON" : "OFF"}`}
            aria-pressed={autoSellEnabled}
            onClick={onToggleAutoSell}
            className={`inventory-gba-button font-pixel ${
              autoSellEnabled ? "text-emerald-400" : "text-muted-foreground"
            }`}
          >
            <span className="inventory-gba-toggle-full">
              AUTO-SELL: {autoSellEnabled ? "ON" : "OFF"}
            </span>
            <span className="inventory-gba-toggle-short" aria-hidden="true">SELL</span>
          </button>
          <button
            type="button"
            aria-label={`Equip best gear${bestGearCount ? ` (${bestGearCount} upgrades)` : ""}`}
            title="Equip the best available upgrade in each slot"
            onClick={onEquipBest}
            disabled={bestGearCount === 0}
            data-testid="inventory-equip-best"
            className="inventory-gba-button font-pixel text-[#7ce06a] disabled:opacity-40"
          >
            <span className="inventory-gba-toggle-full">EQUIP BEST</span>
            <span className="inventory-gba-toggle-short" aria-hidden="true">BEST</span>
          </button>
          <button
            type="button"
            aria-label="Sell bag gear below a chosen rarity"
            title="Sell several low-rarity items"
            onClick={() => setBulkSellOpen(true)}
            data-testid="inventory-bulk-sell-open"
            className="inventory-gba-button font-pixel text-[#f0c36b]"
          >
            <span className="inventory-gba-toggle-full">SELL LOW RARITY</span>
            <span className="inventory-gba-toggle-short" aria-hidden="true">SELL LOW</span>
          </button>
        </div>
        <button
          type="button"
          ref={closeButtonRef}
          onClick={onClose}
          onKeyDown={onCloseKeyDown}
          aria-label={inMerchant ? "Return to merchant" : undefined}
          className="inventory-gba-button font-pixel text-[color:var(--color-bone)]"
        >
          {inMerchant ? "RETURN" : "CLOSE"}
        </button>
        <span
          data-testid="inventory-gold"
          className="font-pixel text-[7px] text-[color:var(--color-gold)]"
        >
          {hero.gold}G
        </span>
      </header>

      <div className="inventory-gba-columns grid min-h-0 flex-1">
        <section
          className="inventory-gba-panel inventory-gba-equipment flex min-h-0 min-w-0 flex-col"
          aria-label="Equipment and character stats"
        >
          {(["weapon", "armor", "helmet", "amulet", "ring", "boots", "gloves"] as EquipmentSlot[]).map((slot) => {
            const item: InventoryItem | null = hero.equip[slot];
            const itemName = item ? getItemDisplayName(item) : "";
            const validDrop = !drag || drag.item.slot === slot;
            return (
              <div
                key={slot}
                data-drop={slot}
                data-testid={`inventory-equipment-slot-${slot}`}
                className={`inventory-gba-equipment-slot rarity-item-frame flex min-w-0 items-center ${drag && validDrop ? "inventory-gba-drop-valid" : ""}`}
                data-rarity={item?.rarity}
                style={item ? { color: RARITY_COLOR[item.rarity] } : undefined}
              >
                {item ? (
                  <div
                    onPointerDown={(event) => onBeginDrag(event, item, slot)}
                    onDoubleClick={() => onUnequip(slot)}
                    onClick={() => onSelectItem(item.uid)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelectItem(item.uid);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${slot.toUpperCase()}: ${itemName}. Tap to view details; drag to move.`}
                    className="inventory-gba-equipped-content flex min-w-0 flex-1 cursor-grab items-center touch-none active:cursor-grabbing"
                  title={`${slot.toUpperCase()}: ${itemName} · Attack +${item.atk} · Defense +${item.def} · Max health +${item.hp}${item.mp ? ` · Max mana +${item.mp}` : ""}${item.critChance ? ` · Crit +${Math.round(item.critChance * 100)}%` : ""}${getLegendaryDefinition(item) ? ` · ${getLegendaryDefinition(item)!.effect}` : ""}`}
                  >
                    <div className="inventory-gba-equipped-icon relative flex aspect-square shrink-0 items-center justify-center">
                      <ItemIcon
                        item={item}
                        size={62}
                          tint={RARITY_ICON_TINT[item.rarity]}
                        className="!h-full !w-full"
                      />
                      {item.isNew && (
                        <span
                          aria-label="New item"
                          data-testid={`new-equipped-item-dot-${item.uid}`}
                          className="pointer-events-none absolute right-[1px] top-[1px] z-10 h-[6px] w-[6px] rounded-full border border-[#30210c] bg-[#ffe45a] shadow-[0_0_4px_#ffe45a]"
                        />
                      )}
                    </div>
                    <div className="inventory-gba-equipped-copy flex min-w-0 flex-1 flex-col justify-center">
                      <span className="inventory-gba-equipped-label shrink-0 font-pixel leading-none text-[color:var(--color-gold)]">
                        {slot.toUpperCase()}
                      </span>
                      <span
                        className="inventory-gba-equipped-name min-w-0 font-display"
                        style={{ color: RARITY_COLOR[item.rarity] }}
                        title={itemName}
                      >
                        {itemName}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="inventory-gba-empty-content flex min-w-0 flex-1 items-center">
                    <span className="inventory-gba-empty-icon flex shrink-0 items-center justify-center" aria-hidden="true">
                      <svg viewBox="0 0 32 32" className="inventory-gba-empty-glyph">
                        {slot === "weapon" ? (
                          <path d="M24 4 28 4 27 11 14 24 10 24 7 28 4 25 8 21 8 17 21 5Z M18 11 21 14 M7 28 4 31" />
                        ) : slot === "armor" ? (
                          <path d="M10 5 16 8 22 5 28 10 25 16 23 14 23 28 9 28 9 14 7 16 4 10Z M12 10 16 13 20 10" />
                        ) : slot === "amulet" ? (
                          <path d="M12 4 16 7 20 4 24 9 20 14 18 12 18 21 14 26 10 21 10 12 8 14 4 9Z M11 7 16 12 21 7" />
                        ) : slot === "ring" ? (
                          <path d="M11 4 21 4 24 8 24 18 20 23 12 23 8 18 8 9Z M12 9 19 9 21 12 21 17 18 20 13 20 11 17 11 10Z M13 6 17 6" />
                        ) : slot === "boots" ? (
                          <path d="M10 4 18 4 18 15 23 18 27 19 27 25 5 25 5 20 9 18Z M9 17 18 17 M6 22 26 22" />
                        ) : slot === "gloves" ? (
                          <path d="M8 26 6 17 7 9 10 9 11 16 12 5 15 5 16 15 17 4 20 4 21 15 22 8 25 8 26 18 24 26Z M8 20 25 20" />
                        ) : (
                          <path d="M5 19 6 12 10 7 16 5 22 7 26 12 27 19 23 19 23 25 9 25 9 19Z M6 17 26 17 M12 11 12 15 M20 11 20 15" />
                        )}
                      </svg>
                    </span>
                    <div className="inventory-gba-empty-copy flex min-w-0 flex-1 flex-col justify-center">
                      <span className="inventory-gba-equipped-label font-pixel leading-none text-[color:var(--color-gold)]">
                        {slot.toUpperCase()}
                      </span>
                      <span className="inventory-gba-empty-name font-display leading-none text-muted-foreground">
                        Empty
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div
            data-drop="sell"
            className={`inventory-gba-sell mt-auto flex flex-col items-center justify-center ${drag ? "inventory-gba-sell-active" : ""}`}
          >
            <span className="font-pixel text-[color:var(--color-gold)]">
              SELL
            </span>
            <span className="font-pixel leading-none text-[color:var(--color-gold)]">
              DRAG HERE
            </span>
          </div>

          <div
            className="inventory-gba-vitals flex min-w-0 items-center justify-between"
            data-testid="inventory-vitals"
          >
            <span><span>ATK</span> <span>{attack}</span></span>
            <span><span>DEF</span> <span>{defense}</span></span>
            <span><span>HP</span> <span>{hero.hp}/{maxHp}</span></span>
          </div>
          <div className="sr-only">{gearLuckBar}</div>
        </section>

        <section className="inventory-gba-panel inventory-gba-items-panel flex min-h-0 min-w-0 flex-col">
          <div className="flex shrink-0 items-center justify-between">
            <div className="inventory-gba-section-title font-pixel text-[color:var(--color-bone)]">
              ITEMS
            </div>
            <label className="flex shrink-0 items-center font-pixel text-muted-foreground" aria-label="Sort backpack">
              <select
                aria-label="Sort backpack"
                data-testid="inventory-sort"
                value=""
                onChange={(event) => {
                  if (event.currentTarget.value) {
                    onSort(event.currentTarget.value as BackpackSortMode);
                  }
                }}
                className="inventory-gba-select font-pixel text-[color:var(--color-gold)]"
              >
                <option value="">SORT</option>
                <option value="slot">SLOT</option>
                <option value="rarity">RARITY</option>
                <option value="strongest">STRONGEST</option>
              </select>
            </label>
          </div>

          <div className="inventory-gba-grid grid min-h-0 flex-1 grid-cols-6 grid-rows-4" aria-label="Backpack items">
            {Array.from({ length: BAG_CAPACITY }).map((_, index) => {
              const item: InventoryItem | undefined = hero.bag[index];
              const classRestriction = item?.classId &&
                (["boots", "gloves", "amulet", "ring"].includes(item.slot) ||
                  item.rarity === "legendary")
                ? `${item.classId.toUpperCase()} ONLY`
                : "";
              const statTag = item
                  ? item.kind === "material" || item.kind === "consumable"
                    ? `×${item.count ?? 1}`
                    : item.atk > 0
                  ? `A${item.atk}`
                  : item.def > 0
                    ? `D${item.def}`
                    : item.hp > 0
                      ? `H${item.hp}`
                      : "—"
                : "";
              return (
                <div
                  key={index}
                  data-drop="bag"
                  data-idx={index}
                  data-rarity={item?.rarity}
                  style={item ? { color: RARITY_COLOR[item.rarity] } : undefined}
                  className={`inventory-gba-slot rarity-item-frame relative aspect-square min-h-0 min-w-0 ${
                    item && selectedBagUid === item.uid ? "inventory-gba-slot-selected" : ""
                  }`}
                >
                  {item && (
                    <button
                      type="button"
                      aria-pressed={selectedBagUid === item.uid}
                      aria-label={item.kind === "material" || item.kind === "consumable"
                        ? `${RARITY_LABEL[item.rarity]} ${getItemDisplayName(item)}, stack of ${item.count ?? 1}, sells for ${(item.sellPrice ?? 0) * (item.count ?? 1)} gold. Tap to inspect or drag to sell.`
                        : `${RARITY_LABEL[item.rarity]} ${getItemDisplayName(item)}${classRestriction ? `. ${classRestriction}.` : ""} Attack +${item.atk} / defense +${item.def} / max health +${item.hp}. Tap to inspect / drag to equip or sell.`}
                      data-testid={`inventory-item-${item.uid}`}
                      onClick={() => onSelectItem(item.uid)}
                      onFocus={(event) => {
                        if (event.currentTarget.matches(":focus-visible")) {
                          onSelectItem(item.uid);
                        }
                      }}
                      onPointerDown={(event) => onBeginDrag(event, item, "bag")}
                      title={`${RARITY_LABEL[item.rarity]} · ${getItemDisplayName(item)} · Attack +${item.atk} · Defense +${item.def} · Max health +${item.hp}${item.mp ? ` · Max mana +${item.mp}` : ""}${item.critChance ? ` · Critical chance +${Math.round(item.critChance * 100)}%` : ""}${getLegendaryDefinition(item) ? ` · Unique: ${getLegendaryDefinition(item)!.effect}` : ""}${classRestriction ? ` · ${classRestriction}` : ""}`}
                      className="absolute inset-0 flex cursor-grab items-center justify-center overflow-hidden bg-transparent p-0 touch-none active:cursor-grabbing"
                    >
                      <div
                        className="inventory-gba-slot-art pointer-events-none absolute inset-0 flex items-center justify-center"
                        style={{ inset: "0 0 calc(var(--inventory-tag-size) + 2px) 0" }}
                      >
                        <div className="inventory-gba-icon aspect-square">
                          <ItemIcon
                            item={item}
                            size={32}
                            tint={RARITY_ICON_TINT[item.rarity]}
                            className="!h-full !w-full"
                          />
                        </div>
                      </div>
                      {item.isNew && (
                        <span
                          aria-label="New item"
                          data-testid={`new-inventory-item-dot-${item.uid}`}
                          className="pointer-events-none absolute right-[2px] top-[2px] z-10 h-[6px] w-[6px] rounded-full border border-[#30210c] bg-[#ffe45a] shadow-[0_0_4px_#ffe45a]"
                        />
                      )}
                      <span className="inventory-gba-stat-tag pointer-events-none absolute bottom-[1px] right-[1px] font-pixel leading-none text-[color:var(--color-bone)]">
                        {statTag}
                      </span>
                    </button>
                  )}
                  {!item && (
                    <div className="absolute inset-0 flex items-center justify-center font-pixel text-[6px] text-muted-foreground">
                      {index + 1}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section
        className={`inventory-gba-dialog relative flex shrink-0 items-center ${
          selectedBagItem ? "inventory-gba-dialog-selected" : "inventory-gba-dialog-empty"
        }`}
      >
        {selectedBagItem ? (
          <>
            <div
              className="min-w-0 flex-1"
              aria-live="polite"
              data-testid="inventory-selected-item"
            >
              <div
                className="inventory-gba-selected-heading rarity-item-frame"
                data-rarity={selectedBagItem.rarity}
                style={{ color: RARITY_COLOR[selectedBagItem.rarity] }}
              >
                <div
                  className="inventory-gba-selected-item-name break-words font-display"
                  title={`${RARITY_LABEL[selectedBagItem.rarity]} · ${getItemDisplayName(selectedBagItem)}${selectedBagItem.classId ? ` · ${selectedBagItem.classId.toUpperCase()} ONLY` : ""}`}
                  data-testid="inventory-selected-item-name"
                >
                  {getItemDisplayName(selectedBagItem)}
                </div>
                <div className="inventory-gba-rarity-line" data-testid="inventory-selected-item-rarity">
                  {RARITY_LABEL[selectedBagItem.rarity]}
                </div>
              </div>
              {selectedBagAffixes.length > 0 && (
                <div
                  className="inventory-gba-selected-affixes flex flex-col"
                  data-testid="inventory-selected-affixes"
                >
                  {selectedBagAffixes.map((affix) => (
                    <div
                      key={affix.id}
                      className="flex min-w-0 items-center font-display leading-tight text-[color:var(--color-bone)]"
                      title={`${affix.name}: ${affix.description}`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-[4px] w-[4px] shrink-0 bg-[#c07bff]"
                      />
                      <span className="truncate">{affix.description}</span>
                    </div>
                  ))}
                </div>
              )}
                {selectedUniqueEffect && (
                  <div
                    className="inventory-gba-selected-affixes flex flex-col text-[#ff8a42]"
                    data-testid="legendary-unique-effect"
                    title={selectedUniqueEffect}
                  >
                    <span className="font-pixel text-[6px]">UNIQUE EFFECT</span>
                    <span className="font-display text-[9px] leading-tight">
                      {selectedUniqueEffect}
                    </span>
                  </div>
                )}
              {selectedBagCanReroll && (
                <SmithPanel
                  gold={hero.gold}
                  cost={selectedRerollCost}
                  onReroll={onRerollAffixes}
                />
              )}
                <div className="inventory-gba-equipped-comparison flex min-w-0 items-center">
                <span
                    className="inventory-gba-comparison-bonus shrink-0 font-pixel leading-tight text-muted-foreground"
                >
                    {selectedBonus}{selectedEquippedItem ? " VS" : ""}
                </span>
                <span
                    className="inventory-gba-equipped-item-name min-w-0 font-pixel leading-tight text-muted-foreground"
                    title={selectedEquippedItem ? getItemDisplayName(selectedEquippedItem) : "Empty slot"}
                    data-testid="inventory-equipped-item-name"
                >
                    {selectedEquippedItem ? getItemDisplayName(selectedEquippedItem) : " / EMPTY SLOT"}
                </span>
              </div>
              <div className="inventory-gba-comparison-stats grid grid-cols-3">
                {selectedGearStats.map((stat) => {
                  const deltaText = !selectedEquippedItem
                    ? `↑ ${Math.abs(stat.difference)}`
                    : stat.difference > 0
                      ? `↑ ${stat.difference}`
                      : stat.difference < 0
                        ? `↓ ${Math.abs(stat.difference)}`
                        : "=";
                  const deltaTone =
                    !selectedEquippedItem || stat.difference > 0
                      ? "text-[#7ce06a]"
                      : stat.difference < 0
                        ? "text-[#e05a5a]"
                        : "text-[color:var(--color-bone)]";
                  const deltaDescription = !selectedEquippedItem
                    ? `gain of ${stat.difference}`
                    : stat.difference > 0
                      ? `up ${stat.difference}`
                      : stat.difference < 0
                        ? `down ${Math.abs(stat.difference)}`
                        : "unchanged";
                  return (
                    <div
                      key={stat.id}
                      className="inventory-gba-compare-stat flex min-w-0 items-baseline justify-center"
                      data-testid={`inventory-comparison-stat-${stat.id}`}
                      aria-label={`${stat.label} ${stat.value} / ${deltaDescription}`}
                    >
                      <span className="font-pixel text-[6px] leading-none text-muted-foreground">
                        {stat.label}
                      </span>
                      <span className="flex items-baseline gap-1">
                        <span className="font-display text-[12px] leading-none text-[color:var(--color-bone)]">{stat.value}</span>
                        <span className={`font-pixel text-[6px] leading-none ${deltaTone}`}>{deltaText}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            {selectedBagItem.kind === "consumable" ? (
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  data-testid="inventory-use-consumable"
                  className="inventory-gba-verdict flex items-center justify-center font-pixel text-[#7ce06a]"
                  aria-label={`Use ${getItemDisplayName(selectedBagItem)}`}
                  onClick={() => onUseConsumable(selectedBagItem.uid)}
                >USE</button>
                <button
                  type="button"
                  data-testid="inventory-set-quick-consumable"
                  aria-pressed={quickConsumableUid === selectedBagItem.uid}
                  className="inventory-gba-verdict flex items-center justify-center font-pixel text-[color:var(--color-gold)]"
                  onClick={() => onSetQuickConsumable(selectedBagItem.uid)}
                >{quickConsumableUid === selectedBagItem.uid ? "QUICK" : "SET QUICK"}</button>
              </div>
            ) : selectedItemIsEquipped ? (
              <div
                className="inventory-gba-verdict flex shrink-0 items-center justify-center self-center text-center font-pixel text-[color:var(--color-gold)]"
                data-testid="inventory-comparison-verdict"
                aria-label="Equipped item details"
              >
                EQUIPPED
              </div>
            ) : selectedGearVerdict === "NEW SLOT" ? (
              <button
                type="button"
                className="inventory-gba-verdict inventory-gba-equip-new-slot flex shrink-0 items-center justify-center self-center text-center font-pixel leading-tight text-[#7ce06a]"
                data-testid="inventory-comparison-verdict"
                data-action="equip-new-slot"
                aria-label={`Equip ${selectedBagItem ? getItemDisplayName(selectedBagItem) : "selected item"}`}
                onClick={onEquipSelected}
              >
                NEW<br />SLOT
              </button>
            ) : (
              <div
                className={`inventory-gba-verdict flex shrink-0 items-center justify-center self-center text-center font-pixel leading-tight ${
                selectedGearVerdict === "BETTER"
                  ? "text-[#7ce06a]"
                  : selectedGearVerdict === "WORSE"
                    ? "text-[#e05a5a]"
                    : selectedGearVerdict === "MIXED"
                      ? "text-[color:var(--color-gold)]"
                      : "text-[color:var(--color-bone)]"
              }`}
              data-testid="inventory-comparison-verdict"
              aria-label={`Comparison verdict: ${selectedGearVerdict}`}
            >
                {selectedGearVerdict}
              </div>
            )}
          </>
        ) : (
          <div className="min-w-0 flex-1 font-display leading-none text-muted-foreground">
            TAP AN ITEM TO COMPARE OR VIEW ITS DETAILS
          </div>
        )}
      </section>

      {bulkSellOpen && (
        <div
          className="absolute inset-[7%] z-[80] flex items-center justify-center bg-black/85 p-[3%]"
          onClick={(event) => event.stopPropagation()}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-bulk-sell-title"
            data-testid="inventory-bulk-sell-dialog"
            className="w-full max-w-[420px] border-2 border-[#a27c42] bg-[#120d08] p-3 shadow-[inset_2px_2px_0_#392613,0_0_0_2px_#100a05]"
          >
            <h2 id="inventory-bulk-sell-title" className="font-pixel text-[color:var(--color-gold)]">
              CLEAR BAG SPACE
            </h2>
            <label className="mt-2 flex items-center gap-2 font-display text-[12px] text-[#e4d7bc]">
              Sell gear below
              <select
                aria-label="Sell gear below rarity"
                data-testid="inventory-bulk-sell-rarity"
                value={bulkSellBelow}
                onChange={(event) => setBulkSellBelow(event.currentTarget.value as Rarity)}
                className="min-w-0 border border-[#a27c42] bg-[#090705] px-2 py-1 font-pixel text-[#f0c36b]"
              >
                {(["magic", "rare", "epic", "legendary"] as Rarity[]).map((rarity) => (
                  <option key={rarity} value={rarity}>{RARITY_LABEL[rarity]}</option>
                ))}
              </select>
            </label>
            <p className="mt-2 font-display text-[12px] leading-tight text-[#c9bca1]">
              {bulkSalePlan.items.length
                ? `${bulkSalePlan.items.length} bag gear item${bulkSalePlan.items.length === 1 ? "" : "s"} will sell for ${bulkSalePlan.totalGold}G. Worn gear, potions, and materials are safe.`
                : "No bag gear is below this rarity. Worn gear, potions, and materials are never sold here."}
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkSellOpen(false)}
                data-testid="inventory-bulk-sell-cancel"
                className="border border-[#8d6b38] px-3 py-1 font-pixel text-[#e4d7bc]"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={!bulkSalePlan.items.length}
                onClick={() => {
                  onBulkSell(bulkSellBelow);
                  setBulkSellOpen(false);
                }}
                data-testid="inventory-bulk-sell-confirm"
                className="border border-[#a27c42] bg-[#352414] px-3 py-1 font-pixel text-[#f0c36b] disabled:opacity-40"
              >
                SELL {bulkSalePlan.items.length}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* drag ghost */}
      {drag && (
        <div
          className="inventory-gba-panel pointer-events-none absolute z-50 flex items-center"
          style={{ left: dragPosition.left, top: dragPosition.top }}
        >
          <ItemIcon item={drag.item} size={24} />
          <div
            className="font-display text-[13px] leading-tight"
            style={{ color: RARITY_COLOR[drag.item.rarity] }}
          >
            {getItemDisplayName(drag.item)}
          </div>
        </div>
      )}
    </div>
  );
}
