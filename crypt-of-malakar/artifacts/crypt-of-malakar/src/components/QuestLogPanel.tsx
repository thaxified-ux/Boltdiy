import { useEffect, useRef, useState, type Ref } from "react";
import { formatVt323Text } from "@/lib/render/uiText";
import { isQuestMarkedDone } from "../lib/village/questPresentation";

export type QuestLogEntry = {
  id: string;
  title: string;
  detail: string;
  complete: boolean;
  claimed: boolean;
  reward: string;
  turnInAtSmith?: boolean;
};

const STORY_REWARDS: Record<string, string> = {
  "main-relic": "Story unlock: route to Malakar",
  "main-seal": "Story unlock: Wilds road",
  "main-wilds": "Story unlock: Thornlord's lair",
  "main-thornlord": "Story unlock: final exit",
};

function getQuestDetail(quest: QuestLogEntry) {
  const detail = quest.detail.trim();
  const titleIndex = detail.toLocaleLowerCase().indexOf(quest.title.trim().toLocaleLowerCase());
  if (titleIndex < 0) return detail || null;

  const withoutRepeatedTitle = (
    detail.slice(0, titleIndex) + " " + detail.slice(titleIndex + quest.title.trim().length)
  )
    .replace(/^[\s([\-–—:·]+|[\s)\]—:·]+$/g, "")
    .trim();
  return withoutRepeatedTitle || null;
}

function getQuestReward(quest: QuestLogEntry) {
  if (quest.id === "shrines") return "Swift blessing (+20% speed)";
  if (quest.reward.trim().toLocaleLowerCase() === "story progress") {
    return STORY_REWARDS[quest.id] ?? "Story unlock";
  }
  return quest.reward;
}

export function QuestLogPanel({
  variant,
  questLog,
  onClaimQuest,
  onCloseQuestLog,
  closeButtonRef,
  selectedQuestId,
}: {
  variant: "marker" | "walkable";
  questLog: QuestLogEntry[];
  onClaimQuest: (id: string) => void;
  onCloseQuestLog: () => void;
  closeButtonRef?: Ref<HTMLButtonElement>;
  selectedQuestId?: string | null;
}) {
  const selectedQuestRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [doneExpanded, setDoneExpanded] = useState(false);
  const [scrollHints, setScrollHints] = useState({ up: false, down: false });

  const doneQuests = questLog.filter((quest) => quest.complete && quest.claimed);
  const activeQuests = questLog.filter((quest) => !(quest.complete && quest.claimed));
  const doneQuestIds = doneQuests.map((quest) => quest.id).join("|");
  const selectedIsDone = selectedQuestId
    ? doneQuests.some((quest) => quest.id === selectedQuestId)
    : false;

  useEffect(() => {
    if (selectedIsDone) setDoneExpanded(true);
  }, [selectedIsDone, selectedQuestId]);

  useEffect(() => {
    selectedQuestRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedQuestId, doneExpanded]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const updateHints = () => {
      const canScrollUp = element.scrollTop > 1;
      const canScrollDown = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
      setScrollHints((current) =>
        current.up === canScrollUp && current.down === canScrollDown
          ? current
          : { up: canScrollUp, down: canScrollDown },
      );
    };
    updateHints();
    element.addEventListener("scroll", updateHints, { passive: true });
    const resizeObserver = new ResizeObserver(updateHints);
    resizeObserver.observe(element);
    return () => {
      element.removeEventListener("scroll", updateHints);
      resizeObserver.disconnect();
    };
  }, [activeQuests.length, doneQuestIds, doneExpanded]);

  const renderQuest = (quest: QuestLogEntry) => {
    const completed = isQuestMarkedDone(quest);
    const claimed = completed && quest.claimed;
    const selected = quest.id === selectedQuestId;
    const detail = getQuestDetail(quest);

    return (
      <article
        key={quest.id}
        ref={selected ? selectedQuestRef : undefined}
        className={`quest-ledger-card border ${
          selected
            ? "border-[#e0b84f] bg-[#342617]"
            : "border-[#544027] bg-[#211a12]"
        }`}
        data-testid={`village-quest-${quest.id}`}
        data-selected={selected ? "true" : "false"}
      >
        <div className="flex items-start gap-2">
          <span
            className={`mt-1 flex h-[10px] w-[10px] shrink-0 items-center justify-center border border-[#e4bb55] ${
              completed ? "bg-[#d6a43c]" : "bg-transparent"
            }`}
            role="img"
            aria-label={completed ? (claimed ? "Claimed, complete" : "Completed") : "Incomplete"}
          >
            {completed && (
              <span
                className="h-[3px] w-[5px] -translate-y-[1px] rotate-[-45deg] border-b-2 border-l-2 border-[#17130d]"
                aria-hidden="true"
              />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h3
              className="quest-ledger-title font-pixel leading-[1.25]"
              style={{ color: claimed ? "#ae9b78" : completed ? "#f0d47c" : "#d6c49c" }}
            >
              {formatVt323Text(quest.title)}
            </h3>
            {detail && (
              <p
                className="quest-ledger-detail mt-1 font-display leading-[1.1]"
                style={{ color: claimed ? "#a5967c" : "#cfbea0" }}
              >
                {formatVt323Text(detail)}
              </p>
            )}
            <p
              className="quest-ledger-reward mt-1 font-pixel leading-relaxed"
              style={{ color: claimed ? "#a58d5f" : "#d8ae53" }}
            >
              REWARD: {formatVt323Text(getQuestReward(quest))}
            </p>
          </div>
          {quest.complete && !quest.claimed && (
            quest.turnInAtSmith ? (
              <span
                className="quest-ledger-claim shrink-0 border-2 border-[#8b6b35] bg-[#21180d] px-1 text-center text-[#e4bd5a]"
                data-testid={`village-turn-in-${quest.id}`}
              >
                RETURN TO SMITH
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onClaimQuest(quest.id)}
                className="quest-ledger-claim shrink-0 border-2 border-[#e4bd5a] bg-[#382817] text-[#ffe18a] active:translate-y-px"
                data-testid={`village-claim-${quest.id}`}
              >
                CLAIM
              </button>
            )
          )}
          {claimed && (
            <span className="quest-ledger-claimed shrink-0 font-pixel text-[#8fb27c]">
              CLAIMED
            </span>
          )}
        </div>
      </article>
    );
  };

  const contents = (
    <>
      <div className="quest-ledger-header flex shrink-0 items-center justify-between border-b border-[#70542e]">
        <h2 className="quest-ledger-heading font-pixel text-[#f0cb68]">ELDER'S LEDGER</h2>
        <button
          type="button"
          ref={closeButtonRef}
          onClick={onCloseQuestLog}
          className="quest-ledger-close border border-[#9b783d] bg-[#302315] font-pixel text-[#ead9a8]"
          data-testid="village-quest-close"
        >
          CLOSE
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          className="quest-ledger-scroll h-full min-h-0 overflow-y-auto"
          data-testid="village-quest-scroll"
        >
          <h3 className="quest-ledger-group-heading sticky top-0 z-[1] bg-[#17140f] font-pixel text-[#f0cb68]">
            ACTIVE ({activeQuests.length})
          </h3>
          <div className="quest-ledger-quest-list">
            {activeQuests.map(renderQuest)}
            {variant === "marker" && questLog.length === 0 && (
              <p className="py-3 text-center font-display text-[19px] text-[#baa87c]">
                No village errands yet.
              </p>
            )}
          </div>
          <button
            type="button"
            className="quest-ledger-done-toggle mt-2 flex w-full items-center gap-1 border-t border-[#70542e] text-left font-pixel text-[#d6c49c]"
            aria-expanded={doneExpanded}
            aria-controls="village-quest-done-list"
            onClick={() => setDoneExpanded((expanded) => !expanded)}
            data-testid="village-quest-done-toggle"
          >
            <span aria-hidden="true">{doneExpanded ? "▼" : "▶"}</span>
            <span>DONE ({doneQuests.length})</span>
          </button>
          {doneExpanded && (
            <div id="village-quest-done-list" className="quest-ledger-quest-list pb-1">
              {doneQuests.map(renderQuest)}
            </div>
          )}
        </div>
        {scrollHints.up && (
          <span
            className="pointer-events-none absolute right-2 top-0 z-[2] bg-[#17140f]/90 px-1 font-pixel text-[6px] text-[#f0cb68]"
            aria-hidden="true"
            data-testid="village-quest-scroll-up"
          >
            ▲
          </span>
        )}
        {scrollHints.down && (
          <span
            className="pointer-events-none absolute bottom-0 right-2 z-[2] bg-[#17140f]/90 px-1 font-pixel text-[6px] text-[#f0cb68]"
            aria-hidden="true"
            data-testid="village-quest-scroll-down"
          >
            ▼ SCROLL
          </span>
        )}
      </div>
    </>
  );

  if (variant === "marker") {
    return (
      <div
        className="absolute inset-0 z-10 flex min-h-0 flex-col border-[3px] border-[#b18a43] bg-[#17140f] shadow-[inset_2px_2px_0_#544227,inset_-2px_-2px_0_#080706]"
        style={{ padding: "1.2cqw", boxSizing: "border-box" }}
        data-testid="village-quest-log"
        data-village-quest-log
        role="dialog"
        aria-label="Quest log"
      >
        {contents}
      </div>
    );
  }

  return (
    <section
      className="pointer-events-auto absolute inset-0 flex min-h-0 flex-col border-[3px] border-[#b18a43] bg-[#17140f] shadow-[inset_2px_2px_0_#544227,inset_-2px_-2px_0_#080706]"
      style={{ padding: "1.2cqw", boxSizing: "border-box" }}
      data-testid="village-quest-log"
      data-village-quest-log
      role="dialog"
      aria-label="Quest log"
    >
      {contents}
    </section>
  );
}
