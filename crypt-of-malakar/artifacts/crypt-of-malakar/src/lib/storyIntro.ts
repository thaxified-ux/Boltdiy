export const STORY_INTRO_KEY = "cryptOfMalakar.storyIntro.enabled";
export const STORY_INTRO_PAGE_COUNT = 4;
export const STORY_INTRO_IMAGE_FILES = [
  "intro-1.jpg",
  "intro-2.jpg",
  "intro-3.jpg",
  "intro-4.jpg",
] as const;

const storyImagePreloads = new Map<string, Promise<readonly boolean[]>>();

export function preloadStoryIntroImages(baseUrl: string): Promise<readonly boolean[]> {
  const cached = storyImagePreloads.get(baseUrl);
  if (cached) return cached;

  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const result = Promise.all(STORY_INTRO_IMAGE_FILES.map((file) =>
    new Promise<boolean>((resolve) => {
      try {
        const image = new Image();
        let settled = false;
        const finish = (available: boolean) => {
          if (settled) return;
          settled = true;
          resolve(available);
        };
        const finishAfterDecode = () => {
          if (typeof image.decode !== "function") {
            finish(image.naturalWidth > 0);
            return;
          }
          void image.decode().then(
            () => finish(image.naturalWidth > 0),
            () => finish(false),
          );
        };
        image.onload = finishAfterDecode;
        image.onerror = () => finish(false);
        image.src = `${base}${file}`;
        if (image.complete && image.naturalWidth > 0) {
          finishAfterDecode();
        }
      } catch {
        resolve(false);
      }
    })
  ));
  storyImagePreloads.set(baseUrl, result);
  return result;
}

export const STORY_INTRO_TEXT = [
  "The village of Ashfen has been quiet for a hundred years. Tonight, the bells rang by themselves.",
  "Long ago the crypt lord Malakar was sealed beneath the hills by the Sun, the Eye and the Moon, bound by Ancient Relics. The seal is cracking.",
  "Beyond the crypt, the Wilds are dying. Their guardian, the Thornlord, has gone mad and strangles the forest.",
  "The elders have no soldiers left. They have only you. Find the relics. Open the seal. End the curse.",
] as const;

export function storyIntroEnabled(value: unknown, fallback = true) {
  return typeof value === "boolean" ? value : fallback;
}

export type StoryAdvance = "finish-typing" | "next-page" | "complete";

export function getStoryAdvance(
  pageIndex: number,
  typedCharacters: number,
): StoryAdvance {
  const text = STORY_INTRO_TEXT[pageIndex];
  if (!text) return "complete";
  if (typedCharacters < text.length) return "finish-typing";
  return pageIndex === STORY_INTRO_TEXT.length - 1 ? "complete" : "next-page";
}
