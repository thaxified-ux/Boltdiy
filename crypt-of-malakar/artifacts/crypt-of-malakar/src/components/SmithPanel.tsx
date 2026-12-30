export function SmithPanel({
  gold,
  cost,
  onReroll,
}: {
  gold: number;
  cost: number;
  onReroll: () => void;
}) {
  return (
    <div className="mt-[2px] flex items-center gap-1">
      <button
        type="button"
        data-testid="inventory-reroll-affixes"
        disabled={gold < cost}
        onClick={onReroll}
        className="border border-[color:var(--color-gold)] px-1 py-[2px] font-pixel text-[6px] leading-none text-[color:var(--color-gold)] disabled:opacity-40"
      >
        REROLL AFFIXES · {cost}G
      </button>
      {gold < cost && (
        <span
          className="font-pixel text-[5px] leading-tight text-[#e05a5a]"
          data-testid="inventory-reroll-shortfall"
        >
          NEED {cost - gold}G MORE
        </span>
      )}
    </div>
  );
}
