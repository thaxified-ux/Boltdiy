import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";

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
      if (server.exitCode !== null) {
        throw new Error(`Vite stopped before ready.\n${output}`);
      }
      try {
        if ((await fetch(url)).ok) return { server, url };
      } catch {
        // Wait for the development server.
      }
      await delay(100);
    }
    throw new Error(`Vite did not become ready.\n${output}`);
  } catch (error) {
    server.kill("SIGTERM");
    throw error;
  }
}

test("D1 presents complete canvas frames without black flicker", { timeout: 120_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  let context: BrowserContext | undefined;
  let page: Page | undefined;
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const blankWarnings: string[] = [];
  const armorRequestCounts = new Map<string, number>();
  const captureDirectory = path.resolve(process.cwd(), "../../generated-artifacts");
  const capturePath = path.join(captureDirectory, "crypt-d1-canvas-check.gif");
  const captureEnabled = process.env.CAPTURE_CANVAS_FLICKER === "1";
  let captureFramesDirectory: string | undefined;
  let captureWriteChain = Promise.resolve();
  let captureFrameNumber = 0;
  let cdp: Awaited<ReturnType<BrowserContext["newCDPSession"]>> | undefined;

  try {
    if (captureEnabled) {
      await mkdir(captureDirectory, { recursive: true });
      captureFramesDirectory = await mkdtemp(path.join(tmpdir(), "crypt-d1-capture-"));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    context = await browser.newContext({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
    });
    page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
      if (
        message.type() === "warning" &&
        message.text().startsWith("[canvas-watch]")
      ) blankWarnings.push(message.text());
    });
    page.on("request", (request) => {
      const match = request.url().match(/hero-layers\/(armor-leather-vest-[^/?]+\.png)/);
      if (match) {
        armorRequestCounts.set(match[1], (armorRequestCounts.get(match[1]) ?? 0) + 1);
      }
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.depth === 1 && !state.villageOpen;
    });
    await page.evaluate(`(() => {
      const state = window.__game.current;
      const hero = state.hero;
      hero.equip.armor = {
        uid: 990001,
        slot: "armor",
        name: "Leather Vest",
        base: "Leather Vest",
        rarity: "common",
        atk: 0,
        def: 1,
        hp: 0,
      };
      hero.equip.helmet = null;
      hero.equip.weapon = {
        uid: 990002,
        slot: "weapon",
        name: "Iron Sword",
        base: "Iron Sword",
        rarity: "common",
        atk: 1,
        def: 0,
        hp: 0,
      };
      const phases = [
        { direction: "down", mx: 0, my: 0, dash: false, attack: false },
        { direction: "down", mx: 0, my: 1, dash: false, attack: false },
        { direction: "left", mx: -1, my: 0, dash: false, attack: false },
        { direction: "right", mx: 1, my: 0, dash: false, attack: false },
        { direction: "up", mx: 0, my: -1, dash: true, attack: false },
        { direction: "right", mx: 1, my: 0, dash: false, attack: true },
        { direction: "down", mx: 0, my: 0, dash: false, attack: true },
      ];
      let phaseIndex = 0;
      window.__canvasFlickerMotion = window.setInterval(() => {
        const phase = phases[phaseIndex++ % phases.length];
        const controls = window.__touchControls.current;
        controls.mx = phase.mx;
        controls.my = phase.my;
        controls.atk = phase.attack;
        hero.dir = phase.direction;
        hero.dashT = phase.dash ? 0.7 : 0;
        hero.attacking = phase.attack ? 0.3 : 0;
        hero.atkCd = 0;
      }, 700);
    })()`);

    if (captureEnabled) {
      cdp = await context.newCDPSession(page);
      cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
        const framePath = path.join(
          captureFramesDirectory!,
          `frame-${String(captureFrameNumber++).padStart(5, "0")}.jpg`,
        );
        captureWriteChain = captureWriteChain.then(() =>
          writeFile(framePath, Buffer.from(data, "base64")),
        );
        void cdp!.send("Page.screencastFrameAck", { sessionId }).catch(() => undefined);
      });
      await cdp.send("Page.startScreencast", {
        format: "jpeg",
        quality: 65,
        maxWidth: 402,
        maxHeight: 874,
        everyNthFrame: 2,
      });
    }

    await page.evaluate(`(() => {
      const gameCanvas = document.querySelector('[data-testid="game-canvas"]');
      if (!gameCanvas) throw new Error("Game canvas was not mounted");
      const floorCanvas = document.querySelector('[data-testid="painted-floor-background"]');
      const initialWidth = gameCanvas.width;
      const initialHeight = gameCanvas.height;
      const scratch = document.createElement("canvas");
      scratch.width = initialWidth;
      scratch.height = initialHeight;
      const scratchContext = scratch.getContext("2d", { willReadFrequently: true });
      if (!scratchContext) throw new Error("Canvas watch context was unavailable");

      const watch = {
        frames: 0,
        blankFrames: 0,
        resizeEvents: 0,
        replaceEvents: 0,
        firstBlankAt: null,
        start: performance.now(),
      };
      const inspect = () => {
        watch.frames += 1;
        const currentCanvas = document.querySelector('[data-testid="game-canvas"]');
        if (currentCanvas !== gameCanvas) watch.replaceEvents += 1;
        if (
          gameCanvas.width !== initialWidth ||
          gameCanvas.height !== initialHeight
        ) watch.resizeEvents += 1;

        scratchContext.setTransform(1, 0, 0, 1, 0, 0);
        const computedBackground = getComputedStyle(gameCanvas).backgroundColor;
        scratchContext.fillStyle =
          computedBackground === "rgba(0, 0, 0, 0)" ||
          computedBackground === "transparent"
            ? "#000"
            : computedBackground;
        scratchContext.fillRect(0, 0, initialWidth, initialHeight);
        if (
          floorCanvas &&
          getComputedStyle(floorCanvas).display !== "none"
        ) {
          scratchContext.drawImage(
            floorCanvas,
            0,
            0,
            initialWidth,
            initialHeight,
          );
        }
        scratchContext.drawImage(gameCanvas, 0, 0);

        const pixels = scratchContext.getImageData(
          0,
          0,
          initialWidth,
          initialHeight,
        ).data;
        let blackPixels = 0;
        let opaquePixels = 0;
        let dominantColorCount = 0;
        const colors = new Map();
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] > 0) opaquePixels += 1;
          if (
            pixels[i + 3] > 0 &&
            pixels[i] < 3 &&
            pixels[i + 1] < 3 &&
            pixels[i + 2] < 3
          ) blackPixels += 1;
          const color = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
          const count = (colors.get(color) ?? 0) + 1;
          colors.set(color, count);
          dominantColorCount = Math.max(dominantColorCount, count);
        }
        const pixelCount = initialWidth * initialHeight;
        const dominantColorRatio = dominantColorCount / pixelCount;
        if (
          opaquePixels < pixelCount * 0.995 ||
          blackPixels > pixelCount * 0.995 ||
          dominantColorRatio > 0.995
        ) {
          watch.blankFrames += 1;
          const elapsedMs = Math.round(performance.now() - watch.start);
          watch.firstBlankAt ??= elapsedMs;
          console.warn("[canvas-watch] blank frame presented", {
            elapsedMs,
            opaqueRatio: opaquePixels / pixelCount,
            blackRatio: blackPixels / pixelCount,
            dominantColorRatio,
            width: gameCanvas.width,
            height: gameCanvas.height,
          });
        }
        requestAnimationFrame(inspect);
      };
      window.__canvasFlickerWatch = {
        read: () => ({ ...watch, durationMs: performance.now() - watch.start }),
      };
      requestAnimationFrame(inspect);
    })()`);
    await page.waitForTimeout(8_000);

    const report = await page.evaluate(() =>
      (window as any).__canvasFlickerWatch?.read(),
    );
    assert.ok(report?.frames >= 300, `expected regular frames, got ${report?.frames}`);
    assert.equal(report.blankFrames, 0, "every presented D1 frame should contain drawn pixels");
    assert.equal(report.resizeEvents, 0, "the game canvas backing dimensions must remain stable");
    assert.equal(report.replaceEvents, 0, "React must not replace the active game canvas");
    assert.deepEqual(pageErrors, [], "the render loop must not throw browser errors");
    assert.deepEqual(consoleErrors, [], "the game should not log browser console errors");
    assert.deepEqual(blankWarnings, [], "the browser console must not report blank canvas frames");
    assert.ok(
      armorRequestCounts.has("armor-leather-vest-idle.png") &&
        armorRequestCounts.has("armor-leather-vest-walk.png"),
      `the capture should exercise per-animation leather layers: ${[...armorRequestCounts.keys()].join(", ")}`,
    );
    assert.ok(
      [...armorRequestCounts.values()].every((count) => count === 1),
      `each armor animation image should load once, got ${JSON.stringify(Object.fromEntries(armorRequestCounts))}`,
    );

    if (captureEnabled && cdp && captureFramesDirectory) {
      await cdp.send("Page.stopScreencast");
      await captureWriteChain;
      const frameFiles = (await import("node:fs/promises"))
        .readdir(captureFramesDirectory)
        .then((files) => files.sort().map((file) => path.join(captureFramesDirectory!, file)));
      const orderedFrames = await frameFiles;
      assert.ok(orderedFrames.length >= 20, `expected a short screencast, got ${orderedFrames.length} frames`);
      execFileSync("magick", [
        "-delay", "8",
        "-loop", "0",
        ...orderedFrames,
        capturePath,
      ]);
      console.log(`Canvas flicker capture: ${capturePath} (${orderedFrames.length} frames)`);
      await page.close();
      page = undefined;
    }
    console.log("D1 canvas frame watch:", JSON.stringify(report));
    console.log("Leather armor layers requested:", JSON.stringify(Object.fromEntries(armorRequestCounts)));
  } finally {
    if (cdp) await cdp.detach().catch(() => undefined);
    if (page) await page.close().catch(() => undefined);
    if (context) await context.close().catch(() => undefined);
    if (browser) await browser.close().catch(() => undefined);
    server.kill("SIGTERM");
    if (captureFramesDirectory) {
      await rm(captureFramesDirectory, { recursive: true, force: true }).catch(() => undefined);
    }
  }
});
