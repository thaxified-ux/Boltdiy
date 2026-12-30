import { PixelText } from "./PixelText";
import {
  BASE_HERO_ATTRIBUTES,
  type HeroAttribute,
  type HeroAttributes,
} from "@/lib/heroAttributes";

const ATTRIBUTE_ROWS: Array<{ id: HeroAttribute; label: string }> = [
  { id: "str", label: "STR" },
  { id: "vit", label: "VIT" },
  { id: "int", label: "INT" },
  { id: "dex", label: "DEX" },
];

export function HeroStatsPanel({
  level,
  attributes,
  statPoints,
  hp,
  maxHp,
  damage,
  mp,
  maxMp,
  xp,
  nextXp,
  onChange,
  onClose,
}: {
  level: number;
  attributes: HeroAttributes;
  statPoints: number;
  hp: number;
  maxHp: number;
  damage: number;
  mp: number;
  maxMp: number;
  xp: number;
  nextXp: number;
  onChange: (attribute: HeroAttribute, amount: number) => void;
  onClose: () => void;
}) {
  const effectText: Record<HeroAttribute, string> = {
    str: "+1 DMG / POINT",
    vit: "+4 MAX HP / POINT",
    int: "+3 MP / +2% POWER",
    dex: "+1% SPEED / CRIT",
  };

  return (
    <section
      className="absolute inset-0 z-[145] flex flex-col bg-[#17140f]"
      style={{
        boxSizing: "border-box",
        padding: "1.2cqw",
        border: "2px solid #b18a43",
        gap: "0.8cqw",
        overflow: "hidden",
      }}
      role="dialog"
      aria-label="Hero stats"
      aria-modal="true"
      data-testid="hero-stats-panel"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <header
        className="flex shrink-0 items-center justify-between"
        style={{ height: "5cqw", flex: "0 0 5cqw" }}
      >
        <PixelText
          text={`HERO LV ${level}`}
          pixelSize="4.8cqw"
          color="#f0d47c"
        />
        <span
          className="flex items-center border border-[#d04d49] bg-[#a32126] text-white"
          style={{ padding: "0.25cqw 0.75cqw", boxSizing: "border-box" }}
          aria-label={`${statPoints} points left`}
        >
          <PixelText text={`${statPoints} POINTS LEFT`} pixelSize="4cqw" />
        </span>
      </header>

      <div
        className="flex min-h-0 shrink-0 flex-col"
        data-testid="hero-stats-scroll"
        style={{ gap: "0.8cqw", overflow: "hidden" }}
      >
        {ATTRIBUTE_ROWS.map((row) => (
          <div
            key={row.id}
            className="grid shrink-0 items-center border border-[#544027] bg-[#211a12]"
            style={{
              height: "9.4cqw",
              flex: "none",
              gridTemplateColumns: "minmax(0, 1fr) 18cqw",
              columnGap: "0.8cqw",
              padding: "0.5cqw 1.2cqw",
              boxSizing: "border-box",
            }}
            data-testid={`hero-stat-row-${row.id}`}
          >
            <div className="flex min-w-0 flex-col justify-center" style={{ gap: "0.8cqw" }}>
              <PixelText
                text={`${row.label} ${attributes[row.id] ?? BASE_HERO_ATTRIBUTES[row.id]}`}
                pixelSize="4.4cqw"
                color="#f0d47c"
                testId={`hero-stat-label-${row.id}`}
              />
              <PixelText
                text={effectText[row.id]}
                pixelSize="3.8cqw"
                color="#cfbea0"
                testId={`hero-stat-effect-${row.id}`}
              />
            </div>
            <div className="flex items-center justify-end" style={{ gap: "0.75cqw" }}>
              <button
                type="button"
                className="flex shrink-0 items-center justify-center border border-[#6e9e61] bg-[#172719] p-0 text-[#a8e69a]"
                style={{
                  width: "8cqw",
                  height: "5.6cqw",
                  boxSizing: "border-box",
                }}
                aria-label={`Add ${row.label} point`}
                onClick={() => onChange(row.id, 1)}
                disabled={statPoints <= 0}
                data-testid={`stat-add-${row.id}`}
              >
                <PixelText text="+" pixelSize="4.2cqw" />
              </button>
              <button
                type="button"
                className="flex shrink-0 items-center justify-center border border-[#d0a447] bg-[#302315] p-0 text-[#f0cb68]"
                style={{
                  width: "8cqw",
                  height: "5.6cqw",
                  boxSizing: "border-box",
                }}
                aria-label={`Add up to 5 ${row.label} points`}
                onClick={() => onChange(row.id, 5)}
                disabled={statPoints <= 0}
                data-testid={`stat-undo-${row.id}`}
              >
                <PixelText text="+5" pixelSize="4.2cqw" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div
        className="grid text-[#d6c49c]"
        style={{
          gridTemplateColumns: "1fr 1fr",
          gridTemplateRows: "repeat(2, 3.8cqw)",
          gridAutoFlow: "column",
          columnGap: "0.8cqw",
          alignItems: "center",
          lineHeight: 0.92,
        }}
        data-testid="hero-stats-summary"
      >
        <PixelText text={`HP ${hp}/${maxHp}`} pixelSize="3.8cqw" />
        <PixelText text={`MP ${mp}/${maxMp}`} pixelSize="3.8cqw" />
        <PixelText text={`DMG ${damage}`} pixelSize="3.8cqw" />
        <PixelText text={`XP ${xp}/${nextXp}`} pixelSize="3.8cqw" />
      </div>

      <button
        type="button"
        className="flex w-full shrink-0 items-center justify-center border-0 bg-transparent p-0"
        style={{ marginTop: "auto" }}
        onClick={onClose}
        data-testid="hero-stats-done"
      >
        <span
          className="flex w-full items-center justify-center border-2 border-[#b18a43] bg-[#302315] text-[#ead9a8]"
          style={{ boxSizing: "border-box", padding: "0.6cqw" }}
        >
          <PixelText text="DONE" pixelSize="4.2cqw" />
        </span>
      </button>
    </section>
  );
}
