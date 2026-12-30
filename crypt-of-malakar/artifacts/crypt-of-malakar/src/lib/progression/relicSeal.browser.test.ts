import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { enterD1FromAshfen } from "../ashfenWalkableVillageTestUtils";
import { CURRENT_MAP_CATALOG_VERSION } from "../floorHistory";

const PHONE_VIEWPORTS = [
  { width: 390, height: 844, label: "portrait 390x844" },
  { width: 780, height: 290, label: "landscape 780x290" },
  { width: 780, height: 360, label: "landscape 780x360" },
] as const;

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
    } catch { /* Vite is starting */ }
    await delay(100);
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not start: ${logs}`);
}

async function countCuePixels(
  page: Page,
  region: { left: number; top: number; right: number; bottom: number },
) {
  return page.evaluate((bounds) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]');
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) throw new Error("The game canvas is unavailable");
    // The scene is drawn at several canvas pixels for each world pixel.
    const scale = canvas.width / 240;
    const left = Math.max(0, Math.floor(bounds.left * scale));
    const top = Math.max(0, Math.floor(bounds.top * scale));
    const right = Math.min(canvas.width - 1, Math.ceil(bounds.right * scale));
    const bottom = Math.min(canvas.height - 1, Math.ceil(bounds.bottom * scale));
    let count = 0;
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const [red, green, blue, alpha] = ctx.getImageData(x, y, 1, 1).data;
        if (alpha > 0 && red < 155 && green > 125 && blue > 125 &&
            green > red * 1.35 && blue > red * 1.35) count += 1;
      }
    }
    return count;
  }, region);
}

async function inspectCueLayout(
  page: Page,
  cue: { type: "marker" | "edge-arrow"; x: number; y: number },
) {
  return page.evaluate((expected) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]');
    const status = document.querySelector<HTMLElement>(".gui-hud-status");
    const state = (window as any).__game.current;
    if (!canvas || !status) throw new Error("The D10 canvas or objective HUD is missing");
    const canvasRect = canvas.getBoundingClientRect();
    const statusRect = status.getBoundingClientRect();
    const scaleX = canvasRect.width / 240;
    const scaleY = canvasRect.height / (canvas.height * 240 / canvas.width);
    const radiusX = expected.type === "marker" ? 5 : 6;
    const radiusY = expected.type === "marker" ? 7 : 6;
    const cueRect = {
      left: canvasRect.left + (expected.x - radiusX) * scaleX,
      top: canvasRect.top + (expected.y - (expected.type === "marker" ? 14 : radiusY)) * scaleY,
      right: canvasRect.left + (expected.x + radiusX) * scaleX,
      bottom: canvasRect.top + (expected.y + (expected.type === "marker" ? -2 : radiusY)) * scaleY,
    };
    const overlaps = (a: DOMRect | typeof cueRect, b: DOMRect) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const controls = [...document.querySelectorAll<HTMLElement>(
      ".phone-game-controls button:not([disabled]), .phone-game-movement button:not([disabled]), .phone-game-actions button:not([disabled])",
    )].map((button) => button.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0);
    const livingEnemies = (state.enemies ?? [])
      .filter((enemy: any) => enemy.hp > 0)
      .map((enemy: any) => ({
        left: canvasRect.left + (enemy.x - state.cam.x - 10) * scaleX,
        right: canvasRect.left + (enemy.x - state.cam.x + 10) * scaleX,
        top: canvasRect.top + (enemy.y - state.cam.y - 18) * scaleY,
        bottom: canvasRect.top + (enemy.y - state.cam.y + 3) * scaleY,
      }));
    const visiblePanels = [...document.querySelectorAll<HTMLElement>(
      '[data-testid$="-panel"], [role="dialog"]',
    )].filter((panel) => {
      const rect = panel.getBoundingClientRect();
      const style = getComputedStyle(panel);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" &&
        style.visibility !== "hidden" && Number(style.opacity) > 0;
    });
    return {
      canvas: { left: canvasRect.left, top: canvasRect.top, right: canvasRect.right, bottom: canvasRect.bottom },
      objectiveVisible: status.textContent?.includes("COLLECT THE WARLOCK SEAL") ?? false,
      objectiveInsideCanvas: statusRect.left >= canvasRect.left &&
        statusRect.right <= canvasRect.right && statusRect.top >= canvasRect.top &&
        statusRect.bottom <= canvasRect.bottom,
      cueInsideCanvas: cueRect.left >= canvasRect.left && cueRect.right <= canvasRect.right &&
        cueRect.top >= canvasRect.top && cueRect.bottom <= canvasRect.bottom,
      cueOverlapsObjective: overlaps(cueRect, statusRect),
      cueOverlapsControl: controls.some((rect) => overlaps(cueRect, rect)),
      cueOverlapsEnemy: livingEnemies.some((enemy: any) => overlaps(cueRect, enemy)),
      cueOverlapsPanel: visiblePanels.some((panel) => overlaps(cueRect, panel.getBoundingClientRect())),
      cue: expected,
      enemyCount: livingEnemies.length,
      controlCount: controls.length,
      panelCount: visiblePanels.length,
    };
  }, cue);
}

async function expectedArrowPosition(page: Page, targetX: number, targetY: number) {
  return page.evaluate(({ targetX, targetY }) => {
    const state = (window as any).__game.current;
    const viewWidth = 240;
    const viewHeight = Number(document.querySelector('[data-testid="game-screen-container"]')
      ?.getAttribute("data-view-height") ?? 160);
    const margin = 8;
    const top = 25;
    const startX = Math.max(margin, Math.min(viewWidth - margin, state.hero.x - state.cam.x));
    const startY = Math.max(top, Math.min(viewHeight - margin, state.hero.y - state.cam.y));
    const dx = targetX - state.hero.x;
    const dy = targetY - state.hero.y;
    const intersections: number[] = [];
    if (dx > 0) intersections.push((viewWidth - margin - startX) / dx);
    else if (dx < 0) intersections.push((margin - startX) / dx);
    if (dy > 0) intersections.push((viewHeight - margin - startY) / dy);
    else if (dy < 0) intersections.push((top - startY) / dy);
    const distance = Math.min(...intersections.filter((value) => Number.isFinite(value) && value >= 0));
    return {
      type: "edge-arrow" as const,
      x: Math.max(margin, Math.min(viewWidth - margin, startX + dx * distance)),
      y: Math.max(top, Math.min(viewHeight - margin, startY + dy * distance)),
    };
  }, { targetX, targetY });
}

test("D10 Warlock seal cues stay clear on portrait and short landscape phone screens", {
  timeout: 120_000,
}, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });

    for (const viewport of PHONE_VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: viewport.width, height: viewport.height },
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
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.waitForFunction(() => Boolean((window as any).__game));
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() =>
        typeof (window as any).__generateLevelForTests === "function",
      );

      await page.evaluate((mapCatalogVersion) => {
        const state = (window as any).__game.current;
        const generate = (window as any).__generateLevelForTests;
        const level = generate(10, 24680, mapCatalogVersion, false);
        level.stairsTargetKind = "warlock";
        level.stairsEliteRequired = true;
        level.stairsEliteSpawned = true;
        level.stairsTargetKilled = false;
        level.stairsKillCount = level.stairsKillGoal;
        level.stairsUnlocked = false;
        level.tiles[level.stairs.y * level.w + level.stairs.x] = 0;
        state.depth = 10;
        state.deepestDepth = Math.max(state.deepestDepth ?? 1, 10);
        state.mapCatalogVersion = mapCatalogVersion;
        state.level = level;
        state.bossAlive = false;
        state.hero.x = 96;
        state.hero.y = 104;
        state.hero.hp = state.hero.maxHp;
        state.cam.x = 0;
        state.cam.y = 0;
        state.enemies = [{
          id: 9001,
          kind: "skeleton",
          x: 190,
          y: 60,
          hp: 30,
          maxHp: 30,
          dmg: 0,
          spd: 0,
          atkCd: 100,
          hurtT: 0,
          dir: "down",
          xp: 0,
          gold: 0,
        }];
        state.loot = [{
          id: 9002,
          kind: "seal",
          amount: 0,
          x: 150,
          y: 120,
          bob: 0,
        }];
        state.travelArrivalIndex = -1;
        state.msg = "";
        state.msgT = 0;
      }, CURRENT_MAP_CATALOG_VERSION);

      const objective = page.locator(".gui-hud-status");
      await page.waitForFunction(() =>
        document.querySelector(".gui-hud-status")?.textContent?.includes("COLLECT THE WARLOCK SEAL"),
      );
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.depth),
        10,
        `${viewport.label} should load the seal objective on D10`,
      );
      assert.match(await objective.textContent() ?? "", /COLLECT THE WARLOCK SEAL/);
      const marker = await page.evaluate(() => {
        const state = (window as any).__game.current;
        const seal = state.loot.find((loot: any) => loot.kind === "seal");
        return { type: "marker" as const, x: seal.x - state.cam.x, y: seal.y - state.cam.y };
      });
      const markerPixels = await countCuePixels(page, {
        left: marker.x - 1,
        right: marker.x + 1,
        top: marker.y - 13,
        bottom: marker.y - 7,
      });
      assert.ok(markerPixels >= 2, `${viewport.label}: the visible seal should have a canvas marker`);
      const markerLayout = await inspectCueLayout(page, marker);
      assert.equal(markerLayout.objectiveInsideCanvas, true, `${viewport.label}: objective HUD should stay in the game frame`);
      assert.equal(markerLayout.cueInsideCanvas, true, `${viewport.label}: seal marker should stay inside the game frame`);
      assert.equal(markerLayout.cueOverlapsObjective, false, `${viewport.label}: marker should not cover the objective`);
      assert.equal(markerLayout.cueOverlapsControl, false, `${viewport.label}: marker should not cover touch controls`);
      assert.equal(markerLayout.cueOverlapsEnemy, false, `${viewport.label}: marker should not cover a living enemy`);
      assert.equal(markerLayout.cueOverlapsPanel, false, `${viewport.label}: marker should not cover a panel`);
      assert.equal(markerLayout.enemyCount, 1);
      assert.deepEqual(pageErrors, [], `${viewport.label}: no browser errors while showing the marker`);

      await page.evaluate(() => {
        const seal = (window as any).__game.current.loot.find((loot: any) => loot.kind === "seal");
        seal.x = 500;
      });
      await delay(100);
      const arrow = await expectedArrowPosition(page, 500, 120);
      const arrowPixels = await countCuePixels(page, {
        left: arrow.x - 5,
        right: arrow.x + 5,
        top: arrow.y - 5,
        bottom: arrow.y + 5,
      });
      assert.ok(arrowPixels >= 2, `${viewport.label}: an offscreen seal should show its edge arrow`);
      const arrowLayout = await inspectCueLayout(page, arrow);
      assert.equal(arrowLayout.cueInsideCanvas, true, `${viewport.label}: edge arrow should stay inside the game frame`);
      assert.equal(arrowLayout.cueOverlapsObjective, false, `${viewport.label}: edge arrow should not cover the objective`);
      assert.equal(arrowLayout.cueOverlapsControl, false, `${viewport.label}: edge arrow should not cover touch controls`);
      assert.equal(arrowLayout.cueOverlapsEnemy, false, `${viewport.label}: edge arrow should not cover a living enemy`);
      assert.equal(arrowLayout.cueOverlapsPanel, false, `${viewport.label}: edge arrow should not cover a panel`);

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        const seal = state.loot.find((loot: any) => loot.kind === "seal");
        seal.x = state.hero.x;
        seal.y = state.hero.y;
      });
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.level.stairsUnlocked && !state.loot.some((loot: any) => loot.kind === "seal");
      });
      await page.waitForFunction(() =>
        !document.querySelector(".gui-hud-status")?.textContent?.includes("COLLECT THE WARLOCK SEAL"),
      );
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.depth),
        10,
        `${viewport.label}: pickup should remove the objective before stair travel`,
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.hero.x = state.level.stairs.x * 16 + 8;
        state.hero.y = state.level.stairs.y * 16 + 8;
        state.travelArrivalIndex = -1;
      });
      await page.waitForFunction(() => (window as any).__game.current.depth === 11);
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.depth),
        11,
        `${viewport.label}: picking up the seal should open D11`,
      );
      assert.deepEqual(pageErrors, [], `${viewport.label}: the seal pickup and D11 travel should not raise browser errors`);
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
