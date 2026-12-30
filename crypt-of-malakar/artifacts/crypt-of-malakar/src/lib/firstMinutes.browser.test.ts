import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  enterD1FromAshfen,
  openVillageClassSelection,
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

test("a phone player can compare classes, read a spoiler-free ledger and act on a level-up", {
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
      viewport: { width: 402, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/Maximum update depth/.test(message.text())) errors.push(message.text());
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => localStorage.setItem(
      "gba-diablo-settings-v1",
      JSON.stringify({ music: false, sfx: false, storyIntro: false }),
    ));
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await skipControlsTutorial(page);
    await page.getByTestId("ashfen-arrival").click();
    await page.getByTestId("ashfen-arrival").waitFor({ state: "hidden" });

    const overlaps = await page.evaluate(() => {
      const welcome = document.querySelector(".gui-hud-village")!.getBoundingClientRect();
      const level = document.querySelector(".gui-hud-level-gold")!.getBoundingClientRect();
      const navigation = document.querySelector(
        '[data-testid="game-bottom-navigation"]',
      )!.getBoundingClientRect();
      const overlapsLevel = welcome.left < level.right && welcome.right > level.left &&
        welcome.top < level.bottom && welcome.bottom > level.top;
      const overlapsNavigation =
        welcome.left < navigation.right && welcome.right > navigation.left &&
        welcome.top < navigation.bottom && welcome.bottom > navigation.top;
      return [overlapsLevel && ".gui-hud-level-gold",
        overlapsNavigation && '[data-testid="game-bottom-navigation"]'].filter(Boolean);
    });
    assert.deepEqual(overlaps, [], "the welcome text stays clear of the level");

    await openVillageClassSelection(page);
    const picker = await page.evaluate(() => {
      const scroll = document.querySelector<HTMLElement>(".class-picker-scroll")!;
      const nav = document.querySelector('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect();
      return {
        fits: scroll.scrollHeight <= scroll.clientHeight + 1,
        clear: [...document.querySelectorAll('[data-testid^="class-option-"]')]
          .map((option) => option.getBoundingClientRect().bottom <= nav.top),
      };
    });
    assert.deepEqual(picker, { fits: true, clear: [true, true, true] });
    await page.getByTestId("class-option-warrior").click();
    await page.waitForFunction(() => (window as any).__game.current.classChosen);
    await page.getByTestId("village-dialogue").getByText(
      "Take these. They'll keep you alive.",
    ).waitFor();
    await page.getByTestId("village-dialogue-advance").click();
    await page.waitForFunction(() => !(window as any).__game.current.villageConversationOpen);

    await enterD1FromAshfen(page);
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      state.hero.xp = state.hero.nextXp;
      (window as any).__touchControls.current.atk = true;
    });
    await page.getByTestId("level-up-notice").waitFor({ state: "visible" });
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await page.getByTestId("level-up-stats").click();
    await page.getByTestId("hero-stat-row-dex").waitFor({ state: "visible" });
    const visibleStats = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('[data-testid="hero-stats-panel"]')!;
      const bounds = panel.getBoundingClientRect();
      const rows = [...document.querySelectorAll<HTMLElement>('[data-testid^="hero-stat-row-"]')];
      return {
        ids: rows.map((row) => row.dataset.testid?.replace("hero-stat-row-", "")),
        allFit: rows.every((row) => {
          const rect = row.getBoundingClientRect();
          return rect.height > 0 && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
        }),
      };
    });
    assert.deepEqual(visibleStats, {
      ids: ["str", "vit", "int", "dex"],
      allFit: true,
    });
    await page.getByTestId("hero-stats-done").click();

    await page.getByTestId("bottom-nav-quests").click();
    const ledger = await page.getByTestId("village-quest-log").innerText();
    assert.match(ledger, /Ancient Relic/);
    assert.doesNotMatch(ledger, /Thornlord|Warlock|Reaper|true ending/i);
    await page.getByTestId("village-quest-close").click();
    await page.getByTestId("level-up-dismiss").click();
    await page.getByTestId("level-up-notice").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
