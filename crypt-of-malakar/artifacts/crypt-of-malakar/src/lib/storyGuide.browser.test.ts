import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  chooseVillageClass,
  skipControlsTutorial,
} from "./ashfenWalkableVillageTestUtils";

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
        await delay(100);
      }
      await delay(100);
    }
    throw new Error(`Vite did not become ready.\n${output}`);
  } catch (error) {
    server.kill("SIGTERM");
    throw error;
  }
}

test("landscape village keeps the next-step objective visible below the bars", {
  timeout: 120_000,
}, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 780, height: 360 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
    await skipControlsTutorial(page);
    await page.getByTestId("ashfen-arrival").waitFor({ state: "visible" });
    await page.getByTestId("ashfen-arrival").click();
    await page.getByTestId("ashfen-arrival").waitFor({ state: "hidden" });

    const guide = page.locator(".gui-hud-status");
    await page.waitForFunction(() =>
      document.querySelector(".gui-hud-status")?.textContent?.includes("TALK TO ELDER MAREN"),
    );
    const layout = await page.evaluate(() => {
      const status = document.querySelector<HTMLElement>(".gui-hud-status");
      const bars = document.querySelector<HTMLElement>(".landscape-hud-bars");
      const banner = document.querySelector<HTMLElement>(".gui-hud-village");
      if (!status || !bars || !banner) return null;
      const statusRect = status.getBoundingClientRect();
      const barsRect = bars.getBoundingClientRect();
      const bannerRect = banner.getBoundingClientRect();
      return {
        statusText: status.textContent,
        statusDisplay: getComputedStyle(status).display,
        statusVisibility: getComputedStyle(status).visibility,
        statusTop: statusRect.top,
        statusBottom: statusRect.bottom,
        barsBottom: barsRect.bottom,
        bannerDisplay: getComputedStyle(banner).display,
        bannerTop: bannerRect.top,
        bannerBottom: bannerRect.bottom,
      };
    });
    assert.ok(layout, "the objective, HUD bars and transient area banner are mounted");
    assert.match(layout.statusText ?? "", /TALK TO ELDER MAREN/);
    assert.notEqual(layout.statusDisplay, "none");
    assert.notEqual(layout.statusVisibility, "hidden");
    assert.ok(layout.statusTop >= layout.barsBottom, "objective starts below the HP/MP bars");
    assert.ok(
      layout.statusBottom <= layout.bannerTop || layout.bannerBottom <= layout.statusTop,
      "area banner and objective do not overlap",
    );

    await chooseVillageClass(page, "warrior");
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 91.7;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Enter bell tower"]') !== null,
    );
    await page.getByRole("button", { name: "Enter bell tower" }).click();
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    await page.waitForFunction(() => {
      const background = document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"]',
      );
      return background?.style.display === "block" &&
        background.dataset.mapReady === "true";
    }, undefined, { timeout: 5_000 });

    if (process.env.STORY_GUIDE_SCREENSHOT) {
      await page.screenshot({ path: process.env.STORY_GUIDE_SCREENSHOT });
    }
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
