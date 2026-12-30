import { PLAYER_CLASS_IDS, type PlayerClassId } from "../playerClasses";
import { resolveActionButtonRoute } from "./actionRouting";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

type TouchInputTracker = {
  pressDirection: (pointerId: number, dx: number, dy: number) => void;
  pressControl: (pointerId: number, key: "atk" | "potHp" | "potMp") => void;
  releasePointer: (pointerId: number) => void;
  cancelPointer: (pointerId: number) => void;
};

export function createPointerInputHandlers({
  introOpen,
  optionsOpen,
  screen,
  titlePressStartOpen,
  classSelectOpen,
  classSelectIndex,
  activeOptionRows,
  optIdx,
  titleRows,
  menuIdx,
  audio,
  stateRef,
  touchInputs,
  setOptIdx,
  setMenuIdx,
  setClassSelectOpen,
  setClassSelectIndex,
  runRow,
  advanceTitlePressStart,
  chooseClassForNewGame,
  performVillageAction,
  onSouthRoadCancel,
  lastDpadTouchRef,
}: {
  introOpen: boolean;
  optionsOpen: boolean;
  screen: string;
  titlePressStartOpen: boolean;
  classSelectOpen: boolean;
  classSelectIndex: number;
  activeOptionRows: Array<{ adjust?: (delta: number) => void }>;
  optIdx: number;
  titleRows: unknown[];
  menuIdx: number;
  audio: { init: () => void; sfx: (name: "move") => void };
  stateRef: { current: any };
  touchInputs: TouchInputTracker;
  setOptIdx: (update: (index: number) => number) => void;
  setMenuIdx: (update: (index: number) => number) => void;
  setClassSelectOpen: (open: boolean) => void;
  setClassSelectIndex: (update: (index: number) => number) => void;
  runRow: (rows: any[], index: number) => void;
  advanceTitlePressStart: () => void;
  chooseClassForNewGame: (classId: PlayerClassId) => void;
  performVillageAction: (arrivalWasActive?: boolean) => void;
  onSouthRoadCancel?: () => boolean;
  lastDpadTouchRef: { current: number };
}) {
  const pressDirection = (pointerId: number, dx: number, dy: number) => {
    if (introOpen) return;
    if (optionsOpen) {
      if (dy !== 0) {
        audio.init();
        audio.sfx("move");
        setOptIdx((i) => (i + dy + activeOptionRows.length) % activeOptionRows.length);
      } else if (dx !== 0) {
        audio.init();
        audio.sfx("move");
        activeOptionRows[optIdx]?.adjust?.(dx);
      }
      return;
    }
    if (screen === "title") {
      if (titlePressStartOpen) return;
      if (classSelectOpen) {
        if (dy !== 0) {
          setClassSelectIndex((i) => (i + dy + PLAYER_CLASS_IDS.length) % PLAYER_CLASS_IDS.length);
        } else if (dx > 0) {
          chooseClassForNewGame(PLAYER_CLASS_IDS[classSelectIndex]);
        } else if (dx < 0) {
          setClassSelectOpen(false);
        }
        return;
      }
      if (dy !== 0) {
        audio.init();
        audio.sfx("move");
        setMenuIdx((i) => (i + dy + titleRows.length) % titleRows.length);
      } else if (dx > 0) {
        runRow(titleRows, Math.min(menuIdx, titleRows.length - 1));
      }
      return;
    }
    if (screen === "play" && dy < 0 && onSouthRoadCancel?.()) return;
    touchInputs.pressDirection(pointerId, dx, dy);
  };

  const pressAttack = (pointerId: number) => {
    const st = stateRef.current;
    const route = resolveActionButtonRoute({
      introOpen,
      optionsOpen,
      screen,
      classSelectOpen,
      isVillage: screen === "play" && Boolean(st?.villageOpen && st.walkableVillage),
    });
    if (route.kind === "none") return;
    if (route.kind === "menu" && route.screen === "options") {
      runRow(activeOptionRows, optIdx);
      return;
    }
    if (route.kind === "menu" && route.screen === "title") {
      if (titlePressStartOpen) advanceTitlePressStart();
      else if (route.classSelectOpen) chooseClassForNewGame(PLAYER_CLASS_IDS[classSelectIndex]);
      else runRow(titleRows, Math.min(menuIdx, titleRows.length - 1));
      return;
    }
    if (route.kind === "village") {
      st.villageActionLatch = true;
      performVillageAction(st.villageArrivalT > 0);
      return;
    }
    touchInputs.pressControl(pointerId, "atk");
  };

  const captureTouchPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const dpadDown = (dx: number, dy: number) =>
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (event.pointerType === "touch") lastDpadTouchRef.current = Date.now();
      pressDirection(event.pointerId, dx, dy);
    };
  const dpadUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    touchInputs.releasePointer(event.pointerId);
  };
  const dpadCancel = (event: ReactPointerEvent<HTMLButtonElement>) => {
    touchInputs.cancelPointer(event.pointerId);
  };
  const atkDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    captureTouchPointer(event);
    pressAttack(event.pointerId);
  };

  return {
    pressDirection,
    pressAttack,
    captureTouchPointer,
    dpadDown,
    dpadUp,
    dpadCancel,
    atkDown,
  };
}

export function isActivationKey(key: string) {
  return key === "Enter" || key === " ";
}

export function keyboardActivate(
  event: ReactKeyboardEvent<HTMLButtonElement>,
  action: () => void,
) {
  if (!isActivationKey(event.key)) return;
  event.preventDefault();
  if (!event.repeat) action();
}

export function keyboardRelease(
  event: ReactKeyboardEvent<HTMLButtonElement>,
  touchInputs: Pick<TouchInputTracker, "releasePointer" | "cancelPointer">,
  pointerId: number,
  cancel = false,
) {
  if (!isActivationKey(event.key)) return;
  event.preventDefault();
  if (cancel) touchInputs.cancelPointer(pointerId);
  else touchInputs.releasePointer(pointerId);
}
