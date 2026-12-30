import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";

async function startServer() {
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const port = (listener.address() as { port: number }).port;
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  const server = spawn(
    "pnpm",
    ["exec", "vite", "--config", "vite.config.ts", "--host", "127.0.0.1"],
    {
      env: { ...process.env, PORT: String(port), BASE_PATH: "/" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let logs = "";
  server.stdout.on("data", (chunk) => logs += chunk);
  server.stderr.on("data", (chunk) => logs += chunk);
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(logs);
    try {
      if ((await fetch(url)).ok) return { server, url };
    } catch { /* server starting */ }
    await delay(100);
  }
  server.kill();
  throw new Error(`Server did not start: ${logs}`);
}

test("the Reaper ending keeps Hero Stats available and saves points spent before returning", {
  timeout: 60_000,
}, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.getByTestId("title-press-start-button").click();
    await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.depth = 12;
      state.hero.statPoints = 3;
      state.ashfenQuests = {
        ...state.ashfenQuests,
        reaperDefeated: true,
      };
      state.storyProgress = {
        stage: "after-reaper",
        malakarSceneSeen: true,
        thornlordSceneSeen: true,
        reaperSceneSeen: false,
        currentScene: { kind: "reaper", phase: "end-card" },
      };
    });
    await page.getByTestId("true-ending-card").waitFor({ state: "visible" });
    const strengthBeforeEndingSpend = await page.evaluate(
      () => (window as any).__game.current.hero.attributes.str,
    );
    await page.getByTestId("ending-open-stats").click();
    await page.getByTestId("hero-stats-panel").waitFor({ state: "visible" });
    await page.getByTestId("stat-add-str").click();
    await page.waitForFunction(
      (strength) =>
        (window as any).__game.current.hero.statPoints === 2 &&
        (window as any).__game.current.hero.attributes.str === strength + 1,
      strengthBeforeEndingSpend,
    );

    await page.getByTestId("hero-stats-done").click();
    await page.getByTestId("true-ending-card").waitFor({ state: "visible" });
    await page.getByTestId("ending-return").click();
    await page.waitForFunction(() =>
      (window as any).__game.current.storyProgress?.currentScene === null,
    );

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() =>
      (window as any).__game.current.hero.statPoints === 2 &&
      (window as any).__game.current.storyProgress?.currentScene === null,
    );
    const restored = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        strength: state.hero.attributes.str,
        statPoints: state.hero.statPoints,
        endingSeen: state.storyProgress.reaperSceneSeen,
        scene: state.storyProgress.currentScene,
      };
    });
    assert.deepEqual(restored, {
      strength: strengthBeforeEndingSpend + 1,
      statPoints: 2,
      endingSeen: true,
      scene: null,
    });
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
