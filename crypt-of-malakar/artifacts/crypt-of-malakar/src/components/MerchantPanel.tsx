import { ItemIcon } from "./itemIcons";
import { ETHER_PRICE, POTION_PRICE } from "@/lib/inventory/merchantLogic";
import { itemPrice } from "@/lib/inventory/merchantLogic";
import { getItemDisplayName } from "@/lib/inventory/itemNames";
import type { InventoryItem as Item } from "@/lib/inventory/types";
import { RARITY_COLOR, RARITY_LABEL } from "@/lib/rarityColors";

export function MerchantPanel({
  gold,
  depth,
  stock,
  potHp,
  potMp,
  onRefresh,
  refreshCost,
  onManageBag,
  onLeave,
  onBuyPotion,
  onCompare,
}: {
  gold: number;
  depth: number;
  stock: Item[];
  potHp: number;
  potMp: number;
  onRefresh: () => void;
  refreshCost: number;
  onManageBag: () => void;
  onLeave: () => void;
  onBuyPotion: (field: "potHp" | "potMp", price: number) => void;
  onCompare: (item: Item) => void;
}) {
  return (
    <div
      className="absolute inset-0 z-20 bg-black/92 rounded-sm p-2 overflow-auto select-none touch-none"
      data-testid="merchant-panel"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="font-pixel text-[9px] text-[color:var(--color-gold)]">
          MERCHANT · GOLD {gold}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={gold < refreshCost}
            data-testid="merchant-refresh-stock"
            title={gold < refreshCost
              ? `Need ${refreshCost - gold} more gold`
              : "Generate new merchant offers"}
            className="font-pixel text-[6px] px-1 py-1 border border-[color:var(--color-gold)] text-[color:var(--color-gold)] rounded-sm disabled:opacity-40"
          >
            REFRESH {refreshCost}G
          </button>
          <button
            type="button"
            onClick={onManageBag}
            data-testid="button-merchant-bag"
            className="font-pixel text-[8px] px-2 py-1 border border-[color:var(--color-gold)] text-[color:var(--color-bone)] rounded-sm"
          >
            MANAGE BAG
          </button>
          <button
            onClick={onLeave}
            className="font-pixel text-[8px] px-2 py-1 border border-[color:var(--color-gold)] text-[color:var(--color-bone)] rounded-sm"
          >
            LEAVE
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        {([
          ["FLASK", POTION_PRICE, "potHp", potHp],
          ["ETHER", ETHER_PRICE, "potMp", potMp],
        ] as const).map(([label, price, field, count]) => {
          const full = count >= 5;
          const poor = gold < price;
          return (
            <button
              key={label}
              disabled={full || poor}
              onClick={() => onBuyPotion(field, price)}
              className="gba-panel rounded-sm p-2 font-pixel text-[7px] text-[color:var(--color-bone)] disabled:opacity-40"
            >
              {label} {count}/5
              <div className="text-[color:var(--color-gold)] mt-1">{price}g</div>
            </button>
          );
        })}
      </div>
      <div className="font-pixel text-[7px] text-muted-foreground mb-1">
        WARES — BUY GOES TO YOUR BAG
      </div>
      <div className="grid grid-cols-3 gap-1">
        {stock.map((item) => {
          const price = itemPrice(item, depth);
          return (
            <div
              key={item.uid}
              className="gba-panel rarity-item-frame rounded-sm p-1 flex flex-col items-center gap-[2px]"
              data-rarity={item.rarity}
              style={{ color: RARITY_COLOR[item.rarity] }}
              title={`${RARITY_LABEL[item.rarity]} · ${getItemDisplayName(item)}`}
            >
              <ItemIcon item={item} size={26} />
              <div className="font-display text-[10px] leading-tight text-center" style={{ color: RARITY_COLOR[item.rarity] }}>
                {getItemDisplayName(item)}
              </div>
              <div className="inventory-gba-rarity-line">{RARITY_LABEL[item.rarity]}</div>
              <div className="font-pixel text-[6px] text-[color:var(--color-bone)]">
                {item.atk > 0 ? `A+${item.atk} ` : ""}
                {item.def > 0 ? `D+${item.def} ` : ""}
                {item.hp > 0 ? `H+${item.hp}` : ""}
              </div>
              <button
                onClick={() => onCompare(item)}
                aria-label={`Compare ${getItemDisplayName(item)}, ${price} gold`}
                data-testid={`button-compare-merchant-${item.uid}`}
                className="font-pixel text-[6px] px-2 py-1 rounded-sm border border-[color:var(--color-gold)] text-[color:var(--color-gold)] disabled:opacity-40"
              >
                COMPARE · {price}g
              </button>
            </div>
          );
        })}
        {stock.length === 0 && (
          <div className="col-span-3 font-pixel text-[7px] text-muted-foreground text-center py-4">
            SOLD OUT
          </div>
        )}
      </div>
      <div className="font-pixel text-[6px] text-muted-foreground mt-2 text-center">
        STEP AWAY TO CLOSE THE STALL
      </div>
    </div>
  );
}
