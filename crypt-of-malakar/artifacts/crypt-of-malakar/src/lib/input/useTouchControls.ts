import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  getDefaultTouchControlPositions,
  migrateLegacyTouchControlPositions,
  resolveLegacyTouchControlPositions,
  resetTouchControlGroupPosition,
  type GameSettings,
  type TouchControlGroup,
  type TouchControlPositions,
} from "../gameAudio";
import {
  createTouchInputTracker,
  type VirtualControls,
} from "./touchInput";
import { saveSettings } from "../saveGame";

export type TouchControlMoveGroup = "movement" | "actions";
export type TouchControlDrag = {
  group: TouchControlMoveGroup;
  pointerId: number;
  offsetX: number;
  offsetY: number;
};

export function useTouchControlsInput({
  settings,
  settingsRef,
  setSettings,
  virtualControls,
  setToast,
  isLandscape,
  touchControlsVisible,
}: {
  settings: GameSettings;
  settingsRef: MutableRefObject<GameSettings>;
  setSettings: Dispatch<SetStateAction<GameSettings>>;
  virtualControls: MutableRefObject<VirtualControls>;
  setToast: Dispatch<SetStateAction<string>>;
  isLandscape: boolean;
  touchControlsVisible: boolean;
}) {
  const touchInputsRef = useRef(createTouchInputTracker(virtualControls.current));
  const touchControlsRef = useRef<HTMLDivElement | null>(null);
  const touchGroupRefs = useRef<Record<TouchControlMoveGroup, HTMLDivElement | null>>({
    movement: null,
    actions: null,
  });
  const [touchLayoutMeasuredForMigration, setTouchLayoutMeasuredForMigration] =
    useState(false);
  const touchDragRef = useRef<TouchControlDrag | null>(null);
  const [movingTouchGroup, setMovingTouchGroup] =
    useState<TouchControlMoveGroup | null>(null);
  const [touchControlMoveAnnouncement, setTouchControlMoveAnnouncement] = useState({
    id: 0,
    text: "",
  });

  const setTouchControlPosition = useCallback((
    group: TouchControlMoveGroup,
    position: { x: number; y: number },
    persist = false,
    customized = false,
  ) => {
    const next = {
      ...settingsRef.current,
      touchControlPositionsCustomized:
        settingsRef.current.touchControlPositionsCustomized || customized,
      touchControlPositions: {
        ...settingsRef.current.touchControlPositions,
        [group]: position,
      },
    };
    settingsRef.current = next;
    setSettings(next);
    if (persist) saveSettings(next);
  }, [setSettings, settingsRef]);

  const resetTouchControlGroup = useCallback((group: TouchControlGroup) => {
    const next = resetTouchControlGroupPosition(settingsRef.current, group);
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
    setToast(`${group === "movement" ? "MOVEMENT" : "ACTION"} CONTROLS RESET`);
  }, [setSettings, setToast, settingsRef]);

  const resetTouchControlPositions = useCallback(() => {
    const movementReset = resetTouchControlGroupPosition(
      settingsRef.current,
      "movement",
    );
    const next = resetTouchControlGroupPosition(movementReset, "actions");
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
    setToast("TOUCH LAYOUT RESET");
  }, [setSettings, setToast, settingsRef]);

  const resolveLegacyTouchLayout = useCallback((useSelectedHandDefaults: boolean) => {
    const next = resolveLegacyTouchControlPositions(
      settingsRef.current,
      useSelectedHandDefaults,
    );
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
  }, [setSettings, settingsRef]);

  const clampTouchControlPositions = useCallback(() => {
    if (isLandscape || settingsRef.current.touchControlPositionsMigrationPending) return;
    const overlay = touchControlsRef.current;
    if (!overlay) return;
    const bounds = overlay.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    // Repair a collapsed layout only when both groups overlap on both axes.
    // Matching x positions alone is valid when the groups occupy opposite
    // vertical corners. Deliberately customized positions always take priority.
    const saved = settingsRef.current.touchControlPositions;
    if (
      !settingsRef.current.touchControlPositionsCustomized &&
      Math.abs(saved.movement.x - saved.actions.x) < 0.1 &&
      Math.abs(saved.movement.y - saved.actions.y) < 0.1
    ) {
      const defaults = getDefaultTouchControlPositions(settingsRef.current.leftHanded);
      const next = {
        ...settingsRef.current,
        touchControlPositionsCustomized: false,
        touchControlPositions: defaults,
      };
      settingsRef.current = next;
      setSettings(next);
      saveSettings(next);
      return;
    }
    (["movement", "actions"] as const).forEach((group) => {
      const element = touchGroupRefs.current[group];
      if (!element) return;
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const position = settingsRef.current.touchControlPositions[group];
      const centerX = bounds.left + position.x * bounds.width;
      const centerY = bounds.top + position.y * bounds.height;
      const minX = bounds.left + Math.min(bounds.width / 2, width / 2 + 8);
      const maxX = bounds.right - Math.min(bounds.width / 2, width / 2 + 8);
      const minY = bounds.top + Math.min(bounds.height / 2, height / 2 + 8);
      const maxY = bounds.bottom - Math.min(bounds.height / 2, height / 2 + 8);
      const clamped = {
        // A group as large as the overlay has nowhere to move. Centring it would
        // stack both groups, which the repair above would then undo, forever.
        x: minX < maxX ? Math.max(minX, Math.min(maxX, centerX)) : centerX,
        y: minY < maxY ? Math.max(minY, Math.min(maxY, centerY)) : centerY,
      };
      const normalized = {
        x: (clamped.x - bounds.left) / bounds.width,
        y: (clamped.y - bounds.top) / bounds.height,
      };
      // Dividing back into fractions leaves rounding noise. Treating that as a
      // move would save and re-render forever, so ignore sub-pixel differences.
      if (
        Math.abs(clamped.x - centerX) > 0.5 ||
        Math.abs(clamped.y - centerY) > 0.5
      ) {
        setTouchControlPosition(group, normalized, true);
      }
    });
  }, [isLandscape, setSettings, setTouchControlPosition, settingsRef]);

  useLayoutEffect(() => {
    if (isLandscape) {
      setTouchLayoutMeasuredForMigration(false);
      return;
    }
    if (!settings.touchControlPositionsMigrationPending) {
      setTouchLayoutMeasuredForMigration(false);
      return;
    }
    const overlay = touchControlsRef.current;
    const movement = touchGroupRefs.current.movement;
    const actions = touchGroupRefs.current.actions;
    if (!overlay || !movement || !actions) {
      setTouchLayoutMeasuredForMigration(false);
      return;
    }
    const bounds = overlay.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      setTouchLayoutMeasuredForMigration(false);
      return;
    }

    const groupSizes = {
      movement: movement.getBoundingClientRect(),
      actions: actions.getBoundingClientRect(),
    };
    if (
      !groupSizes.movement.width ||
      !groupSizes.movement.height ||
      !groupSizes.actions.width ||
      !groupSizes.actions.height
    ) {
      setTouchLayoutMeasuredForMigration(false);
      return;
    }
    setTouchLayoutMeasuredForMigration(true);
    const clampDefaults = (positions: TouchControlPositions): TouchControlPositions => {
      const result = { movement: { ...positions.movement }, actions: { ...positions.actions } };
      (["movement", "actions"] as const).forEach((group) => {
        const { width, height } = groupSizes[group];
        const insetX = Math.min(bounds.width / 2, width / 2 + 8);
        const insetY = Math.min(bounds.height / 2, height / 2 + 8);
        result[group] = {
          x: Math.max(insetX / bounds.width, Math.min(1 - insetX / bounds.width, result[group].x)),
          y: Math.max(insetY / bounds.height, Math.min(1 - insetY / bounds.height, result[group].y)),
        };
      });
      return result;
    };
    const migration = migrateLegacyTouchControlPositions(
      settingsRef.current,
      [
        clampDefaults(getDefaultTouchControlPositions(false)),
        clampDefaults(getDefaultTouchControlPositions(true)),
      ],
      getDefaultTouchControlPositions(settingsRef.current.leftHanded),
    );
    settingsRef.current = migration;
    setSettings(migration);
    saveSettings(migration);
  }, [
    settings.leftHanded,
    settings.touchActionsEnabled,
    settings.touchControlPositionsMigrationPending,
    settings.touchControlSize,
    settings.touchMovementEnabled,
    setSettings,
    settingsRef,
    isLandscape,
  ]);

  useEffect(() => {
    clampTouchControlPositions();
    window.addEventListener("resize", clampTouchControlPositions);
    return () => window.removeEventListener("resize", clampTouchControlPositions);
  }, [
    clampTouchControlPositions,
    settings.touchControlPositions,
    settings.touchControlSize,
    settings.touchMovementEnabled,
    settings.touchActionsEnabled,
    isLandscape,
    touchControlsVisible,
  ]);

  const beginTouchControlMove = (
    group: TouchControlMoveGroup,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const element = touchGroupRefs.current[group];
    if (!element) return;
    const rect = element.getBoundingClientRect();
    touchDragRef.current = {
      group,
      pointerId: event.pointerId,
      offsetX: event.clientX - (rect.left + rect.width / 2),
      offsetY: event.clientY - (rect.top + rect.height / 2),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setMovingTouchGroup(group);
  };

  const moveTouchControl = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const dragState = touchDragRef.current;
    const overlay = touchControlsRef.current;
    const element = dragState && touchGroupRefs.current[dragState.group];
    if (!dragState || !overlay || !element || dragState.pointerId !== event.pointerId) return;
    const bounds = overlay.getBoundingClientRect();
    const { width, height } = element.getBoundingClientRect();
    const insetX = Math.min(bounds.width / 2, width / 2 + 8);
    const insetY = Math.min(bounds.height / 2, height / 2 + 8);
    const centerX = Math.max(
      bounds.left + insetX,
      Math.min(bounds.right - insetX, event.clientX - dragState.offsetX),
    );
    const centerY = Math.max(
      bounds.top + insetY,
      Math.min(bounds.bottom - insetY, event.clientY - dragState.offsetY),
    );
    setTouchControlPosition(dragState.group, {
      x: (centerX - bounds.left) / bounds.width,
      y: (centerY - bounds.top) / bounds.height,
    }, false, true);
  };

  const moveTouchControlByKeyboard = (
    group: TouchControlMoveGroup,
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    const offsets: Record<string, { x: number; y: number }> = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    event.stopPropagation();

    const overlay = touchControlsRef.current;
    const element = touchGroupRefs.current[group];
    if (!overlay || !element) return;
    const bounds = overlay.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const { width, height } = element.getBoundingClientRect();
    const insetX = Math.min(bounds.width / 2, width / 2 + 8);
    const insetY = Math.min(bounds.height / 2, height / 2 + 8);
    const current = settingsRef.current.touchControlPositions[group];
    const step = event.shiftKey ? 0.05 : 0.02;
    const direction = ({
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
    } as Record<string, string>)[event.key];
    const centerX = Math.max(
      bounds.left + insetX,
      Math.min(
        bounds.right - insetX,
        bounds.left + current.x * bounds.width + offset.x * bounds.width * step,
      ),
    );
    const centerY = Math.max(
      bounds.top + insetY,
      Math.min(
        bounds.bottom - insetY,
        bounds.top + current.y * bounds.height + offset.y * bounds.height * step,
      ),
    );
    const position = {
      x: (centerX - bounds.left) / bounds.width,
      y: (centerY - bounds.top) / bounds.height,
    };
    if (
      (offset.x !== 0 && Math.abs(position.x - current.x) < 1e-9) ||
      (offset.y !== 0 && Math.abs(position.y - current.y) < 1e-9)
    ) {
      return;
    }
    setTouchControlPosition(group, position, true, true);
    const label = group === "movement" ? "Movement" : "Action";
    setTouchControlMoveAnnouncement((previous) => ({
      id: previous.id + 1,
      text: `${label} controls moved ${direction}.`,
    }));
  };

  const finishTouchControlMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (touchDragRef.current?.pointerId !== event.pointerId) return;
    touchDragRef.current = null;
    setMovingTouchGroup(null);
    saveSettings(settingsRef.current);
  };

  return {
    touchInputsRef,
    touchControlsRef,
    touchGroupRefs,
    touchLayoutMeasuredForMigration,
    touchDragRef,
    movingTouchGroup,
    touchControlMoveAnnouncement,
    setTouchControlPosition,
    resetTouchControlGroup,
    resetTouchControlPositions,
    resolveLegacyTouchLayout,
    beginTouchControlMove,
    moveTouchControl,
    moveTouchControlByKeyboard,
    finishTouchControlMove,
  };
}
