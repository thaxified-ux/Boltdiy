import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import { STORY_INTRO_TEXT } from "./storyIntro";

async function startViteServer() {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const address = listener.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    listener.close((error) => error ? reject(error) : resolve()),
  );
  const server: ChildProcess = spawn(
    "pnpm",
    ["exec", "vite", "--config", "vite.config.ts", "--host", "127.0.0.1"],
    {
      cwd: process.cwd(),
      env: { ...process.env, PORT: String(port), BASE_PATH: "/" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  server.stdout?.on("data", (chunk: Buffer) => output += chunk.toString());
  server.stderr?.on("data", (chunk: Buffer) => output += chunk.toString());
  const url = `http://127.0.0.1:${port}`;
  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Vite stopped before ready.\n${output}`);
      try {
        if ((await fetch(url)).ok) return { server, url };
      } catch {
        // Wait for the isolated test server.
      }
      await delay(100);
    }
    throw new Error(`Vite did not become ready.\n${output}`);
  } catch (error) {
    server.kill("SIGTERM");
    throw error;
  }
}

test("story intro precedes village onboarding, is skipped when off, and never interrupts Continue", { timeout: 90_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: true }),
      );
    });
    await page.reload({ waitUntil: "networkidle" });

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 320, height: 740 },
      { width: 360, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const narrowPage = await browser.newPage({
        viewport,
        isMobile: true,
        hasTouch: true,
      });
      try {
        await narrowPage.addInitScript(() => {
          localStorage.setItem(
            "gba-diablo-settings-v1",
            JSON.stringify({ music: false, sfx: false, storyIntro: true }),
          );
        });
        await narrowPage.route("**/crypt-theme.mp3", (route) => route.abort());
        await narrowPage.goto(url, { waitUntil: "networkidle" });
        await narrowPage.getByTestId("title-press-start-button").click();
        await narrowPage.getByRole("button", { name: "NEW GAME" }).click();
        await narrowPage.getByTestId("story-intro").waitFor({ state: "visible" });
        assert.equal(await narrowPage.getByTestId("class-option-warrior").count(), 0);

        for (let index = 0; index < STORY_INTRO_TEXT.length; index += 1) {
          const action = narrowPage.getByTestId("story-intro-action");
          await action.click();
          const storyText = narrowPage.getByTestId("story-intro-text");
          assert.equal(
            await storyText.textContent(),
            `${STORY_INTRO_TEXT[index]}▼`,
            `${viewport.width}px: story line ${index + 1} must be fully visible`,
          );
          assert.equal(
            await action.textContent(),
            index === STORY_INTRO_TEXT.length - 1 ? "START" : "NEXT",
          );

          const progress = narrowPage.locator(`[aria-label="Screen ${index + 1} of 4"]`);
          const picture = narrowPage.getByTestId("story-intro-picture");
          assert.equal(await action.isVisible(), true);
          assert.equal(await progress.isVisible(), true);
          assert.equal(await picture.isVisible(), true);
          const [pictureBounds, textBoxBounds, textBounds, actionBounds, progressBounds] = await Promise.all([
            picture.boundingBox(),
            narrowPage.getByTestId("story-intro-text-box").boundingBox(),
            storyText.boundingBox(),
            action.boundingBox(),
            progress.boundingBox(),
          ]);
          assert.ok(pictureBounds && textBoxBounds && textBounds && actionBounds && progressBounds);
          assert.ok(
            pictureBounds.height > 0 &&
              pictureBounds.y >= 0 &&
              pictureBounds.y + pictureBounds.height <= viewport.height,
            `${viewport.width}x${viewport.height}: illustration must stay within the viewport`,
          );
          assert.ok(
            textBoxBounds.y >= pictureBounds.y + pictureBounds.height,
            `${viewport.width}x${viewport.height}: story panel must not overlap the illustration`,
          );
          assert.ok(
            textBounds.x >= textBoxBounds.x &&
              textBounds.x + textBounds.width <= textBoxBounds.x + textBoxBounds.width,
            `${viewport.width}x${viewport.height}: story text must stay within its panel horizontally`,
          );
          assert.ok(
            textBounds.y >= textBoxBounds.y &&
              textBounds.y + textBounds.height <= textBoxBounds.y + textBoxBounds.height,
            `${viewport.width}x${viewport.height}: story text must stay within its panel vertically`,
          );
          assert.ok(
            actionBounds.x >= textBoxBounds.x &&
              actionBounds.x + actionBounds.width <= textBoxBounds.x + textBoxBounds.width,
            `${viewport.width}x${viewport.height}: action button must stay within its panel horizontally`,
          );
          assert.ok(
            actionBounds.y >= textBoxBounds.y &&
              actionBounds.y + actionBounds.height <= textBoxBounds.y + textBoxBounds.height,
            `${viewport.width}x${viewport.height}: action button must stay within its panel vertically`,
          );
          assert.ok(
            progressBounds.x >= textBoxBounds.x &&
              progressBounds.x + progressBounds.width <= actionBounds.x,
            `${viewport.width}x${viewport.height}: progress dots must not overlap the action button`,
          );
          assert.ok(
            progressBounds.y >= textBoxBounds.y &&
              progressBounds.y + progressBounds.height <= textBoxBounds.y + textBoxBounds.height,
            `${viewport.width}x${viewport.height}: progress dots must stay within their panel`,
          );

          const overflow = await narrowPage.evaluate(() => {
            const text = document.querySelector<HTMLElement>('[data-testid="story-intro-text"]');
            if (text) text.scrollTop = text.scrollHeight;
            return {
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              documentWidth: document.documentElement.scrollWidth,
              documentHeight: document.documentElement.scrollHeight,
              bodyWidth: document.body.scrollWidth,
              bodyHeight: document.body.scrollHeight,
              textClientWidth: text?.clientWidth ?? 0,
              textScrollWidth: text?.scrollWidth ?? 0,
              textClientHeight: text?.clientHeight ?? 0,
              textScrollHeight: text?.scrollHeight ?? 0,
              textOverflowY: text ? getComputedStyle(text).overflowY : "visible",
              textAtEnd: text ? text.scrollTop + text.clientHeight >= text.scrollHeight - 1 : false,
            };
          });
          assert.ok(
            overflow.documentWidth <= overflow.viewportWidth,
            `${viewport.width}x${viewport.height}: page must not scroll horizontally`,
          );
          assert.ok(
            overflow.bodyWidth <= overflow.viewportWidth,
            `${viewport.width}x${viewport.height}: body must not scroll horizontally`,
          );
          assert.ok(
            overflow.documentHeight <= overflow.viewportHeight,
            `${viewport.width}x${viewport.height}: page must not scroll vertically: ${JSON.stringify(overflow)}`,
          );
          assert.ok(
            overflow.bodyHeight <= overflow.viewportHeight,
            `${viewport.width}x${viewport.height}: body must not scroll vertically: ${JSON.stringify(overflow)}`,
          );
          assert.ok(
            overflow.textScrollWidth <= overflow.textClientWidth,
            `${viewport.width}x${viewport.height}: story text must not be clipped horizontally`,
          );
          assert.ok(
            overflow.textScrollHeight <= overflow.textClientHeight ||
              (overflow.textOverflowY === "auto" && overflow.textAtEnd),
            `${viewport.width}x${viewport.height}: story text must fit or remain scrollable: ${JSON.stringify(overflow)}`,
          );

          if (index < STORY_INTRO_TEXT.length - 1) await action.click();
        }
      } finally {
        await narrowPage.close();
      }
    }

    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    const intro = page.getByTestId("story-intro");
    await intro.waitFor({ state: "visible" });
    const assertStoryIllustrationLoaded = async (index: number) => {
      const image = page
        .getByTestId("story-intro-picture")
        .locator(`img[src$="intro-${index + 1}.jpg"]`);
      await image.waitFor({ state: "attached" });
      await page.waitForFunction(
        (selector) => {
          const element = document.querySelector<HTMLImageElement>(selector);
          return Boolean(element && element.complete && element.naturalWidth > 0);
        },
        `img[src$="intro-${index + 1}.jpg"]`,
      );
      assert.ok((await image.getAttribute("src"))?.endsWith(`intro-${index + 1}.jpg`));
      assert.deepEqual(
        await image.evaluate((element: HTMLImageElement) => ({
          width: element.naturalWidth,
          height: element.naturalHeight,
        })),
        { width: 480, height: 320 },
      );
    };
    await assertStoryIllustrationLoaded(0);
    assert.equal(await page.getByTestId("class-option-warrior").count(), 0);
    assert.equal(await page.getByTestId("touch-control-move-announcement").count(), 0);

    const textBox = page.getByTestId("story-intro-text-box");
    await textBox.focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.getByTestId("story-intro-text").textContent(), `${STORY_INTRO_TEXT[0]}▼`);

    for (let index = 0; index < STORY_INTRO_TEXT.length; index += 1) {
      await assertStoryIllustrationLoaded(index);
      const action = page.getByTestId("story-intro-action");
      assert.equal(await action.textContent(), index === 3 ? "START" : "NEXT");
      if (index > 0) {
        await action.click();
        assert.equal(
          await page.getByTestId("story-intro-text").textContent(),
          `${STORY_INTRO_TEXT[index]}▼`,
          "the first activation should complete the typewriter text",
        );
      }
      if (index < STORY_INTRO_TEXT.length - 1) await action.click();
    }
    await page.getByTestId("story-intro-action").click();
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.classChosen),
      false,
      "the optional intro must lead into the village before class selection",
    );

    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
    assert.equal(await page.getByTestId("story-intro").count(), 0, "Continue must bypass the intro");
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.classChosen),
      false,
      "Continue preserves the unchosen-class village onboarding state",
    );

    await page.keyboard.press("Escape");
    const storyToggle = page.getByRole("button", { name: /STORY INTRO/ });
    await storyToggle.click();
    assert.match(await storyToggle.textContent() ?? "", /OFF/);
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem("gba-diablo-settings-v1")!).storyIntro),
      false,
      "the story preference must persist",
    );

    await page.getByRole("button", { name: "VIEW INTRO" }).click();
    await intro.waitFor({ state: "visible" });
    for (let index = 0; index < STORY_INTRO_TEXT.length; index += 1) {
      const action = page.getByTestId("story-intro-action");
      await action.click();
      if (index < STORY_INTRO_TEXT.length - 1) await action.click();
    }
    await page.getByTestId("story-intro-action").click();
    assert.equal(await page.getByTestId("story-intro").count(), 0);
    assert.equal(await page.getByRole("button", { name: "VIEW INTRO" }).isVisible(), true);

    await page.getByRole("button", { name: "QUIT TO TITLE" }).click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    assert.equal(await page.getByTestId("story-intro").count(), 0, "turning the preference off skips New Game intro");
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
    assert.equal(await page.getByTestId("class-option-warrior").count(), 0);
    assert.deepEqual(pageErrors, []);

    const fallbackPage = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    await fallbackPage.route("**/crypt-theme.mp3", (route) => route.abort());
    await fallbackPage.route("**/intro-2.jpg", (route) => route.abort());
    await fallbackPage.goto(url, { waitUntil: "networkidle" });
    await fallbackPage.getByTestId("title-press-start-button").click();
    await fallbackPage.getByRole("button", { name: "NEW GAME" }).click();
    const fallbackIntro = fallbackPage.getByTestId("story-intro");
    await fallbackIntro.waitFor({ state: "visible" });
    const fallbackAction = fallbackPage.getByTestId("story-intro-action");
    await fallbackAction.click();
    await fallbackAction.click();
    const illustrationFallback = fallbackPage.getByTestId("story-intro-placeholder");
    await illustrationFallback.waitFor({ state: "visible" });
    assert.equal(await illustrationFallback.getAttribute("aria-label"), "Intro picture 2 placeholder");
    await fallbackPage.close();
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("all story art finishes loading before the intro is shown", { timeout: 60_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  let releaseImageRequests!: () => void;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: true }),
      );
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());

    let requestCount = 0;
    let resolveAllRequested!: () => void;
    const allRequested = new Promise<void>((resolve) => {
      resolveAllRequested = resolve;
    });
    const imageBarrier = new Promise<void>((resolve) => {
      releaseImageRequests = resolve;
    });
    await page.route("**/intro-*.jpg", async (route) => {
      requestCount += 1;
      if (requestCount === STORY_INTRO_TEXT.length) resolveAllRequested();
      await imageBarrier;
      await route.continue();
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await Promise.race([
      allRequested,
      delay(5_000).then(() => { throw new Error(`Only ${requestCount} intro images were requested`); }),
    ]);

    assert.equal(await page.getByTestId("story-intro").count(), 0, "intro must wait while any art is pending");
    releaseImageRequests();
    await page.getByTestId("story-intro").waitFor({ state: "visible" });
    await page.getByTestId("story-intro-picture").waitFor();
    assert.equal(
      await page.locator("[data-testid='story-intro-picture'] img").evaluate((image) => {
        const loaded = image as HTMLImageElement;
        return loaded.complete && loaded.naturalWidth > 0;
      }),
      true,
      "the first visible image must already be decoded",
    );
  } finally {
    releaseImageRequests?.();
    await browser?.close();
    server.kill("SIGTERM");
  }
});
