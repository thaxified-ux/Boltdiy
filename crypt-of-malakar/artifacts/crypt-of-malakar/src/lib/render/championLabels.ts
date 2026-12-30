import { GBA_H, getGameViewWidth } from "./constants";

export type ChampionLabelCandidate = {
  id: number;
  x: number;
  baselineY: number;
  width: number;
  height?: number;
};

export function layoutChampionLabels(
  candidates: readonly ChampionLabelCandidate[],
  viewportWidth = getGameViewWidth(),
  viewportHeight = GBA_H,
): Map<number, number> {
  const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  const result = new Map<number, number>();
  const sorted = [...candidates].sort(
    (a, b) => a.baselineY - b.baselineY || a.x - b.x || a.id - b.id,
  );

  for (const candidate of sorted) {
    const height = candidate.height ?? 9;
    const left = candidate.x - candidate.width / 2;
    const right = candidate.x + candidate.width / 2;
    const preferredOffsets = [0];
    for (let step = 1; step <= 12; step += 1) {
      preferredOffsets.push(-step * (height + 1), step * (height + 1));
    }

    const baselineY = preferredOffsets
      .map((offset) => candidate.baselineY + offset)
      .find((baseline) => {
        const top = baseline - height + 2;
        const bottom = baseline + 2;
        if (top < 1 || bottom >= viewportHeight) return false;
        return placed.every((other) =>
          right + 1 <= other.left ||
          left - 1 >= other.right ||
          bottom + 1 <= other.top ||
          top - 1 >= other.bottom
        );
      });

    const finalBaseline = baselineY ?? Math.min(viewportHeight - 3, candidate.baselineY);
    result.set(candidate.id, finalBaseline);
    placed.push({
      left,
      right,
      top: finalBaseline - height + 2,
      bottom: finalBaseline + 2,
    });
  }
  return result;
}
