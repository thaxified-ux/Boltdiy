import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { skipControlsTutorial } from "./ashfenWalkableVillageTestUtils";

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

async function assertDialogueLayoutFits(page: Page) {
  const layout = await page.getByTestId("village-dialogue").evaluate((dialogue) => {
    const panel = dialogue.getBoundingClientRect();
    const text = dialogue.querySelector<HTMLElement>(
      '[data-testid="village-dialogue-text"]',
    )?.getBoundingClientRect();
    const close = dialogue.querySelector<HTMLElement>(
      '[data-testid="village-dialogue-close"]',
    )?.getBoundingClientRect();
    const portrait = dialogue.querySelector<HTMLElement>(
      "[data-dialogue-portrait]",
    )?.getBoundingClientRect();
    return {
      panelHeight: panel.height,
      textWidth: text?.width ?? 0,
      textHeight: text?.height ?? 0,
      closeFits: Boolean(close && close.left >= panel.left && close.right <= panel.right),
      portraitFits: Boolean(
        portrait && portrait.left >= panel.left && portrait.right <= panel.right,
      ),
    };
  });
  assert.ok(layout.panelHeight > 0, "dialogue panel should remain visible on phone");
  assert.ok(layout.textWidth > 0 && layout.textHeight > 0, "dialogue text should remain readable");
  assert.ok(layout.closeFits, "close control should remain inside the dialogue panel");
  assert.ok(layout.portraitFits, "portrait should remain inside the dialogue panel");
}

test("the east road opens Bellwater, its NPCs talk, and the west road returns to Ashfen", {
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
      viewport: { width: 414, height: 896 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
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
    await skipControlsTutorial(page);
    await page.getByTestId("ashfen-arrival").waitFor({ state: "visible" });
    await page.getByTestId("ashfen-arrival").click();
    await page.getByTestId("ashfen-arrival").waitFor({ state: "hidden" });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.ashfenQuests.thornlordDefeated = true;
      state.hero.x = 360;
      state.hero.y = 128.3;
      state.villageArrivalT = 0;
      state.villageConversationOpen = false;
    });
    const eastRoadAction = page.getByRole("button", { name: "Read lakeAshmere" });
    await eastRoadAction.waitFor({ state: "visible" });
    await eastRoadAction.click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.villageTownId === "bellwater",
    );
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="game-location-pixel-text"]')
        ?.textContent?.includes("BELLWATER"),
    );
    const map = page.getByTestId("ashfen-map-background");
    await page.waitForFunction(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"]',
      );
      return canvas?.style.display === "block" &&
        canvas.dataset.mapReady === "true" &&
        canvas.dataset.sourceImage === "bellwater-town.jpg";
    });
    if (process.env.BELLWATER_SCREENSHOT) {
      await page.screenshot({ path: process.env.BELLWATER_SCREENSHOT });
    }

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 316;
      state.hero.y = 115;
      state.villageConversationOpen = false;
    });
    const archivistAction = page.getByRole("button", { name: "Talk to archivist" });
    await archivistAction.waitFor({ state: "visible" });
    await archivistAction.click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    assert.match(
      await page.getByTestId("village-dialogue").innerText(),
      /IVEN THE ARCHIVIST/,
    );
    await page.getByTestId("village-dialogue-close").click();

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 20;
      state.hero.y = 137;
      state.villageConversationOpen = false;
    });
    const returnAction = page.getByRole("button", { name: "Return to Ashfen" });
    await returnAction.waitFor({ state: "visible" });
    await returnAction.click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.villageTownId === "ashfen" &&
      document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"]',
      )?.dataset.sourceImage === "ashfen-topdown-full.jpg",
    );
    assert.equal(await map.evaluate((canvas) =>
      (canvas as HTMLCanvasElement).dataset.sourceImage === "ashfen-topdown-full.jpg",
    ), true);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("Bellwater's quest gates load both hidden maps and their new NPCs", {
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
      viewport: { width: 414, height: 896 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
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
    await skipControlsTutorial(page);
    await page.getByTestId("ashfen-arrival").waitFor({ state: "visible" });
    await page.getByTestId("ashfen-arrival").click();
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.ashfenQuests.thornlordDefeated = true;
      state.hero.x = 377.5;
      state.hero.y = 128.3;
      state.villageArrivalT = 0;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Read lakeAshmere" }).click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.villageTownId === "bellwater",
    );

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.bellwaterQuestAccepted = true;
      state.bellwaterLanternFound = true;
      state.bellwaterQuestClaimed = true;
      state.hero.x = 196;
      state.hero.y = 124;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Talk to herbalist" }).click();
    await page.getByTestId("village-dialogue").getByText(/MIRA THE HERBALIST/).waitFor();
    await page.getByTestId("village-dialogue-close").click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.bellwaterFenQuestAccepted === true,
    );

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 364;
      state.hero.y = 137;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Enter Mosslight Fen" }).click();
    await page.waitForFunction(() => {
      const background = document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"]',
      );
      return (window as any).__game?.current?.bellwaterAreaId === "moonfen" &&
        background?.dataset.sourceImage === "mosslight-fen.png" &&
        background?.dataset.customNpcAssets === "fenkeeper";
    });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 197;
      state.hero.y = 112;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Talk to fenkeeper" }).click();
    await page.getByTestId("village-dialogue").getByText(/NERA\s+FEN WARDEN/).waitFor();
    const neraPortrait = page.getByTestId("village-dialogue-portrait");
    await neraPortrait.waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      (document.querySelector('[data-testid="village-dialogue-portrait"]') as HTMLImageElement)
        ?.naturalWidth > 0,
    );
    assert.match(await neraPortrait.getAttribute("src") ?? "", /nera\.png$/);
    await assertDialogueLayoutFits(page);
    await page.getByTestId("village-dialogue-close").click();

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 364;
      state.hero.y = 172;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Enter the Sunken Bell Shrine" }).click();
    await page.getByTestId("village-dialogue").getByText(/archive may hold the old bell records/).waitFor();
    await page.getByTestId("village-dialogue-close").click();
    assert.equal(await page.evaluate(() =>
      (window as any).__game.current.bellwaterAreaId,
    ), "moonfen");

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.bellwaterMoonmintsFound = ["moonmint-a", "moonmint-b", "moonmint-c"];
      state.bellwaterFenQuestClaimed = true;
      state.hero.x = 20;
      state.hero.y = 172;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Return to Bellwater" }).click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.bellwaterAreaId === "town",
    );
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 316;
      state.hero.y = 115;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Talk to archivist" }).click();
    await page.getByTestId("village-dialogue").getByText(/IVEN THE ARCHIVIST/).waitFor();
    await page.getByTestId("village-dialogue-close").click();

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 364;
      state.hero.y = 137;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Enter Mosslight Fen" }).click();
    await page.waitForFunction(() =>
      (window as any).__game?.current?.bellwaterAreaId === "moonfen",
    );
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.bellwaterShrineQuestAccepted = true;
      state.hero.x = 364;
      state.hero.y = 172;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Enter the Sunken Bell Shrine" }).click();
    await page.waitForFunction(() => {
      const background = document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"]',
      );
      return (window as any).__game?.current?.bellwaterAreaId === "bellShrine" &&
        background?.dataset.sourceImage === "sunken-bell-shrine.png" &&
        background?.dataset.customNpcAssets === "bellkeeper";
    });
    const shrineBattle = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        started: state.bellwaterShrineBattleStarted,
        cleared: state.bellwaterShrineBattleCleared,
        enemyCount: state.enemies.filter((enemy: any) => enemy.bellwaterShrineEnemy).length,
      };
    });
    assert.deepEqual(shrineBattle, {
      started: true,
      cleared: false,
      enemyCount: 3,
    });
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.hp = 1;
      state.hero.hitProtectionT = 0;
      state.shots = [{
        id: state.lastId++,
        x: state.hero.x,
        y: state.hero.y,
        vx: 0,
        vy: 0,
        life: 1,
        dmg: 999,
        color: "#f05848",
        kind: "boss",
      }];
    });
    await page.getByRole("button", { name: "RETRY" }).waitFor();
    await page.waitForFunction(() => {
      const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "null");
      return save?.hp === 0 &&
        save?.bellwaterShrineQuestAccepted === true &&
        save?.bellwaterShrineBattleCleared === false;
    });
    await page.getByRole("button", { name: "RETRY" }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.bellwaterAreaId === "bellShrine" &&
        state.enemies.filter((enemy: any) => enemy.bellwaterShrineEnemy).length === 3;
    });
    assert.deepEqual(
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          started: state.bellwaterShrineBattleStarted,
          cleared: state.bellwaterShrineBattleCleared,
          enemyCount: state.enemies.filter((enemy: any) => enemy.bellwaterShrineEnemy).length,
        };
      }),
      { started: true, cleared: false, enemyCount: 3 },
      "an unfinished shrine fight must resume after death and Continue",
    );
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      state.bellwaterShrineBattleStarted = false;
      state.bellwaterShrineBattleCleared = true;
      state.hero.x = 192;
      state.hero.y = 122;
      state.villageConversationOpen = false;
    });
    await page.getByRole("button", { name: "Talk to bellkeeper" }).click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    const orinPortrait = page.getByTestId("village-dialogue-portrait");
    await orinPortrait.waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      (document.querySelector('[data-testid="village-dialogue-portrait"]') as HTMLImageElement)
        ?.naturalWidth > 0,
    );
    assert.match(await orinPortrait.getAttribute("src") ?? "", /orin\.png$/);
    await assertDialogueLayoutFits(page);
    await page.getByTestId("village-dialogue-advance").click();
    const bellkeeperDialogue = await page.getByTestId("village-dialogue").innerText();
    assert.match(
      bellkeeperDialogue,
      /Bellkeeper's Echo/,
      `Unexpected Bellkeeper dialogue: ${bellkeeperDialogue}`,
    );
    const claimed = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        claimed: state.bellwaterShrineRewardClaimed,
        item: state.hero.bag.find((entry: any) => entry.name === "Bellkeeper's Echo")?.name,
      };
    });
    assert.deepEqual(claimed, {
      claimed: true,
      item: "Bellkeeper's Echo",
    });
    await page.waitForFunction(() => {
      const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "null");
      return save?.bellwaterShrineRewardClaimed === true &&
        save?.bag?.filter((item: any) => item.name === "Bellkeeper's Echo").length === 1;
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate("window.__name = (fn) => fn");
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.bellwaterAreaId === "bellShrine" &&
        state.bellwaterShrineBattleCleared === true;
    });
    assert.deepEqual(
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          cleared: state.bellwaterShrineBattleCleared,
          enemyCount: state.enemies.filter((enemy: any) => enemy.bellwaterShrineEnemy).length,
          rewardClaimed: state.bellwaterShrineRewardClaimed,
          rewardCount: state.hero.bag.filter(
            (entry: any) => entry.name === "Bellkeeper's Echo",
          ).length,
        };
      }),
      { cleared: true, enemyCount: 0, rewardClaimed: true, rewardCount: 1 },
      "a cleared shrine stays clear and keeps its one-time amulet after Continue",
    );
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
