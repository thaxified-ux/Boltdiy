import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { VillageMarkerId } from "./AshfenVillage";
import { QuestLogPanel, type QuestLogEntry } from "./QuestLogPanel";
import { getVillageOverlayMode, paginateDialogueText } from "../lib/village/dialoguePages";
import { formatVt323Text } from "@/lib/render/uiText";

export type AshfenVillageInteractionHandle = {
  pressAction: () => void;
};

export type AshfenDialogue = {
  marker: VillageMarkerId;
  speaker: string;
  text: string;
  portrait?: "nera" | "orin";
};

export type AshfenQuestEntry = QuestLogEntry;

type Props = {
  dialogue: AshfenDialogue | null;
  dialogueDone: boolean;
  portraitAvailability: Partial<Record<VillageMarkerId, boolean>>;
  questLog: AshfenQuestEntry[] | null;
  offeredQuestId?: string | null;
  selectedQuestId?: string | null;
  gatePrompt: boolean;
  gateTitle?: string;
  gateDescription?: string;
  gateEnterLabel?: string;
  gateStayLabel?: string;
  onAdvanceDialogue: () => void;
  onOpenQuestLog: () => void;
  onAcceptQuest: (id: string) => void;
  onClaimQuest: (id: string) => void;
  onCloseQuestLog: () => void;
  onCloseDialogue: () => void;
  onEnterGate: () => void;
  onStayAtGate: () => void;
};

const PORTRAITS: Partial<Record<VillageMarkerId, string>> = {
  elder: "portrait-elder.jpg",
  smith: "portrait-smith.jpg",
  sister: "portrait-sister.jpg",
  merchant: "portrait-merchant.jpg",
  ghost: "portrait-ghost.jpg",
};

const DIALOGUE_PORTRAITS = {
  nera: "nera.png",
  orin: "orin.png",
} as const;

export const AshfenVillageInteraction = forwardRef<AshfenVillageInteractionHandle, Props>(
  function AshfenVillageInteraction({
    dialogue,
    dialogueDone,
    portraitAvailability,
    questLog,
    offeredQuestId,
    selectedQuestId,
    gatePrompt,
    gateTitle,
    gateDescription,
    gateEnterLabel,
    gateStayLabel,
    onAdvanceDialogue,
    onOpenQuestLog,
    onAcceptQuest,
    onClaimQuest,
    onCloseQuestLog,
    onCloseDialogue,
    onEnterGate,
    onStayAtGate,
  }, ref) {
    const [visibleCharacters, setVisibleCharacters] = useState(0);
    const [dialoguePageIndex, setDialoguePageIndex] = useState(0);
    const [questAcceptedFeedback, setQuestAcceptedFeedback] = useState(false);
    const feedbackTimerRef = useRef<number | null>(null);
    const dialogueRef = useRef(dialogue);
    const visibleRef = useRef(visibleCharacters);
    const questLogRef = useRef(questLog);
    const gatePromptRef = useRef(gatePrompt);
    dialogueRef.current = dialogue;
    visibleRef.current = visibleCharacters;
    questLogRef.current = questLog;
    gatePromptRef.current = gatePrompt;

    useEffect(() => {
      setVisibleCharacters(0);
      setDialoguePageIndex(0);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      setQuestAcceptedFeedback(false);
      visibleRef.current = 0;
    }, [dialogue?.marker, dialogue?.speaker, dialogue?.text]);

    useEffect(() => () => {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    }, []);

    const dialoguePages = dialogue ? paginateDialogueText(dialogue.text, 160) : [];
    const currentPage = dialoguePages[dialoguePageIndex] ?? "";

    useEffect(() => {
      if (!dialogue || visibleCharacters >= currentPage.length) return;
      const timer = window.setInterval(() => {
        setVisibleCharacters((count) => Math.min(currentPage.length, count + 1));
      }, 24);
      return () => window.clearInterval(timer);
    }, [dialogue, currentPage, visibleCharacters]);

    const pressAction = () => {
      if (questLogRef.current) {
        onCloseQuestLog();
        return;
      }
      if (gatePromptRef.current) {
        onEnterGate();
        return;
      }
      const current = dialogueRef.current;
      if (!current) return;
      if (questAcceptedFeedback) return;
      if (visibleRef.current < currentPage.length) {
        visibleRef.current = currentPage.length;
        setVisibleCharacters(currentPage.length);
      } else if (dialoguePageIndex < dialoguePages.length - 1) {
        setDialoguePageIndex((page) => page + 1);
        visibleRef.current = 0;
        setVisibleCharacters(0);
      } else {
        onAdvanceDialogue();
      }
    };

    useImperativeHandle(ref, () => ({ pressAction }), [
      currentPage,
      dialoguePageIndex,
      dialoguePages.length,
      onAdvanceDialogue,
      questAcceptedFeedback,
      onCloseQuestLog,
      onEnterGate,
      onOpenQuestLog,
    ]);

    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          if (questLogRef.current) {
            event.preventDefault();
            onCloseQuestLog();
          } else if (dialogueRef.current) {
            event.preventDefault();
            if (feedbackTimerRef.current !== null) {
              window.clearTimeout(feedbackTimerRef.current);
              feedbackTimerRef.current = null;
            }
            setQuestAcceptedFeedback(false);
            onCloseDialogue();
          } else if (gatePromptRef.current) {
            event.preventDefault();
            onStayAtGate();
          }
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [onAdvanceDialogue, onCloseDialogue, onCloseQuestLog, onEnterGate, onStayAtGate]);

    const base = import.meta.env.BASE_URL;
    const overlayMode = getVillageOverlayMode(Boolean(dialogue), questLog !== null);
    return (
      <div className="pointer-events-none absolute inset-0 z-50" data-testid="ashfen-village-interaction">
        {overlayMode === "quest-log" && questLog !== null && (
          <QuestLogPanel
            variant="walkable"
            questLog={questLog}
            onClaimQuest={onClaimQuest}
            onCloseQuestLog={onCloseQuestLog}
            selectedQuestId={selectedQuestId}
          />
        )}

        {overlayMode === "dialogue" && dialogue && (
          <section
            className="pointer-events-auto absolute bottom-[3%] left-[3%] right-[3%] flex max-h-[68%] min-h-[36%] gap-[3%] overflow-hidden border-[3px] border-[#8d6b38] bg-[#1c1a14]/[.98] p-[3.5%] shadow-[inset_2px_2px_0_#463720,inset_-2px_-2px_0_#090807]"
            role="group"
            aria-label="Dialogue. Tap or press Enter to finish typing or advance."
            onClick={pressAction}
            data-testid="village-dialogue"
          >
            {(dialogue.portrait || PORTRAITS[dialogue.marker]) && (
                <div data-dialogue-portrait className="h-[clamp(44px,20vw,76px)] w-[clamp(44px,20vw,76px)] shrink-0 overflow-hidden border-2 border-[#a27c42] bg-[#11120f]">
                {(dialogue.portrait || portraitAvailability[dialogue.marker]) && (
                  <img
                    src={`${base}${dialogue.portrait
                      ? DIALOGUE_PORTRAITS[dialogue.portrait]
                      : PORTRAITS[dialogue.marker]}`}
                    alt=""
                    draggable={false}
                    className="h-full w-full object-cover"
                    style={{ imageRendering: "pixelated" }}
                    data-testid="village-dialogue-portrait"
                  />
                )}
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="mb-2 flex shrink-0 items-start justify-between gap-2">
                <span className="font-pixel text-[7px] leading-relaxed text-[#f0cc67]">{formatVt323Text(dialogue.speaker)}</span>
                <button
                  type="button"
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
                className="min-h-0 flex-1 overflow-y-auto break-words font-display text-[clamp(13px,4vw,18px)] leading-[1.2] text-[#e4d9bd]"
                data-testid="village-dialogue-text"
                data-page-index={dialoguePageIndex}
                data-page-count={dialoguePages.length}
              >
                {questAcceptedFeedback
                  ? <span className="font-pixel text-[7px] text-[#f0cc67]" role="status" data-testid="village-quest-accepted">QUEST ACCEPTED</span>
                  : <>
                      {formatVt323Text(currentPage.slice(0, visibleCharacters))}
                      {visibleCharacters < currentPage.length && <span aria-hidden="true" className="animate-pulse text-[#efc451]">▌</span>}
                    </>}
              </p>
              <div className="mt-2 flex shrink-0 flex-wrap justify-end gap-2">
                {dialogue.marker === "elder" && dialogueDone && dialoguePageIndex === dialoguePages.length - 1 && (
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
                    pressAction();
                  }}
                  className="border-2 border-[#e0b84f] bg-[#3a2918] px-2 py-1 font-pixel text-[6px] text-[#ffe18b] shadow-[inset_1px_1px_0_#735834]"
                  data-testid="village-dialogue-advance"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
                  }}
                  onKeyUp={(event) => {
                    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
                  }}
                  disabled={questAcceptedFeedback}
                >
                  {visibleCharacters < currentPage.length
                    ? "SHOW TEXT"
                    : dialoguePageIndex < dialoguePages.length - 1
                      ? "NEXT"
                      : dialogueDone
                        ? "DONE"
                        : "NEXT"}
                </button>
              </div>
            </div>
          </section>
        )}

        {gatePrompt && !dialogue && (
          <section className="pointer-events-auto absolute bottom-[5%] left-[4%] right-[4%] border-2 border-[#8e6d3b] bg-[#1b1711]/[.98] px-3 py-2 text-center">
            <p className="font-pixel text-[7px] leading-relaxed text-[#efcc70]">{formatVt323Text(gateTitle ?? "CRYPT GATE")}</p>
            <p className="mt-1 font-display text-[17px] leading-tight text-[#d4c5a6]">
              {formatVt323Text(gateDescription ?? "Cold air breathes through the bars.")}
            </p>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" onClick={onEnterGate} className="border-2 border-[#dcb652] bg-[#392716] px-4 py-2 font-pixel text-[6px] text-[#ffe08a]" data-testid="village-enter-crypt">
                {gateEnterLabel ?? "ENTER"}
              </button>
              <button type="button" onClick={onStayAtGate} className="border border-[#806039] bg-[#201b15] px-4 py-2 font-pixel text-[6px] text-[#cdbb8f]" data-testid="village-stay-crypt">
                {gateStayLabel ?? "STAY"}
              </button>
            </div>
          </section>
        )}
      </div>
    );
  },
);

