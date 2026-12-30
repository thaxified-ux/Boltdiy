export type WarriorLayerSpec = {
  folder: "hero-layers" | "effects" | "hero-animations" | "projectiles";
  filename: string;
  width: number;
  height: number;
};

type Entry = {
  image: HTMLImageElement | null;
  state: "loading" | "loaded" | "missing";
  ready: Promise<HTMLImageElement | null>;
};

// Warrior and base head art share this loader, cache, validation and retry policy.
export function createWarriorLayerLoader(
  createImage: () => HTMLImageElement | null,
  baseUrl: string,
  schedule: (callback: () => void, delay: number) => unknown =
    (callback, delay) => setTimeout(callback, delay),
) {
  const entries = new Map<string, Entry>();

  function ensure(spec: WarriorLayerSpec): Entry {
    const key = `${spec.folder}/${spec.filename}`;
    const cached = entries.get(key);
    if (cached) return cached;
    let settle!: (image: HTMLImageElement | null) => void;
    const ready = new Promise<HTMLImageElement | null>((resolve) => { settle = resolve; });
    const entry: Entry = { image: null, state: "loading", ready };
    entries.set(key, entry);

    function attempt(retry: number) {
      let completed = false;
      function fail() {
        if (completed) return;
        completed = true;
        if (retry < 3) {
          schedule(() => attempt(retry + 1), 150 * (retry + 1));
        } else {
          entry.state = "missing";
          settle(null);
        }
      }
      try {
        const image = createImage();
        if (!image) {
          fail();
          return;
        }
        entry.image = image;
        image.onload = () => {
          if (completed) return;
          completed = true;
          const valid = image.naturalWidth === spec.width &&
            image.naturalHeight === spec.height;
          entry.state = valid ? "loaded" : "missing";
          settle(valid ? image : null);
        };
        image.onerror = fail;
        image.src = `${baseUrl}${key}${retry ? `?heroLayerRetry=${retry}` : ""}`;
      } catch {
        fail();
      }
    }
    attempt(0);
    return entry;
  }

  return {
    get(spec: WarriorLayerSpec) {
      const entry = ensure(spec);
      return entry.state === "loaded" ? entry.image : null;
    },
    whenReady(spec: WarriorLayerSpec) {
      return ensure(spec).ready;
    },
    status(spec: WarriorLayerSpec) {
      return entries.get(`${spec.folder}/${spec.filename}`)?.state ?? "not-requested";
    },
  };
}
