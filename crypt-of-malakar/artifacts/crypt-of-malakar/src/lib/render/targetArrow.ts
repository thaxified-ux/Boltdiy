export type TargetArrowPosition = {
  x: number;
  y: number;
  angle: number;
};

export type WorldTargetCue =
  | { type: "marker"; x: number; y: number }
  | ({ type: "edge-arrow" } & TargetArrowPosition);

export function getWorldTargetCue(input: {
  heroX: number;
  heroY: number;
  targetX: number;
  targetY: number;
  cameraX: number;
  cameraY: number;
  viewWidth: number;
  viewHeight: number;
  margin?: number;
  topInset?: number;
}): WorldTargetCue | null {
  const margin = Math.max(1, input.margin ?? 7);
  const top = Math.max(margin, input.topInset ?? 24);
  const screenX = input.targetX - input.cameraX;
  const screenY = input.targetY - input.cameraY;
  if (
    screenX >= margin &&
    screenX <= input.viewWidth - margin &&
    screenY >= top &&
    screenY <= input.viewHeight - margin
  ) {
    return { type: "marker", x: screenX, y: screenY };
  }
  const arrow = getTargetArrowPosition(input);
  return arrow ? { type: "edge-arrow", ...arrow } : null;
}

export function getTargetArrowPosition(input: {
  heroX: number;
  heroY: number;
  targetX: number;
  targetY: number;
  cameraX: number;
  cameraY: number;
  viewWidth: number;
  viewHeight: number;
  margin?: number;
  topInset?: number;
}): TargetArrowPosition | null {
  const margin = Math.max(1, input.margin ?? 7);
  const top = Math.max(margin, input.topInset ?? 24);
  const startX = Math.max(margin, Math.min(input.viewWidth - margin, input.heroX - input.cameraX));
  const startY = Math.max(top, Math.min(input.viewHeight - margin, input.heroY - input.cameraY));
  const dx = input.targetX - input.heroX;
  const dy = input.targetY - input.heroY;
  if (dx === 0 && dy === 0) return null;

  const intersections: number[] = [];
  if (dx > 0) intersections.push((input.viewWidth - margin - startX) / dx);
  else if (dx < 0) intersections.push((margin - startX) / dx);
  if (dy > 0) intersections.push((input.viewHeight - margin - startY) / dy);
  else if (dy < 0) intersections.push((top - startY) / dy);
  const positive = intersections.filter((value) => Number.isFinite(value) && value >= 0);
  const distance = Math.min(...positive);
  if (!Number.isFinite(distance)) return null;
  return {
    x: Math.max(margin, Math.min(input.viewWidth - margin, startX + dx * distance)),
    y: Math.max(top, Math.min(input.viewHeight - margin, startY + dy * distance)),
    angle: Math.atan2(dy, dx),
  };
}
