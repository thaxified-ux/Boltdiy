/**
 * Split dialogue at word boundaries so longer lines can be read in a compact
 * portrait-mode dialogue box without relying on a tiny scroll region.
 */
export function paginateDialogueText(text: string, maxCharacters = 100): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const pages: string[] = [];
  let page = "";
  for (const word of words) {
    const next = page ? `${page} ${word}` : word;
    if (page && next.length > maxCharacters) {
      pages.push(page);
      page = word;
    } else {
      page = next;
    }
  }
  if (page) pages.push(page);
  return pages;
}

/** Enforce that the quest ledger replaces, rather than overlaps, dialogue. */
export function getVillageOverlayMode(
  dialogueOpen: boolean,
  questLogOpen: boolean,
): "dialogue" | "quest-log" | "none" {
  if (questLogOpen) return "quest-log";
  if (dialogueOpen) return "dialogue";
  return "none";
}
