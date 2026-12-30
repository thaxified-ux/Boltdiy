import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  DEFAULT_SETTINGS,
  DEFAULT_KEY_BINDING_LABELS,
  DEFAULT_KEY_BINDINGS,
  getKeyBindingLabel,
  isAssignableKeyCode,
  normalizeKeyBindingLabels,
  normalizeKeyBindings,
} from "./gameAudio";
import { loadSettings, saveSettings } from "./saveGame";

const previousWindow = globalThis.window;
const previousStorage = globalThis.localStorage;
const values = new Map<string, string>();

function installStorage() {
  globalThis.window = {} as Window;
  globalThis.localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } as Storage;
}

afterEach(() => {
  values.clear();
  if (previousWindow === undefined) delete (globalThis as { window?: Window }).window;
  else globalThis.window = previousWindow;
  if (previousStorage === undefined) {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    globalThis.localStorage = previousStorage;
  }
});

test("SHOW FPS defaults off and persists as an option", () => {
  installStorage();
  assert.equal(DEFAULT_SETTINGS.showFps, false);
  assert.equal(loadSettings().showFps, false);
  const settings = loadSettings();
  settings.showFps = true;
  saveSettings(settings);
  assert.equal(loadSettings().showFps, true);
});

test("default bindings retain arrows, Q/E/R skills, and unique action keys", () => {
  assert.deepEqual(normalizeKeyBindings(undefined), DEFAULT_KEY_BINDINGS);
  assert.deepEqual(DEFAULT_KEY_BINDING_LABELS, {
    moveUp: "↑",
    moveDown: "↓",
    moveLeft: "←",
    moveRight: "→",
    attack: "SPACE",
    skill1: "Q",
    skill2: "E",
    skill3: "R",
    potionHp: "1",
    potionMp: "2",
    inventory: "I",
    menu: "ESC",
  });
  assert.equal(new Set(Object.values(DEFAULT_KEY_BINDINGS)).size, 12);
  assert.equal(DEFAULT_KEY_BINDINGS.moveUp, "ArrowUp");
  assert.equal(DEFAULT_KEY_BINDINGS.skill1, "KeyQ");
  assert.equal(DEFAULT_KEY_BINDINGS.skill2, "KeyE");
  assert.equal(DEFAULT_KEY_BINDINGS.skill3, "KeyR");
});

test("key labels use the current keyboard layout while special controls keep readable names", () => {
  assert.equal(getKeyBindingLabel("KeyY", "z"), "Z");
  assert.equal(getKeyBindingLabel("Digit1", "&"), "&");
  assert.equal(getKeyBindingLabel("Space", " "), "SPACE");
  assert.equal(getKeyBindingLabel("ArrowUp", "ArrowUp"), "↑");

  const bindings = normalizeKeyBindings(undefined);
  assert.deepEqual(
    normalizeKeyBindingLabels({ attack: "F", skill1: "a very long label" }, bindings),
    { ...DEFAULT_KEY_BINDING_LABELS, attack: "F" },
  );
});

test("only assignable keys are accepted and duplicate stored keys are repaired", () => {
  assert.equal(isAssignableKeyCode("KeyZ"), true);
  assert.equal(isAssignableKeyCode("ArrowLeft"), true);
  assert.equal(isAssignableKeyCode("Tab"), false);
  assert.equal(isAssignableKeyCode("F5"), false);
  assert.equal(isAssignableKeyCode("ShiftLeft"), false);

  const repaired = normalizeKeyBindings({
    ...DEFAULT_KEY_BINDINGS,
    moveUp: "KeyZ",
    attack: "KeyZ",
    skill1: "Tab",
  });
  assert.equal(repaired.moveUp, "KeyZ");
  assert.notEqual(repaired.attack, "KeyZ");
  assert.notEqual(repaired.skill1, "Tab");
  assert.equal(new Set(Object.values(repaired)).size, 12);
});

test("key bindings survive settings saves and reloads while old settings gain defaults", () => {
  installStorage();
  values.set("gba-diablo-settings-v1", JSON.stringify({ music: false }));
  assert.deepEqual(loadSettings().keyBindings, DEFAULT_KEY_BINDINGS);
  assert.equal(loadSettings().storyIntro, true);

  const settings = loadSettings();
  settings.keyBindings = { ...settings.keyBindings, attack: "KeyF" };
  settings.keyBindingLabels = { ...settings.keyBindingLabels, attack: "F" };
  settings.storyIntro = false;
  saveSettings(settings);
  assert.equal(loadSettings().keyBindings.attack, "KeyF");
  assert.equal(loadSettings().keyBindingLabels.attack, "F");
  assert.equal(loadSettings().storyIntro, false);
  assert.equal(getKeyBindingLabel("KeyF"), "F");
});

test("music and effect volumes persist independently and legacy master volume is migrated", () => {
  installStorage();
  values.set("gba-diablo-settings-v1", JSON.stringify({ volume: 3 }));
  assert.equal(loadSettings().musicVolume, 3);
  assert.equal(loadSettings().sfxVolume, 3);

  const settings = loadSettings();
  settings.musicVolume = 2;
  settings.sfxVolume = 7;
  saveSettings(settings);

  const reloaded = loadSettings();
  assert.equal(reloaded.musicVolume, 2);
  assert.equal(reloaded.sfxVolume, 7);
});

test("stored music and effect volumes are clamped to the supported range", () => {
  installStorage();
  values.set(
    "gba-diablo-settings-v1",
    JSON.stringify({ musicVolume: -2, sfxVolume: 12 }),
  );
  assert.equal(loadSettings().musicVolume, 0);
  assert.equal(loadSettings().sfxVolume, 8);
});
