import type { MouseEvent } from "react";
import { formatVt323Text } from "@/lib/render/uiText";

export type MenuRow = {
  label: string;
  value?: string;
  ariaLabel?: string;
  adjust?: (dir: number) => void;
  action?: () => void;
  disabled?: boolean;
};

export function MenuButton({
  rows,
  index,
  selected,
  onSelect,
  runRow,
  titleMenu = false,
}: {
  rows: MenuRow[];
  index: number;
  selected: boolean;
  onSelect: () => void;
  runRow: (rows: MenuRow[], index: number) => void;
  titleMenu?: boolean;
}) {
  const row = rows[index];
  return (
    <button
      key={row.label}
      data-option-index={index}
      data-title-menu={titleMenu ? "true" : undefined}
      data-selected={selected ? "true" : "false"}
      aria-label={row.ariaLabel}
      disabled={row.disabled}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onSelect();
        runRow(rows, index);
      }}
      onMouseEnter={onSelect}
      className={
        titleMenu
          ? "title-menu-button"
          : `w-full flex items-center justify-between gap-3 font-pixel text-[8px] sm:text-[10px] px-2 py-[6px] rounded-sm border-2 transition-colors ${
              row.disabled
                ? "opacity-40 border-transparent text-[color:var(--color-bone)]"
                : selected
                  ? "border-[color:var(--color-gold)] bg-black/70 text-[color:var(--color-gold)]"
                  : "border-transparent bg-black/40 text-[color:var(--color-bone)]"
            }`
      }
      style={
        titleMenu
          ? {
              borderImageSource: `url("${import.meta.env.BASE_URL}gui/${
                selected ? "tab-active-9slice.png" : "tab-9slice.png"
              }")`,
            }
          : undefined
      }
    >
      {titleMenu && selected && (
        <>
          <img
            className="title-menu-gem title-menu-gem-left"
            src={`${import.meta.env.BASE_URL}gui/badge-gem.png`}
            alt=""
            aria-hidden="true"
            width={9}
            height={9}
            draggable={false}
          />
          <img
            className="title-menu-gem title-menu-gem-right"
            src={`${import.meta.env.BASE_URL}gui/badge-gem.png`}
            alt=""
            aria-hidden="true"
            width={9}
            height={9}
            draggable={false}
          />
        </>
      )}
      <span className={titleMenu ? "title-menu-label" : "flex items-center gap-2"}>
        {!titleMenu && (
          <span className={selected ? "opacity-100 animate-pulse" : "opacity-0"}>&gt;</span>
        )}
        {formatVt323Text(row.label)}
      </span>
      {row.value && (
        <span
          aria-hidden={row.ariaLabel ? true : undefined}
          className={titleMenu ? "title-menu-value" : "tracking-widest"}
        >
          {formatVt323Text(row.value)}
        </span>
      )}
    </button>
  );
}
