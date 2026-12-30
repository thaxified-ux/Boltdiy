import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import { openVillageClassSelection } from "./ashfenWalkableVillageTestUtils";

async function getFreePort() {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolveClose, reject) =>
    server.close((error) => (error ? reject(error) : resolveClose())),
  );
  return address.port;
}

async function startViteServer() {
  const port = await getFreePort();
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
  server.stdout?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  server.stderr?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Vite stopped before ready.\n${output}`);
    try {
      if ((await fetch(url)).ok) return { server, url };
    } catch {
      await delay(100);
    }
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not become ready.\n${output}`);
}

test("class previews show the Arcanist outfit in portrait and landscape", { timeout: 90_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const loadedAssets = new Map<string, number>();
    page.on("response", (response) => {
      const url = response.url();
      for (const filename of [
        "arcanist-idle.png",
        "armor-robe-apprentice-idle.png",
        "helmet-arcanist-apprentice-idle.png",
      ]) {
        if (url.includes(filename)) loadedAssets.set(filename, response.status());
      }
    });
    await page.addInitScript(() => {
      const key = "gba-diablo-settings-v1";
      const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...settings, storyIntro: false }));
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await openVillageClassSelection(page);

    for (const classId of ["warrior", "ranger", "arcanist"]) {
      await page.getByTestId(`class-option-${classId}`).waitFor({ state: "visible" });
      await page.locator(`[data-testid="class-option-${classId}"] canvas`).waitFor({ state: "visible" });
    }
    await page.waitForFunction(() => {
      const canvas = document.querySelector(
        '[data-testid="class-option-arcanist"] canvas',
      ) as HTMLCanvasElement | null;
      if (!canvas) return false;
      const context = canvas.getContext("2d");
      if (!context) return false;
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value) => value !== 0);
    });
    const arcanistPixelCheck = await page.evaluate(`(async () => {
      const actual = document.querySelector(
        '[data-testid="class-option-arcanist"] canvas',
      );
      if (!actual) return { expectedMismatch: -1, fallbackMismatch: -1 };
      const actualContext = actual.getContext("2d");
      if (!actualContext) return { expectedMismatch: -1, fallbackMismatch: -1 };
      const actualPixels = actualContext.getImageData(0, 0, actual.width, 108).data;
      const mismatchCount = async (files) => {
        const expected = document.createElement("canvas");
        expected.width = actual.width;
        expected.height = actual.height;
        const context = expected.getContext("2d");
        if (!context) return -1;
        context.imageSmoothingEnabled = false;
        for (const file of files) {
          const image = new Image();
          image.src = "/" + file;
          await new Promise((resolveImage, rejectImage) => {
            image.onload = () => resolveImage();
            image.onerror = () => rejectImage(new Error("Failed to load " + file));
          });
          context.drawImage(image, 0, 0, 104, 100, -2.56, 0.9, 133.12, 128);
        }
        const expectedPixels = context.getImageData(0, 0, expected.width, 108).data;
        return expectedPixels.reduce(
          (count, value, index) => count + (value === actualPixels[index] ? 0 : 1),
          0,
        );
      };
      return {
        expectedMismatch: await mismatchCount([
          "hero-animations/arcanist-idle.png",
          "hero-layers/armor-robe-apprentice-idle.png",
          "hero-layers/helmet-arcanist-apprentice-idle.png",
        ]),
        fallbackMismatch: await mismatchCount([
          "hero-animations/unarmed-idle.png",
          "hero-layers/armor-cloth-idle.png",
          "hero-layers/hair-idle.png",
        ]),
      };
    })()`);
    assert.equal(
      arcanistPixelCheck.expectedMismatch,
      0,
      `Arcanist preview should composite its real idle body, robe, and hat (pixel check ${JSON.stringify(arcanistPixelCheck)})`,
    );
    for (const filename of [
      "arcanist-idle.png",
      "armor-robe-apprentice-idle.png",
      "helmet-arcanist-apprentice-idle.png",
    ]) {
      assert.equal(loadedAssets.get(filename), 200, `${filename} should load for the Arcanist preview`);
    }

    const screenshotDir = resolve(process.cwd(), "generated-artifacts");
    mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({ path: resolve(screenshotDir, "class-select-portrait.png") });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(100);
    for (const classId of ["warrior", "ranger", "arcanist"]) {
      await page.getByTestId(`class-option-${classId}`).waitFor({ state: "visible" });
    }
    await page.screenshot({ path: resolve(screenshotDir, "class-select-landscape.png") });
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
