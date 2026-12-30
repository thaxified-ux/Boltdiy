import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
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

test(
  "title art and menu rows sit above the canvas, accept taps, and start the new-game intro",
  { timeout: 90_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: true }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });

      const title = page.getByTestId("title-screen");
      await title.waitFor({ state: "visible" });
      const pressStart = title.getByTestId("title-press-start-button");
      await pressStart.waitFor({ state: "visible" });
      const logo = title.getByTestId("title-logo");
      await logo.waitFor({ state: "visible" });
      assert.deepEqual(
        await logo.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
        [240, 92],
      );
      assert.equal(await pressStart.textContent(), "TAP TO START");
      assert.equal(await title.getByTestId("title-screen-copyright").count(), 1);
      assert.deepEqual(
        await title.locator(".title-screen-copyright span").allTextContents(),
        ["(C) 2026 CRYPT OF MALAKAR", "ALL RIGHTS RESERVED"],
      );
      assert.equal(await title.getByRole("button", { name: "NEW GAME" }).count(), 0);
      assert.equal(await title.getByText("A GBA-STYLE DUNGEON CRAWLER").count(), 0);
      await page.keyboard.press("Enter");
      await pressStart.waitFor({ state: "detached" });
      const menuLogo = title.getByTestId("title-logo");
      await menuLogo.waitFor({ state: "visible" });
      assert.deepEqual(
        await menuLogo.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
        [240, 75],
      );
      const art = title.locator('img[alt^="Crypt of Malakar key art"]');
      await art.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const image = document.querySelector<HTMLImageElement>(
          '[data-testid="title-screen"] img[alt^="Crypt of Malakar key art"]',
        );
        return Boolean(image?.complete && image.naturalWidth > 0);
      });
      assert.equal(await title.getByTestId("title-logo").count(), 1);

      for (const label of ["NEW GAME", "CONTINUE", "OPTIONS"]) {
        assert.equal(
          await title.getByRole("button", { name: label }).count(),
          1,
          `${label} should be present on the title screen`,
        );
      }
      assert.equal(
        await title.getByRole("button", { name: "CONTINUE" }).isDisabled(),
        true,
        "Continue should remain visible but disabled with no save",
      );
      assert.equal(await title.locator(".title-menu-button").count(), 3);
      assert.equal(await title.locator(".title-menu-gem").count(), 2);
      assert.equal(await title.getByText("TAP OR ATK TO SELECT").count(), 1);

      const menuLayer = await page.evaluate(() => {
        const titleScreen = document.querySelector<HTMLElement>('[data-testid="title-screen"]')!;
        const canvas = document.querySelector<HTMLCanvasElement>("canvas")!;
        const button = [...titleScreen.querySelectorAll<HTMLButtonElement>("button")]
          .find((candidate) => candidate.textContent?.includes("NEW GAME"))!;
        const bounds = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          bounds.left + bounds.width / 2,
          bounds.top + bounds.height / 2,
        );
        return {
          titleZ: Number(getComputedStyle(titleScreen).zIndex),
          canvasZ: Number(getComputedStyle(canvas).zIndex),
          buttonReceivesHit: hit === button || button.contains(hit),
          canvasIsClear: canvas.getContext("2d")!.getImageData(canvas.width / 2, 118 * (canvas.width / 240), 1, 1).data[3] === 0,
        };
      });
      assert.ok(menuLayer.titleZ > menuLayer.canvasZ, JSON.stringify(menuLayer));
      assert.equal(menuLayer.buttonReceivesHit, true, "the canvas must not cover menu taps");
      assert.equal(menuLayer.canvasIsClear, true, "the canvas must not draw its legacy title");

      await title.getByRole("button", { name: "OPTIONS" }).click();
      await page.getByRole("button", { name: /music volume/i }).waitFor({ state: "visible" });

      await page.reload({ waitUntil: "networkidle" });
      const reloadedTitle = page.getByTestId("title-screen");
      await reloadedTitle.waitFor({ state: "visible" });
      await reloadedTitle.getByTestId("title-press-start-button").click();
      await reloadedTitle.getByRole("button", { name: "NEW GAME" }).click();
      await page.getByTestId("story-intro").waitFor({ state: "visible" });
      assert.deepEqual(pageErrors, [], "the title and new-game flow should not raise browser errors");
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "title Continue clearly offers and restores a valid backup when the main save is corrupt",
  { timeout: 90_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem("cryptOfMalakar.save.v1", "{broken");
        localStorage.setItem(
          "cryptOfMalakar.save.v1.backup.1",
          JSON.stringify({
            gold: 27,
            depth: 1,
            heroLevel: 1,
            xp: 0,
            nextXp: 20,
            maxHp: 30,
            maxMp: 10,
            hp: 30,
            mp: 10,
            dmg: 5,
            savedAt: 1,
            bag: [],
            floors: {},
          }),
        );
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      });
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      const restoreButton = page.getByRole("button", { name: /CONTINUE.*BACKUP/ });
      await restoreButton.waitFor({ state: "visible" });
      assert.equal(await restoreButton.isDisabled(), false);
      await restoreButton.click();
      await page.waitForFunction(
        () => document.querySelector('[data-testid="title-screen"]') === null,
      );
      const restoredGold = await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "null");
        return saved?.gold ?? null;
      });
      assert.equal(restoredGold, 27);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "portrait HUD exposes the four equal navigation buttons and a working canvas MENU target",
  { timeout: 90_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({
            music: false,
            sfx: false,
            storyIntro: false,
            touchMovementEnabled: true,
            touchActionsEnabled: true,
          }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      const arrival = page.getByTestId("ashfen-arrival");
      if (await arrival.count()) await arrival.waitFor({ state: "detached", timeout: 6_000 });

      const navButtons = [
        "quests",
        "inventory",
        "stats",
        "skills",
      ].map((name) =>
        page.getByTestId(name === "inventory" ? "inventory-open-button" : `bottom-nav-${name}`),
      );
      for (const button of navButtons) {
        await button.waitFor({ state: "visible" });
        assert.equal(await button.isDisabled(), false);
      }
      const layout = await page.evaluate(() => {
        const nav = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!;
        const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const buttons = [...nav.querySelectorAll<HTMLButtonElement>(
          'button:not([data-testid="bottom-nav-menu-button"])',
        )];
        const menuButton = nav.querySelector<HTMLButtonElement>('[data-testid="bottom-nav-menu-button"]')!;
        const questButton = nav.querySelector<HTMLButtonElement>('[data-testid="bottom-nav-quests"]')!;
        const tabs = [...nav.querySelectorAll<HTMLElement>('[data-testid$="-surface"]')];
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')!;
        const shell = document.querySelector<HTMLElement>(".phone-game-shell")!;
        const controls = document.querySelector<HTMLElement>(".phone-game-controls")!;
        const movement = document.querySelector<HTMLElement>(".phone-game-movement")!;
        const actions = document.querySelector<HTMLElement>(".phone-game-actions")!;
        const navRect = nav.getBoundingClientRect();
        const menuRect = menuButton.getBoundingClientRect();
        const questRect = questButton.getBoundingClientRect();
        const frameRect = frame.getBoundingClientRect();
        const screenRect = screen.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        const shellRect = shell.getBoundingClientRect();
        const frameStyle = getComputedStyle(frame);
        const shellStyle = getComputedStyle(shell);
        const controlsRect = controls.getBoundingClientRect();
        const movementRect = movement.getBoundingClientRect();
        const actionsRect = actions.getBoundingClientRect();
        return {
          nav: { left: navRect.left, right: navRect.right },
          frame: {
            left: frameRect.left,
            right: frameRect.right,
            top: frameRect.top,
            bottom: frameRect.bottom,
            width: frameRect.width,
          },
          screen: { left: screenRect.left, right: screenRect.right, top: screenRect.top, bottom: screenRect.bottom },
          navBounds: { left: navRect.left, right: navRect.right, top: navRect.top, bottom: navRect.bottom },
          menu: {
            left: menuRect.left,
            right: menuRect.right,
            width: menuRect.width,
            height: menuRect.height,
            gapToQuests: questRect.left - menuRect.right,
            insideGameScreen: screen.contains(menuButton),
          },
          screenWidth: screenRect.width,
          canvas: { left: canvasRect.left, right: canvasRect.right, top: canvasRect.top, bottom: canvasRect.bottom },
          frameStyle: {
            padding: frameStyle.padding,
            margin: frameStyle.margin,
            outlineStyle: frameStyle.outlineStyle,
            shadow: frameStyle.boxShadow,
            borders: [
              frameStyle.borderTopWidth,
              frameStyle.borderRightWidth,
              frameStyle.borderBottomWidth,
              frameStyle.borderLeftWidth,
            ],
          },
          shell: {
            left: shellRect.left,
            right: shellRect.right,
            paddingLeft: parseFloat(shellStyle.paddingLeft),
            paddingRight: parseFloat(shellStyle.paddingRight),
          },
          buttons: buttons.map((button) => {
            const r = button.getBoundingClientRect();
            return { left: r.left, right: r.right, width: r.width };
          }),
          icons: [...nav.querySelectorAll<HTMLImageElement>(".gui-bottom-icon")].map((image) => ({
            loaded: image.complete && image.naturalWidth === 16 && image.naturalHeight === 16,
            pixelated: getComputedStyle(image).imageRendering,
          })),
          tabImages: tabs.map((tab) => getComputedStyle(tab).borderImageSource),
          bezelImage: getComputedStyle(frame).borderImageSource,
          menuImage: getComputedStyle(menuButton).borderImageSource,
          controls: { left: controlsRect.left, right: controlsRect.right },
          movement: { width: movementRect.width },
          actions: { width: actionsRect.width },
          legacyMenuStillPresent: Boolean(document.querySelector(".phone-game-menu")),
        };
      });
      assert.equal(layout.buttons.length, 4);
      assert.equal(new Set(layout.buttons.map((button) => button.width)).size, 1);
      assert.ok(layout.buttons.every((button) => button.left >= layout.nav.left && button.right <= layout.nav.right));
      assert.ok(layout.screen.left >= layout.frame.left && layout.screen.right <= layout.frame.right);
      assert.ok(layout.screen.top >= layout.frame.top && layout.screen.bottom <= layout.frame.bottom);
      assert.ok(layout.navBounds.left >= layout.frame.left && layout.navBounds.right <= layout.frame.right);
      assert.ok(
        layout.navBounds.top >= layout.frame.top && layout.navBounds.bottom <= layout.frame.bottom,
        JSON.stringify(layout),
      );
      assert.ok(layout.menu.left < layout.buttons[0].left);
      assert.ok(Math.abs(layout.menu.width - layout.screenWidth * 0.11) < 1);
      assert.ok(Math.abs(layout.menu.height - layout.screenWidth * 0.052) < 1);
      assert.ok(Math.abs(layout.menu.gapToQuests - layout.screenWidth * 0.009) < 1);
      assert.equal(layout.menu.insideGameScreen, false);
      const [borderTop, borderRight, borderBottom, borderLeft] = layout.frameStyle.borders.map(parseFloat);
      assert.equal(layout.frameStyle.padding, "0px");
      assert.equal(layout.frameStyle.margin, "0px");
      assert.equal(layout.frameStyle.outlineStyle, "none");
      assert.equal(layout.frameStyle.shadow, "none");
      assert.ok(Math.abs(layout.screen.left - layout.frame.left - borderLeft) < 1);
      assert.ok(Math.abs(layout.screen.top - layout.frame.top - borderTop) < 1);
      assert.ok(Math.abs(layout.canvas.left - layout.screen.left) < 1);
      assert.ok(Math.abs(layout.canvas.right - layout.screen.right) < 1);
      assert.ok(Math.abs(layout.canvas.top - layout.screen.top) < 1);
      assert.ok(Math.abs(layout.canvas.bottom - layout.screen.bottom) < 1);
      assert.ok(Math.abs(layout.navBounds.top - layout.screen.bottom) < 1);
      assert.ok(Math.abs(layout.navBounds.bottom - layout.frame.bottom + borderBottom) < 1);
      assert.ok(Math.abs(layout.frame.width -
        (layout.shell.right - layout.shell.left - layout.shell.paddingLeft - layout.shell.paddingRight)) < 1);
      assert.ok(layout.icons.every((icon) => icon.loaded && icon.pixelated === "pixelated"), JSON.stringify(layout.icons));
      assert.ok(layout.tabImages.every((source) => source.includes("tab-9slice.png")));
      assert.ok(layout.bezelImage.includes("game-bezel-9slice.png"));
      assert.ok(layout.menuImage.includes("button-menu-9slice.png"));
      assert.ok(layout.controls.left >= 0 && layout.controls.right <= 390);
      assert.ok(layout.movement.width > 0 && layout.actions.width > 0);
      assert.equal(layout.legacyMenuStillPresent, false);
      await page.waitForFunction(() => {
        const labels = document.querySelector<HTMLElement>(".gui-hud-level-gold");
        return Boolean(labels && document.querySelector(".gui-hud-status"));
      });
      const hudLayout = await page.evaluate(() => {
        const overlay = document.querySelector<HTMLElement>(".gui-hud-overlay");
        const status = document.querySelector<HTMLElement>(".gui-hud-status");
        const village = document.querySelector<HTMLElement>(".gui-hud-village");
        if (!overlay || !status || !village) return null;
        const overlayRect = overlay.getBoundingClientRect();
        const statusRect = status.getBoundingClientRect();
        const villageRect = village.getBoundingClientRect();
        return {
          statusFont: getComputedStyle(status).fontSize,
          villageFont: getComputedStyle(village).fontSize,
          overlay: { left: overlayRect.left, right: overlayRect.right },
          status: { left: statusRect.left, right: statusRect.right },
          village: { left: villageRect.left, right: villageRect.right },
        };
      });
      assert.ok(hudLayout);
      assert.equal(hudLayout.statusFont, "16px");
      assert.equal(hudLayout.villageFont, "16px");
      assert.ok(hudLayout.status.left >= hudLayout.overlay.left);
      assert.ok(hudLayout.status.right <= hudLayout.overlay.right + 1);
      assert.ok(hudLayout.village.left >= hudLayout.overlay.left);
      assert.ok(hudLayout.village.right <= hudLayout.overlay.right + 1);
      await delay(500);
      await page.screenshot({ path: "/tmp/gui-kit-390.png" });

      await page.getByTestId("bottom-nav-quests").click();
      await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
      await page.getByTestId("village-quest-close").click();
      await page.getByTestId("inventory-open-button").click();
      await page.getByTestId("inventory-panel").waitFor({ state: "visible" });
      await page.getByTestId("inventory-panel").getByRole("button", { name: "CLOSE" }).click();
      await page.getByTestId("bottom-nav-stats").click();
      await page.getByTestId("hero-stats-panel").waitFor({ state: "visible" });
      await page.getByTestId("hero-stats-done").click();
      await page.getByTestId("bottom-nav-skills").click();
      await page.getByTestId("hero-skills-panel").waitFor({ state: "visible" });
      await page.getByTestId("hero-skills-close").click();

      const menuButton = page.getByTestId("bottom-nav-menu-button");
      await menuButton.waitFor({ state: "visible" });
      const menuHit = await menuButton.evaluate((button) => {
        const bounds = button.getBoundingClientRect();
        const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
        return hit === button || button.contains(hit);
      });
      assert.equal(menuHit, true, "the bottom-bar MENU button must receive taps");
      await menuButton.dispatchEvent("pointerdown");
      assert.ok(
        (await menuButton.evaluate((button) => (button as HTMLButtonElement).style.borderImageSource))
          .includes("button-menu-pressed-9slice.png"),
      );
      await menuButton.dispatchEvent("pointerup");
      await menuButton.click();
      await page.getByRole("button", { name: "RESUME" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "RESUME" }).click();
      await menuButton.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "RESUME" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "RESUME" }).click();
      await enterD1FromAshfen(page);
      await page.getByTestId("game-location-label").waitFor({ state: "visible" });
      await page.waitForFunction(() =>
        performance.getEntriesByType("resource").some((entry) =>
          entry.name.includes("minimap-bezel-9slice.png")
        ),
      );
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.bless = {
          id: "might",
          name: "MIGHT OF THE",
          color: "#e2bc50",
          t: 21,
          max: 30,
        };
      });
      await page.waitForFunction(() =>
        document.querySelector<HTMLElement>('[data-testid="shrine-buff-banner"]')
          ?.style.display === "block",
      );
      const blessingBounds = await page.evaluate(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const banner = document.querySelector<HTMLElement>('[data-testid="shrine-buff-banner"]')!;
        const label = banner.querySelector<HTMLElement>(".gui-hud-blessing-label")!;
        const screenRect = screen.getBoundingClientRect();
        const bannerRect = banner.getBoundingClientRect();
        return {
          leftOffset: bannerRect.left - screenRect.left,
          bottomOffset: screenRect.bottom - bannerRect.bottom,
          fontSize: parseFloat(getComputedStyle(label).fontSize),
          expected: screenRect.width,
          label: label.textContent,
        };
      });
      assert.ok(Math.abs(blessingBounds.leftOffset - blessingBounds.expected * 0.0125) < 1);
      assert.ok(Math.abs(blessingBounds.bottomOffset - blessingBounds.expected * 0.0125) < 1);
      assert.ok(Math.abs(blessingBounds.fontSize - blessingBounds.expected * 0.026) < 1);
      assert.equal(blessingBounds.label, "MIGHT OF THE 21s");
      await page.screenshot({ path: "/tmp/gui-kit-390-blessing.png" });
      await page.screenshot({ path: "/tmp/gui-kit-390-dungeon.png" });

      const desktop = await browser.newPage({ viewport: { width: 1024, height: 1200 } });
      await desktop.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      });
      await desktop.goto(url, { waitUntil: "networkidle" });
      await desktop.getByTestId("title-press-start-button").click();
      await desktop.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
      await desktop.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await enterD1FromAshfen(desktop);
      await desktop.waitForFunction(() =>
        performance.getEntriesByType("resource").some((entry) =>
          entry.name.includes("minimap-bezel-9slice.png")
        ),
      );
      const desktopBounds = await desktop.evaluate(() => {
        const frame = document.querySelector<HTMLElement>(".phone-game-frame")!.getBoundingClientRect();
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect();
        const nav = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect();
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')!.getBoundingClientRect();
        const style = getComputedStyle(document.querySelector<HTMLElement>(".phone-game-frame")!);
        const borderLeft = parseFloat(style.borderLeftWidth);
        const borderRight = parseFloat(style.borderRightWidth);
        const borderBottom = parseFloat(style.borderBottomWidth);
        return {
          frameWidth: frame.width,
          viewportWidth: window.innerWidth,
          fits: screen.left >= frame.left && screen.right <= frame.right &&
            screen.top >= frame.top && screen.bottom <= frame.bottom &&
            nav.left >= frame.left && nav.right <= frame.right &&
            nav.top >= frame.top && nav.bottom <= frame.bottom &&
            Math.abs(canvas.bottom - screen.bottom) < 1 &&
            Math.abs(nav.top - screen.bottom) < 1 &&
            Math.abs(nav.bottom - frame.bottom + borderBottom) < 1 &&
            Math.abs(screen.left - frame.left - borderLeft) < 1 &&
            Math.abs(frame.right - screen.right - borderRight) < 1 &&
            style.padding === "0px" && style.margin === "0px",
        };
      });
      assert.equal(desktopBounds.fits, true);
      assert.ok(desktopBounds.frameWidth > desktopBounds.viewportWidth * 0.9);
      await desktop.screenshot({ path: "/tmp/gui-kit-1024-dungeon.png" });
      await desktop.close();
      assert.deepEqual(pageErrors, [], "GUI assets and panel interactions should not raise browser errors");
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
