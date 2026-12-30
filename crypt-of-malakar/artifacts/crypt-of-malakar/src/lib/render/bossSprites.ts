import { snapToScenePixel } from "./constants";
import { BOSS_DEATH_SECONDS, NEUTRAL_BOSS_POSE, type BossPose, type FallenBoss } from "./bossPose";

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

const BOSS_GROUND_OFFSET = 10;
const BOSS_ENERGY: Record<BossSpriteKind, Record<BossSpritePhase, string>> = {
  thornlord: { idle: "150,230,96", rage: "255,170,60" },
  malakar: { idle: "196,108,255", rage: "255,110,50" },
  reaper: { idle: "84,217,228", rage: "120,250,255" },
};

function drawBossShadow(
  ctx: CanvasRenderingContext2D,
  kind: BossSpriteKind,
  x: number,
  groundY: number,
  height: number,
  opacity: number,
) {
  const radius = (kind === "thornlord" ? 21 : 15) * (1 - Math.min(0.35, height * 0.03));
  ctx.save();
  ctx.globalAlpha *= opacity * 0.55;
  ctx.translate(x, groundY - 2);
  ctx.scale(1, 0.28);
  const gradient = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius);
  gradient.addColorStop(0, "rgba(0,0,0,0.95)");
  gradient.addColorStop(0.65, "rgba(0,0,0,0.7)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBossCharge(
  ctx: CanvasRenderingContext2D,
  color: string,
  charge: number,
  time: number,
  x: number,
  y: number,
) {
  const radius = 10 + charge * 22;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
  gradient.addColorStop(0, `rgba(${color},${(0.6 * charge).toFixed(3)})`);
  gradient.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  // Motes spiral in as the spell gathers.
  ctx.fillStyle = `rgb(${color})`;
  for (let index = 0; index < 10; index += 1) {
    const travel = (time * 1.6 + index / 10) % 1;
    const angle = index * 2.4 + travel * 2.6;
    const distance = (1 - travel) * 34;
    const size = travel > 0.6 ? 2 : 1;
    ctx.globalAlpha = Math.min(1, travel * 1.6) * charge;
    ctx.fillRect(
      snapToScenePixel(x + Math.cos(angle) * distance),
      snapToScenePixel(y + Math.sin(angle) * distance * 0.8),
      size,
      size,
    );
  }
  ctx.restore();
}

function drawBossSlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  progress: number,
) {
  const sweep = Math.min(1, progress / 0.4);
  const fade = 1 - Math.max(0, (progress - 0.3) / 0.7);
  const start = angle - 1.05;
  const end = start + 2.1 * sweep;
  ctx.save();
  ctx.globalAlpha *= Math.max(0, fade);
  for (const [outer, inner, color] of [
    [50, 34, "rgba(98,216,222,0.55)"],
    [49, 41, "rgba(228,255,255,0.95)"],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, outer, start, end);
    // The inner edge meets the outer one at both ends, leaving a crescent.
    ctx.quadraticCurveTo(
      x + Math.cos((start + end) / 2) * inner * 0.92,
      y + Math.sin((start + end) / 2) * inner * 0.92,
      x + Math.cos(start) * outer,
      y + Math.sin(start) * outer,
    );
    ctx.fill();
  }
  ctx.restore();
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
  pose: BossPose = NEUTRAL_BOSS_POSE,
) {
  const phase = getBossSpritePhase(hp, maxHp);
  const image = flash
    ? bossSpriteLoader.tintedImage(kind, phase) ?? bossSpriteLoader.image(kind, phase)
    : bossSpriteLoader.image(kind, phase);
  if (!image) return false;

  // An enraged boss breathes faster.
  const frame = getBossSpriteFrame(phase === "rage" ? time * 1.45 : time);
  const groundY = y + BOSS_GROUND_OFFSET;
  drawBossShadow(ctx, kind, x + pose.offsetX * 0.6, groundY, -pose.offsetY, pose.opacity);
  ctx.save();
  ctx.globalAlpha *= pose.opacity;
  ctx.imageSmoothingEnabled = false;
  if (kind === "reaper") {
    ctx.save();
    ctx.globalAlpha *= 0.55 + 0.15 * Math.sin(time * 3.1);
    const glow = ctx.createRadialGradient(x, y - 18, 3, x, y - 18, 32);
    glow.addColorStop(0, "rgba(84,217,228,0.34)");
    glow.addColorStop(1, "rgba(84,217,228,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 32, y - 50, 64, 64);
    ctx.restore();
  }
  ctx.translate(
    snapToScenePixel(x + pose.offsetX),
    snapToScenePixel(groundY + pose.offsetY),
  );
  if (pose.rotation) ctx.rotate(pose.rotation);
  ctx.scale((pose.flipX ? -1 : 1) * pose.scaleX, pose.scaleY);
  ctx.drawImage(
    image,
    frame * BOSS_SPRITE_FRAME_SIZE,
    0,
    BOSS_SPRITE_FRAME_SIZE,
    BOSS_SPRITE_FRAME_SIZE,
    -BOSS_SPRITE_FRAME_SIZE / 2,
    -BOSS_SPRITE_FRAME_SIZE,
    BOSS_SPRITE_FRAME_SIZE,
    BOSS_SPRITE_FRAME_SIZE,
  );
  ctx.restore();
  if (pose.charge > 0) {
    drawBossCharge(ctx, BOSS_ENERGY[kind][phase], pose.charge, time, x, y - 20 + pose.offsetY);
  }
  if (pose.slash !== null) drawBossSlash(ctx, x, y - 8, pose.slashAngle, pose.slash);
  return true;
}

/** Shudder, flare white, then crumble from the top down into drifting embers. */
export function drawFallenBoss(
  ctx: CanvasRenderingContext2D,
  boss: FallenBoss,
  time: number,
  cameraX: number,
  cameraY: number,
) {
  const image = bossSpriteLoader.image(boss.kind, "rage");
  if (!image) return;
  const age = time - boss.startedAt;
  const crumble = Math.max(0, Math.min(1, (age - 0.55) / (BOSS_DEATH_SECONDS - 0.75)));
  const flash = age < 0.5 && Math.floor(age * 16) % 2 === 0;
  const sheet = flash ? bossSpriteLoader.tintedImage(boss.kind, "rage") ?? image : image;
  const x = boss.x - cameraX + (age < 0.6 ? Math.sin(age * 85) * 2 * (1 - age / 0.6) : 0);
  const groundY = boss.y - cameraY + BOSS_GROUND_OFFSET;
  const size = BOSS_SPRITE_FRAME_SIZE;
  const frame = age < 0.55 ? getBossSpriteFrame(age * 2) : 0;
  drawBossShadow(ctx, boss.kind, x, groundY, 0, 1 - crumble);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(snapToScenePixel(x), snapToScenePixel(groundY + crumble * 5));
  if (boss.flipX) ctx.scale(-1, 1);
  const rows = 32;
  const rowHeight = size / rows;
  for (let row = 0; row < rows; row += 1) {
    const gone = Math.max(0, Math.min(1, crumble * 2.1 - row / rows));
    if (gone >= 1) continue;
    const drift = gone * ((row * 7) % 5 - 2) * 3;
    ctx.globalAlpha = 1 - gone;
    ctx.drawImage(
      sheet,
      frame * size, row * rowHeight, size, rowHeight,
      -size / 2 + drift, -size + row * rowHeight - gone * 5, size, rowHeight,
    );
  }
  ctx.restore();
  if (crumble <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgb(${BOSS_ENERGY[boss.kind].rage})`;
  for (let index = 0; index < 34; index += 1) {
    const start = (index % 17) / 17 * 0.6;
    const life = (crumble - start) / 0.4;
    if (life <= 0 || life >= 1) continue;
    ctx.globalAlpha = 1 - life;
    ctx.fillRect(
      snapToScenePixel(x + ((index * 13) % 36) - 18 + Math.sin(age * 3 + index) * 4),
      snapToScenePixel(groundY - size * (1 - start * 1.4) + 8 - life * 18),
      index % 3 ? 1 : 2,
      index % 3 ? 1 : 2,
    );
  }
  ctx.restore();
}

export function drawBossSpriteOrFallback(
  drawSprite: () => boolean,
  drawFallback: () => void,
) {
  if (drawSprite()) return "sprite" as const;
  drawFallback();
  return "fallback" as const;
}
