import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  openVillageClassSelection,
  skipControlsTutorial,
} from "./ashfenWalkableVillageTestUtils";
import { getAshfenDialogue } from "./ashfenVillage";
import { paginateDialogueText } from "./village/dialoguePages";
import {
  ASHFEN_VILLAGERS,
  findNearbyAshfenTarget,
  isAshfenVillagePositionBlocked,
} from "./ashfenWalkableVillage";

function approachPositionFor(id: string, ghostVisible = false) {
  const villager = ASHFEN_VILLAGERS.find((candidate) => candidate.id === id);
  assert.ok(villager);
  const offsets = [
    [16, 0], [-16, 0], [0, 16], [0, -16],
    [16, 16], [-16, 16], [16, -16], [-16, -16],
    [24, 0], [-24, 0], [0, 24], [0, -24],
  ];
  const position = offsets.map(([dx, dy]) => ({
    x: villager.x + dx,
    y: villager.y + dy,
  })).find(({ x, y }) =>
    !isAshfenVillagePositionBlocked(x, y, ASHFEN_VILLAGERS, ghostVisible) &&
    findNearbyAshfenTarget(x, y, ghostVisible) === id,
  );
  assert.ok(position, `no walkable approach found for ${id}`);
  return position;
}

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
        // Wait for Vite to become available.
      }
      await delay(100);
    }
    throw new Error(`Vite did not become ready.\n${output}`);
  } catch (error) {
    server.kill("SIGTERM");
    throw error;
  }
}

async function captureVillageScreenshot(page: import("playwright-core").Page, name: string) {
  const directory = process.env.ASHFEN_SCREENSHOT_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, name), fullPage: false });
}

async function finishDialoguePages(
  page: import("playwright-core").Page,
  text: string,
  closeAfter = false,
) {
  const pageCount = paginateDialogueText(text, 160).length;
  for (let index = 0; index < pageCount; index += 1) {
    await page.getByTestId("village-dialogue-advance").click(); // finish typing
    await page.getByTestId("village-dialogue-advance").click(); // next page or finish dialogue
  }
  if (closeAfter) await page.getByTestId("village-dialogue-advance").click();
}

test("new runs enter the walkable village, talk only nearby, keep touch controls, and gate to D1", { timeout: 180_000 }, async () => {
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
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({
          music: false,
          sfx: false,
          shake: false,
          storyIntro: false,
          touchMovementEnabled: true,
          touchActionsEnabled: true,
          touchControlPositions: {
            movement: { x: 0.23, y: 0.7 },
            actions: { x: 0.77, y: 0.7 },
          },
        }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    assert.equal(
      await page.getByTestId("ashfen-map-background").evaluate((node) =>
        (node as HTMLCanvasElement).style.display,
      ),
      "none",
    );
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await skipControlsTutorial(page);
    await page.getByTestId("ashfen-arrival").waitFor({ state: "visible" });
    await page.getByTestId("ashfen-arrival").click();
    await page.getByTestId("ashfen-arrival").waitFor({ state: "hidden" });
    assert.equal(
      await page.getByTestId("ashfen-town-guidance").count(),
      0,
      "village guidance belongs in the canvas status strip, not a floating overlapping box",
    );

    const game = await page.evaluate(() => {
      const state = (window as any).__game?.current;
      return {
        village: state?.villageOpen && state?.walkableVillage,
        mapSize: [state?.level?.w, state?.level?.h],
        worldPosition: [state?.hero?.x, state?.hero?.y],
        enemyCount: state?.enemies?.length,
        starterGear: [
          state?.hero?.equip?.armor?.name ?? null,
          state?.hero?.equip?.helmet?.name ?? null,
        ],
        elderSpokenTo: state?.elderSpokenTo,
        classChosen: state?.classChosen,
      };
    });
    assert.equal(game.village, true);
    assert.deepEqual(game.mapSize, [24, 17]);
    assert.deepEqual(game.worldPosition, [192, 220.8]);
    assert.equal(game.enemyCount, 0);
    assert.deepEqual(game.starterGear, [null, null]);
    assert.equal(game.elderSpokenTo, false);
    assert.equal(game.classChosen, false);
    assert.equal(
      await page.getByTestId("quest-update-badge").count(),
      0,
      "a new game has no quest badge before the player accepts or updates a quest",
    );
    const bottomStripAlignment = await page.evaluate(() => {
      const strip = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!;
      const location = document.querySelector<HTMLElement>('[data-testid="game-location-pixel-text"]')!;
      const gameScreen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
      const buttons = [...strip.querySelectorAll<HTMLButtonElement>("button")].filter((button) =>
        button.querySelector("[data-testid$='-surface']"),
      );
      const menuButton = strip.querySelector<HTMLButtonElement>('[data-testid="bottom-nav-menu-button"]')!;
      const stripRect = strip.getBoundingClientRect();
      const locationRect = location.getBoundingClientRect();
      const menuRect = menuButton.getBoundingClientRect();
      return {
        stripHeight: stripRect.height,
        screenWidth: gameScreen.getBoundingClientRect().width,
        locationHeight: locationRect.height,
        locationColor: getComputedStyle(location).color,
        locationCenter: locationRect.top + locationRect.height / 2,
        stripCenter: stripRect.top + stripRect.height / 2,
        buttons: buttons.map((button) => {
          const rect = button.getBoundingClientRect();
          const surface = button.querySelector<HTMLElement>("[data-testid$='-surface']")!;
          const surfaceRect = surface.getBoundingClientRect();
          return {
            center: rect.top + rect.height / 2,
            hitHeight: rect.height,
            left: rect.left,
            right: rect.right,
            surfaceHeight: surfaceRect.height,
            surfaceColor: getComputedStyle(surface).color,
            surfaceBorderColor: getComputedStyle(surface).borderColor,
            surfaceBackground: getComputedStyle(surface).backgroundColor,
            surfaceImage: getComputedStyle(surface).borderImageSource,
            badge: button.querySelector<HTMLElement>("[data-testid='quest-update-badge']")?.getBoundingClientRect().toJSON() ?? null,
          };
        }),
        menu: {
          center: menuRect.top + menuRect.height / 2,
          height: menuRect.height,
          left: menuRect.left,
          right: menuRect.right,
        },
        stripBounds: stripRect.toJSON(),
      };
    });
    assert.ok(bottomStripAlignment.locationHeight > 0);
    assert.equal(bottomStripAlignment.locationColor, "rgb(138, 124, 109)");
    assert.ok(
      Math.abs(bottomStripAlignment.locationCenter - bottomStripAlignment.stripCenter) <= 1,
      `pixel-font location label is not vertically centered: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(
      bottomStripAlignment.buttons.every(
        ({ center }) => Math.abs(center - bottomStripAlignment.stripCenter) <= 0.5,
      ),
      `bottom buttons do not share the strip center line: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(
      Math.abs(bottomStripAlignment.menu.center - bottomStripAlignment.stripCenter) <= 0.5,
      `bottom MENU button should share the strip center line: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(
      bottomStripAlignment.menu.left < bottomStripAlignment.buttons[0].left &&
      bottomStripAlignment.menu.right <= bottomStripAlignment.buttons[0].left,
      `MENU should sit immediately before Quests: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(
      Math.abs(bottomStripAlignment.menu.height - bottomStripAlignment.buttons[0].hitHeight) <= 0.5,
      `MENU and icon tabs should have the same height: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(bottomStripAlignment.stripHeight >= 20, "the taller buttons must fit inside the strip");
    assert.ok(
      bottomStripAlignment.buttons.every(({ hitHeight }) =>
        Math.abs(hitHeight - 40) <= 0.5,
      ),
      `icon buttons should keep a 40px touch target: ${JSON.stringify(bottomStripAlignment)}`,
    );
    assert.ok(
      bottomStripAlignment.buttons.every(({ surfaceHeight }) =>
        Math.abs(surfaceHeight - 40) <= 0.5,
      ),
      `visible button surfaces should fill their 40px touch targets: ${JSON.stringify(bottomStripAlignment.buttons)}`,
    );
    assert.ok(
      bottomStripAlignment.buttons.slice(1).every(
        (button, index) => button.left >= bottomStripAlignment.buttons[index].right,
      ),
      `bottom button hit targets must not overlap: ${JSON.stringify(bottomStripAlignment.buttons)}`,
    );
    for (const button of bottomStripAlignment.buttons) {
      if (!button.badge) continue;
      assert.ok(
        button.badge.x >= bottomStripAlignment.stripBounds.x &&
        button.badge.y >= bottomStripAlignment.stripBounds.y &&
        button.badge.x + button.badge.width <= bottomStripAlignment.stripBounds.x + bottomStripAlignment.stripBounds.width &&
        button.badge.y + button.badge.height <= bottomStripAlignment.stripBounds.y + bottomStripAlignment.stripBounds.height,
        `badge is clipped by the strip: ${JSON.stringify({ button, strip: bottomStripAlignment.stripBounds })}`,
      );
    }
    const portraitControlBounds = await page.evaluate(() => {
      const frameRect = document.querySelector(".phone-game-frame")!.getBoundingClientRect();
      const controlsRect = document.querySelector(".phone-game-controls")!.getBoundingClientRect();
      return {
        frame: {
          left: frameRect.left,
          top: frameRect.top,
          right: frameRect.right,
          bottom: frameRect.bottom,
        },
        controls: {
          left: controlsRect.left,
          top: controlsRect.top,
          right: controlsRect.right,
          bottom: controlsRect.bottom,
        },
        controlButtons: Array.from(document.querySelectorAll(".phone-game-controls button")).map((button) => {
          const rect = button.getBoundingClientRect();
          return {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          };
        }),
        navButtonCount: document.querySelectorAll(
          '[data-testid="game-bottom-navigation"] > button',
        ).length,
      };
    });
    assert.ok(
      portraitControlBounds.controls.top >= portraitControlBounds.frame.bottom - 1,
      `portrait touch panel overlaps the game frame: ${JSON.stringify(portraitControlBounds)}`,
    );
    assert.equal(portraitControlBounds.navButtonCount, 5, "all in-frame menu buttons should remain visible");
    assert.ok(
      portraitControlBounds.controlButtons.every((button) =>
        button.left >= 0 &&
        button.top >= portraitControlBounds.controls.top - 1 &&
        button.right <= page.viewportSize()?.width! &&
        button.bottom <= portraitControlBounds.controls.bottom + 1,
      ),
      `portrait touch controls should stay inside their own panel: ${JSON.stringify(portraitControlBounds)}`,
    );
    await page.waitForFunction(() => {
      const background = document.querySelector<HTMLCanvasElement>('[data-testid="ashfen-map-background"]');
      return background?.style.display === "block" &&
        background.dataset.mapReady === "true" &&
        background.dataset.charactersDrawn === "true";
    });
    const background = await page.getByTestId("ashfen-map-background").evaluate((node) => {
      const canvas = node as HTMLCanvasElement;
      const rect = document.querySelector<HTMLCanvasElement>('[data-testid="ashfen-map-background"] + canvas')!
        .getBoundingClientRect();
      const state = (window as any).__game.current;
      return {
        visible: canvas.style.display === "block",
        source: canvas.dataset.sourceImage,
        width: canvas.width,
        height: canvas.height,
        cssWidth: rect.width,
        cssHeight: rect.height,
        dpr: window.devicePixelRatio,
        cameraX: Number(canvas.dataset.cameraX),
        cameraY: Number(canvas.dataset.cameraY),
        expectedCameraX: Math.floor(state.cam.x),
        expectedCameraY: Math.floor(state.cam.y),
        characterLayer: canvas.dataset.characterLayer,
        charactersDrawn: canvas.dataset.charactersDrawn,
        gameCanvasCharacterLayer: document.querySelector<HTMLCanvasElement>(
          '[data-testid="ashfen-map-background"] + canvas',
        )!.dataset.characterLayer,
        gameCanvasBackground: document.querySelector<HTMLCanvasElement>(
          '[data-testid="ashfen-map-background"] + canvas',
        )!.style.backgroundColor,
        backgroundBorderRadius: getComputedStyle(canvas).borderRadius,
        gameCanvasBorderRadius: getComputedStyle(
          document.querySelector<HTMLCanvasElement>(
            '[data-testid="ashfen-map-background"] + canvas',
          )!,
        ).borderRadius,
        cornerAlpha: [
          [0, 0],
          [canvas.width - 1, 0],
          [0, canvas.height - 1],
          [canvas.width - 1, canvas.height - 1],
        ].map(([x, y]) => canvas.getContext("2d")!.getImageData(x, y, 1, 1).data[3]),
        hudBackdropAlpha: (() => {
          const hud = document.querySelector<HTMLCanvasElement>(
            '[data-testid="ashfen-map-background"] + canvas',
          )!;
          const scale = hud.width / 240;
          return hud.getContext("2d")!.getImageData(80 * scale, 18 * scale, 1, 1).data[3];
        })(),
      };
    });
    assert.equal(background.visible, true);
    assert.equal(background.source, "ashfen-topdown-full.jpg");
    assert.equal(background.width, Math.round(background.cssWidth * background.dpr));
    assert.equal(background.height, Math.round(background.cssHeight * background.dpr));
    assert.equal(background.cameraX, background.expectedCameraX);
    assert.equal(background.cameraY, background.expectedCameraY);
    assert.equal(background.characterLayer, "sharp-village");
    assert.equal(background.charactersDrawn, "true");
    assert.equal(background.gameCanvasCharacterLayer, "sharp-village");
    assert.equal(background.gameCanvasBackground, "transparent");
    assert.equal(background.backgroundBorderRadius, "0px");
    assert.equal(background.gameCanvasBorderRadius, "0px");
    assert.ok(background.cornerAlpha.every((alpha) => alpha === 255));
    await captureVillageScreenshot(page, "village-phone.png");
    if (process.env.ASHFEN_VILLAGE_SCREENSHOT) {
      await page.screenshot({ path: process.env.ASHFEN_VILLAGE_SCREENSHOT });
    }
    const movementGroup = page.locator(".phone-game-movement");
    const actionGroup = page.locator(".phone-game-actions");
    await page.getByRole("button", { name: "Move up" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Move right" }).waitFor({ state: "visible" });
    const measureTouchPosition = (node: Element) => {
      const group = node as HTMLElement;
      const rect = group.getBoundingClientRect();
      const container = group.parentElement!.getBoundingClientRect();
      return {
        left: group.style.left,
        top: parseFloat(group.style.top),
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        container: { left: container.left, right: container.right, top: container.top, bottom: container.bottom },
        fullyInside:
          rect.left >= 0 &&
          rect.right <= window.innerWidth + 1 &&
          rect.top >= 0 &&
          rect.bottom <= window.innerHeight + 1,
      };
    };
    const movementPosition = await movementGroup.evaluate(measureTouchPosition);
    assert.equal(movementPosition.left, "23%");
    assert.equal(movementPosition.fullyInside, true, JSON.stringify(movementPosition));
    const actionPosition = await actionGroup.evaluate(measureTouchPosition);
    assert.equal(actionPosition.left, "77%");
    assert.equal(actionPosition.fullyInside, true, JSON.stringify(actionPosition));
    assert.equal(
      await page.request.get(`${url}/ashfen-topdown.jpg`).then((response) => response.ok()),
      true,
    );
    assert.equal(
      await page.request.get(`${url}/ashfen-topdown-full.jpg`).then((response) => response.ok()),
      true,
    );
    assert.equal(
      await page.request.get(`${url}/ashfen-characters.png`).then((response) => response.ok()),
      true,
    );
    const heroBeforeIdleAttack = await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      return { hp: hero.hp, potHp: hero.potHp, atkCd: hero.atkCd };
    });
    await page.getByRole("button", { name: "Attack" }).click();
    await page.waitForTimeout(100);
    const heroAfterIdleAttack = await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      return { hp: hero.hp, potHp: hero.potHp, atkCd: hero.atkCd };
    });
    assert.deepEqual(heroAfterIdleAttack, heroBeforeIdleAttack);
    await page.getByRole("button", { name: /Use health potion/ }).click();
    assert.equal(await page.evaluate(() => (window as any).__game.current.hero.potHp), heroBeforeIdleAttack.potHp);

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 75.8;
    });
    await page.getByRole("button", { name: "Tower blocked" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Tower blocked" }).click();
    await page.waitForFunction(
      () => (window as any).__game.current.msg ===
        "The tower door is barred. Speak to Elder Maren first.",
    );
    assert.equal(await page.getByTestId("village-enter-crypt").count(), 0);

    const smithBeforeElder = approachPositionFor("smith");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
    }, smithBeforeElder);
    await page.getByRole("button", { name: "Talk" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Talk" }).click();
    await page.getByTestId("village-dialogue").getByText(/Speak to Elder Maren first/).waitFor();
    await page.getByTestId("village-dialogue-advance").click();
    await page.getByTestId("village-dialogue-advance").click();
    assert.equal(await page.getByTestId("class-option-warrior").count(), 0);
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 220.8;
    });

    const spawnY = await page.evaluate(() => (window as any).__game.current.hero.y);
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(180);
    await page.keyboard.up("ArrowUp");
    await page.waitForFunction(
      (previousY) => (window as any).__game.current.hero.y < previousY,
      spawnY,
    );

    const elder = approachPositionFor("elder");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
    }, { x: elder.x, y: elder.y });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Talk"]') !== null,
    );
    await page.getByRole("button", { name: "Talk" }).click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await page.getByTestId("village-dialogue-advance").click();
    assert.equal(await page.getByTestId("village-quest-log").count(), 0);
    await page.getByTestId("village-dialogue").getByText(/The bells rang again last night/).waitFor();
    const dialogueText = page.getByTestId("village-dialogue-text");
    const pageCount = Number(await dialogueText.getAttribute("data-page-count"));
    assert.equal(pageCount, 1, "the Elder's complete request fits on a readable page");
    assert.equal(await page.getByTestId("village-dialogue-advance").textContent(), "NEXT");
    await dialogueText.getByText(/before the seal breaks on its own/).waitFor();
    await captureVillageScreenshot(page, "elder-dialogue-page-1-phone.png");
    await page.getByTestId("village-dialogue-advance").click();
    await page.getByTestId("village-accept-quest").waitFor({ state: "visible" });
    await page.getByTestId("village-dialogue").getByText(/before the seal breaks on its own/).waitFor();
    const villageHudAlpha = await page.locator('[data-testid="ashfen-map-background"] + canvas')
      .evaluate((node) => {
        const hud = node as HTMLCanvasElement;
        const scale = hud.width / 240;
        return hud.getContext("2d")!.getImageData(80 * scale, 18 * scale, 1, 1).data[3];
      });
    assert.ok(villageHudAlpha > 0 && villageHudAlpha < 255);
    await captureVillageScreenshot(page, "elder-dialogue-phone.png");
    await page.getByTestId("village-accept-quest").click();
    await page.getByTestId("village-quest-accepted").waitFor({ state: "visible" });
    await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.unseenQuestUpdate),
      false,
      "opening the quest ledger after acceptance marks that update as seen",
    );
    assert.equal(await page.getByTestId("quest-update-badge").count(), 0);
    assert.equal(await page.getByTestId("village-dialogue").count(), 0);
    assert.equal(
      await page.getByTestId("village-quest-main-relic").getAttribute("data-selected"),
      "true",
    );
    await page.getByTestId("village-quest-log").getByText(/REWARD:/).first().waitFor();
    await page.evaluate(() => {
      // Exercise a completed-and-claimed main quest in the ledger presentation.
      (window as any).__game.current.ashfenQuests.relicFound = true;
    });
    await page.getByTestId("village-quest-close").click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await page.getByTestId("village-accept-quest").click();
    await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
    const doneToggle = page.getByTestId("village-quest-done-toggle");
    if (await doneToggle.getAttribute("aria-expanded") !== "true") {
      await doneToggle.click();
    }
    const completedQuestCheck = page.getByRole("img", { name: "Claimed, complete" }).first();
    await completedQuestCheck.waitFor();
    assert.match(await completedQuestCheck.locator("span").getAttribute("class") ?? "", /border-b-2/);
    await captureVillageScreenshot(page, "elder-ledger-phone.png");
    await page.evaluate(() => {
      const progress = (window as any).__game.current.ashfenQuests;
      Object.assign(progress, {
        relicFound: true,
        malakarDefeated: true,
        wildsReached: true,
        thornlordDefeated: true,
        tomasFound: true,
        boneArchersKilled: 3,
        shrinesVisited: 3,
      });
    });
    await page.getByTestId("village-quest-close").click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await page.getByTestId("village-accept-quest").click();
    await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
    const lateGameLedger = await page.getByTestId("village-quest-log").innerText();
    assert.match(lateGameLedger, /Drowned Cathedral/);
    assert.doesNotMatch(lateGameLedger, /Warlock|Reaper|true ending/i);
    await page.evaluate(() => {
      Object.assign((window as any).__game.current.ashfenQuests, {
        relicFound: true,
        malakarDefeated: false,
        wildsReached: false,
        thornlordDefeated: false,
        tomasFound: false,
        boneArchersKilled: 0,
        shrinesVisited: 0,
      });
    });
    await page.getByTestId("village-quest-close").click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return Boolean(state?.villageOpen && state?.walkableVillage);
    });
    const persistedOnboarding = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        elderSpokenTo: state.elderSpokenTo,
        classChosen: state.classChosen,
        starterGear: [state.hero.equip.armor?.name ?? null, state.hero.equip.helmet?.name ?? null],
      };
    });
    assert.deepEqual(persistedOnboarding, {
      elderSpokenTo: true,
      classChosen: false,
      starterGear: [null, null],
    });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 120.6;
      state.hero.y = 88.3;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Enter marenHouse"]') !== null,
    );
    await page.getByRole("button", { name: "Enter marenHouse" }).click();
    await page.getByTestId("village-dialogue").getByText("MAREN'S HOUSE").waitFor();
    await page.getByTestId("village-dialogue").getByText(
      "Maren's house. A warm hearth glows inside. The door is barred for now.",
    ).waitFor();
    await page.getByTestId("village-dialogue-advance").click();

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 251.5;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Read wildsSign"]') !== null,
    );
    await page.getByRole("button", { name: "Read wildsSign" }).click();
    await page.getByTestId("village-dialogue").getByText("SIGN: THE WILDS").waitFor();
    await page.getByTestId("village-dialogue").getByText(
      "THE WILDS. Thorns and a fallen oak block the south road. Opens after Malakar.",
    ).waitFor();
    await page.getByTestId("village-dialogue-advance").click();

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 75.8;
    });
    await page.getByRole("button", { name: "Tower blocked" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Tower blocked" }).click();
    await page.waitForFunction(
      () => (window as any).__game.current.msg ===
        "The tower door is barred. Visit Smith Brannoch to choose your path.",
    );
    assert.equal(await page.getByTestId("village-enter-crypt").count(), 0);

    const smithForClass = approachPositionFor("smith");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
    }, smithForClass);
    await page.getByRole("button", { name: "Talk" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Talk" }).click();
    await page.getByTestId("village-dialogue").getByText(/So the elder sent you/).waitFor();
    await page.getByTestId("village-dialogue-advance").click();
    await page.getByTestId("village-dialogue-advance").click();
    await page.getByTestId("class-option-warrior").waitFor({ state: "visible" });
    await page.getByTestId("class-option-warrior").click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.classChosen && state.elderSpokenTo && state.villageOpen;
    });
    await page.getByTestId("village-dialogue").getByText(
      "Take these. They'll keep you alive.",
    ).waitFor();
    await page.getByTestId("village-dialogue-advance").click();
    await page.waitForFunction(() => !(window as any).__game.current.villageConversationOpen);
    assert.deepEqual(
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        return [state.hero.x, state.hero.y];
      }),
      [smithForClass.x, smithForClass.y],
      "choosing a class should keep the player in the village beside Brannoch",
    );
    assert.deepEqual(
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          equipment: {
            weapon: state.hero.equip.weapon?.name ?? null,
            armor: state.hero.equip.armor?.name ?? null,
            helmet: state.hero.equip.helmet?.name ?? null,
          },
          bag: state.hero.bag.map((item: any) => ({
            name: item.name,
            rarity: item.rarity,
            isNew: item.isNew,
          })),
          newItemsSeen: state.newItemsSeen,
          firstKillIronSwordDropped: state.firstKillIronSwordDropped,
        };
      }),
      {
        equipment: { weapon: "Iron Sword", armor: "Cloth", helmet: null },
        bag: [],
        newItemsSeen: false,
        firstKillIronSwordDropped: true,
      },
      "choosing Warrior auto-equips the starter sword and armor",
    );
    const inventoryButton = page.getByTestId("inventory-open-button");
    assert.doesNotMatch(
      await inventoryButton.getAttribute("class") ?? "",
      /inventory-new-items-pulsing/,
      "equipped starter gear does not pulse an empty bag",
    );
    await page.waitForFunction(() => {
      const surface = document.querySelector(
        '[data-testid="bottom-nav-inventory-surface"]',
      ) as HTMLElement | null;
      return Boolean(surface && getComputedStyle(surface).animationName === "none");
    });
    await mkdir("generated-artifacts", { recursive: true });
    await page.screenshot({
      path: join(process.cwd(), "generated-artifacts/warrior-starter-kit-village.png"),
      fullPage: true,
    });

    await inventoryButton.click();
    await page.getByTestId("inventory-panel").waitFor({ state: "visible" });
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.newItemsSeen),
      false,
      "an empty bag has no new-item acknowledgement to record",
    );
    assert.equal(
      await page.locator('[data-testid^="new-inventory-item-dot-"]').count(),
      0,
      "auto-equipped starter items are no longer marked as unclaimed bag loot",
    );
    await page.waitForFunction(() => {
      const surface = document.querySelector(
        '[data-testid="bottom-nav-inventory-surface"]',
      ) as HTMLElement | null;
      return Boolean(surface && getComputedStyle(surface).animationName === "none");
    });
    await page.screenshot({
      path: join(process.cwd(), "generated-artifacts/warrior-starter-kit-inventory.png"),
      fullPage: true,
    });

    assert.deepEqual(
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return {
          weapon: hero.equip.weapon?.name ?? null,
          armor: hero.equip.armor?.name ?? null,
          helmet: hero.equip.helmet?.name ?? null,
          bag: hero.bag,
        };
      }),
      {
        weapon: "Iron Sword",
        armor: "Cloth",
        helmet: null,
        bag: [],
      },
      "starter sword and armor equip on class choice without granting a free helmet",
    );
    assert.equal(
      await page.locator('[data-testid^="new-inventory-item-dot-"]').count(),
      0,
      "auto-equipped starter gear is not shown as new bag loot",
    );
    assert.equal(
      await page.locator('[data-testid^="new-equipped-item-dot-"]').count(),
      2,
      "the two newly equipped starter items keep their NEW indicators",
    );
    await page.screenshot({
      path: join(process.cwd(), "generated-artifacts/warrior-starter-equipped-inventory.png"),
      fullPage: true,
    });
    await inventoryButton.click();
    await page.getByTestId("inventory-panel").waitFor({ state: "hidden" });
    await page.screenshot({
      path: join(process.cwd(), "generated-artifacts/warrior-starter-equipped-village.png"),
      fullPage: true,
    });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 75.8;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Enter bell tower"]') !== null,
    );
    await page.getByRole("button", { name: "Enter bell tower" }).click();
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    const gatePromptText = (await page.getByTestId("ashfen-village-interaction").innerText())
      .replace(/\s+/g, " ");
    assert.ok(gatePromptText.includes("BELL TOWER"), gatePromptText);
    assert.ok(
      gatePromptText.includes("The bell tower. Beneath it stairs spiral down into the crypt. DESCEND?"),
      gatePromptText,
    );
    await page.getByTestId("village-stay-crypt").click();

    const openNpcService = async (id: "smith" | "sister" | "merchant") => {
      const position = approachPositionFor(id);
      await page.evaluate(({ x, y }) => {
        const state = (window as any).__game.current;
        state.hero.x = x;
        state.hero.y = y;
      }, position);
      await page.waitForFunction(() =>
        document.querySelector('button[aria-label="Talk"]') !== null,
      );
      await page.getByRole("button", { name: "Talk" }).click();
      await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
      await finishDialoguePages(page, getAshfenDialogue(id, "start").text);
    };

    await page.evaluate(() => {
      (window as any).__game.current.hero.skillPending = 1;
    });
    await openNpcService("smith");
    // Skill points are spent explicitly through Skills; the smith remains an
    // equipment service rather than opening the removed automatic choice dialog.
    await page.getByTestId("inventory-panel").getByRole("button", { name: "CLOSE" }).click();
    await page.getByTestId("bottom-nav-skills").click();
    await page.getByTestId("skill-whirlwind-button").click();
    await page.getByTestId("hero-skills-close").click();
    await page.waitForFunction(
      () => (window as any).__game.current.hero.skillPending === 0,
    );
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.villageService),
      null,
      "spending a skill point does not leave the smith service open",
    );

    await openNpcService("smith");
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.villageService),
      "smith",
    );
    await page.getByTestId("inventory-panel").getByRole("button", { name: "CLOSE" }).click();

    await openNpcService("sister");
    await page.getByTestId("village-sister-service").waitFor({ state: "visible" });
    await page.getByTestId("village-sister-service").getByRole("button", { name: "CLOSE" }).click();

    await openNpcService("merchant");
    await page.getByTestId("merchant-refresh-stock").waitFor({ state: "visible" });
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.villageService),
      "merchant",
    );
    await page.getByRole("button", { name: "LEAVE" }).click();

    const ghostApproach = approachPositionFor("ghost", true);
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.ashfenQuests.malakarDefeated = true;
      state.hero.x = x;
      state.hero.y = y;
    }, ghostApproach);
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Talk"]') !== null,
    );
    await page.getByRole("button", { name: "Talk" }).click();
    await page.getByTestId("village-dialogue").getByText(/You broke the seal/).waitFor();
    await finishDialoguePages(page, getAshfenDialogue("ghost", "after-malakar").text, true);
    await page.getByTestId("village-dialogue").waitFor({ state: "hidden" });

    // Re-opening a save from the village must stay in Ashfen and skip the arrival card.
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return Boolean(state?.villageOpen && state?.walkableVillage);
    });
    assert.equal(await page.getByTestId("ashfen-arrival").count(), 0);

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 75.8;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Enter bell tower"]') !== null,
    );
    await page.getByRole("button", { name: "Enter bell tower" }).click();
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    await page.getByTestId("village-enter-crypt").click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.depth === 1 && !state?.villageOpen;
    });
    await page.waitForFunction(() =>
      document.querySelector<HTMLCanvasElement>(
        '[data-testid="ashfen-map-background"] + canvas',
      )?.dataset.characterLayer === "game-canvas",
    );

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const tomas = state.tomasPositions["1"];
      state.hero.x = tomas.x * 16 + 8;
      state.hero.y = tomas.y * 16 + 8;
    });
    await page.waitForFunction(() => (window as any).__game.current.nearbyTomas === true);
    await page.evaluate(() => { (window as any).__touchControls.current.atk = true; });
    await page.waitForFunction(() => (window as any).__game.current.tomasDialogueOpen === true);
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await page.getByTestId("story-scene-tomas-dialogue").waitFor({ state: "visible" });
    assert.equal(
      await page.getByTestId("story-dialogue").getByText("TOMAS THE BELL-RINGER").count(),
      1,
    );
    assert.equal(await page.getByTestId("tomas-portrait").count(), 1);
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.ashfenQuests.tomasFound),
      false,
      "Tomas is not found until his dialogue is advanced",
    );
    const tomasAdvance = page.getByTestId("story-dialogue-advance");
    await tomasAdvance.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="story-dialogue-advance"]')?.textContent === "CONTINUE",
    );
    await tomasAdvance.click();
    await page.waitForFunction(() => (window as any).__game.current.ashfenQuests.tomasFound === true);
    assert.equal(await page.getByTestId("story-scene-tomas-dialogue").count(), 0);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => (window as any).__game.current.ashfenQuests.tomasFound === true);
    assert.equal(await page.getByTestId("story-scene-tomas-dialogue").count(), 0);

    // A marker-era hub save remains on the legacy screen rather than migrating its layout.
    const legacySave = await page.evaluate(() => {
      const key = "cryptOfMalakar.save.v1";
      const save = JSON.parse(localStorage.getItem(key)!);
      delete save.walkableVillageVersion;
      save.villageHubVersion = 1;
      save.villageOpen = true;
      save.villageNextDepth = 1;
      localStorage.setItem(key, JSON.stringify(save));
      return save;
    });
    const legacyContext = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    const legacyPage = await legacyContext.newPage();
    legacyPage.on("pageerror", (error) => pageErrors.push(error.message));
    await legacyPage.goto(url, { waitUntil: "networkidle" });
    await legacyPage.evaluate((save) => {
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(save));
    }, legacySave);
    await legacyPage.reload({ waitUntil: "networkidle" });
    await legacyPage.getByTestId("title-press-start-button").click();
    await legacyPage.getByRole("button", { name: "CONTINUE" }).click();
    await legacyPage.getByTestId("village-marker-crypt").waitFor({ state: "visible" });
    assert.equal(await legacyPage.getByTestId("ashfen-arrival").count(), 0);
    await legacyContext.close();
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("open south road prompts on foot, cancels with Up, and travels to the bell-tower destination", { timeout: 90_000 }, async () => {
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

    const ghostApproach = approachPositionFor("ghost", true);
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.ashfenQuests.malakarDefeated = true;
      state.ashfenQuests.thornlordDefeated = false;
      state.villageNextDepth = 5;
      state.villageVictoryPending = false;
      state.villagePromptOpen = false;
      state.villageConversationOpen = false;
      state.hero.x = x;
      state.hero.y = y;
    }, ghostApproach);
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Talk"]') !== null,
    );
    await page.getByRole("button", { name: "Talk" }).click();
    await page.getByTestId("village-dialogue").waitFor({ state: "visible" });
    await finishDialoguePages(
      page,
      getAshfenDialogue("ghost", "after-malakar").text,
      true,
    );
    await page.getByTestId("village-dialogue").waitFor({ state: "hidden" });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 252.8;
    });
    await page.keyboard.down("ArrowDown");
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    await page.keyboard.up("ArrowDown");
    await page.getByTestId("ashfen-village-interaction").getByText(
      "THE SOUTH ROAD", { exact: true },
    ).waitFor();
    await page.getByTestId("ashfen-village-interaction").getByText(
      "Travel south into the Wilds (D5)? ATK: go · ▲: stay",
    ).waitFor();

    await page.keyboard.down("ArrowUp");
    await page.keyboard.up("ArrowUp");
    await page.getByTestId("village-enter-crypt").waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => (window as any).__game.current.hero.y),
      247.7,
    );

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 252.8;
    });
    await page.keyboard.down("ArrowDown");
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    await page.keyboard.up("ArrowDown");
    await page.getByRole("button", { name: "Go south" }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.depth === 5 && !state.villageOpen;
    });
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("the Grave Chapel opens the Drowned Cathedral after Elder Maren's briefing", { timeout: 90_000 }, async () => {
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
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({
          music: false,
          sfx: false,
          shake: false,
          storyIntro: false,
          touchMovementEnabled: true,
          touchActionsEnabled: true,
          touchControlPositions: {
            movement: { x: 0.23, y: 0.7 },
            actions: { x: 0.77, y: 0.7 },
          },
        }),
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
      Object.assign(state, {
        elderSpokenTo: true,
        classChosen: true,
        villageNextDepth: 9,
        villageVictoryPending: false,
        villageConversationOpen: false,
        villagePromptOpen: false,
        villageArrivalT: 0,
      });
      Object.assign(state.ashfenQuests, {
        thornlordDefeated: true,
        cathedralBriefingHeard: true,
      });
      state.hero.x = 107.5;
      state.hero.y = 190.1;
    });

    await page.getByRole("button", { name: "Enter graveChapel" }).waitFor({ state: "visible" });
    const chapelAction = page.getByRole("button", { name: "Enter graveChapel" });
    await chapelAction.focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible", timeout: 5_000 });
    await page.getByTestId("ashfen-village-interaction").getByText(
      /Drowned Cathedral begins below/,
    ).waitFor();
    await page.getByTestId("village-enter-crypt").click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.depth === 9 && !state?.villageOpen;
    });
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("hero walk animation sheets use all six frames in every direction in Ashfen and the crypt", { timeout: 90_000 }, async () => {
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
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.addInitScript(() => {
      (window as any).__heroLayerDraws = [];
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...args: any[]) {
        const [source, sx, sy, sw, sh, , , , height] = args;
        const sourcePath =
          source instanceof HTMLImageElement ? new URL(source.src).pathname : "";
        if (
          source instanceof HTMLImageElement &&
          (
            sourcePath.endsWith("/hero-layers/body.png") ||
            sourcePath.endsWith("/hero-animations/sword-walk.png") ||
            sourcePath.endsWith("/hero-animations/unarmed-walk.png") ||
            sourcePath.endsWith("/hero-animations/warrior-walk.png")
          ) &&
          args.length === 9 &&
          sw === 104 &&
          sh === 100 &&
          Math.abs(height - 25) < 0.01
        ) {
          (window as any).__heroLayerDraws.push({
            row: Math.round(sy / 100),
            column: Math.round(sx / 104),
            sourcePath,
          });
        }
        return drawImage.apply(this, args as any);
      };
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
    await openVillageClassSelection(page);
    await page.getByTestId("class-option-warrior").click();
    await page.getByTestId("village-dialogue").getByText(
      "Take these. They'll keep you alive.",
    ).waitFor();
    await page.getByTestId("village-dialogue-advance").click();
    await page.waitForFunction(() =>
      document.querySelector<HTMLCanvasElement>('[data-testid="ashfen-map-background"]')
        ?.dataset.charactersDrawn === "true",
    );
    await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      hero.x = 192;
      hero.y = 220.8;
      hero.walkedDistance = 0;
    });

    const directions = [
      { direction: "down", key: "ArrowDown", row: 0 },
      { direction: "left", key: "ArrowLeft", row: 1 },
      { direction: "right", key: "ArrowRight", row: 2 },
      { direction: "up", key: "ArrowUp", row: 3 },
    ] as const;
    const verifyRenderedWalkCycle = async (location: string) => {
      const anchor = await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return { x: hero.x, y: hero.y };
      });

      for (const { direction, key, row } of directions) {
        await page.keyboard.down(key);
        await page.waitForFunction((expectedDirection) => {
          const hero = (window as any).__game?.current?.hero;
          return hero?.dir === expectedDirection && hero.moving;
        }, direction);

        const renderedCells: Array<{ row: number; column: number }> = [];
        for (let frame = 0; frame <= 6; frame += 1) {
          const column = frame % 6;
          const distance = (column + 0.5) * (56 / 6) + (frame === 6 ? 56 : 0);
          const after = await page.evaluate(() =>
            (window as any).__heroLayerDraws.length,
          );
          await page.evaluate(({ x, y, walkedDistance }) => {
            const hero = (window as any).__game.current.hero;
            hero.x = x;
            hero.y = y;
            hero.walkedDistance = walkedDistance;
          }, { ...anchor, walkedDistance: distance });
          await page.waitForFunction(({ after, expectedRow, expectedColumn }) =>
            (window as any).__heroLayerDraws.slice(after).some(
              (cell: { row: number; column: number }) =>
                cell.row === expectedRow && cell.column === expectedColumn,
            ),
          { after, expectedRow: row, expectedColumn: column });
          renderedCells.push({ row, column });
        }
        await page.keyboard.up(key);
        assert.deepEqual(
          renderedCells,
          [0, 1, 2, 3, 4, 5, 0].map((column) => ({ row, column })),
          `${location} ${direction} should render all six authored frames and wrap to frame zero`,
        );
      }
    };

    await verifyRenderedWalkCycle("Ashfen");

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = 192;
      state.hero.y = 75.8;
    });
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="Enter bell tower"]') !== null,
    );
    await page.getByRole("button", { name: "Enter bell tower" }).click();
    await page.getByTestId("village-enter-crypt").waitFor({ state: "visible" });
    await page.getByTestId("village-enter-crypt").click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.depth === 1 && !state?.villageOpen;
    });
    await verifyRenderedWalkCycle("the crypt");
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
