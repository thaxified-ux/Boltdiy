export type HeroAnimationShadow = "single" | "death";
type ShadowState = "loading" | "loaded" | "missing";
type ShadowEntry = {
  image: HTMLImageElement;
  state: ShadowState;
  ready: Promise<HTMLImageElement | null>;
  settle: (image: HTMLImageElement | null) => void;
};

const SHADOW_SHEETS: Record<
  HeroAnimationShadow,
  { filename: string; width: number; height: number }
> = {
  single: { filename: "shadow-single.png", width: 32, height: 16 },
  death: { filename: "shadow-death.png", width: 256, height: 32 },
};

export function createHeroAnimationShadowLoader(
  createImage: () => HTMLImageElement | null,
  baseUrl: string,
) {
  const entries = new Map<HeroAnimationShadow, ShadowEntry>();

  function ensure(kind: HeroAnimationShadow): ShadowEntry | null {
    const existing = entries.get(kind);
    if (existing) return existing;

    let settle!: (image: HTMLImageElement | null) => void;
    const ready = new Promise<HTMLImageElement | null>((resolve) => {
      settle = resolve;
    });
    let image: HTMLImageElement | null;
    try {
      image = createImage();
    } catch {
      return null;
    }
    if (!image) return null;

    const entry: ShadowEntry = { image, state: "loading", ready, settle };
    entries.set(kind, entry);
    image.onload = () => {
      const expected = SHADOW_SHEETS[kind];
      entry.state =
        image!.naturalWidth === expected.width &&
        image!.naturalHeight === expected.height
          ? "loaded"
          : "missing";
      entry.settle(entry.state === "loaded" ? image : null);
    };
    image.onerror = () => {
      entry.state = "missing";
      entry.settle(null);
    };
    try {
      image.src = `${baseUrl}hero-layers/${SHADOW_SHEETS[kind].filename}`;
    } catch {
      entry.state = "missing";
      entry.settle(null);
    }
    return entry;
  }

  return {
    get(kind: HeroAnimationShadow) {
      const entry = ensure(kind);
      return entry?.state === "loaded" ? entry.image : null;
    },
    whenReady(kind: HeroAnimationShadow) {
      const entry = ensure(kind);
      if (!entry) return Promise.resolve(null);
      if (entry.state === "loaded") return Promise.resolve(entry.image);
      if (entry.state === "missing") return Promise.resolve(null);
      return entry.ready;
    },
    status(kind: HeroAnimationShadow) {
      return entries.get(kind)?.state ?? "not-requested";
    },
  };
}

const assetBase = import.meta.env?.BASE_URL ?? "/";
const shadowLoader = createHeroAnimationShadowLoader(
  () => (typeof Image === "undefined" ? null : new Image()),
  assetBase,
);

export function drawHeroAnimationShadow(
  ctx: CanvasRenderingContext2D,
  feetX: number,
  feetY: number,
  kind: HeroAnimationShadow,
  frame: number,
  heroHeight: number,
  alpha: number,
): boolean {
  const image = shadowLoader.get(kind);
  if (!image) return false;
  const cellWidth = 32;
  const cellHeight = kind === "single" ? 16 : 32;
  const frameCount = kind === "single" ? 1 : 8;
  const safeFrame = Math.max(0, Math.min(frameCount - 1, Math.floor(frame)));
  const scale = heroHeight / 64;
  const width = cellWidth * scale;
  const height = cellHeight * scale;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.imageSmoothingQuality = "low";
  ctx.drawImage(
    image,
    safeFrame * cellWidth,
    0,
    cellWidth,
    cellHeight,
    feetX - width / 2,
    feetY + 0.6 - height / 2,
    width,
    height,
  );
  ctx.restore();
  return true;
}

export function getHeroAnimationShadowLoadStatus(
  kind: HeroAnimationShadow,
): string {
  return shadowLoader.status(kind);
}
