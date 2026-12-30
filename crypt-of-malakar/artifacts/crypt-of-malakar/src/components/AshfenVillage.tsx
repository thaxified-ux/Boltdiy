import { useEffect, useMemo, useRef, useState } from "react";
import { QuestLogPanel, type QuestLogEntry } from "./QuestLogPanel";
import { getVillageOverlayMode, paginateDialogueText } from "../lib/village/dialoguePages";

export type VillageMarkerId = "elder" | "sister" | "smith" | "merchant" | "ghost" | "crypt";

export type AshfenVillageProps = {
  gold: number;
  backgroundAvailability: boolean;
  portraitAvailability: Partial<Record<VillageMarkerId, boolean>>;
  selectedMarker: VillageMarkerId;
  ghostVisible: boolean;
  dialogue: { marker: VillageMarkerId; speaker: string; text: string } | null;
  dialogueDone: boolean;
  gateDescription?: string;
  questLog: QuestLogEntry[] | null;
  offeredQuestId?: string | null;
  selectedQuestId?: string | null;
  onSelectMarker: (id: VillageMarkerId) => void;
  onAdvanceDialogue: () => void;
  onOpenQuestLog: () => void;
  onAcceptQuest: (id: string) => void;
  onClaimQuest: (id: string) => void;
  onCloseQuestLog: () => void;
  onCloseDialogue: () => void;
  onVillageAction: () => void;
};

const MARKERS: { id: VillageMarkerId; label: string; left: string; top: string }[] = [
  { id: "elder", label: "ELDER", left: "24%", top: "40%" },
  { id: "sister", label: "SISTER", left: "35%", top: "29%" },
  { id: "smith", label: "SMITH", left: "78%", top: "50%" },
  { id: "merchant", label: "TRADE", left: "68%", top: "63%" },
  { id: "ghost", label: "WRAITH", left: "49%", top: "47%" },
  { id: "crypt", label: "CRYPT", left: "84%", top: "80%" },
];

const PORTRAITS: Partial<Record<VillageMarkerId, string>> = {
  elder: "portrait-elder.jpg",
  smith: "portrait-smith.jpg",
  sister: "portrait-sister.jpg",
  merchant: "portrait-merchant.jpg",
  ghost: "portrait-ghost.jpg",
};

const LABELS: Record<VillageMarkerId, string> = {
  elder: "Elder",
  sister: "Sister",
  smith: "Smith",
  merchant: "Merchant",
  ghost: "Ghost",
  crypt: "Crypt gate",
};

export function AshfenVillage({
  gold,
  backgroundAvailability,
  portraitAvailability,
  selectedMarker,
  ghostVisible,
  dialogue,
  dialogueDone,
  gateDescription,
  questLog,
  offeredQuestId,
  selectedQuestId,
  onSelectMarker,
  onAdvanceDialogue,
  onOpenQuestLog,
  onAcceptQuest,
  onClaimQuest,
  onCloseQuestLog,
  onCloseDialogue,
  onVillageAction,
}: AshfenVillageProps) {
  const rootRef = useRef<HTMLElement>(null);
  const markerRefs = useRef<Partial<Record<VillageMarkerId, HTMLButtonElement>>>({});
  const advanceButtonRef = useRef<HTMLButtonElement>(null);
  const gateButtonRef = useRef<HTMLButtonElement>(null);
  const questCloseButtonRef = useRef<HTMLButtonElement>(null);
  const [visibleCharacters, setVisibleCharacters] = useState(0);
  const [dialoguePageIndex, setDialoguePageIndex] = useState(0);
  const [questAcceptedFeedback, setQuestAcceptedFeedback] = useState(false);
  const feedbackTimerRef = useRef<number | null>(null);
  const currentDialogue = dialogue;
  const dialogueRef = useRef(currentDialogue);
  dialogueRef.current = currentDialogue;
  const markerOrder = useMemo(
    () => MARKERS.filter(({ id }) => id !== "ghost" || ghostVisible).map(({ id }) => id),
    [ghostVisible],
  );
  const dialoguePages = useMemo(
    () => dialogue ? paginateDialogueText(dialogue.text, 160) : [],
    [dialogue?.marker, dialogue?.speaker, dialogue?.text],
  );
  const currentDialoguePage = dialoguePages[dialoguePageIndex] ?? "";
  const isLastDialoguePage = dialoguePageIndex >= dialoguePages.length - 1;

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (questLog !== null) questCloseButtonRef.current?.focus({ preventScroll: true });
    else if (dialogue) advanceButtonRef.current?.focus({ preventScroll: true });
    else if (selectedMarker === "crypt") gateButtonRef.current?.focus({ preventScroll: true });
    else rootRef.current?.focus({ preventScroll: true });
  }, [dialogue, questLog, selectedMarker]);

  useEffect(() => {
    setVisibleCharacters(0);
    setDialoguePageIndex(0);
    setQuestAcceptedFeedback(false);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, [dialogue?.marker, dialogue?.speaker, dialogue?.text]);

  useEffect(() => () => {
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
  }, []);

  useEffect(() => {
    if (!dialogue || visibleCharacters >= currentDialoguePage.length) return;
    const timer = window.setInterval(() => {
      setVisibleCharacters((count) => Math.min(currentDialoguePage.length, count + 1));
    }, 24);
    return () => window.clearInterval(timer);
  }, [dialogue, currentDialoguePage, visibleCharacters]);

  const advanceDialogue = () => {
    if (!dialogueRef.current) return;
    if (questAcceptedFeedback) return;
    if (visibleCharacters < currentDialoguePage.length) {
      setVisibleCharacters(currentDialoguePage.length);
    } else if (!isLastDialoguePage) {
      setDialoguePageIndex((page) => page + 1);
      setVisibleCharacters(0);
    } else {
      onAdvanceDialogue();
    }
  };

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!root.contains(event.target as Node)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-village-quest-log]")) {
        if (event.key === "Escape") {
          event.preventDefault();
          onCloseQuestLog();
        }
        return;
      }
      const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
      if (keys.includes(event.key)) {
        event.preventDefault();
        const currentIndex = Math.max(0, markerOrder.indexOf(selectedMarker));
        const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
        const next = markerOrder[(currentIndex + direction + markerOrder.length) % markerOrder.length];
        if (next) {
          onSelectMarker(next);
          markerRefs.current[next]?.focus({ preventScroll: true });
        }
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        if (target?.closest("button")) return;
        event.preventDefault();
        if (dialogue) advanceDialogue();
        else onSelectMarker(selectedMarker);
      }
      if (event.key === "Escape" && dialogue) {
        event.preventDefault();
        if (feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = null;
        }
        setQuestAcceptedFeedback(false);
        onCloseDialogue();
      }
    };
    root.addEventListener("keydown", handleKeyDown);
    return () => root.removeEventListener("keydown", handleKeyDown);
  }, [dialogue, markerOrder, onCloseDialogue, onCloseQuestLog, onSelectMarker, selectedMarker, visibleCharacters, questAcceptedFeedback]);

  const base = import.meta.env.BASE_URL;
  const overlayMode = getVillageOverlayMode(Boolean(dialogue), questLog !== null);

  return (
    <section
      ref={rootRef}
      className="absolute inset-0 z-20 flex min-h-0 flex-col overflow-hidden bg-[#100f0d] p-[2.5%] text-[#ead9a8]"
      data-testid="ashfen-village"
      aria-label="Ashfen village"
      tabIndex={0}
    >
      <header className="gba-panel z-10 flex h-[8%] min-h-[27px] shrink-0 items-center justify-between border-[#8c6b36] bg-[#251b12] px-[3%]">
        <div className="font-pixel text-[7px] tracking-[0.08em] text-[#f0cc67]">ASHFEN</div>
        <div className="flex items-center gap-2 font-pixel text-[6px] text-[#e6d29b]" aria-label={`${gold} gold`}>
          <span aria-hidden="true" className="h-2 w-2 rotate-45 border border-[#f0c84e] bg-[#b4812e]" />
          {gold} G
        </div>
      </header>

      <div className="relative mt-[2%] min-h-0 flex-1 overflow-hidden border-[3px] border-[#6e5433] bg-[#101410] shadow-[inset_0_0_0_2px_#0a0c0a]">
        {backgroundAvailability ? (
          <img
            src={`${base}town-ashfen.jpg`}
            alt="Ashfen village"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ imageRendering: "pixelated" }}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center bg-[#101410]"
            role="img"
            aria-label="Ashfen village background placeholder"
            data-testid="village-background-placeholder"
          >
            <span className="font-pixel text-[6px] tracking-[0.12em] text-[#7a806f]">
              TOWN ASHFEN · ART NEEDED
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-[#0b100d]/15" aria-hidden="true" />
        {MARKERS.map(({ id, label, left, top }) => {
          if (id === "ghost" && !ghostVisible) return null;
          return (
            <button
              key={id}
              ref={(node) => {
                if (node) markerRefs.current[id] = node;
                else delete markerRefs.current[id];
              }}
              type="button"
              onClick={() => onSelectMarker(id)}
              aria-label={`Talk to ${LABELS[id]}`}
              aria-pressed={selectedMarker === id}
              data-testid={`village-marker-${id}`}
              className={`absolute z-[2] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[3px] rounded-none border-0 bg-transparent px-1 py-1 font-pixel text-[5px] leading-none text-[#f7e6a7] drop-shadow-[1px_2px_0_#16100a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fff0a1] ${
                selectedMarker === id ? "scale-110" : ""
              }`}
              style={{ left, top }}
            >
              <span
                className={`village-gold-diamond h-[9px] w-[9px] rotate-45 border ${
                  id === "ghost"
                    ? "border-[#b9edbb] bg-[#79ba87]"
                    : "border-[#fff0a1] bg-[#d39b36]"
                }`}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap bg-[#19130d]/75 px-1 py-[2px]">{label}</span>
            </button>
          );
        })}
        <div
          className="pointer-events-none absolute inset-0 z-[3] opacity-[0.15]"
          aria-hidden="true"
          style={{ background: "repeating-linear-gradient(to bottom, transparent 0 3px, rgba(0,0,0,.58) 3px 4px)" }}
        />
        {overlayMode === "quest-log" && questLog !== null && (
          <QuestLogPanel
            variant="marker"
            questLog={questLog}
            closeButtonRef={questCloseButtonRef}
            onClaimQuest={onClaimQuest}
            onCloseQuestLog={onCloseQuestLog}
            selectedQuestId={selectedQuestId}
          />
        )}
      </div>

        {overlayMode === "dialogue" && dialogue && (
        <div
          className="gba-panel mt-[2%] flex max-h-[65%] min-h-[34%] shrink-0 gap-[3%] overflow-hidden border-[3px] border-[#8d6b38] bg-[#1c1a14] p-[3.5%] shadow-[inset_2px_2px_0_#463720,inset_-2px_-2px_0_#090807]"
          role="group"
          aria-label="Dialogue. Tap or press Enter to finish typing or advance."
          tabIndex={0}
          onClick={advanceDialogue}
          data-testid="village-dialogue"
        >
          {dialogue.marker !== "crypt" && (
            <div className="relative h-[clamp(54px,22vw,92px)] w-[clamp(54px,22vw,92px)] shrink-0 overflow-hidden border-2 border-[#a27c42] bg-[#11120f]">
              {PORTRAITS[dialogue.marker] && portraitAvailability[dialogue.marker] ? (
                <img
                  src={`${base}${PORTRAITS[dialogue.marker]}`}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                  style={{ imageRendering: "pixelated" }}
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              ) : null}
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="mb-2 flex shrink-0 items-start justify-between gap-2">
              <span className="font-pixel text-[7px] leading-relaxed text-[#f0cc67]">{dialogue.speaker}</span>
              <button
                type="button"
                ref={advanceButtonRef}
                onClick={(event) => {
                  event.stopPropagation();
                  if (feedbackTimerRef.current !== null) {
                    window.clearTimeout(feedbackTimerRef.current);
                    feedbackTimerRef.current = null;
                  }
                  setQuestAcceptedFeedback(false);
                  onCloseDialogue();
                }}
                className="shrink-0 border border-[#806039] px-1.5 py-1 font-pixel text-[5px] text-[#cdbb8f]"
                aria-label="Close dialogue"
                data-testid="village-dialogue-close"
              >
                X
              </button>
            </div>
              <p
                className="min-h-0 flex-1 overflow-y-auto break-words font-display text-[clamp(17px,5vw,24px)] leading-[1.2] text-[#e4d9bd]"
                data-testid="village-dialogue-text"
                data-page-index={dialoguePageIndex}
                data-page-count={dialoguePages.length}
              >
              {questAcceptedFeedback
                ? <span className="font-pixel text-[7px] text-[#f0cc67]" role="status" data-testid="village-quest-accepted">QUEST ACCEPTED</span>
                : <>
                    {currentDialoguePage.slice(0, visibleCharacters)}
                    {visibleCharacters < currentDialoguePage.length && <span aria-hidden="true" className="animate-pulse text-[#efc451]">▌</span>}
                  </>}
            </p>
            <div className="mt-2 flex shrink-0 flex-wrap items-center justify-end gap-2">
              {dialogue.marker === "elder" && dialogueDone && isLastDialoguePage && (
                offeredQuestId ? (
                  <button
                    type="button"
                    disabled={questAcceptedFeedback}
                    onClick={(event) => {
                      event.stopPropagation();
                      setQuestAcceptedFeedback(true);
                      feedbackTimerRef.current = window.setTimeout(() => {
                        feedbackTimerRef.current = null;
                        setQuestAcceptedFeedback(false);
                        onAcceptQuest(offeredQuestId);
                      }, 650);
                    }}
                    className="shrink-0 whitespace-nowrap border-2 border-[#d9ae4b] bg-[#342617] px-2 py-1 font-pixel text-[5px] text-[#f1d47c] disabled:opacity-80"
                    data-testid="village-accept-quest"
                  >
                    ACCEPT QUEST
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenQuestLog();
                    }}
                    className="shrink-0 whitespace-nowrap border-2 border-[#d9ae4b] bg-[#342617] px-2 py-1 font-pixel text-[5px] text-[#f1d47c]"
                    data-testid="village-open-quest-log"
                  >
                    QUESTS
                  </button>
                )
              )}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  advanceDialogue();
                }}
                className="border-2 border-[#e0b84f] bg-[#3a2918] px-2 py-1 font-pixel text-[6px] text-[#ffe18b] shadow-[inset_1px_1px_0_#735834]"
                data-testid="village-dialogue-advance"
                disabled={questAcceptedFeedback}
              >
                {visibleCharacters < currentDialoguePage.length
                  ? "SKIP"
                  : !isLastDialoguePage
                    ? "NEXT"
                    : dialogueDone
                      ? "CLOSE"
                      : "NEXT"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedMarker === "crypt" && !dialogue && (
        <div className="gba-panel mt-[2%] flex min-h-[17%] shrink-0 flex-col items-center justify-center gap-2 border-2 border-[#8e6d3b] bg-[#1b1711] px-3 py-2 text-center">
          <p className="font-pixel text-[7px] leading-relaxed text-[#efcc70]">THE CRYPT GATE</p>
          <p className="font-display text-[18px] leading-tight text-[#d4c5a6]">
            The crypt of Malakar. Cold air breathes through the bars. ENTER?
          </p>
          <button
            type="button"
            ref={gateButtonRef}
            onClick={onVillageAction}
            className="border-2 border-[#dcb652] bg-[#392716] px-4 py-2 font-pixel text-[6px] text-[#ffe08a] shadow-[inset_1px_1px_0_#745b32] active:translate-y-px"
            data-testid="village-enter-crypt"
          >
            ENTER?
          </button>
        </div>
      )}

      <style>{`
        @keyframes village-diamond-pulse {
          0%, 100% { opacity: .78; transform: rotate(45deg) scale(.88); }
          50% { opacity: 1; transform: rotate(45deg) scale(1.14); }
        }
        .village-gold-diamond { animation: village-diamond-pulse 1.05s steps(2, end) infinite; }
        [data-testid="ashfen-village"] :focus-visible { outline: 2px solid #fff0a1; outline-offset: 2px; }
      `}</style>
    </section>
  );
}

export default AshfenVillage;
