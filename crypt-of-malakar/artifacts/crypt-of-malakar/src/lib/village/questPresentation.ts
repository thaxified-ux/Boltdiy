export function isQuestMarkedDone(quest: { complete: boolean; claimed: boolean }): boolean {
  // Story objectives are represented as "claimed" even before completion;
  // only a completed objective should receive the checkmark.
  return quest.complete;
}

export function getNextOfferedQuestId(
  quests: readonly { id: string; complete: boolean; offerNpc?: "elder" | "smith" | "bellwater" }[],
  activeQuestId?: string | null,
  acceptedQuestIds: readonly string[] = [],
): string | null {
  const elderQuests = quests.filter((quest) =>
    quest.offerNpc !== "smith" && quest.offerNpc !== "bellwater"
  );
  const accepted = new Set(acceptedQuestIds);
  if (
    (activeQuestId && elderQuests.some((quest) => quest.id === activeQuestId && !quest.complete)) ||
    elderQuests.some((quest) => accepted.has(quest.id) && !quest.complete)
  ) {
    return null;
  }
  return elderQuests.find((quest) => !quest.complete && !accepted.has(quest.id))?.id ?? null;
}

export function markUnseenQuestUpdate(
  state: { unseenQuestUpdate?: boolean } | null | undefined,
) {
  if (state) state.unseenQuestUpdate = true;
}

export function shouldShowElderQuestMarker(
  quests: readonly { id: string; complete: boolean; claimed: boolean }[],
  acceptedQuestIds: readonly string[] = [],
) {
  return quests.some((quest) => quest.complete && !quest.claimed) ||
    getNextOfferedQuestId(quests, null, acceptedQuestIds) !== null;
}

export function clearUnseenQuestUpdate(
  state: { unseenQuestUpdate?: boolean } | null | undefined,
) {
  if (state) state.unseenQuestUpdate = false;
}

export function shouldShowQuestUpdateBadge(
  state: { unseenQuestUpdate?: boolean } | null | undefined,
  quests: readonly { complete: boolean; claimed: boolean }[],
) {
  return state?.unseenQuestUpdate === true ||
    quests.some((quest) => quest.complete && !quest.claimed);
}

const SIDE_QUEST_UNLOCKS: Record<string, (done: ReadonlySet<string>) => boolean> = {
  "wilds-hunt": (done) => done.has("main-wilds"),
  "bellwater-moonmints": (done) => done.has("bellwater-lantern"),
  "bellwater-sunken-bell": (done) => done.has("bellwater-moonmints"),
};

/**
 * What the ledger may show: everything finished, the current story step, and
 * errands the player can already work on. Later story steps stay unnamed.
 */
export function getVisibleQuests<T extends { id: string; complete: boolean }>(
  quests: readonly T[],
): T[] {
  const done = new Set(quests.filter((quest) => quest.complete).map((quest) => quest.id));
  const currentStoryId = quests.find((quest) => quest.id.startsWith("main-") && !quest.complete)?.id;
  return quests.filter((quest) =>
    quest.complete ||
    (quest.id.startsWith("main-")
      ? quest.id === currentStoryId
      : SIDE_QUEST_UNLOCKS[quest.id]?.(done) ?? true)
  );
}
