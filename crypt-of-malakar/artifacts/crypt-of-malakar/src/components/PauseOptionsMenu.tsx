import type { ReactNode, RefObject } from "react";
import { MenuButton, type MenuRow } from "./MenuButton";

export function PauseOptionsMenu({
  screen,
  renderGearLuckBar,
  audioVolumeAnnouncement,
  listRef,
  rows,
  selectedIndex,
  setSelectedIndex,
  keyBindingsOpen,
  rebindingAction,
  setRebindingAction,
  setBindingError,
  bindingError,
  runRow,
  onBack,
}: {
  screen: string;
  renderGearLuckBar: (surface: "bag" | "pause") => ReactNode;
  audioVolumeAnnouncement: string;
  listRef: RefObject<HTMLDivElement | null>;
  rows: MenuRow[];
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  keyBindingsOpen: boolean;
  rebindingAction: string | null;
  setRebindingAction: (value: null) => void;
  setBindingError: (value: string) => void;
  bindingError: string;
  runRow: (rows: MenuRow[], index: number) => void;
  onBack: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-30 flex flex-col rounded-sm bg-black/88 p-3 overflow-y-auto overscroll-contain touch-pan-y"
      data-testid="options-panel"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="sticky top-0 z-10 mb-2 flex items-center justify-between border-b border-[#7a6240] bg-black/95 py-1">
        <div className="font-pixel text-[9px] text-[color:var(--color-gold)]">
          OPTIONS
        </div>
        <button
          type="button"
          data-testid="options-back"
          className="border border-[#c2a16b] bg-[#21170f] px-2 py-1 font-pixel text-[7px] text-[#f0d47c]"
          onClick={onBack}
        >
          <span className="portrait-options-close-label">CLOSE</span>
          <span className="landscape-options-back-label">BACK</span>
        </button>
      </div>
      <div className="portrait-options-body">
      {screen === "play" && renderGearLuckBar("pause")}
      <div
        className="sr-only"
        data-testid="audio-volume-announcement"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {audioVolumeAnnouncement}
      </div>
      <div ref={listRef} className="flex flex-col gap-[3px] max-w-[320px] mx-auto">
        {rows.map((_, index) => (
          <MenuButton
            key={rows[index].label}
            rows={rows}
            index={index}
            selected={index === selectedIndex}
            onSelect={() => setSelectedIndex(index)}
            runRow={runRow}
          />
        ))}
      </div>
      {keyBindingsOpen && rebindingAction && (
        <button
          type="button"
          className="mx-auto mt-2 block rounded-sm border border-[color:var(--color-gold)] px-2 py-1 font-pixel text-[7px] text-[color:var(--color-gold)]"
          onClick={() => {
            setRebindingAction(null);
            setBindingError("");
          }}
        >
          CANCEL KEY CHANGE
        </button>
      )}
      {keyBindingsOpen && bindingError && (
        <div role="status" className="mx-auto mt-2 max-w-[320px] text-center font-pixel text-[7px] text-[color:var(--color-gold)]">
          {bindingError}
        </div>
      )}
      </div>
    </div>
  );
}
