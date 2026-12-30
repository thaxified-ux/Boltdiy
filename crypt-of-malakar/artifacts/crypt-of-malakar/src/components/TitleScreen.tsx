import titleKeyArt from "@/assets/title-keyart.jpg";
import { MenuButton, type MenuRow } from "./MenuButton";

export function TitleScreen({
  rows,
  menuIndex,
  onSelectIndex,
  runRow,
  classSelectOpen,
  showPressStart,
  onPressStart,
}: {
  rows: MenuRow[];
  menuIndex: number;
  onSelectIndex: (index: number) => void;
  runRow: (rows: MenuRow[], index: number) => void;
  classSelectOpen: boolean;
  showPressStart: boolean;
  onPressStart: () => void;
}) {
  return (
    <div
      data-testid="title-screen"
      className="absolute inset-0 z-20 pointer-events-auto rounded-sm overflow-hidden"
    >
      <img
        src={titleKeyArt}
        alt="Crypt of Malakar key art: a torch-lit crypt gate beside a moonlit forest"
        width={1200}
        height={800}
        className="absolute inset-0 w-full h-full object-cover"
        style={{ imageRendering: "pixelated" }}
      />
      <div
        className={
          showPressStart
            ? "absolute inset-0 bg-gradient-to-b from-black/80 via-black/25 to-black/85"
            : "title-screen-menu-overlay absolute inset-0"
        }
      />
      {showPressStart ? (
        <>
          <img
            data-testid="title-logo"
            src={`${import.meta.env.BASE_URL}gui/title-logo.png`}
            alt="Crypt of Malakar"
            width={240}
            height={92}
            className="title-screen-logo title-screen-intro-logo"
            draggable={false}
          />
          <div className="title-screen-copyright" data-testid="title-screen-copyright" aria-hidden="true">
            <span>(C) 2026 CRYPT OF MALAKAR</span>
            <span>ALL RIGHTS RESERVED</span>
          </div>
          <button
            type="button"
            data-testid="title-press-start-button"
            className="title-screen-press-start-button"
            aria-label="Tap to start"
            onClick={onPressStart}
          >
            <span className="title-screen-press-start-label">TAP TO START</span>
          </button>
        </>
      ) : (
        <>
          <img
            data-testid="title-logo"
            src={`${import.meta.env.BASE_URL}gui/title-logo-small.png`}
            alt="Crypt of Malakar"
            width={240}
            height={75}
            className="title-screen-logo title-screen-menu-logo"
            draggable={false}
          />
          {!classSelectOpen && (
            <div className="title-screen-menu-list">
              {rows.map((_, index) => (
                <MenuButton
                  key={rows[index].label}
                  rows={rows}
                  index={index}
                  selected={index === Math.min(menuIndex, rows.length - 1)}
                  onSelect={() => onSelectIndex(index)}
                  runRow={runRow}
                  titleMenu
                />
              ))}
            </div>
          )}
          {!classSelectOpen && (
            <div className="title-screen-menu-hint" aria-hidden="true">
              TAP OR ATK TO SELECT
            </div>
          )}
        </>
      )}
    </div>
  );
}
