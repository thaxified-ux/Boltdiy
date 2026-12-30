export function SisterPanel({
  gold,
  depth,
  villageBlessingPending,
  onHeal,
  onBless,
  onClose,
  blessingCost,
}: {
  gold: number;
  depth: number;
  villageBlessingPending: boolean;
  onHeal: () => void;
  onBless: () => void;
  onClose: () => void;
  blessingCost: (depth: number) => number;
}) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-[4%]"
      role="dialog"
      aria-modal="true"
      aria-label="Sister Ilse's services"
      data-testid="village-sister-service"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="gba-panel w-full max-w-[220px] border-2 border-[#9a7742] bg-[#1c1811] p-3 text-center">
        <h2 className="mb-2 font-pixel text-[7px] text-[#f0cc67]">SISTER ILSE</h2>
        <p className="mb-3 font-display text-[17px] leading-tight text-[#e4d9bd]">
          Rest here. Your health will be restored.
        </p>
        <button
          type="button"
          data-testid="village-sister-heal"
          onClick={onHeal}
          className="mb-2 w-full border-2 border-[#d3b25b] bg-[#342719] px-2 py-2 font-pixel text-[6px] text-[#f2d987]"
        >
          REST · RESTORE HP
        </button>
        <button
          type="button"
          data-testid="village-sister-blessing"
          disabled={gold < blessingCost(depth)}
          onClick={onBless}
          className="mb-2 w-full border-2 border-[#8b7042] bg-[#2b2116] px-2 py-2 font-pixel text-[6px] text-[#e2c979] disabled:opacity-40"
          title={gold < blessingCost(depth)
            ? `Need ${blessingCost(depth) - gold} more gold`
            : "Apply +20% movement speed on the next floor"}
        >
          BLESSING · {blessingCost(depth)}G
          <span className="mt-1 block font-display text-[13px]">
            +20% speed on the next floor
          </span>
        </button>
        {villageBlessingPending && (
          <p className="mb-2 font-pixel text-[5px] text-[#8fc79b]">
            BLESSING READY FOR NEXT FLOOR
          </p>
        )}
        {gold < blessingCost(depth) && (
          <p className="mb-2 font-pixel text-[5px] text-[#e47769]">
            NEED {blessingCost(depth) - gold}G MORE
          </p>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-full border border-[#77603e] px-2 py-1 font-pixel text-[6px] text-[#cbbd9b]"
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
