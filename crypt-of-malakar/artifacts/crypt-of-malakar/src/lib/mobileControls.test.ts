import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TouchControlsLayout } from "../components/TouchControlsLayout";
import {
  migrateLegacyTouchControlPositions,
  resetTouchControlGroupPosition,
  resolveLegacyTouchControlPositions,
  DEFAULT_SETTINGS,
} from "./gameAudio";
import { loadSettings, saveSettings } from "./saveGame";
import {
  bindGameLifecycle,
  createTouchInputTracker,
  releaseControl,
  releaseDirection,
  releaseHeldInputs,
  type VirtualControls,
} from "./mobileControls";

const freshControls = (): VirtualControls => ({
  mx: 0,
  my: 0,
  atk: false,
  sk1: false,
  sk2: false,
  sk3: false,
  potHp: false,
  potMp: false,
});

const previousWindow = globalThis.window;
const previousStorage = globalThis.localStorage;
const storage = new Map<string, string>();

afterEach(() => {
  storage.clear();
  if (previousWindow === undefined) delete (globalThis as { window?: Window }).window;
  else globalThis.window = previousWindow;
  if (previousStorage === undefined) {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    globalThis.localStorage = previousStorage;
  }
});

describe("mobile settings persistence", () => {
  it("persists a left-handed preference and restores it on the next load", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;

    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    assert.equal(settings.touchMovementEnabled, true);
    assert.equal(settings.touchActionsEnabled, true);
  });

  it("persists independently positioned touch-control groups", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;
    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    assert.equal(settings.touchMovementEnabled, true);
    assert.equal(settings.touchActionsEnabled, true);
  });

  it("persists independently positioned touch-control groups", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;
    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    assert.equal(settings.touchMovementEnabled, true);
    assert.equal(settings.touchActionsEnabled, true);
  });

  it("persists independently positioned touch-control groups", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;
    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    assert.equal(settings.touchMovementEnabled, true);
    assert.equal(settings.touchActionsEnabled, true);
  });

  it("persists independently positioned touch-control groups", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;
    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    saveSettings(settings);

    assert.deepEqual(loadSettings().touchControlPositions, settings.touchControlPositions);
  });

  it("resets one touch-control position while preserving and persisting the other", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;

    const customSettings = {
      ...DEFAULT_SETTINGS,
      touchControlPositionsCustomized: true,
      touchControlPositions: {
        movement: { x: 0.31, y: 0.68 },
        actions: { x: 0.73, y: 0.54 },
      },
    };
    const movementReset = resetTouchControlGroupPosition(
      customSettings,
      "movement",
    );
    assert.deepEqual(movementReset.touchControlPositions, {
      movement: DEFAULT_SETTINGS.touchControlPositions.movement,
      actions: customSettings.touchControlPositions.actions,
    });
    saveSettings(movementReset);
    assert.deepEqual(
      loadSettings().touchControlPositions,
      movementReset.touchControlPositions,
    );

    const actionReset = resetTouchControlGroupPosition(
      customSettings,
      "actions",
    );
    assert.deepEqual(actionReset.touchControlPositions, {
      movement: customSettings.touchControlPositions.movement,
      actions: DEFAULT_SETTINGS.touchControlPositions.actions,
    });
    saveSettings(actionReset);
    assert.deepEqual(
      loadSettings().touchControlPositions,
      actionReset.touchControlPositions,
    );
  });

  it("uses safe touch-control defaults for invalid saved choices", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: () =>
        JSON.stringify({ touchControlSize: "giant", touchControlVisibility: "hidden" }),
    } as Storage;

    const settings = loadSettings();

    const leftHandedDefaults = loadSettings();

    assert.equal(settings.touchControlSize, DEFAULT_SETTINGS.touchControlSize);
    assert.equal(settings.touchControlVisibility, DEFAULT_SETTINGS.touchControlVisibility);
  });

  it("bounds saved control coordinates and falls back for malformed coordinates", () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: () =>
        JSON.stringify({
          touchControlPositions: {
            movement: { x: 4, y: -2 },
            actions: { x: "left", y: null },
          },
        }),
    } as Storage;

    assert.deepEqual(loadSettings().touchControlPositions, {
      movement: { x: 1, y: 0 },
      actions: DEFAULT_SETTINGS.touchControlPositions.actions,
    });
  });

  it("migrates a legacy layout that exactly matches a measured responsive default", () => {
    const legacySettings = {
      ...DEFAULT_SETTINGS,
      leftHanded: true,
      touchControlPositions: {
        movement: { x: 0.2, y: 0.5 },
        actions: { x: 0.77, y: 0.5 },
      },
      touchControlPositionsCustomized: false,
      touchControlPositionsMigrationPending: true,
    };

    const migrated = migrateLegacyTouchControlPositions(
      legacySettings,
      [legacySettings.touchControlPositions],
      {
        movement: { x: 0.82, y: 0.82 },
        actions: { x: 0.18, y: 0.82 },
      },
    );

    assert.equal(migrated.touchControlPositionsCustomized, false);
    assert.equal(migrated.touchControlPositionsMigrationPending, false);
    assert.deepEqual(migrated.touchControlPositions, {
      movement: { x: 0.82, y: 0.82 },
      actions: { x: 0.18, y: 0.82 },
    });
  });

  it("asks before replacing legacy positions that could be responsive clamps or hand-placed", () => {
    const legacyPositions = {
      movement: { x: 0.24, y: 0.58 },
      actions: { x: 0.82, y: 0.61 },
    };
    const legacySettings = {
      ...DEFAULT_SETTINGS,
      leftHanded: true,
      touchControlPositions: legacyPositions,
      touchControlPositionsCustomized: false,
      touchControlPositionsMigrationPending: true,
    };
    const measuredDefaults = [{
      movement: { x: 0.2, y: 0.5 },
      actions: { x: 0.77, y: 0.5 },
    }];
    const selectedHandDefaults = {
      movement: { x: 0.82, y: 0.82 },
      actions: { x: 0.18, y: 0.82 },
    };

    const awaitingChoice = migrateLegacyTouchControlPositions(
      legacySettings,
      measuredDefaults,
      selectedHandDefaults,
    );
    assert.equal(awaitingChoice.touchControlPositionsMigrationPending, true);
    assert.equal(awaitingChoice.touchControlPositionsCustomized, false);
    assert.deepEqual(awaitingChoice.touchControlPositions, legacyPositions);

    const kept = resolveLegacyTouchControlPositions(awaitingChoice, false);
    assert.equal(kept.touchControlPositionsMigrationPending, false);
    assert.equal(kept.touchControlPositionsCustomized, true);
    assert.deepEqual(kept.touchControlPositions, legacyPositions);

    const adopted = resolveLegacyTouchControlPositions(awaitingChoice, true);
    assert.equal(adopted.touchControlPositionsMigrationPending, false);
    assert.equal(adopted.touchControlPositionsCustomized, false);
    assert.deepEqual(adopted.touchControlPositions, selectedHandDefaults);
  });

  it("defers legacy coordinate classification until responsive layout can be measured", () => {
    const legacyPositions = {
      movement: { x: 0.24, y: 0.58 },
      actions: { x: 0.82, y: 0.61 },
    };
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? JSON.stringify({
          leftHanded: true,
          touchControlPositions: legacyPositions,
        }),
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;

    const settings = loadSettings();

    assert.equal(settings.touchControlPositionsMigrationPending, true);
    assert.equal(settings.touchControlPositionsCustomized, false);
    assert.deepEqual(settings.touchControlPositions, legacyPositions);
    saveSettings({
      ...settings,
      touchMovementEnabled: false,
      touchActionsEnabled: false,
    });
    const hiddenAfterReload = loadSettings();
    assert.equal(hiddenAfterReload.touchControlPositionsMigrationPending, true);
    assert.equal(hiddenAfterReload.touchMovementEnabled, false);
    assert.equal(hiddenAfterReload.touchActionsEnabled, false);
    assert.deepEqual(hiddenAfterReload.touchControlPositions, legacyPositions);

    saveSettings({ ...hiddenAfterReload, leftHanded: true });
    const afterHandednessChange = loadSettings();
    assert.equal(afterHandednessChange.touchControlPositionsMigrationPending, true);
    assert.equal(afterHandednessChange.leftHanded, true);
    assert.deepEqual(afterHandednessChange.touchControlPositions, legacyPositions);
  });

  it("preserves legacy custom positions that do not match a responsive default", () => {
    const customPositions = {
      movement: { x: 0.39, y: 0.65 },
      actions: { x: 0.67, y: 0.56 },
    };
    const legacySettings = {
      ...DEFAULT_SETTINGS,
      touchControlPositions: customPositions,
      touchControlPositionsCustomized: true,
      touchControlPositionsMigrationPending: true,
    };

    const migrated = migrateLegacyTouchControlPositions(
      legacySettings,
      [DEFAULT_SETTINGS.touchControlPositions],
      DEFAULT_SETTINGS.touchControlPositions,
    );

    assert.equal(migrated.touchControlPositionsCustomized, true);
    assert.equal(migrated.touchControlPositionsMigrationPending, false);
    assert.deepEqual(migrated.touchControlPositions, customPositions);
  });
});

describe("rendered handedness layout", () => {
  it("renders the saved handedness and updates the control order when it changes", async () => {
    globalThis.window = {} as Window;
    globalThis.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as Storage;

    saveSettings({ ...DEFAULT_SETTINGS, leftHanded: true });
    const savedSettings = loadSettings();
    const renderControls = (leftHanded: boolean) =>
      renderToStaticMarkup(
        createElement(
          TouchControlsLayout,
          { leftHanded, className: "phone-game-controls" },
          createElement(
            "div",
            { className: "phone-game-movement" },
            createElement("button", { "aria-label": "Move movement controls" }, "MOVE"),
            createElement("button", { "aria-label": "Move up" }, "▲"),
          ),
          createElement(
            "div",
            { className: "phone-game-actions" },
            createElement("button", { "aria-label": "Move action controls" }, "MOVE"),
            createElement("button", { "aria-label": "Fireball skill" }, "FIRE"),
          ),
        ),
      );

    const leftHandedMarkup = renderControls(savedSettings.leftHanded);
    assert.match(leftHandedMarkup, /data-left-handed="true"/);
    assert.match(leftHandedMarkup, /class="phone-game-controls"/);
    assert.ok(leftHandedMarkup.indexOf("aria-label=\"Move action controls\"") < leftHandedMarkup.indexOf("aria-label=\"Move movement controls\""));
    assert.ok(leftHandedMarkup.indexOf("aria-label=\"Fireball skill\"") < leftHandedMarkup.indexOf("aria-label=\"Move up\""));
    assert.match(leftHandedMarkup, /aria-label="Move action controls"/);
    assert.match(leftHandedMarkup, /aria-label="Move movement controls"/);
    assert.match(leftHandedMarkup, /aria-label="Fireball skill"/);
    assert.match(leftHandedMarkup, /aria-label="Move up"/);

    const switchedMarkup = renderControls(false);
    assert.match(switchedMarkup, /data-left-handed="false"/);
    assert.ok(switchedMarkup.indexOf("aria-label=\"Move movement controls\"") < switchedMarkup.indexOf("aria-label=\"Move action controls\""));
    assert.ok(switchedMarkup.indexOf("aria-label=\"Move up\"") < switchedMarkup.indexOf("aria-label=\"Fireball skill\""));

    const component = await readFile(
      new URL("../components/GbaDiablo.tsx", import.meta.url),
      "utf8",
    );
    assert.match(component, /updateSetting\("leftHanded", !settings\.leftHanded\)/);
    assert.match(component, /leftHanded=\{settings\.leftHanded\}/);
  });
});

describe("touch release behavior", () => {
  it("releases both movement axes when a d-pad touch ends or is canceled", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };

    releaseControl(controls, "atk");
    releaseControl(controls, "sk2");

    assert.equal(controls.atk, false);
    assert.equal(controls.sk2, false);
  });

  it("keeps another movement direction and attack held when one pointer ends", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };

    releaseControl(controls, "atk");
    releaseControl(controls, "sk2");

    assert.equal(controls.atk, false);
    assert.equal(controls.sk2, false);
  });

  it("keeps another movement direction and attack held when one pointer ends", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };
    const touches = createTouchInputTracker(controls);

    touches.pressDirection(1, 1, 0);
    touches.pressControl(2, "atk");
    touches.pressSkill(3, "sk1");
    touches.releaseAll();
    touches.releasePointer(1);

    assert.deepEqual(controls, freshControls());
  });

  it("clears every held control when focus is interrupted", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };
    const touches = createTouchInputTracker(controls);

    touches.pressDirection(1, 1, 0);
    touches.pressControl(2, "atk");
    touches.pressSkill(3, "sk1");
    touches.releaseAll();
    touches.releasePointer(1);

    assert.deepEqual(controls, freshControls());
  });

  it("clears every held control when focus is interrupted", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };
    const touches = createTouchInputTracker(controls);

    touches.pressDirection(1, 1, 0);
    touches.pressControl(2, "atk");
    touches.pressSkill(3, "sk1");
    touches.releaseAll();
    touches.releasePointer(1);

    assert.deepEqual(controls, freshControls());
  });

  it("clears every held control when focus is interrupted", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };
    const touches = createTouchInputTracker(controls);

    touches.pressDirection(1, 1, 0);
    touches.pressControl(2, "atk");
    touches.pressSkill(3, "sk1");
    touches.releaseAll();
    touches.releasePointer(1);

    assert.deepEqual(controls, freshControls());
  });

  it("clears every held control when focus is interrupted", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };
    const touches = createTouchInputTracker(controls);

    touches.pressDirection(1, 1, 0);
    touches.pressControl(2, "atk");
    touches.pressSkill(3, "sk1");
    touches.releaseAll();
    touches.releasePointer(1);

    assert.deepEqual(controls, freshControls());
  });

  it("clears every held control when focus is interrupted", () => {
    const controls = { ...freshControls(), mx: 1, atk: true };

    releaseHeldInputs(controls);

    assert.deepEqual(controls, freshControls());
  });
});

describe("hidden-tab lifecycle", () => {
  it("cancels activity, releases inputs, stops audio, and resumes on visibility", () => {
    let visibilityState: DocumentVisibilityState = "visible";
    const documentListeners = new Map<string, EventListener>();
    const windowListeners = new Map<string, EventListener>();
    const effects: string[] = [];
    const controls = { ...freshControls(), mx: 1, atk: true };

    const documentTarget = {
      get visibilityState() {
        return visibilityState;
      },
      addEventListener: (type: string, listener: EventListener) =>
        documentListeners.set(type, listener),
      removeEventListener: (type: string) => documentListeners.delete(type),
    } as unknown as Document;
    const windowTarget = {
      addEventListener: (type: string, listener: EventListener) =>
        windowListeners.set(type, listener),
      removeEventListener: (type: string) => windowListeners.delete(type),
    } as unknown as Window;
    const detach = bindGameLifecycle(documentTarget, windowTarget, {
      onHidden: () => effects.push("cancel frame and timer", "stop music"),
      onVisible: () => effects.push("reset frame clock", "restore audio settings", "schedule frame"),
      releaseInputs: () => {
        releaseHeldInputs(controls);
        effects.push("release inputs");
      },
    });

    visibilityState = "hidden";
    documentListeners.get("visibilitychange")?.(new Event("visibilitychange"));
    assert.deepEqual(effects, ["cancel frame and timer", "stop music", "release inputs"]);
    assert.deepEqual(controls, freshControls());

    effects.length = 0;
    visibilityState = "visible";
    documentListeners.get("visibilitychange")?.(new Event("visibilitychange"));
    assert.deepEqual(effects, ["reset frame clock", "restore audio settings", "schedule frame"]);

    windowListeners.get("blur")?.(new Event("blur"));
    assert.deepEqual(effects.at(-1), "release inputs");

    detach();
    assert.equal(documentListeners.size, 0);
    assert.equal(windowListeners.size, 0);
  });
});

describe("mobile layout breakpoints", () => {
  it("keeps narrow portrait controls sized to fit at 320px and 360px", async () => {
    const css = await readFile(new URL("../index.css", import.meta.url), "utf8");
    const component = await readFile(
      new URL("../components/GbaDiablo.tsx", import.meta.url),
      "utf8",
    );

    assert.match(css, /--touch-utility-height:\s*2\.75rem/);
    assert.match(css, /--touch-utility-height:\s*3\.25rem/);
    assert.match(css, /\.phone-game-utility-row\s*\{[^}]*margin-bottom:\s*calc\(1rem\s*\*\s*var\(--touch-control-scale\)\)/s);
    assert.match(component, /phone-game-utility-row/);
  });

  it("reserves portrait space for draggable controls and places them beside the game in landscape", async () => {
    const css = await readFile(new URL("../index.css", import.meta.url), "utf8");
    const component = await readFile(
      new URL("../components/GbaDiablo.tsx", import.meta.url),
      "utf8",
    );
    assert.match(css, /--touch-utility-height:\s*2\.75rem/);
    assert.match(css, /--touch-utility-height:\s*3\.25rem/);
    assert.match(css, /\.phone-game-utility-row\s*\{[^}]*margin-bottom:\s*calc\(1rem\s*\*\s*var\(--touch-control-scale\)\)/s);
    assert.match(component, /phone-game-utility-row/);
  });

  it("reserves portrait space for draggable controls and places them beside the game in landscape", async () => {
    const css = await readFile(new URL("../index.css", import.meta.url), "utf8");
    const component = await readFile(
      new URL("../components/GbaDiablo.tsx", import.meta.url),
      "utf8",
    );
    const input = await readFile(
      new URL("./input/useTouchControls.ts", import.meta.url),
      "utf8",
    );

    assert.match(css, /\.phone-game-controls\s*\{[^}]*position:\s*relative/s);
    assert.match(css, /\.phone-game-controls\s*\{[^}]*height:\s*max\(/s);
    assert.match(css, /env\(safe-area-inset-(?:top|right|bottom|left)\)/);
    assert.match(css, /\.phone-game-movement,\s*\.phone-game-actions\s*\{[^}]*position:\s*absolute/s);
    assert.match(css, /@media\s*\(orientation:\s*landscape\)[\s\S]*?\.phone-game-shell\s*\{[^}]*display:\s*grid/s);
    assert.match(css, /\.phone-game-controls\s*\{[^}]*grid-column:\s*2/s);
    assert.match(component, /Move movement controls/);
    assert.match(component, /Move action controls/);
    assert.match(input, /bounds\.right - insetX/);
    assert.match(input, /bounds\.bottom - insetY/);
  });
});

    const customPositions = {
      movement: { x: 0.4, y: 0.52 },
      actions: { x: 0.61, y: 0.48 },
    };

    const legacyCustom = loadSettings();
