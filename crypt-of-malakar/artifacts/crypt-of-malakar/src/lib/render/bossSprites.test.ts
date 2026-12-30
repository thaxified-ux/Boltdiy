import assert from "node:assert/strict";
import test from "node:test";
import {
  BOSS_SPRITE_FRAME_COUNT,
  BOSS_SPRITE_FRAME_SIZE,
  BOSS_SPRITE_SHEET_HEIGHT,
  BOSS_SPRITE_SHEET_WIDTH,
  createBossSpriteLoader,
  drawBossSpriteOrFallback,
  getBossSpriteFilename,
  getBossSpriteFrame,
  getBossSpritePhase,
} from "./bossSprites";

class MockImage {
  naturalWidth = BOSS_SPRITE_SHEET_WIDTH;
  naturalHeight = BOSS_SPRITE_SHEET_HEIGHT;
  onload: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  src = "";

  load() {
    this.onload?.call(this as unknown as GlobalEventHandlers, new Event("load"));
  }
}

test("boss sprite names cover both phases for all three bosses", () => {
  assert.deepEqual(
    (["thornlord", "malakar", "reaper"] as const).flatMap((kind) =>
      (["idle", "rage"] as const).map((phase) => getBossSpriteFilename(kind, phase)),
    ),
    [
      "boss-thornlord-idle.png",
      "boss-thornlord-rage.png",
      "boss-malakar-idle.png",
      "boss-malakar-rage.png",
      "boss-reaper-idle.png",
      "boss-reaper-rage.png",
    ],
  );
});

test("boss sheets validate as four native 64 by 64 frames", () => {
  assert.equal(BOSS_SPRITE_FRAME_SIZE, 64);
  assert.equal(BOSS_SPRITE_FRAME_COUNT, 4);
  assert.equal(BOSS_SPRITE_SHEET_WIDTH, 4 * BOSS_SPRITE_FRAME_SIZE);
  assert.equal(BOSS_SPRITE_SHEET_HEIGHT, BOSS_SPRITE_FRAME_SIZE);

  const images: MockImage[] = [];
  const loader = createBossSpriteLoader(() => {
    const image = new MockImage();
    images.push(image);
    return image as unknown as HTMLImageElement;
  }, "/game/");
  loader.preloadAll();
  assert.deepEqual(
    images.map(({ src }) => src).sort(),
    [
      "/game/bosses/boss-malakar-idle.png",
      "/game/bosses/boss-malakar-rage.png",
      "/game/bosses/boss-reaper-idle.png",
      "/game/bosses/boss-reaper-rage.png",
      "/game/bosses/boss-thornlord-idle.png",
      "/game/bosses/boss-thornlord-rage.png",
    ],
  );

  for (const image of images) image.load();
  assert.equal(loader.status("thornlord", "idle"), "loaded");
  assert.ok(loader.image("malakar", "rage"));

  const wrongSizeLoader = createBossSpriteLoader(() => {
    const image = new MockImage();
    image.naturalWidth = 255;
    queueMicrotask(() => image.load());
    return image as unknown as HTMLImageElement;
  });
  wrongSizeLoader.request("malakar", "idle");
  return new Promise<void>((resolve) => {
    queueMicrotask(() => {
      assert.equal(wrongSizeLoader.status("malakar", "idle"), "missing");
      assert.equal(wrongSizeLoader.image("malakar", "idle"), null);
      resolve();
    });
  });
});

test("missing boss art selects the existing rectangle fallback", () => {
  let fallbackCalled = false;
  const result = drawBossSpriteOrFallback(
    () => false,
    () => { fallbackCalled = true; },
  );
  assert.equal(result, "fallback");
  assert.equal(fallbackCalled, true);

  assert.equal(
    drawBossSpriteOrFallback(() => true, () => assert.fail("fallback must not draw")),
    "sprite",
  );
});

test("bosses switch to rage art only below 45 percent health", () => {
  assert.equal(getBossSpritePhase(45, 100), "idle");
  assert.equal(getBossSpritePhase(44, 100), "rage");
});

test("boss animation loops four frames over 1.2 seconds", () => {
  assert.deepEqual(
    [0, 0.3, 0.6, 0.9, 1.2].map(getBossSpriteFrame),
    [0, 1, 2, 3, 0],
  );
});
