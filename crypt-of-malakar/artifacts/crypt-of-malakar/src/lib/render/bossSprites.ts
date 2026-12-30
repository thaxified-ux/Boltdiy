export type BossSpriteKind = "thornlord" | "malakar" | "reaper";
export type BossSpritePhase = "idle" | "rage";
export type BossSpriteStatus = "not-requested" | "loading" | "loaded" | "missing";

export const BOSS_SPRITE_SHEET_WIDTH = 256;
export const BOSS_SPRITE_SHEET_HEIGHT = 64;
export const BOSS_SPRITE_FRAME_SIZE = 64;
export const BOSS_SPRITE_FRAME_COUNT = 4;
export const BOSS_SPRITE_LOOP_SECONDS = 1.2;
export const BOSS_RAGE_HEALTH_RATIO = 0.45;

export function getBossSpriteFilename(kind: BossSpriteKind, phase: BossSpritePhase) {
  return `boss-${kind}-${phase}.png`;
}

export function getBossSpritePhase(hp: number, maxHp: number): BossSpritePhase {
  return hp / maxHp < BOSS_RAGE_HEALTH_RATIO ? "rage" : "idle";
}

export function getBossSpriteFrame(time: number) {
  const loopTime = ((time % BOSS_SPRITE_LOOP_SECONDS) + BOSS_SPRITE_LOOP_SECONDS) %
    BOSS_SPRITE_LOOP_SECONDS;
  return Math.floor(
    loopTime / (BOSS_SPRITE_LOOP_SECONDS / BOSS_SPRITE_FRAME_COUNT) + 1e-9,
  ) % BOSS_SPRITE_FRAME_COUNT;
}

type BossSpriteEntry = {
  status: BossSpriteStatus;
  image: HTMLImageElement | null;
  tinted: HTMLCanvasElement | null;
};

export type BossSpriteLoader = ReturnType<typeof createBossSpriteLoader>;

export function createBossSpriteLoader(
  createImage: () => HTMLImageElement | null,
  baseUrl = "/",
) {
  const entries = new Map<string, BossSpriteEntry>();
  const keyOf = (kind: BossSpriteKind, phase: BossSpritePhase) =>
    `${kind}:${phase}`;

  function request(kind: BossSpriteKind, phase: BossSpritePhase) {
    const key = keyOf(kind, phase);
    const existing = entries.get(key);
    if (existing) return existing;
    const entry: BossSpriteEntry = { status: "not-requested", image: null, tinted: null };
    entries.set(key, entry);
    const image = createImage();
    if (!image) {
      entry.status = "missing";
      return entry;
    }
    entry.image = image;
    entry.status = "loading";
    image.onload = () => {
      if (
        image.naturalWidth !== BOSS_SPRITE_SHEET_WIDTH ||
        image.naturalHeight !== BOSS_SPRITE_SHEET_HEIGHT
      ) {
        entry.status = "missing";
        entry.image = null;
        return;
      }
      entry.status = "loaded";
    };
    image.onerror = () => {
      entry.status = "missing";
      entry.image = null;
    };
    const root = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
    image.src = `${root}bosses/${getBossSpriteFilename(kind, phase)}`;
    return entry;
  }

  function getTintedSheet(entry: BossSpriteEntry) {
    if (entry.status !== "loaded" || !entry.image) return null;
    if (entry.tinted) return entry.tinted;
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = BOSS_SPRITE_SHEET_WIDTH;
    canvas.height = BOSS_SPRITE_SHEET_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(entry.image, 0, 0);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "source-over";
    entry.tinted = canvas;
    return canvas;
  }

  return {
    request,
    preloadAll() {
      for (const kind of ["thornlord", "malakar", "reaper"] as const) {
        for (const phase of ["idle", "rage"] as const) request(kind, phase);
      }
    },
    status(kind: BossSpriteKind, phase: BossSpritePhase) {
      return entries.get(keyOf(kind, phase))?.status ?? "not-requested";
    },
    image(kind: BossSpriteKind, phase: BossSpritePhase) {
      const entry = request(kind, phase);
      return entry.status === "loaded" ? entry.image : null;
    },
    tintedImage(kind: BossSpriteKind, phase: BossSpritePhase) {
      return getTintedSheet(request(kind, phase));
    },
  };
}

const bossSpriteLoader = createBossSpriteLoader(
  () => typeof Image === "undefined" ? null : new Image(),
);

export function preloadBossSpriteSheets() {
  bossSpriteLoader.preloadAll();
}

export function drawBossSprite(
  ctx: CanvasRenderingContext2D,
  kind: BossSpriteKind,
  hp: number,
  maxHp: number,
  time: number,
  x: number,
  y: number,
  flash: boolean,
) {
  const phase = getBossSpritePhase(hp, maxHp);
  const image = flash
    ? bossSpriteLoader.tintedImage(kind, phase) ?? bossSpriteLoader.image(kind, phase)
    : bossSpriteLoader.image(kind, phase);
  if (!image) return false;

  const frame = getBossSpriteFrame(time);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (kind === "reaper") {
    ctx.save();
    ctx.globalAlpha *= 0.18;
    ctx.shadowColor = "#54d9e4";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#54d9e4";
    ctx.beginPath();
    ctx.ellipse(x, y - 22, 15, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(
    image,
    frame * BOSS_SPRITE_FRAME_SIZE,
    0,
    BOSS_SPRITE_FRAME_SIZE,
    BOSS_SPRITE_FRAME_SIZE,
    Math.round(x - BOSS_SPRITE_FRAME_SIZE / 2),
    Math.round(y + 10 - BOSS_SPRITE_FRAME_SIZE),
    BOSS_SPRITE_FRAME_SIZE,
    BOSS_SPRITE_FRAME_SIZE,
  );
  ctx.restore();
  return true;
}

export function drawBossSpriteOrFallback(
  drawSprite: () => boolean,
  drawFallback: () => void,
) {
  if (drawSprite()) return "sprite" as const;
  drawFallback();
  return "fallback" as const;
}
