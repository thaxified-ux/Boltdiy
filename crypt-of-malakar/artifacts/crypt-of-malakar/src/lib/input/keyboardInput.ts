import {
  isAssignableKeyCode,
  getKeyBindingLabel,
  KEY_BINDING_ACTIONS,
  type GameSettings,
  type KeyBindingAction,
} from "../gameAudio";
import { PLAYER_CLASS_IDS } from "../playerClasses";

export const KEYBOARD_POINTER_IDS = {
  up: -1,
  down: -2,
  left: -3,
  right: -4,
  attack: -5,
  skill1: -6,
  skill2: -7,
  skill3: -8,
} as const;

type KeyboardLayoutMapLike = { get: (code: string) => string | undefined };
type KeyboardLayoutApi = {
  getLayoutMap?: () => Promise<KeyboardLayoutMapLike>;
};

export function bindKeyboardLayoutLabels(
  bindings: GameSettings["keyBindings"],
  onLabels: (labels: Partial<Record<KeyBindingAction, string>>) => void,
  keyboardApi?: KeyboardLayoutApi,
) {
  if (typeof navigator === "undefined" && !keyboardApi) {
    onLabels({});
    return () => {};
  }
  const keyboard = keyboardApi ??
    (navigator as Navigator & { keyboard?: KeyboardLayoutApi }).keyboard;
  if (!keyboard?.getLayoutMap) {
    onLabels({});
    return () => {};
  }
  let cancelled = false;
  keyboard.getLayoutMap().then((layoutMap) => {
    if (cancelled) return;
    const labels = Object.fromEntries(
      KEY_BINDING_ACTIONS.map((action) => [
        action,
        getKeyBindingLabel(bindings[action], layoutMap.get(bindings[action])),
      ]),
    ) as Partial<Record<KeyBindingAction, string>>;
    onLabels(labels);
  }).catch(() => {
    if (!cancelled) onLabels({});
  });
  return () => {
    cancelled = true;
  };
}

type TouchInputTracker = {
  pressDirection: (pointerId: number, dx: number, dy: number) => void;
  pressControl: (pointerId: number, key: "atk" | "potHp" | "potMp") => void;
  pressSkill: (pointerId: number, key: "sk1" | "sk2" | "sk3") => void;
  releasePointer: (pointerId: number) => void;
};

type KeyboardInputOptions = {
  settings: GameSettings;
  keyBindingLabels: Record<KeyBindingAction, string>;
  rebindingAction: KeyBindingAction | null;
  optionsOpen: boolean;
  villageOpen: boolean;
  screen: string;
  titlePressStartOpen: boolean;
  bagOpen: boolean;
  merchantComparisonUid: number | null;
  menuIdx: number;
  optIdx: number;
  activeOptionRows: any[];
  titleRows: any[];
  classSelectOpen: boolean;
  classSelectIndex: number;
  introOpen: boolean;
  stateRef: { current: any };
  touchInputs: TouchInputTracker;
  audio: { init: () => void; sfx: (name: "move") => void };
  updateSetting: (key: "keyBindings" | "keyBindingLabels", value: any) => void;
  setRebindingAction: (action: KeyBindingAction | null) => void;
  setBindingError: (message: string) => void;
  setClassSelectIndex: (update: (index: number) => number) => void;
  advanceTitlePressStart: () => void;
  runRow: (rows: any[], index: number) => void;
  pressDirection: (pointerId: number, dx: number, dy: number) => void;
  pressAttack: (pointerId: number) => void;
  performVillageAction: (arrivalWasActive: boolean) => void;
  drinkPotion: (kind: "hp" | "mp") => void;
  toggleInventory: () => void;
  toggleGameMenu: () => void;
};

const editableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
};

/**
 * Creates the same global keyboard handlers used by the game component.
 * Key bindings are matched by physical `code`, so the active keyboard layout
 * only affects their displayed labels, not their behavior.
 */
export function createKeyboardInputHandlers(options: KeyboardInputOptions) {
  const onKeyDown = (event: KeyboardEvent) => {
    const {
      settings,
      keyBindingLabels,
      rebindingAction,
      optionsOpen,
      villageOpen,
      screen,
      titlePressStartOpen,
      bagOpen,
      merchantComparisonUid,
      menuIdx,
      optIdx,
      activeOptionRows,
      titleRows,
      classSelectOpen,
      classSelectIndex,
      introOpen,
      stateRef,
      touchInputs,
      audio,
      updateSetting,
      setRebindingAction,
      setBindingError,
      setClassSelectIndex,
      advanceTitlePressStart,
      runRow,
      pressDirection,
      pressAttack,
      performVillageAction,
      drinkPotion,
      toggleInventory,
      toggleGameMenu,
    } = options;

    if (rebindingAction) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!isAssignableKeyCode(event.code)) {
        setBindingError("USE A LETTER, NUMBER, ARROW, SPACE OR ESCAPE");
        return;
      }
      if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) {
        setBindingError("PRESS A KEY WITHOUT MODIFIERS");
        return;
      }
      const pressedLabel = getKeyBindingLabel(event.code, event.key);
      const conflict = KEY_BINDING_ACTIONS.find(
        (action) =>
          action !== rebindingAction &&
          settings.keyBindings[action] === event.code,
      );
      if (conflict) {
        setBindingError(`${pressedLabel} IS USED BY ${keyBindingLabels[conflict]}`);
        return;
      }
      updateSetting("keyBindings", {
        ...settings.keyBindings,
        [rebindingAction]: event.code,
      });
      updateSetting("keyBindingLabels", {
        ...settings.keyBindingLabels,
        [rebindingAction]: pressedLabel,
      });
      setBindingError(`${keyBindingLabels[rebindingAction]} SET TO ${pressedLabel}`);
      setRebindingAction(null);
      return;
    }
    if (
      event.code === "Escape" &&
      optionsOpen &&
      !editableTarget(event.target)
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleGameMenu();
      return;
    }
    if (
      screen === "title" &&
      titlePressStartOpen &&
      !editableTarget(event.target) &&
      (event.code === "Enter" || event.code === "Space" ||
        event.code === settings.keyBindings.attack)
    ) {
      event.preventDefault();
      if (!event.repeat) advanceTitlePressStart();
      return;
    }
    if (
      classSelectOpen &&
      !optionsOpen &&
      !editableTarget(event.target) &&
      (event.code === "ArrowUp" || event.code === "ArrowDown")
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        audio.init();
        audio.sfx("move");
      }
      const direction = event.code === "ArrowDown" ? 1 : -1;
      setClassSelectIndex((index) =>
        (index + direction + PLAYER_CLASS_IDS.length) % PLAYER_CLASS_IDS.length,
      );
      return;
    }
    if (villageOpen) {
      if (event.code === settings.keyBindings.menu && !event.repeat) {
        event.preventDefault();
        toggleGameMenu();
        return;
      }
      if (editableTarget(event.target)) return;
      if ((event.code === "Space" || event.code === "Enter") &&
        event.target instanceof HTMLElement &&
        event.target.closest("button")) return;
      const movementDirections: Partial<Record<KeyBindingAction, [number, number, number]>> = {
        moveUp: [KEYBOARD_POINTER_IDS.up, 0, -1],
        moveDown: [KEYBOARD_POINTER_IDS.down, 0, 1],
        moveLeft: [KEYBOARD_POINTER_IDS.left, -1, 0],
        moveRight: [KEYBOARD_POINTER_IDS.right, 1, 0],
      };
      const villageBinding = KEY_BINDING_ACTIONS.find(
        (action) => settings.keyBindings[action] === event.code,
      );
      const villageDirection = villageBinding ? movementDirections[villageBinding] : undefined;
      if (villageDirection && !event.repeat) {
        event.preventDefault();
        pressDirection(villageDirection[0], villageDirection[1], villageDirection[2]);
      } else if (event.code === "Enter" || event.code === "Space" || villageBinding === "attack") {
        event.preventDefault();
        if (!event.repeat) pressAttack(KEYBOARD_POINTER_IDS.attack);
      } else if (villageBinding === "inventory" && !event.repeat) {
        event.preventDefault();
        toggleInventory();
      }
      return;
    }
    if (introOpen) {
      event.preventDefault();
      return;
    }
    if (editableTarget(event.target)) return;
    // Comparison dialogs own their keyboard input, including Escape.
    if (merchantComparisonUid !== null && !bagOpen) return;
    if (
      event.target instanceof HTMLElement &&
      event.target.closest(".touch-control-move-handle")
    ) return;
    // Keep the browser's normal focused-button Enter/Space activation intact.
    if (
      (event.code === "Space" || event.code === "Enter") &&
      event.target instanceof HTMLElement &&
      event.target.closest("button")
    ) return;

    if (
      villageOpen &&
      stateRef.current?.walkableVillage &&
      (event.code === "Enter" || event.code === "Space")
    ) {
      event.preventDefault();
      if (!event.repeat) {
        const st = stateRef.current;
        if (st) st.villageActionLatch = true;
        performVillageAction(Boolean(st?.villageArrivalT));
      }
      return;
    }

    const binding = KEY_BINDING_ACTIONS.find(
      (action) => settings.keyBindings[action] === event.code,
    );
    if (!binding) return;
    event.preventDefault();

    const movementDirections: Partial<Record<KeyBindingAction, [number, number, number]>> = {
      moveUp: [KEYBOARD_POINTER_IDS.up, 0, -1],
      moveDown: [KEYBOARD_POINTER_IDS.down, 0, 1],
      moveLeft: [KEYBOARD_POINTER_IDS.left, -1, 0],
      moveRight: [KEYBOARD_POINTER_IDS.right, 1, 0],
    };
    const direction = movementDirections[binding];
    if (event.repeat && !(optionsOpen && direction)) return;
    if (direction) {
      pressDirection(direction[0], direction[1], direction[2]);
    } else if (binding === "attack") {
      pressAttack(KEYBOARD_POINTER_IDS.attack);
    } else if (binding === "skill1" || binding === "skill2" || binding === "skill3") {
      const index = Number(binding.slice(-1));
      const pointerId = KEYBOARD_POINTER_IDS[`skill${index}` as "skill1" | "skill2" | "skill3"];
      touchInputs.pressSkill(pointerId, `sk${index}` as "sk1" | "sk2" | "sk3");
    } else if (binding === "potionHp") {
      drinkPotion("hp");
    } else if (binding === "potionMp") {
      drinkPotion("mp");
    } else if (binding === "inventory") {
      if (!event.repeat) toggleInventory();
    } else if (binding === "menu") {
      if (!event.repeat) {
        // Returning mounts the merchant dialog during this event. Do not
        // also deliver the same Escape to its newly installed listener.
        if (bagOpen) event.stopPropagation();
        toggleGameMenu();
      }
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const { rebindingAction, settings, villageOpen, touchInputs } = options;
    if (rebindingAction) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const binding = KEY_BINDING_ACTIONS.find(
      (action) => settings.keyBindings[action] === event.code,
    );
    if (!binding) {
      if (villageOpen && (event.code === "Enter" || event.code === "Space")) {
        touchInputs.releasePointer(KEYBOARD_POINTER_IDS.attack);
      }
      return;
    }
    const pointerIds: Partial<Record<KeyBindingAction, number>> = {
      moveUp: KEYBOARD_POINTER_IDS.up,
      moveDown: KEYBOARD_POINTER_IDS.down,
      moveLeft: KEYBOARD_POINTER_IDS.left,
      moveRight: KEYBOARD_POINTER_IDS.right,
      attack: KEYBOARD_POINTER_IDS.attack,
      skill1: KEYBOARD_POINTER_IDS.skill1,
      skill2: KEYBOARD_POINTER_IDS.skill2,
      skill3: KEYBOARD_POINTER_IDS.skill3,
    };
    const pointerId = pointerIds[binding];
    if (pointerId === undefined) return;
    event.preventDefault();
    touchInputs.releasePointer(pointerId);
  };

  return { onKeyDown, onKeyUp };
}

export function bindGameKeyboardInput(
  target: Pick<Window, "addEventListener" | "removeEventListener">,
  options: KeyboardInputOptions,
) {
  const { onKeyDown, onKeyUp } = createKeyboardInputHandlers(options);
  target.addEventListener("keydown", onKeyDown as EventListener, true);
  target.addEventListener("keyup", onKeyUp as EventListener);
  return () => {
    target.removeEventListener("keydown", onKeyDown as EventListener, true);
    target.removeEventListener("keyup", onKeyUp as EventListener);
  };
}
