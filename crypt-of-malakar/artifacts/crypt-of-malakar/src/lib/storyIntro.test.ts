import assert from "node:assert/strict";
import test from "node:test";
import {
  getStoryAdvance,
  preloadStoryIntroImages,
  STORY_INTRO_IMAGE_FILES,
  STORY_INTRO_TEXT,
  storyIntroEnabled,
} from "./storyIntro";

test("story intro contains the four approved lines exactly", () => {
  assert.deepEqual(STORY_INTRO_TEXT, [
    "The village of Ashfen has been quiet for a hundred years. Tonight, the bells rang by themselves.",
    "Long ago the crypt lord Malakar was sealed beneath the hills by the Sun, the Eye and the Moon, bound by Ancient Relics. The seal is cracking.",
    "Beyond the crypt, the Wilds are dying. Their guardian, the Thornlord, has gone mad and strangles the forest.",
    "The elders have no soldiers left. They have only you. Find the relics. Open the seal. End the curse.",
  ]);
});

test("story intro preference defaults on and preserves an explicit off choice", () => {
  assert.equal(storyIntroEnabled(undefined), true);
  assert.equal(storyIntroEnabled(null), true);
  assert.equal(storyIntroEnabled(false), false);
  assert.equal(storyIntroEnabled(true), true);
});

test("story advance finishes typing before changing pages, then completes on the last page", () => {
  assert.equal(getStoryAdvance(0, 0), "finish-typing");
  assert.equal(
    getStoryAdvance(0, STORY_INTRO_TEXT[0].length),
    "next-page",
  );
  assert.equal(
    getStoryAdvance(3, STORY_INTRO_TEXT[3].length - 1),
    "finish-typing",
  );
  assert.equal(
    getStoryAdvance(3, STORY_INTRO_TEXT[3].length),
    "complete",
  );
});

test("story images are not marked ready until browser decoding has completed", async () => {
  const originalImage = globalThis.Image;
  const decodeResolvers: Array<() => void> = [];
  class DeferredDecodeImage {
    complete = true;
    naturalWidth = 1;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    src = "";

    decode() {
      return new Promise<void>((resolve) => decodeResolvers.push(resolve));
    }
  }

  globalThis.Image = DeferredDecodeImage as unknown as typeof Image;
  try {
    const availability = preloadStoryIntroImages("/decode-gated/");
    await Promise.resolve();
    assert.equal(decodeResolvers.length, STORY_INTRO_IMAGE_FILES.length);
    let settled = false;
    void availability.then(() => { settled = true; });
    await Promise.resolve();
    assert.equal(settled, false, "preload must wait for decode, not only download completion");
    for (const resolve of decodeResolvers) resolve();
    assert.deepEqual(await availability, [true, true, true, true]);
  } finally {
    globalThis.Image = originalImage;
  }
});
