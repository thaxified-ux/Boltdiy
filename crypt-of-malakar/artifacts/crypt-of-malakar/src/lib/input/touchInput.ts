export type VirtualControls = {
  mx: number;
  my: number;
  atk: boolean;
  sk1: boolean;
  sk2: boolean;
  sk3: boolean;
  potHp: boolean;
  potMp: boolean;
};

export function releaseDirection(controls: VirtualControls) {
  controls.mx = 0;
  controls.my = 0;
}

export function releaseControl<K extends keyof VirtualControls>(
  controls: VirtualControls,
  key: K,
) {
  controls[key] = (typeof controls[key] === "number" ? 0 : false) as VirtualControls[K];
}

export function releaseHeldInputs(controls: VirtualControls) {
  releaseDirection(controls);
  controls.atk = false;
  controls.sk1 = false;
  controls.sk2 = false;
  controls.sk3 = false;
  controls.potHp = false;
  controls.potMp = false;
}

type HeldControl = "atk" | "potHp" | "potMp";
type SkillControl = "sk1" | "sk2" | "sk3";

export function createTouchInputTracker(controls: VirtualControls) {
  const activePointers = new Map<number, number>();
  const directions = new Map<number, { dx: number; dy: number }>();
  const heldControls = new Map<HeldControl, Set<number>>();
  const skillTaps = new Map<SkillControl, Set<number>>();
  let nextPressId = 0;

  const getPressId = (pointerId: number) => {
    const activePressId = activePointers.get(pointerId);
    if (activePressId !== undefined) return activePressId;
    const pressId = ++nextPressId;
    activePointers.set(pointerId, pressId);
    return pressId;
  };

  const syncDirections = () => {
    let dx = 0;
    let dy = 0;
    for (const direction of directions.values()) {
      dx += direction.dx;
      dy += direction.dy;
    }
    controls.mx = Math.sign(dx);
    controls.my = Math.sign(dy);
  };

  const syncHeldControl = (key: HeldControl) => {
    controls[key] = (heldControls.get(key)?.size ?? 0) > 0;
  };

  const releasePointer = (pointerId: number, cancel = false) => {
    const pressId = activePointers.get(pointerId);
    if (pressId === undefined) return;
    activePointers.delete(pointerId);

    directions.delete(pressId);
    syncDirections();

    for (const [key, pointers] of heldControls) {
      pointers.delete(pressId);
      syncHeldControl(key);
    }

    if (cancel) {
      for (const [key, pointers] of skillTaps) {
        pointers.delete(pressId);
        if (pointers.size === 0) controls[key] = false;
      }
    }
  };

  return {
    pressDirection(pointerId: number, dx: number, dy: number) {
      directions.set(getPressId(pointerId), { dx, dy });
      syncDirections();
    },
    pressControl(pointerId: number, key: HeldControl) {
      const pressId = getPressId(pointerId);
      const pointers = heldControls.get(key) ?? new Set<number>();
      pointers.add(pressId);
      heldControls.set(key, pointers);
      syncHeldControl(key);
    },
    pressSkill(pointerId: number, key: SkillControl) {
      const pressId = getPressId(pointerId);
      const pointers = skillTaps.get(key) ?? new Set<number>();
      pointers.add(pressId);
      skillTaps.set(key, pointers);
      controls[key] = true;
    },
    releasePointer(pointerId: number) {
      releasePointer(pointerId);
    },
    cancelPointer(pointerId: number) {
      releasePointer(pointerId, true);
    },
    consumeSkill(key: SkillControl) {
      skillTaps.get(key)?.clear();
      controls[key] = false;
    },
    releaseAll() {
      activePointers.clear();
      directions.clear();
      heldControls.clear();
      skillTaps.clear();
      releaseHeldInputs(controls);
    },
  };
}

type VisibilityDocument = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
type LifecycleWindow = Pick<Window, "addEventListener" | "removeEventListener">;

export function bindGameLifecycle(
  documentTarget: VisibilityDocument,
  windowTarget: LifecycleWindow,
  handlers: {
    onHidden: () => void;
    onVisible: () => void;
    releaseInputs: () => void;
  },
) {
  const onVisibilityChange = () => {
    if (documentTarget.visibilityState === "hidden") {
      handlers.onHidden();
      handlers.releaseInputs();
    } else {
      handlers.onVisible();
    }
  };

  documentTarget.addEventListener("visibilitychange", onVisibilityChange);
  windowTarget.addEventListener("blur", handlers.releaseInputs);

  return () => {
    documentTarget.removeEventListener("visibilitychange", onVisibilityChange);
    windowTarget.removeEventListener("blur", handlers.releaseInputs);
  };
}
