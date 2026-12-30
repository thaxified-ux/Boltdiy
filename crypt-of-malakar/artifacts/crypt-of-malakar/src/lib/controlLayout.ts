export const CONTROL_LAYOUT_IDS = [
  "dpad",
  "attack",
  "skill-1",
  "skill-2",
  "skill-3",
  "potion-hp",
  "potion-mp",
  "menu",
  "nav-quests",
  "nav-inventory",
  "nav-stats",
  "nav-skills",
  "minimap",
  "hud-bars",
  "quest-line",
] as const;

export type ControlLayoutId = (typeof CONTROL_LAYOUT_IDS)[number];
export type ControlLayoutOrientation = "landscape" | "portrait";
export type ControlLayoutEntry = {
  anchorX: "left" | "right";
  anchorY: "top" | "bottom";
  offsetX: number;
  offsetY: number;
  scale: number;
  opacity: number;
};
export type ControlLayout = {
  version: 1;
  orientation: ControlLayoutOrientation;
  elements: Partial<Record<ControlLayoutId, ControlLayoutEntry>>;
};

const IDS = new Set<string>(CONTROL_LAYOUT_IDS);

export function getControlLayoutStorageKey(
  orientation: ControlLayoutOrientation,
) {
  return `controlLayout.v1.${orientation}`;
}

export function createControlLayout(
  orientation: ControlLayoutOrientation,
  elements: Partial<Record<ControlLayoutId, ControlLayoutEntry>> = {},
): ControlLayout {
  return { version: 1, orientation, elements };
}

export function sanitizeControlLayout(
  value: unknown,
  orientation?: ControlLayoutOrientation,
): ControlLayout | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ControlLayout>;
  if (
    raw.version !== 1 ||
    (raw.orientation !== "landscape" && raw.orientation !== "portrait") ||
    (orientation && raw.orientation !== orientation) ||
    !raw.elements ||
    typeof raw.elements !== "object"
  ) {
    return null;
  }

  const elements: ControlLayout["elements"] = {};
  for (const [id, entryValue] of Object.entries(raw.elements)) {
    if (!IDS.has(id) || !entryValue || typeof entryValue !== "object") continue;
    const entry = entryValue as Partial<ControlLayoutEntry>;
    if (
      (entry.anchorX !== "left" && entry.anchorX !== "right") ||
      (entry.anchorY !== "top" && entry.anchorY !== "bottom") ||
      !Number.isFinite(entry.offsetX) ||
      !Number.isFinite(entry.offsetY) ||
      !Number.isFinite(entry.scale) ||
      !Number.isFinite(entry.opacity)
    ) {
      continue;
    }
    elements[id as ControlLayoutId] = {
      anchorX: entry.anchorX,
      anchorY: entry.anchorY,
      offsetX: Math.max(0, Math.min(1000, Number(entry.offsetX))),
      offsetY: Math.max(0, Math.min(1000, Number(entry.offsetY))),
      scale: Math.max(0.6, Math.min(1.6, Number(entry.scale))),
      opacity: Math.max(0.3, Math.min(1, Number(entry.opacity))),
    };
  }
  return createControlLayout(raw.orientation, elements);
}

export function readControlLayout(
  orientation: ControlLayoutOrientation,
): ControlLayout | null {
  try {
    const raw = window.localStorage.getItem(
      getControlLayoutStorageKey(orientation),
    );
    if (!raw) return null;
    return sanitizeControlLayout(JSON.parse(raw), orientation);
  } catch {
    return null;
  }
}

export function writeControlLayout(layout: ControlLayout): boolean {
  try {
    const sanitized = sanitizeControlLayout(layout, layout.orientation);
    if (!sanitized) return false;
    window.localStorage.setItem(
      getControlLayoutStorageKey(layout.orientation),
      JSON.stringify(sanitized),
    );
    return true;
  } catch {
    return false;
  }
}

export function removeControlLayout(
  orientation: ControlLayoutOrientation,
): boolean {
  try {
    window.localStorage.removeItem(getControlLayoutStorageKey(orientation));
    return true;
  } catch {
    return false;
  }
}

export function entryCenter(
  entry: ControlLayoutEntry,
  width: number,
  height: number,
  unit: number,
) {
  return {
    x: entry.anchorX === "left"
      ? entry.offsetX * unit
      : width - entry.offsetX * unit,
    y: entry.anchorY === "top"
      ? entry.offsetY * unit
      : height - entry.offsetY * unit,
  };
}

export function entryFromCenter(
  x: number,
  y: number,
  width: number,
  height: number,
  unit: number,
  elementWidth: number,
  elementHeight: number,
  scale = 1,
  opacity = 1,
  snap = false,
): ControlLayoutEntry {
  const safeUnit = Math.max(0.01, unit);
  const halfWidth = Math.max(0, elementWidth * scale / 2);
  const halfHeight = Math.max(0, elementHeight * scale / 2);
  let safeX = Math.max(halfWidth, Math.min(width - halfWidth, x));
  let safeY = Math.max(halfHeight, Math.min(height - halfHeight, y));
  if (snap) {
    safeX = Math.round(safeX / (2 * safeUnit)) * 2 * safeUnit;
    safeY = Math.round(safeY / (2 * safeUnit)) * 2 * safeUnit;
    safeX = Math.max(halfWidth, Math.min(width - halfWidth, safeX));
    safeY = Math.max(halfHeight, Math.min(height - halfHeight, safeY));
  }
  return {
    anchorX: safeX <= width / 2 ? "left" : "right",
    anchorY: safeY <= height / 2 ? "top" : "bottom",
    offsetX: Math.round(
      (safeX <= width / 2 ? safeX : width - safeX) / safeUnit,
    ),
    offsetY: Math.round(
      (safeY <= height / 2 ? safeY : height - safeY) / safeUnit,
    ),
    scale: Math.max(0.6, Math.min(1.6, scale)),
    opacity: Math.max(0.3, Math.min(1, opacity)),
  };
}

export function copyControlLayout(layout: ControlLayout): ControlLayout {
  return {
    version: 1,
    orientation: layout.orientation,
    elements: Object.fromEntries(
      Object.entries(layout.elements).map(([id, entry]) => [
        id,
        entry ? { ...entry } : entry,
      ]),
    ) as ControlLayout["elements"],
  };
}
