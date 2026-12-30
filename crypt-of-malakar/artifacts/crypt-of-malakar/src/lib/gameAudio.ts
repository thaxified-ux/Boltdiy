// WebAudio sound effects and fallback chiptune, plus persisted game settings.

export type GameSettings = {
  music: boolean;
  sfx: boolean;
  storyIntro: boolean;
  musicVolume: number; // 0..8 GBA-style steps
  sfxVolume: number; // 0..8 GBA-style steps
  scanlines: boolean;
  particlesHigh: boolean;
  shake: boolean;
  showFps: boolean;
  leftHanded: boolean;
  touchMovementEnabled: boolean;
  touchActionsEnabled: boolean;
  touchControlSize: "small" | "medium" | "large";
  touchControlVisibility: "full" | "reduced" | "low";
  touchControlPositionsCustomized: boolean;
  touchControlPositionsMigrationPending: boolean;
  touchControlPositions: {
    movement: { x: number; y: number };
    actions: { x: number; y: number };
  };
  keyBindings: KeyBindings;
  keyBindingLabels: Record<KeyBindingAction, string>;
};

export type TouchControlGroup = keyof GameSettings["touchControlPositions"];
export type TouchControlPositions = GameSettings["touchControlPositions"];

export const KEY_BINDING_ACTIONS = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "attack",
  "skill1",
  "skill2",
  "skill3",
  "potionHp",
  "potionMp",
  "inventory",
  "menu",
] as const;

export type KeyBindingAction = (typeof KEY_BINDING_ACTIONS)[number];
export type KeyBindings = Record<KeyBindingAction, string>;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveUp: "ArrowUp",
  moveDown: "ArrowDown",
  moveLeft: "ArrowLeft",
  moveRight: "ArrowRight",
  attack: "Space",
  skill1: "KeyQ",
  skill2: "KeyE",
  skill3: "KeyR",
  potionHp: "Digit1",
  potionMp: "Digit2",
  inventory: "KeyI",
  menu: "Escape",
};

const FALLBACK_BINDING_CODES = [
  ...Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`),
  ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Escape",
];

export function isAssignableKeyCode(code: string) {
  return /^Key[A-Z]$/.test(code) ||
    /^Digit[0-9]$/.test(code) ||
    /^Numpad[0-9]$/.test(code) ||
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Escape"].includes(code);
}

export function normalizeKeyBindings(value: unknown): KeyBindings {
  const saved = value as Partial<Record<KeyBindingAction, unknown>> | null;
  const result = {} as KeyBindings;
  const used = new Set<string>();

  // Keep valid, non-conflicting saved choices before filling in missing values.
  for (const action of KEY_BINDING_ACTIONS) {
    const code = saved?.[action];
    if (typeof code === "string" && isAssignableKeyCode(code) && !used.has(code)) {
      result[action] = code;
      used.add(code);
    }
  }

  for (const action of KEY_BINDING_ACTIONS) {
    if (result[action]) continue;
    const preferred = DEFAULT_KEY_BINDINGS[action];
    const fallback = FALLBACK_BINDING_CODES.find((code) => !used.has(code));
    const code = !used.has(preferred) ? preferred : fallback;
    // The fallback list has more codes than actions, so every action can be assigned.
    result[action] = code ?? preferred;
    used.add(result[action]);
  }

  return result;
}

export function getKeyBindingLabel(code: string, layoutKey?: string) {
  if (code === "ArrowUp") return "↑";
  if (code === "ArrowDown") return "↓";
  if (code === "ArrowLeft") return "←";
  if (code === "ArrowRight") return "→";
  if (code === "Space") return "SPACE";
  if (code === "Escape") return "ESC";
  if (
    typeof layoutKey === "string" &&
    layoutKey.trim().length > 0 &&
    layoutKey.length <= 8 &&
    !["Dead", "Unidentified"].includes(layoutKey)
  ) {
    return layoutKey.toLocaleUpperCase();
  }
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `NUM ${code.slice(6)}`;
  return code;
}

export function normalizeKeyBindingLabels(
  value: unknown,
  bindings: KeyBindings,
): Record<KeyBindingAction, string> {
  const saved = value as Partial<Record<KeyBindingAction, unknown>> | null;
  return Object.fromEntries(
    KEY_BINDING_ACTIONS.map((action) => {
      const label = saved?.[action];
      return [
        action,
        typeof label === "string" &&
          label.trim().length > 0 &&
          label.length <= 8
          ? label
          : getKeyBindingLabel(bindings[action]),
      ];
    }),
  ) as Record<KeyBindingAction, string>;
}

export const DEFAULT_KEY_BINDING_LABELS: Record<KeyBindingAction, string> =
  Object.fromEntries(
    KEY_BINDING_ACTIONS.map((action) => [
      action,
      getKeyBindingLabel(DEFAULT_KEY_BINDINGS[action]),
    ]),
  ) as Record<KeyBindingAction, string>;

export const DEFAULT_SETTINGS: GameSettings = {
  music: true,
  sfx: true,
  storyIntro: true,
  musicVolume: 5,
  sfxVolume: 5,
  scanlines: true,
  particlesHigh: true,
  shake: true,
  showFps: false,
  leftHanded: false,
  touchMovementEnabled: true,
  touchActionsEnabled: true,
  touchControlSize: "medium",
  touchControlVisibility: "full",
  touchControlPositionsCustomized: false,
  touchControlPositionsMigrationPending: false,
  touchControlPositions: {
    movement: { x: 0.18, y: 0.82 },
    actions: { x: 0.82, y: 0.82 },
  },
  keyBindings: DEFAULT_KEY_BINDINGS,
  keyBindingLabels: DEFAULT_KEY_BINDING_LABELS,
};

export function getDefaultTouchControlPositions(leftHanded: boolean) {
  const movement = leftHanded
    ? DEFAULT_SETTINGS.touchControlPositions.actions
    : DEFAULT_SETTINGS.touchControlPositions.movement;
  const actions = leftHanded
    ? DEFAULT_SETTINGS.touchControlPositions.movement
    : DEFAULT_SETTINGS.touchControlPositions.actions;
  return {
    movement: { ...movement },
    actions: { ...actions },
  };
}

function positionsMatch(first: TouchControlPositions, second: TouchControlPositions) {
  return (["movement", "actions"] as const).every(
    (group) =>
      Math.abs(first[group].x - second[group].x) < 0.002 &&
      Math.abs(first[group].y - second[group].y) < 0.002,
  );
}

function positionsMatchResponsiveClampEnvelope(
  positions: TouchControlPositions,
  defaults: TouchControlPositions,
) {
  // Legacy clamp values may come from a narrower viewport than the current one.
  // Only accept a small inward shift that still looks like the paired bottom-corner layout.
  const xOffsetsAreDefaultLike = (["movement", "actions"] as const).every(
    (group) =>
      Math.abs(positions[group].x - defaults[group].x) <= 0.12 &&
      (defaults[group].x < 0.5
        ? positions[group].x >= defaults[group].x
        : positions[group].x <= defaults[group].x),
  );
  const movementY = positions.movement.y;
  const actionsY = positions.actions.y;
  const yPositionsLookBottomClamped =
    movementY >= 0.48 &&
    actionsY >= 0.48 &&
    movementY <= 0.68 &&
    actionsY <= 0.68 &&
    Math.abs(movementY - actionsY) <= 0.12;

  return xOffsetsAreDefaultLike && yPositionsLookBottomClamped;
}

export function migrateLegacyTouchControlPositions(
  settings: GameSettings,
  responsiveDefaultLayouts: TouchControlPositions[],
  selectedHandDefaults: TouchControlPositions,
): GameSettings {
  if (!settings.touchControlPositionsMigrationPending) return settings;

  if (settings.touchControlPositionsCustomized) {
    return { ...settings, touchControlPositionsMigrationPending: false };
  }

  const matchesResponsiveDefault =
    responsiveDefaultLayouts.some((layout) =>
      positionsMatch(settings.touchControlPositions, layout),
    );
  if (matchesResponsiveDefault) {
    return {
      ...settings,
      touchControlPositionsCustomized: false,
      touchControlPositionsMigrationPending: false,
      touchControlPositions: selectedHandDefaults,
    };
  }

  const couldBeViewportClampedDefault = [false, true].some((leftHanded) =>
    positionsMatchResponsiveClampEnvelope(
      settings.touchControlPositions,
      getDefaultTouchControlPositions(leftHanded),
    ),
  );
  if (couldBeViewportClampedDefault) {
    // Legacy normalized positions cannot prove whether this was a clamp or a
    // deliberate move. Keep the exact positions until the player decides.
    return settings;
  }

  return {
    ...settings,
    touchControlPositionsCustomized: true,
    touchControlPositionsMigrationPending: false,
  };
}

export function resolveLegacyTouchControlPositions(
  settings: GameSettings,
  useSelectedHandDefaults: boolean,
): GameSettings {
  if (!settings.touchControlPositionsMigrationPending) return settings;
  return {
    ...settings,
    touchControlPositionsCustomized: !useSelectedHandDefaults,
    touchControlPositionsMigrationPending: false,
    touchControlPositions: useSelectedHandDefaults
      ? getDefaultTouchControlPositions(settings.leftHanded)
      : settings.touchControlPositions,
  };
}

export function resetTouchControlGroupPosition(
  settings: GameSettings,
  group: TouchControlGroup,
): GameSettings {
  const defaultPositions = getDefaultTouchControlPositions(settings.leftHanded);
  const otherGroup = group === "movement" ? "actions" : "movement";
  const touchControlPositions = {
    ...settings.touchControlPositions,
    [group]: { ...defaultPositions[group] },
  };
  const otherGroupMatchesDefault =
    touchControlPositions[otherGroup].x === defaultPositions[otherGroup].x &&
    touchControlPositions[otherGroup].y === defaultPositions[otherGroup].y;
  return {
    ...settings,
    touchControlPositions,
    touchControlPositionsCustomized:
      settings.touchControlPositionsCustomized && !otherGroupMatchesDefault,
  };
}

let ctx: AudioContext | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let loopTimer: number | null = null;
let step = 0;
let settings: GameSettings = { ...DEFAULT_SETTINGS };
let musicElement: HTMLAudioElement | null = null;
let musicUnlocked = false;
let musicFileFailed = false;
let musicPlaybackRequested = false;
let musicRecoveryTimer: number | null = null;
let noiseBuffer: AudioBuffer | null = null;
let activeEffectUntil: number[] = [];
let lastEffectAt = new Map<string, number>();

const MAX_ACTIVE_EFFECTS = 7;
const EFFECTS_MASTER_GAIN = 0.6;
const MUSIC_RECOVERY_RETRY_MS = 600;

function shouldKeepMusicPlaying() {
  return (
    musicPlaybackRequested &&
    settings.music &&
    musicUnlocked &&
    !isDocumentHidden()
  );
}

function clearMusicRecovery() {
  if (musicRecoveryTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(musicRecoveryTimer);
  }
  musicRecoveryTimer = null;
}

function scheduleMusicRecovery() {
  if (
    musicRecoveryTimer !== null ||
    typeof window === "undefined" ||
    !shouldKeepMusicPlaying() ||
    musicFileFailed
  ) {
    return;
  }
  musicRecoveryTimer = window.setTimeout(() => {
    musicRecoveryTimer = null;
    attemptMusicRecovery();
  }, MUSIC_RECOVERY_RETRY_MS);
}

function attemptMusicRecovery() {
  if (!shouldKeepMusicPlaying()) {
    clearMusicRecovery();
    return;
  }
  if (musicFileFailed) {
    startChiptune();
    return;
  }

  const currentContext = ctx;
  if (
    currentContext &&
    currentContext.state !== "running" &&
    currentContext.state !== "closed"
  ) {
    void currentContext.resume().catch(() => scheduleMusicRecovery());
  }

  const element = getMusicElement();
  if (!element) {
    startChiptune();
    return;
  }
  if (!element.paused) {
    clearMusicRecovery();
    return;
  }

  stopChiptune();
  try {
    const playback = element.play();
    if (playback && typeof playback.then === "function") {
      void playback.then(
        () => {
          if (element.paused) scheduleMusicRecovery();
        },
        () => scheduleMusicRecovery(),
      );
    }
  } catch {
    scheduleMusicRecovery();
  }
}

function handleAudioContextStateChange() {
  const currentContext = ctx;
  if (!currentContext || currentContext.state === "closed" || isDocumentHidden()) {
    return;
  }
  if (currentContext.state === "running") {
    if (shouldKeepMusicPlaying()) attemptMusicRecovery();
  } else if (shouldKeepMusicPlaying() && !musicFileFailed) {
    scheduleMusicRecovery();
  }
}

function handleMusicPause() {
  if (shouldKeepMusicPlaying() && !musicFileFailed) {
    scheduleMusicRecovery();
  }
}

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC: typeof AudioContext =
      (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    ctx.addEventListener("statechange", handleAudioContextStateChange);
    musicGain = ctx.createGain();
    musicGain.gain.value = settings.music ? (settings.musicVolume / 8) * 0.28 : 0;
    musicGain.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = settings.sfx ? (settings.sfxVolume / 8) * EFFECTS_MASTER_GAIN : 0;
    sfxGain.connect(ctx.destination);
  }
  if (ctx.state !== "running" && ctx.state !== "closed") {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

function blip(
  dest: GainNode,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
) {
  const c = ctx;
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g);
  g.connect(dest);
  o.start();
  o.stop(c.currentTime + dur + 0.02);
}

// Minor-key crypt march: bass line + arpeggio lead.
const BASS = [55, 55, 65.4, 55, 49, 49, 58.3, 43.7];
const LEAD = [
  220, 261.6, 329.6, 261.6, 233.1, 293.7, 349.2, 293.7, 196, 246.9, 293.7, 246.9,
  174.6, 220, 261.6, 220,
];

function tickMusic() {
  if (!ctx || !musicGain) return;
  const b = BASS[Math.floor(step / 2) % BASS.length];
  if (step % 2 === 0) blip(musicGain, b, 0.28, "triangle", 0.35);
  const l = LEAD[step % LEAD.length];
  blip(musicGain, l, 0.14, "square", 0.12);
  if (step % 4 === 2) blip(musicGain, 90, 0.06, "sawtooth", 0.1);
  step++;
}

function stopChiptune() {
  if (loopTimer !== null) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
}

function isDocumentHidden() {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function startChiptune() {
  if (!settings.music || isDocumentHidden() || loopTimer !== null) return;
  if (!ensureCtx()) return;
  step = 0;
  loopTimer = window.setInterval(tickMusic, 190);
}

function getMusicElement() {
  if (typeof document === "undefined") return null;
  if (musicElement) return musicElement;

  const element = document.createElement("audio");
  element.preload = "metadata";
  element.loop = true;
  element.volume = (settings.musicVolume / 8) * 0.4;
  element.setAttribute("playsinline", "");
  element.dataset.testid = "crypt-background-music";
  element.addEventListener("error", useChiptuneFallback);
  element.addEventListener("pause", handleMusicPause);
  element.addEventListener("playing", clearMusicRecovery);
  element.style.display = "none";
  musicElement = element;
  document.body.appendChild(element);
  element.src = `${import.meta.env.BASE_URL}crypt-theme.mp3`;
  return element;
}

function useChiptuneFallback() {
  musicFileFailed = true;
  clearMusicRecovery();
  if (musicElement && !musicElement.paused) musicElement.pause();
  if (musicUnlocked && settings.music && !isDocumentHidden()) startChiptune();
}

function getNoiseBuffer(c: AudioContext) {
  if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer;
  const length = Math.max(1, Math.floor(c.sampleRate * 0.9));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function withEnvelope(gain: GainNode, start: number, duration: number, level: number) {
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(level, start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.02, duration));
}

function tone(
  c: AudioContext,
  destination: AudioNode,
  type: OscillatorType,
  fromHz: number,
  toHz: number,
  duration: number,
  level: number,
  delay = 0,
  filterType?: BiquadFilterType,
) {
  const start = c.currentTime + delay;
  const oscillator = c.createOscillator();
  const gain = c.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(Math.max(1, fromHz), start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + duration);
  withEnvelope(gain, start, duration, level);
  if (filterType) {
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterType === "lowpass" ? 1800 : 2600;
    oscillator.connect(filter);
    filter.connect(gain);
  } else {
    oscillator.connect(gain);
  }
  gain.connect(destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function noise(
  c: AudioContext,
  destination: AudioNode,
  filterType: BiquadFilterType,
  startHz: number,
  endHz: number,
  duration: number,
  level: number,
  delay = 0,
  q = filterType === "bandpass" ? 0.8 : 0.7,
) {
  const start = c.currentTime + delay;
  const source = c.createBufferSource();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();
  source.buffer = getNoiseBuffer(c);
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(40, startHz), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), start + duration);
  withEnvelope(gain, start, duration, level);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

function arpeggio(
  c: AudioContext,
  destination: AudioNode,
  notes: number[],
  noteDuration: number,
  type: OscillatorType = "square",
  level = 0.075,
  delay = 0,
  spacing = noteDuration,
) {
  notes.forEach((frequency, index) =>
    tone(c, destination, type, frequency, frequency * 1.006, noteDuration, level, delay + index * spacing),
  );
}

function noteSequence(
  c: AudioContext,
  destination: GainNode,
  notes: number[],
  durations: number[],
  spacing: number,
  type: OscillatorType,
  level: number,
) {
  notes.forEach((frequency, index) => {
    tone(
      c,
      destination,
      type,
      frequency,
      frequency * 1.006,
      durations[index] ?? spacing,
      level,
      index * spacing,
    );
  });
}

function queueEffect(
  name: string,
  duration: number,
  play: (c: AudioContext, destination: GainNode) => void,
  cooldown = 0.04,
) {
  if (!settings.sfx) return;
  const c = ensureCtx();
  if (!c || !sfxGain) return;
  const now = c.currentTime;
  activeEffectUntil = activeEffectUntil.filter((end) => end > now);
  if (activeEffectUntil.length >= MAX_ACTIVE_EFFECTS) return;
  if (now - (lastEffectAt.get(name) ?? -Infinity) < cooldown) return;
  lastEffectAt.set(name, now);
  activeEffectUntil.push(now + duration);
  play(c, sfxGain);
}

export const audio = {
  init() {
    ensureCtx();
  },
  applySettings(s: GameSettings) {
    settings = s;
    if (musicGain) musicGain.gain.value = s.music ? (s.musicVolume / 8) * 0.28 : 0;
    if (sfxGain) sfxGain.gain.value = s.sfx ? (s.sfxVolume / 8) * EFFECTS_MASTER_GAIN : 0;
    if (musicElement) musicElement.volume = (s.musicVolume / 8) * 0.4;
    if (s.music) audio.startMusic();
    else audio.stopMusic();
  },
  startMusic() {
    if (!settings.music || !musicUnlocked || isDocumentHidden()) {
      musicPlaybackRequested = false;
      clearMusicRecovery();
      return;
    }
    musicPlaybackRequested = true;
    if (musicFileFailed) {
      startChiptune();
      return;
    }
    attemptMusicRecovery();
  },
  previewMusic() {
    if (!settings.music) return;
    musicUnlocked = true;
    ensureCtx();
    if (musicFileFailed) {
      stopChiptune();
      startChiptune();
      return;
    }
    const element = getMusicElement();
    if (!element) {
      stopChiptune();
      startChiptune();
      return;
    }
    try {
      element.currentTime = 0;
    } catch {
      // A not-yet-loaded media element may reject seeking; it can still start normally.
    }
    audio.startMusic();
  },
  unlockMusicFromGesture() {
    musicUnlocked = true;
    ensureCtx();
    if (settings.music) audio.startMusic();
  },
  stopMusic() {
    musicPlaybackRequested = false;
    clearMusicRecovery();
    stopChiptune();
    if (musicElement && !musicElement.paused) musicElement.pause();
  },
  sfx(
    name:
      | "move"
      | "select"
      | "back"
      | "monsterHit"
      | "monsterDeath"
      | "swing"
      | "hurtMelee"
      | "hurtProjectile"
      | "coin"
      | "goldPickup"
      | "gearPickup"
      | "potion"
      | "sell"
      | "level"
      | "whirlwind"
      | "charge"
      | "soulNova"
      | "bossProjectile"
      | "guardianCharge"
      | "guardianSlam"
      | "portalOpen"
      | "portalEnter"
      | "introBlip",
  ) {
    switch (name) {
      case "introBlip":
        queueEffect(
          "introBlip",
          0.045,
          (c, dest) => tone(c, dest, "square", 1120, 880, 0.035, 0.025),
          0.02,
        );
        break;
      case "move":
        queueEffect("move", 0.06, (c, dest) => tone(c, dest, "square", 520, 520, 0.045, 0.035));
        break;
      case "select":
        queueEffect("select", 0.14, (c, dest) => {
          tone(c, dest, "square", 660, 660, 0.055, 0.04);
          tone(c, dest, "square", 990, 990, 0.07, 0.035, 0.06);
        });
        break;
      case "back":
        queueEffect("back", 0.1, (c, dest) => tone(c, dest, "square", 300, 210, 0.08, 0.04));
        break;
      case "swing":
        queueEffect("swing", 0.15, (c, dest) => {
          const variance = 0.94 + Math.random() * 0.12;
          noise(c, dest, "bandpass", 2800 * variance, 500, 0.14, 0.5);
          tone(c, dest, "square", 520 * variance, 240, 0.08, 0.12);
        }, 0.12);
        break;
      case "monsterHit":
        queueEffect("monsterHit", 0.15, (c, dest) => {
          const variance = 0.93 + Math.random() * 0.14;
          tone(c, dest, "square", 200 * variance, 55, 0.14, 0.35);
          noise(c, dest, "highpass", 1500, 3000, 0.07, 0.45);
        }, 0.08);
        break;
      case "monsterDeath":
        queueEffect("monsterDeath", 0.36, (c, dest) => {
          tone(c, dest, "square", 330, 70, 0.3, 0.25);
          tone(c, dest, "square", 250, 50, 0.34, 0.2, 0.05);
          noise(c, dest, "lowpass", 2500, 200, 0.25, 0.35);
        });
        break;
      case "whirlwind":
        queueEffect("whirlwind", 0.49, (c, dest) => {
          for (let i = 0; i < 4; i++) {
            const delay = i * 0.11;
            noise(
              c,
              dest,
              "bandpass",
              900 + 350 * i,
              400 + 150 * i,
              0.16,
              0.45,
              delay,
              2,
            );
            tone(c, dest, "square", 300 + 60 * i, 180, 0.08, 0.08, delay);
          }
        });
        break;
      case "charge":
        queueEffect("charge", 0.46, (c, dest) => {
          tone(c, dest, "sawtooth", 140, 900, 0.28, 0.18);
          noise(c, dest, "bandpass", 500, 3000, 0.3, 0.4);
          tone(c, dest, "square", 90, 40, 0.16, 0.4, 0.28);
          noise(c, dest, "lowpass", 1800, 150, 0.1, 0.5, 0.28);
        });
        break;
      case "soulNova":
        queueEffect("soulNova", 1, (c, dest) => {
          arpeggio(c, dest, [392, 494, 587, 784, 988], 0.09, "square", 0.12, 0, 0.06);
          tone(c, dest, "triangle", 1200, 200, 0.7, 0.25, 0.3);
          noise(c, dest, "lowpass", 5000, 120, 0.7, 0.55, 0.3);
          tone(c, dest, "sine", 60, 30, 0.5, 0.5, 0.3);
        });
        break;
      case "hurtMelee":
        queueEffect("hurtMelee", 0.18, (c, dest) => {
          noise(c, dest, "highpass", 2000, 5000, 0.1, 0.5);
          tone(c, dest, "square", 240, 130, 0.12, 0.3);
          tone(c, dest, "square", 200, 100, 0.12, 0.2, 0.06);
        }, 0.15);
        break;
      case "bossProjectile":
        queueEffect("bossProjectile", 0.25, (c, dest) => {
          tone(c, dest, "sawtooth", 700, 180, 0.25, 0.2);
          tone(c, dest, "square", 350, 120, 0.2, 0.1);
        }, 0.1);
        break;
      case "guardianCharge":
        queueEffect("guardianCharge", 0.42, (c, dest) => {
          tone(c, dest, "sawtooth", 180, 620, 0.38, 0.14);
          tone(c, dest, "triangle", 90, 180, 0.34, 0.12);
          noise(c, dest, "bandpass", 500, 1400, 0.36, 0.18);
        }, 0.2);
        break;
      case "guardianSlam":
        queueEffect("guardianSlam", 0.3, (c, dest) => {
          tone(c, dest, "square", 110, 42, 0.24, 0.32);
          noise(c, dest, "lowpass", 1800, 100, 0.26, 0.42);
          tone(c, dest, "triangle", 260, 70, 0.22, 0.16);
        }, 0.18);
        break;
      case "hurtProjectile":
        queueEffect("hurtProjectile", 0.2, (c, dest) => {
          tone(c, dest, "square", 160, 50, 0.2, 0.4);
          noise(c, dest, "lowpass", 2200, 300, 0.12, 0.45);
        }, 0.15);
        break;
      case "goldPickup":
      case "coin":
        queueEffect("goldPickup", 0.26, (c, dest) => {
          tone(c, dest, "square", 988, 988, 0.06, 0.15);
          tone(c, dest, "square", 1319, 1319, 0.2, 0.15, 0.06);
        });
        break;
      case "gearPickup":
        queueEffect("gearPickup", 0.32, (c, dest) =>
          noteSequence(c, dest, [523, 659, 784], [0.07, 0.07, 0.18], 0.07, "square", 0.14),
        );
        break;
      case "sell":
        queueEffect("sell", 0.38, (c, dest) =>
          noteSequence(c, dest, [1319, 1568, 1319, 1976], [0.05, 0.05, 0.05, 0.2], 0.06, "square", 0.14),
        );
        break;
      case "potion":
        queueEffect("potion", 0.5, (c, dest) => {
          for (let i = 0; i < 5; i++) {
            const pitch = 300 + Math.random() * 500;
            tone(c, dest, "sine", pitch, pitch + 200 + Math.random() * 400, 0.07, 0.18, i * 0.06);
          }
          tone(c, dest, "triangle", 500, 900, 0.2, 0.12, 0.34);
        });
        break;
      case "level":
        queueEffect("level", 1.05, (c, dest) =>
          noteSequence(
            c,
            dest,
            [523, 659, 784, 1047, 784, 1047, 1319],
            [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.45],
            0.1,
            "square",
            0.15,
          ),
        );
        break;
      case "portalOpen":
        queueEffect("portalOpen", 0.9, (c, dest) => {
          arpeggio(c, dest, [262, 330, 392, 523, 659, 784], 0.35, "triangle", 0.16, 0, 0.08);
          tone(c, dest, "sine", 130, 260, 0.9, 0.2);
          noise(c, dest, "bandpass", 3000, 6000, 0.9, 0.12);
        });
        break;
      case "portalEnter":
        queueEffect("portalEnter", 1.15, (c, dest) => {
          tone(c, dest, "sawtooth", 90, 1800, 0.7, 0.16);
          tone(c, dest, "square", 180, 3200, 0.7, 0.07);
          noise(c, dest, "bandpass", 300, 5000, 0.7, 0.3);
          tone(c, dest, "sine", 1800, 60, 0.5, 0.25, 0.65);
        });
        break;
    }
  },
  hurtPlayer() {
    queueEffect("hurtPlayer", 0.28, (c, dest) => {
      const variance = 0.94 + Math.random() * 0.12;
      tone(c, dest, "square", 420 * variance, 110, 0.28, 0.3);
      tone(c, dest, "square", 380 * variance, 90, 0.28, 0.15, 0.03);
      noise(c, dest, "bandpass", 1200, 300, 0.18, 0.35);
    }, 0.15);
  },
};
