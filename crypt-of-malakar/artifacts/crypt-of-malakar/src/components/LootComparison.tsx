import { useEffect, useRef } from "react";
import { compareGear, type GearItem } from "@/lib/gearComparison";
import { ItemIcon } from "@/components/itemIcons";
import { getItemDisplayName } from "@/lib/inventory/itemNames";
import { RARITY_COLOR, RARITY_LABEL } from "@/lib/rarityColors";

function signed(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : "0";
}

function Delta({ n }: { n: number }) {
  const color = n > 0 ? "#7fe08a" : n < 0 ? "#ff7a6a" : "#c9bfa8";
  const word = n > 0 ? "better" : n < 0 ? "worse" : "same";
  return (
    <span className="font-display text-xl whitespace-nowrap" style={{ color }}>
      {signed(n)} <span className="text-base">({word})</span>
    </span>
  );
}

export function LootComparison({
  item,
  equipped,
  onEquip,
  onKeep,
  purchase,
}: {
  item: GearItem;
  equipped: GearItem | null;
  onEquip?: () => void;
  onKeep: () => void;
  purchase?: {
    price: number;
    gold: number;
    bagCount: number;
    capacity: number;
    blockedReason: string | null;
    saleNotice: string | null;
    onBuy: () => void;
    onManageBag: () => void;
  };
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const keepRef = useRef(onKeep);
  keepRef.current = onKeep;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    panel?.focus();
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [],
      );
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        keepRef.current();
        return;
      }
      if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        const a = document.activeElement;
        if (e.shiftKey && (a === first || a === panel)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && a === last) {
          e.preventDefault();
          first.focus();
        } else if (!panel?.contains(a)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, []);

  const diff = compareGear(item, equipped);
  const rows: { label: string; cur: number; next: number; d: number }[] = [
    { label: "Attack", cur: equipped?.atk ?? 0, next: item.atk, d: diff.attack },
    { label: "Defense", cur: equipped?.def ?? 0, next: item.def, d: diff.defense },
    { label: "Max health", cur: equipped?.hp ?? 0, next: item.hp, d: diff.maxHealth },
  ];
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-2"
      style={{ zIndex: 100, background: "rgba(6,3,2,0.88)", touchAction: "pan-y" }}
      onClick={stop}
      onPointerDown={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onMouseDown={stop}
      data-testid="loot-comparison-backdrop"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="loot-cmp-title"
        aria-describedby="loot-cmp-desc"
        tabIndex={-1}
        className="gba-panel w-full max-w-md overflow-y-auto p-3 text-[#efe3c4] outline-none"
        style={{
          maxHeight: "calc(100dvh - 16px)",
          touchAction: "pan-y",
          overscrollBehavior: "contain",
          borderColor: "#b8902f",
        }}
        data-testid="loot-comparison"
      >
        <h2
          id="loot-cmp-title"
          className="font-pixel text-[11px] leading-relaxed text-[#e8bf4a] mb-2"
        >
          Compare gear
        </h2>
        <p id="loot-cmp-desc" className="font-display text-xl leading-tight text-[#cdbf9c] mb-3">
          {purchase
            ? "Game paused. Inspecting is free. Buying does not equip this gear."
            : "Game paused. Nothing happens until you choose. The item is already in your bag."}
        </p>

        <div className="flex items-center gap-3 mb-3">
          <div
            className="rarity-item-frame relative shrink-0"
            data-rarity={item.rarity}
            style={{ color: RARITY_COLOR[item.rarity] }}
          >
            <ItemIcon item={item} size={48} />
            {item.isNew && (
              <span
                aria-label="New item"
                data-testid={`new-comparison-item-dot-${item.uid}`}
                className="pointer-events-none absolute right-[-1px] top-[-1px] z-10 h-[8px] w-[8px] rounded-full border border-[#30210c] bg-[#ffe45a] shadow-[0_0_5px_#ffe45a]"
              />
            )}
          </div>
          <div
            className="inventory-gba-selected-heading rarity-item-frame min-w-0"
            data-rarity={item.rarity}
            style={{ color: RARITY_COLOR[item.rarity] }}
            title={`${RARITY_LABEL[item.rarity]} · ${getItemDisplayName(item)}`}
          >
            <div
              className="font-display text-2xl leading-none break-words"
              style={{ color: RARITY_COLOR[item.rarity] }}
              data-testid="text-loot-name"
            >
              {getItemDisplayName(item)}
            </div>
            <div className="inventory-gba-rarity-line">
              {RARITY_LABEL[item.rarity]} · {item.slot}
            </div>
          </div>
        </div>

        <div className="font-display text-xl text-[#cdbf9c] mb-2" data-testid="text-equipped-name">
          Equipped:{" "}
          <span className="text-[#efe3c4]">{equipped ? getItemDisplayName(equipped) : "Empty slot"}</span>
        </div>

        <table className="w-full font-display text-xl mb-3 border-collapse">
          <caption className="text-left text-base text-[#cdbf9c] mb-1">Same-slot gear stats · changes apply only if equipped</caption>
          <thead>
            <tr className="text-[#e8bf4a] text-left">
              <th scope="col" className="py-1 font-normal">Stat</th>
              <th scope="col" className="py-1 font-normal">Now</th>
              <th scope="col" className="py-1 font-normal">New</th>
              <th scope="col" className="py-1 font-normal">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-[#3a2d1c]" data-testid={`row-stat-${r.label}`}>
                <th scope="row" className="py-1 pr-1 text-left font-normal">{r.label}</th>
                <td className="py-1 pr-1">{r.cur}</td>
                <td className="py-1 pr-1">{r.next}</td>
                <td className="py-1"><Delta n={r.d} /></td>
              </tr>
            ))}
          </tbody>
        </table>

        {purchase && (
          <div className="font-display text-xl mb-3" data-testid="merchant-purchase-details">
            <p>Price: {purchase.price}g · Your gold: {purchase.gold}g</p>
            <p>{purchase.gold >= purchase.price ? "Affordable" : `Need ${purchase.price - purchase.gold}g more`} · Bag: {purchase.bagCount}/{purchase.capacity}</p>
            {purchase.blockedReason && <p className="text-[#ff7a6a]" role="status">{purchase.blockedReason}</p>}
            {purchase.saleNotice && <p className="text-[#e8bf4a]">{purchase.saleNotice}</p>}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={purchase ? purchase.onBuy : onEquip}
            disabled={purchase ? !!purchase.blockedReason : !onEquip}
            className="font-pixel text-[11px] min-h-[44px] px-3 py-2 border-2 border-[#e8bf4a] bg-[#4a3410] text-[#ffe9a8] active:bg-[#6a4a16] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            data-testid={purchase ? "button-buy-gear" : "button-equip-loot"}
          >
            {purchase ? `Buy for ${purchase.price}g` : `Equip${equipped ? " (replace, old gear to bag)" : ""}`}
          </button>
          {purchase && (
            <button
              type="button"
              onClick={purchase.onManageBag}
              className="font-pixel text-[11px] min-h-[44px] px-3 py-2 border-2 border-[#6b5a3a] bg-[#1d1610] text-[#efe3c4] active:bg-[#2b2016] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              data-testid="button-manage-merchant-bag"
            >
              Manage bag · sell or equip
            </button>
          )}
          <button
            type="button"
            onClick={onKeep}
            className="font-pixel text-[11px] min-h-[44px] px-3 py-2 border-2 border-[#6b5a3a] bg-[#1d1610] text-[#efe3c4] active:bg-[#2b2016] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            data-testid="button-keep-loot"
          >
            {purchase ? "Back to merchant" : "Keep in bag"}
          </button>
        </div>
      </div>
    </div>
  );
}
