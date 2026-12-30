import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { openVillageClassSelection } from "./ashfenWalkableVillageTestUtils";

const PIXEL_FONT_GLYPHS = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:/.>-!?+% '()");
const portraitSizes = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
];

async function assertPixelPanelLabelsUseSupportedGlyphs(page: Page, panelTestId: string) {
  const labels = await page.getByTestId(panelTestId).locator("[aria-label]").evaluateAll(
    (nodes) => nodes.map((node) => node.getAttribute("aria-label") ?? ""),
  );
  const unsupported = [...new Set(
    labels.flatMap((label) =>
      [...label.toUpperCase()].filter((character) => !PIXEL_FONT_GLYPHS.has(character))
    ),
  )];
  assert.deepEqual(unsupported, [], `${panelTestId} contains unsupported pixel-font characters`);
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

async function assertPanelInsidePortraitViewports(
  page: Page,
  panelTestId: string,
  rowPrefix: string,
  cardCqw: number,
) {
  void cardCqw;
  for (const viewport of portraitSizes) {
    await page.setViewportSize(viewport);
    await delay(80);
    const metrics = await page.evaluate(({ panelTestId, rowPrefix }) => {
      const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`);
      const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
      const frame = document.querySelector<HTMLElement>(".phone-game-frame");
      const rows = [...document.querySelectorAll<HTMLElement>(`[data-testid^="${rowPrefix}"]`)];
      if (!panel || !screen || !frame) return null;
      const box = panel.getBoundingClientRect();
      const screenBox = screen.getBoundingClientRect();
      const frameBox = frame.getBoundingClientRect();
      return {
        panel: {
          left: box.left,
          top: box.top,
          right: box.right,
          bottom: box.bottom,
          width: box.width,
          height: box.height,
          position: getComputedStyle(panel).position,
          overflowY: getComputedStyle(panel).overflowY,
          fits: panel.scrollHeight <= panel.clientHeight + 1,
        },
        screen: {
          left: screenBox.left,
          top: screenBox.top,
          bottom: screenBox.bottom,
          width: screenBox.width,
          height: screenBox.height,
          containerType: getComputedStyle(screen).containerType,
        },
        frameBottom: frameBox.bottom,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        rowHeights: rows.map((row) => row.getBoundingClientRect().height),
      };
    }, { panelTestId, rowPrefix });
    assert.ok(metrics, `${panelTestId} stays visible at ${viewport.width}x${viewport.height}`);
    assert.equal(metrics.panel.position, "absolute");
    assert.ok(
      metrics.panel.fits || metrics.panel.overflowY === "auto",
      `${panelTestId} fits or scrolls inside the game frame at ${viewport.width}px`,
    );
    assert.equal(metrics.screen.containerType, "inline-size");
    assert.ok(metrics.panel.left >= metrics.screen.left - 1);
    assert.ok(metrics.panel.width <= metrics.screen.width + 1);
    assert.ok(metrics.panel.top >= metrics.screen.top);
    assert.ok(metrics.panel.bottom <= metrics.screen.bottom + 1);
    assert.ok(metrics.panel.height >= metrics.screen.height * 0.6,
      `${panelTestId} fills the in-frame portrait area at ${viewport.width}px`);
    assert.equal(metrics.rowHeights.length, rowPrefix === "hero-stat-row-" ? 4 : 3);
    const minimumCardHeight = rowPrefix === "hero-skill-card-" ? 92 : 76;
    for (const height of metrics.rowHeights) {
      assert.ok(height >= minimumCardHeight - 1,
        `${panelTestId} card height ${height} should be at least ${minimumCardHeight}px`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await delay(80);
}

async function captureOuterChrome(page: Page) {
  return page.evaluate(() => {
    const selectors = {
      bezel: ".phone-game-frame",
      navigation: '[data-testid="game-bottom-navigation"]',
      touchControls: ".phone-game-controls",
      footer: ".phone-game-footer",
    };
    return Object.fromEntries(
      Object.entries(selectors).map(([name, selector]) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) return [name, null];
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return [name, {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          display: style.display,
          visibility: style.visibility,
        }];
      }),
    );
  });
}

async function assertPanelUsesPortraitArea(page: Page, panelTestId: string) {
  const layout = await page.evaluate((panelTestId) => {
    const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`);
    if (!panel) return null;
    const panelRect = panel.getBoundingClientRect();
    const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
    const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
    const controls = document.querySelector<HTMLElement>(".phone-game-controls")!;
    const footer = document.querySelector<HTMLElement>(".phone-game-footer")!;
    const frameRect = frame.getBoundingClientRect();
    const screenRect = screen.getBoundingClientRect();
    const controlsRect = controls.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    return {
      position: getComputedStyle(panel).position,
      left: panelRect.left,
      right: panelRect.right,
      top: panelRect.top,
      bottom: panelRect.bottom,
      screen: {
        left: screenRect.left,
        top: screenRect.top,
        right: screenRect.right,
        bottom: screenRect.bottom,
      },
      frameBottom: frameRect.bottom,
      controls: controlsRect,
      footer: footerRect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  }, panelTestId);
  assert.ok(layout, `${panelTestId} is visible`);
  if (layout.viewport.width <= 600 && layout.viewport.height > layout.viewport.width) {
    assert.equal(layout.position, "absolute");
    assert.ok(layout.left >= layout.screen.left - 1 && layout.right <= layout.screen.right + 1);
    assert.ok(layout.top >= layout.screen.top && layout.bottom <= layout.screen.bottom + 1);
    assert.ok(layout.controls.height > 0, "touch controls remain visible with the panel open");
    assert.ok(layout.controls.top >= layout.frameBottom - 1, "controls remain below the frame");
  } else {
    const overlaps = await page.evaluate((panelTestId) => {
      const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`);
      if (!panel) return [];
      const panelRect = panel.getBoundingClientRect();
      const selectors = [
        ".phone-game-header",
        '[data-testid="game-bottom-navigation"]',
        ".phone-game-controls",
        ".phone-game-footer",
      ];
      return selectors.map((selector) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) return { selector, overlaps: true };
        const rect = element.getBoundingClientRect();
        return {
          selector,
          overlaps: panelRect.left < rect.right && panelRect.right > rect.left &&
            panelRect.top < rect.bottom && panelRect.bottom > rect.top,
        };
      });
    }, panelTestId);
    assert.ok(overlaps.every(({ overlaps: intersects }) => !intersects),
      `${panelTestId} does not cover outer controls on larger portrait layouts`);
  }
}

async function assertPanelPixelFontsAreCrisp(page: Page, panelTestId: string) {
  const result = await page.evaluate((panelTestId) => {
    const root = document.querySelector<HTMLElement>(".phone-game-shell");
    const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`);
    if (!root || !panel) return null;
    const rootStyle = getComputedStyle(root);
    const textNodes = [...panel.querySelectorAll<HTMLElement>(
      ".font-pixel, .font-display, .pixel-text, h1, h2, h3, h4, h5, h6, b, strong",
    )];
    return {
      root: {
        smoothing: rootStyle.getPropertyValue("-webkit-font-smoothing"),
        textRendering: rootStyle.textRendering,
        fontSynthesis: rootStyle.fontSynthesis,
      },
      text: textNodes.map((element) => {
        const style = getComputedStyle(element);
        let parent: HTMLElement | null = element;
        let dimAncestor = false;
        while (parent && panel.contains(parent)) {
          if (Number.parseFloat(getComputedStyle(parent).opacity) < 1) dimAncestor = true;
          parent = parent.parentElement;
        }
        return {
          pixelFont: element.classList.contains("font-pixel"),
          displayFont: element.classList.contains("font-display"),
          customPixelText: element.classList.contains("pixel-text"),
          tag: element.tagName.toLowerCase(),
          fontFamily: style.fontFamily,
          fontSize: Number.parseFloat(style.fontSize),
          fontWeight: style.fontWeight,
          filter: style.filter,
          textShadow: style.textShadow,
          strokeWidth: style.getPropertyValue("-webkit-text-stroke-width"),
          opacity: style.opacity,
          dimAncestor,
        };
      }),
    };
  }, panelTestId);

  assert.ok(result, `${panelTestId} and its game root are present`);
  assert.equal(result.root.smoothing, "none");
  assert.equal(result.root.textRendering, "optimizespeed");
  assert.equal(result.root.fontSynthesis, "none");
  assert.ok(result.text.length > 0, `${panelTestId} contains pixel text`);
  for (const text of result.text) {
    assert.equal(text.fontWeight, "400", `${panelTestId} text is not synthetically bold`);
    assert.match(text.fontFamily, /VT323/i, `${panelTestId} uses VT323`);
    assert.equal(text.filter, "none", `${panelTestId} text has no drop-shadow filter`);
    assert.equal(text.textShadow, "none", `${panelTestId} text has no shadow`);
    assert.equal(text.strokeWidth, "0px", `${panelTestId} text has no stroke`);
    assert.equal(text.opacity, "1", `${panelTestId} text uses solid opacity`);
    assert.equal(text.dimAncestor, false, `${panelTestId} text has no dimmed ancestor`);
    assert.ok(text.fontSize >= 8, `${panelTestId} text remains readable at ${text.fontSize}px`);
  }
}

async function captureDesktopPanel(page: Page, panelTestId: string, filename: string) {
  await page.setViewportSize({ width: 688, height: 844 });
  await delay(100);
  await assertPanelPixelFontsAreCrisp(page, panelTestId);
  await assertPanelUsesPortraitArea(page, panelTestId);
  const metrics = await page.evaluate((panelTestId) => {
    const panel = document.querySelector<HTMLElement>(`[data-testid="${panelTestId}"]`)!;
    const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
    const panelRect = panel.getBoundingClientRect();
    const screenRect = screen.getBoundingClientRect();
    return {
      insideScreen: panelRect.left >= screenRect.left && panelRect.top >= screenRect.top &&
        panelRect.right <= screenRect.right && panelRect.bottom <= screenRect.bottom,
      width: screenRect.width,
    };
  }, panelTestId);
  assert.equal(metrics.insideScreen, true, `${panelTestId} stays inside the 688px desktop game screen`);
  assert.ok(metrics.width > 560, "desktop game screen uses the wide container layout");
  await page.screenshot({ path: filename, fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await delay(100);
}

test(
  "quest ledger and hero panels fit readable phone portrait layouts",
  { timeout: 120_000 },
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
      const screenshots = resolve(process.cwd(), "../../generated-artifacts");
      await mkdir(screenshots, { recursive: true });
      await page.screenshot({
        path: resolve(screenshots, "ui-title-screen-390x844.png"),
        fullPage: false,
      });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      const arrival = page.getByTestId("ashfen-arrival");
      if (await arrival.isVisible().catch(() => false)) {
        const arrivalHud = await page.evaluate(() => ({
          overlayVisibility: getComputedStyle(
            document.querySelector<HTMLElement>(".gui-hud-overlay")!,
          ).visibility,
          arrivalVisible: !!document.querySelector('[data-testid="ashfen-arrival"]'),
        }));
        assert.equal(arrivalHud.arrivalVisible, true);
        assert.equal(arrivalHud.overlayVisibility, "hidden");
        await page.screenshot({
          path: resolve(screenshots, "ui-ashfen-arrival-390x844.png"),
          fullPage: false,
        });
      }
      await openVillageClassSelection(page);
      const classPicker = page.locator(".class-picker");
      await classPicker.waitFor({ state: "visible" });
      const classPickerLayout = await classPicker.evaluate((panel) => {
        const rect = panel.getBoundingClientRect();
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!
          .getBoundingClientRect();
        return {
          position: getComputedStyle(panel).position,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          screenLeft: screen.left,
          screenRight: screen.right,
          screenTop: screen.top,
          screenBottom: screen.bottom,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        };
      });
      assert.equal(classPickerLayout.position, "absolute");
      assert.ok(classPickerLayout.left >= classPickerLayout.screenLeft - 1);
      assert.ok(classPickerLayout.right <= classPickerLayout.screenRight + 1);
      assert.ok(classPickerLayout.top >= classPickerLayout.screenTop);
      assert.ok(classPickerLayout.bottom <= classPickerLayout.screenBottom + 1);
      await page.screenshot({
        path: resolve(screenshots, "ui-class-picker-390x844.png"),
        fullPage: false,
      });
      await page.getByTestId("class-option-warrior").click();
      await page.getByTestId("village-dialogue").getByText(
        "Take these. They'll keep you alive.",
      ).waitFor();
      const portraitLayout = await page.evaluate(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')!;
        const stage = document.querySelector<HTMLElement>('[data-testid="game-stage"]')!;
        const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
        const navigation = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!;
        const controls = document.querySelector<HTMLElement>(".phone-game-controls")!;
        const movement = document.querySelector<HTMLElement>(".phone-game-movement")!;
        const actions = document.querySelector<HTMLElement>(".phone-game-actions")!;
        const hint = document.querySelector<HTMLElement>('[data-testid="rotate-hint"]');
        const footer = document.querySelector<HTMLElement>(".phone-game-footer");
        const status = document.querySelector<HTMLElement>(".gui-hud-status");
        status?.setAttribute("data-village-status", "false");
        const fps = document.querySelector<HTMLElement>(".gui-hud-fps");
        const box = (element: Element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
            width: rect.width, height: rect.height };
        };
        return {
          shell: box(document.querySelector<HTMLElement>(".phone-game-shell")!),
          shellCssHeight: getComputedStyle(document.querySelector<HTMLElement>(".phone-game-shell")!).height,
          shellDisplay: getComputedStyle(document.querySelector<HTMLElement>(".phone-game-shell")!).display,
          controlsFlex: getComputedStyle(controls).flex,
          controlsCssHeight: getComputedStyle(controls).height,
          stageFlex: getComputedStyle(stage).flex,
          screen: box(screen),
          canvas: box(canvas),
          canvasIntrinsicWidth: canvas.width,
          canvasIntrinsicHeight: canvas.height,
          canvasCssRatio: canvas.getBoundingClientRect().width / canvas.getBoundingClientRect().height,
          stage: box(stage),
          frame: box(frame),
          navigation: box(navigation),
          controls: box(controls),
          movement: box(movement),
          actions: box(actions),
          hint: hint ? box(hint) : null,
          footer: footer ? box(footer) : null,
          status: status ? box(status) : null,
          statusCssTop: status ? getComputedStyle(status).top : null,
          statusCssLeft: status ? getComputedStyle(status).left : null,
          statusTextAlign: status ? getComputedStyle(status).textAlign : null,
          villageBannerTop: document.querySelector<HTMLElement>(".gui-hud-village")
            ? getComputedStyle(document.querySelector<HTMLElement>(".gui-hud-village")!).top
            : null,
          fpsDisplay: fps ? getComputedStyle(fps).display : null,
          scrollHeight: document.documentElement.scrollHeight,
          viewportHeight: window.innerHeight,
        };
      });
      assert.ok(portraitLayout.canvasIntrinsicHeight > 160,
        "portrait uses a taller world viewport to reveal more map");
      assert.ok(
        Math.abs(
          portraitLayout.screen.width / portraitLayout.screen.height -
            portraitLayout.canvasIntrinsicWidth / portraitLayout.canvasIntrinsicHeight,
        ) < 0.01,
        "portrait canvas keeps square pixels while showing more vertical world",
      );
      assert.ok(
        Math.abs(
          portraitLayout.canvasCssRatio -
            portraitLayout.canvasIntrinsicWidth / portraitLayout.canvasIntrinsicHeight,
        ) < 0.01,
        "canvas CSS scaling matches its intrinsic pixel aspect",
      );
      assert.ok(
        portraitLayout.navigation.top >= portraitLayout.screen.bottom - 1 &&
          portraitLayout.navigation.bottom <= portraitLayout.frame.bottom + 1,
        `portrait navigation sits directly below the square map: ${JSON.stringify(portraitLayout)}`,
      );
      assert.ok(portraitLayout.controls.top >= portraitLayout.frame.bottom - 1,
        "portrait touch controls sit below the game frame");
      assert.ok(
        Math.abs(portraitLayout.controls.top - portraitLayout.frame.bottom) < 2,
        "portrait controls start directly under the game frame",
      );
      assert.ok(
        portraitLayout.controls.height >= 190 &&
          portraitLayout.controls.height <= portraitLayout.shell.height - portraitLayout.frame.height,
        `portrait controls fit below the game frame without overlapping the footer: ${JSON.stringify({
          controls: portraitLayout.controls,
          shell: portraitLayout.shell,
          shellCssHeight: portraitLayout.shellCssHeight,
          shellDisplay: portraitLayout.shellDisplay,
          controlsFlex: portraitLayout.controlsFlex,
          controlsCssHeight: portraitLayout.controlsCssHeight,
          stageFlex: portraitLayout.stageFlex,
          screen: portraitLayout.screen,
          frame: portraitLayout.frame,
          hint: portraitLayout.hint,
          footer: portraitLayout.footer,
        })}`);
      assert.ok(portraitLayout.movement.bottom <= portraitLayout.controls.bottom + 1);
      assert.ok(portraitLayout.actions.bottom <= portraitLayout.controls.bottom + 1);
      const controlsCenter = (portraitLayout.controls.top + portraitLayout.controls.bottom) / 2;
      assert.ok(
        Math.abs(
          ((portraitLayout.movement.top + portraitLayout.movement.bottom) / 2 - portraitLayout.controls.top) /
            portraitLayout.controls.height - 0.43,
        ) < 0.16,
        "the D-pad is raised into the upper control area",
      );
      assert.ok(
        Math.abs(
          ((portraitLayout.actions.top + portraitLayout.actions.bottom) / 2 - portraitLayout.controls.top) /
            portraitLayout.controls.height - 0.43,
        ) < 0.16,
        "the attack and skills group is raised with the D-pad",
      );
      assert.ok(portraitLayout.hint && portraitLayout.footer);
      assert.ok(portraitLayout.hint.top >= portraitLayout.controls.bottom - 1);
      assert.ok(portraitLayout.controls.bottom <= portraitLayout.hint.top + 1);
      assert.ok(portraitLayout.status);
      assert.ok(
        Number.parseFloat(portraitLayout.statusCssTop ?? "0") >
          portraitLayout.screen.width * (24 / 240) + 2,
        `crypt objective text sits below the HP/MP HUD bars: ${JSON.stringify({
          statusCssTop: portraitLayout.statusCssTop,
          screen: portraitLayout.screen,
        })}`,
      );
      assert.ok(Number.parseFloat(portraitLayout.statusCssLeft ?? "99") < 12,
        "portrait objective shares the left margin of the bars");
      assert.ok(
        portraitLayout.statusTextAlign === "left" || portraitLayout.statusTextAlign === "start",
        `portrait objective uses left/start alignment: ${portraitLayout.statusTextAlign}`,
      );
      assert.ok(
        Number.parseFloat(portraitLayout.villageBannerTop ?? "99") <
          Number.parseFloat(portraitLayout.statusCssTop ?? "0"),
        "the transient area banner stays above the objective line",
      );
      assert.equal(portraitLayout.fpsDisplay, "none", "FPS stays hidden with default settings");
      assert.ok(portraitLayout.scrollHeight <= portraitLayout.viewportHeight,
        "the portrait layout uses the visible screen without page overflow");
      await page.screenshot({
        path: resolve(screenshots, "ui-blacksmith-dialogue-390x844.png"),
        fullPage: false,
      });
      await page.getByTestId("village-dialogue-advance").click();

      const villageChrome = await captureOuterChrome(page);
      for (const [name, box] of Object.entries(villageChrome)) {
        assert.ok(box, `${name} is present in the village`);
        assert.ok(box.width > 0 && box.height > 0, `${name} is visible in the village`);
        assert.notEqual(box.display, "none", `${name} is not hidden`);
        assert.equal(box.visibility, "visible", `${name} is visible`);
      }
      await page.screenshot({
        path: resolve(screenshots, "ui-village-no-panel-390x844.png"),
        fullPage: false,
      });

       const testInventoryItem = await page.evaluate(() => {
         const hero = (window as any).__game.current.hero;
          const item = structuredClone(hero.equip.weapon);
          item.uid = 999999;
         hero.bag = [];
         return item;
       });
        assert.ok(testInventoryItem, "the test character provides an equipped item for the selected-item screenshot");
       await page.getByTestId("inventory-open-button").click();
       const bag = page.getByTestId("inventory-panel");
       await bag.waitFor({ state: "visible" });
       assert.equal(await bag.locator('[data-testid^="inventory-item-"]').count(), 0);
       assert.equal(await bag.getByTestId("inventory-selected-item-name").count(), 0);
       const emptyBagLayout = await bag.evaluate((panel) => {
         const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
          const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
          const frameBox = frame.getBoundingClientRect();
         const panelBox = panel.getBoundingClientRect();
         const emptyDialog = panel.querySelector(".inventory-gba-dialog")!;
          const sortSelect = panel.querySelector<HTMLSelectElement>('[data-testid="inventory-sort"]')!;
          const vitals = panel.querySelector<HTMLElement>('[data-testid="inventory-vitals"]')!;
          const hpText = vitals.children[2]?.querySelector<HTMLElement>("span:last-child");
         return {
            position: getComputedStyle(panel).position,
            overflowY: getComputedStyle(panel).overflowY,
            x: panelBox.left,
            y: panelBox.top,
            right: panelBox.right,
            bottom: panelBox.bottom,
            frameBottom: frameBox.bottom,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
           fits: panel.scrollHeight <= panel.clientHeight + 1,
           emptyDialogHeight: emptyDialog.getBoundingClientRect().height,
           sortFontSize: Number.parseFloat(getComputedStyle(sortSelect).fontSize),
           sortDefaultText: sortSelect.selectedOptions[0]?.textContent?.trim() ?? "",
           visibleSortLabels: panel.querySelectorAll(".inventory-gba-items-panel > div:first-child label > span").length,
            sortSelectRight: sortSelect.getBoundingClientRect().right,
            sortPanelRight: panel.querySelector(".inventory-gba-items-panel")!.getBoundingClientRect().right,
            vitalsHeight: vitals.getBoundingClientRect().height,
            hpText: hpText?.textContent ?? "",
            hpScrollWidth: hpText?.scrollWidth ?? 0,
            hpClientWidth: hpText?.clientWidth ?? 0,
         };
       });
        assert.equal(emptyBagLayout.position, "absolute");
        assert.ok(emptyBagLayout.x >= 0);
        assert.ok(emptyBagLayout.right <= emptyBagLayout.viewportWidth + 1);
        assert.ok(emptyBagLayout.y < emptyBagLayout.frameBottom);
        assert.ok(emptyBagLayout.bottom <= emptyBagLayout.frameBottom + 1);
       assert.ok(emptyBagLayout.fits || emptyBagLayout.overflowY === "auto");
        assert.ok(
          emptyBagLayout.emptyDialogHeight >= 72,
          `portrait compare strip should be at least 72px tall (was ${emptyBagLayout.emptyDialogHeight}px)`,
        );
        assert.equal(emptyBagLayout.sortFontSize, 13);
        assert.equal(emptyBagLayout.sortDefaultText, "SORT");
        assert.equal(emptyBagLayout.visibleSortLabels, 0, "the SORT label is not repeated beside the dropdown");
        assert.ok(emptyBagLayout.sortSelectRight <= emptyBagLayout.sortPanelRight + 1);
        assert.ok(emptyBagLayout.vitalsHeight >= 40);
        assert.match(emptyBagLayout.hpText, /^\d+\/\d+$/);
        assert.ok(emptyBagLayout.hpScrollWidth <= emptyBagLayout.hpClientWidth + 1);
       await page.screenshot({
         path: resolve(screenshots, "ui-inventory-empty-390x844.png"),
         fullPage: false,
       });
       await bag.getByRole("button", { name: "CLOSE" }).click();
       await page.evaluate(
         (item) => { (window as any).__game.current.hero.bag = [item]; },
         testInventoryItem,
       );
       await page.getByTestId("inventory-open-button").click();
       await bag.waitFor({ state: "visible" });
       const firstBagItem = bag.locator('[data-testid^="inventory-item-"]').first();
      await firstBagItem.click();
      await bag.getByTestId("inventory-selected-item-name").waitFor({ state: "visible" });
       const selectedDialogHeight = await bag.locator(".inventory-gba-dialog").evaluate((dialog) =>
         dialog.getBoundingClientRect().height,
       );
        assert.ok(selectedDialogHeight >= 72);
        const selectedComparisonFits = await bag.locator(".inventory-gba-dialog").evaluate((dialog) => {
          const panel = dialog.getBoundingClientRect();
          const required = dialog.querySelectorAll(
            ".inventory-gba-selected-item-name, .inventory-gba-equipped-comparison, .inventory-gba-comparison-stats, .inventory-gba-compare-stat, .inventory-gba-verdict",
          );
          return Array.from(required).every((element) => {
            const box = element.getBoundingClientRect();
            return box.top >= panel.top && box.bottom <= panel.bottom;
          });
        });
        assert.equal(selectedComparisonFits, true, "the selected-item comparison must fit inside its panel");
       assert.equal(await bag.evaluate((panel) =>
         getComputedStyle(panel).position === "absolute" &&
         (panel.scrollHeight <= panel.clientHeight + 1 ||
           getComputedStyle(panel).overflowY === "auto"),
       ), true);
      assert.equal(await page.locator('[aria-label^="Bag capacity"]').count(), 0);
       await assertPanelPixelFontsAreCrisp(page, "inventory-panel");
      assert.deepEqual(await captureOuterChrome(page), villageChrome);
      await assertPanelUsesPortraitArea(page, "inventory-panel");
      await page.screenshot({
        path: resolve(screenshots, "ui-inventory-selected-390x844.png"),
        fullPage: false,
      });
       await captureDesktopPanel(
         page,
         "inventory-panel",
         resolve(screenshots, "ui-inventory-selected-688x844.png"),
       );
      await bag.getByRole("button", { name: "CLOSE" }).click();

      await page.getByTestId("bottom-nav-quests").click();
      const questLog = page.getByTestId("village-quest-log");
      await questLog.waitFor({ state: "visible" });
      const relicQuestText = await page.getByTestId("village-quest-main-relic").innerText();
      assert.equal((relicQuestText.match(/Find an Ancient Relic/g) ?? []).length, 1);
      await page.getByTestId("village-quest-done-toggle").waitFor({ state: "visible" });
      const questLayout = await questLog.evaluate((panel) => {
        const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
        const panelBox = panel.getBoundingClientRect();
        const frameBox = frame.getBoundingClientRect();
        const scroll = panel.querySelector<HTMLElement>('[data-testid="village-quest-scroll"]')!;
        return {
          position: getComputedStyle(panel).position,
          background: getComputedStyle(panel).backgroundColor,
          left: panelBox.left,
          right: panelBox.right,
          top: panelBox.top,
          bottom: panelBox.bottom,
          frameBottom: frameBox.bottom,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          scrollsInside: getComputedStyle(scroll).overflowY === "auto" &&
            scroll.scrollHeight >= scroll.clientHeight,
        };
      });
      assert.equal(questLayout.position, "absolute");
      assert.equal(questLayout.background, "rgb(23, 20, 15)");
      assert.ok(questLayout.left >= 0);
      assert.ok(questLayout.right <= questLayout.viewportWidth + 1);
      assert.ok(questLayout.top < questLayout.frameBottom);
      assert.ok(questLayout.bottom <= questLayout.frameBottom + 1);
       await assertPanelPixelFontsAreCrisp(page, "village-quest-log");
      assert.deepEqual(await captureOuterChrome(page), villageChrome);
      await assertPanelUsesPortraitArea(page, "village-quest-log");
      await page.screenshot({
        path: resolve(screenshots, "ui-quest-ledger-390x844.png"),
        fullPage: false,
      });
      await page.getByTestId("village-quest-close").click();

      await page.evaluate("window.__game.current.hero.statPoints = 9");
      await page.getByTestId("bottom-nav-stats").click();
      const stats = page.getByTestId("hero-stats-panel");
      await stats.waitFor({ state: "visible" });
      await assertPanelInsidePortraitViewports(
        page,
        "hero-stats-panel",
        "hero-stat-row-",
        9.4,
      );
      assert.deepEqual(await captureOuterChrome(page), villageChrome);
      await assertPanelUsesPortraitArea(page, "hero-stats-panel");

      const statsMetrics = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-testid="hero-stats-panel"]')!;
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const header = panel.querySelector("header")!;
        const rows = [...panel.querySelectorAll<HTMLElement>('[data-testid^="hero-stat-row-"]')];
        const summary = panel.querySelector<HTMLElement>('[data-testid="hero-stats-summary"]')!;
        const list = panel.querySelector<HTMLElement>('[data-testid="hero-stats-scroll"]')!;
        const buttons = [...panel.querySelectorAll<HTMLElement>(
          '[data-testid^="stat-add-"], [data-testid^="stat-undo-"]',
        )];
        const label = panel.querySelector<HTMLElement>('[data-testid="hero-stat-label-str"]')!;
        const effect = panel.querySelector<HTMLElement>('[data-testid="hero-stat-effect-str"]')!;
        const done = panel.querySelector<HTMLElement>('[data-testid="hero-stats-done"]')!;
        const summaryLabels = [...summary.querySelectorAll<HTMLElement>("[aria-label]")].map(
          (element) => element.getAttribute("aria-label"),
        );
        return {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          screenWidth: screen.getBoundingClientRect().width,
          panel: {
            left: panel.getBoundingClientRect().left,
            top: panel.getBoundingClientRect().top,
            bottom: panel.getBoundingClientRect().bottom,
            width: panel.getBoundingClientRect().width,
            height: panel.getBoundingClientRect().height,
            position: getComputedStyle(panel).position,
            inset: [panel.offsetTop, panel.offsetLeft],
            background: getComputedStyle(panel).backgroundColor,
            border: getComputedStyle(panel).borderTopWidth,
            padding: panel.style.padding,
            gap: panel.style.gap,
            overflowY: getComputedStyle(panel).overflowY,
            scrollHeight: panel.scrollHeight,
            clientHeight: panel.clientHeight,
          },
          headerHeight: header.getBoundingClientRect().height,
          titleHeight: panel.querySelector<HTMLElement>('header [aria-label="HERO LV 1"]')?.getBoundingClientRect().height,
          badgeTextHeight: panel.querySelector<HTMLElement>('[aria-label="9 POINTS LEFT"]')?.getBoundingClientRect().height,
          badgePadding: panel.querySelector<HTMLElement>('[aria-label="9 points left"]')?.style.padding,
          rowHeights: rows.map((row) => row.getBoundingClientRect().height),
          rowGap: rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom,
          rowPadding: rows[0].style.padding,
          rowBorder: getComputedStyle(rows[0]).borderTopWidth,
          labelHeight: label.getBoundingClientRect().height,
          effectHeight: effect.getBoundingClientRect().height,
          buttonSizes: buttons.map((button) => {
            const rect = button.getBoundingClientRect();
            return [rect.width, rect.height];
          }),
          buttonGap: rows[0].querySelector<HTMLElement>("div.flex.items-center.justify-end")?.style.gap,
          summaryHeight: summary.getBoundingClientRect().height,
          summaryTextHeight: summary.querySelector<HTMLElement>('[aria-label^="HP "]')?.getBoundingClientRect().height,
          summaryRowHeight: summary.style.gridTemplateRows,
          summaryLabels,
          listOverflow: getComputedStyle(list).overflowY,
          listFits: list.scrollHeight <= list.clientHeight + 1,
          doneMarginTop: done.style.marginTop,
          doneTextHeight: done.querySelector<HTMLElement>('[aria-label="DONE"]')?.getBoundingClientRect().height,
          donePadding: done.querySelector<HTMLElement>("span")?.style.padding,
        };
      });
      assert.equal(statsMetrics.panel.position, "absolute");
      assert.ok(statsMetrics.panel.left >= 0);
      assert.ok(Math.abs(statsMetrics.panel.width - statsMetrics.screenWidth) < 1);
      assert.ok(statsMetrics.panel.height > 350);
      assert.ok(statsMetrics.panel.bottom <= statsMetrics.viewportHeight + 1);
      assert.equal(statsMetrics.panel.background, "rgb(23, 20, 15)");
      assert.equal(statsMetrics.panel.border, "2px");
      assert.equal(statsMetrics.panel.padding, "1.2cqw");
      assert.equal(statsMetrics.panel.gap, "0.8cqw");
      assert.equal(statsMetrics.panel.overflowY, "auto");
      assert.ok(statsMetrics.headerHeight >= 42);
      assert.ok((statsMetrics.titleHeight ?? 0) > 8);
      assert.ok((statsMetrics.badgeTextHeight ?? 0) > 8);
      assert.equal(statsMetrics.badgePadding, "0.25cqw 0.75cqw");
      assert.ok(statsMetrics.rowHeights.every((height) => height >= 42));
      assert.ok(statsMetrics.rowGap >= 0);
      assert.equal(statsMetrics.rowPadding, "0.5cqw 1.2cqw");
      assert.equal(statsMetrics.rowBorder, "1px");
      assert.ok(statsMetrics.labelHeight > 8);
      assert.ok(statsMetrics.effectHeight > 8);
      assert.ok(statsMetrics.buttonSizes.every(([width, height]) => width >= 40 && height >= 40));
      assert.equal(statsMetrics.buttonGap, "0.75cqw");
      assert.ok(statsMetrics.summaryHeight >= 34);
      assert.ok((statsMetrics.summaryTextHeight ?? 0) > 8);
      assert.equal(statsMetrics.summaryRowHeight, "repeat(2, 3.8cqw)");
      assert.deepEqual(
        statsMetrics.summaryLabels.map((label) => label?.split(" ")[0]),
        ["HP", "MP", "DMG", "XP"],
      );
      assert.equal(statsMetrics.listOverflow, "auto");
      assert.ok(statsMetrics.listFits, "all four attributes show without scrolling");
      assert.equal(statsMetrics.doneMarginTop, "auto");
      assert.ok((statsMetrics.doneTextHeight ?? 0) > 8);
      assert.equal(statsMetrics.donePadding, "0.6cqw");
      await assertPixelPanelLabelsUseSupportedGlyphs(page, "hero-stats-panel");
      await page.screenshot({
        path: resolve(screenshots, "ui-hero-stats-390x844.png"),
        fullPage: false,
      });
       await assertPanelPixelFontsAreCrisp(page, "hero-stats-panel");
       await captureDesktopPanel(
         page,
         "hero-stats-panel",
         resolve(screenshots, "ui-hero-stats-688x844.png"),
       );

      await page.getByTestId("stat-undo-str").click();
      await page.locator('[data-testid="hero-stats-panel"] [aria-label="4 points left"]')
        .waitFor({ state: "visible" });
      assert.match(
        await page.getByTestId("hero-stat-label-str").getAttribute("aria-label") ?? "",
        /STR\s*17/,
      );
      await page.getByTestId("stat-add-str").click();
      await page.locator('[data-testid="hero-stats-panel"] [aria-label="3 points left"]')
        .waitFor({ state: "visible" });
      assert.match(
        await page.getByTestId("hero-stat-label-str").getAttribute("aria-label") ?? "",
        /STR\s*18/,
      );
      await page.getByTestId("stat-undo-str").click();
      await page.locator('[data-testid="hero-stats-panel"] [aria-label="0 points left"]')
        .waitFor({ state: "visible" });
      assert.match(
        await page.getByTestId("hero-stat-label-str").getAttribute("aria-label") ?? "",
        /STR\s*21/,
      );
      assert.equal(await page.getByTestId("stat-add-str").isDisabled(), true);
      await page.getByTestId("hero-stats-done").click();

      await page.evaluate("window.__game.current.hero.skillPending = 3");
      await page.getByTestId("bottom-nav-skills").click();
      const skills = page.getByTestId("hero-skills-panel");
      await skills.waitFor({ state: "visible" });
      await assertPanelInsidePortraitViewports(
        page,
        "hero-skills-panel",
        "hero-skill-card-",
        22,
      );
      assert.deepEqual(await captureOuterChrome(page), villageChrome);
      await assertPanelUsesPortraitArea(page, "hero-skills-panel");

      const skillMetrics = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-testid="hero-skills-panel"]')!;
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const cards = [...panel.querySelectorAll<HTMLElement>('[data-testid^="hero-skill-card-"]')];
        const list = panel.querySelector<HTMLElement>('[data-testid="hero-skills-scroll"]')!;
        const first = cards[0];
        const icon = first.querySelector<HTMLImageElement>('[data-testid^="hero-skill-icon-"]')!;
        const name = first.querySelector<HTMLElement>('[data-testid^="hero-skill-name-"]')!;
        const description = first.querySelector<HTMLElement>('[data-testid^="hero-skill-description-"]')!;
        const effect = first.querySelector<HTMLElement>('[data-testid^="hero-skill-mp-"]')!;
        const action = first.querySelector<HTMLElement>('[data-testid$="-button"]')!;
        const closeText = panel.querySelector<HTMLElement>('[aria-label="CLOSE"]')!;
        const bars = [...first.querySelectorAll<HTMLElement>(
          '[data-testid^="hero-skill-rank-"] > span',
        )];
        const close = panel.querySelector<HTMLElement>('[data-testid="hero-skills-close"]')!;
        return {
          screenWidth: screen.getBoundingClientRect().width,
          panel: {
            width: panel.getBoundingClientRect().width,
            height: panel.getBoundingClientRect().height,
            position: getComputedStyle(panel).position,
            background: getComputedStyle(panel).backgroundColor,
            border: getComputedStyle(panel).borderTopWidth,
            padding: panel.style.padding,
            gap: panel.style.gap,
            overflowY: getComputedStyle(panel).overflowY,
            scrollHeight: panel.scrollHeight,
            clientHeight: panel.clientHeight,
          },
          headerHeight: panel.querySelector("header")!.getBoundingClientRect().height,
          titleHeight: panel.querySelector<HTMLElement>('header [aria-label="SKILLS"]')?.getBoundingClientRect().height,
          badgeTextHeight: panel.querySelector<HTMLElement>('[aria-label="3 POINTS"]')?.getBoundingClientRect().height,
          badgePadding: panel.querySelector<HTMLElement>('[aria-label="3 skill points"]')?.style.padding,
          cardHeights: cards.map((card) => card.getBoundingClientRect().height),
          cardPadding: first.style.padding,
          cardBorder: getComputedStyle(first).borderTopWidth,
          cardGap: cards[1].getBoundingClientRect().top - cards[0].getBoundingClientRect().bottom,
          icon: {
            size: [icon.getBoundingClientRect().width, icon.getBoundingClientRect().height],
            src: icon.getAttribute("src"),
            naturalSize: [icon.naturalWidth, icon.naturalHeight],
            rendering: getComputedStyle(icon).imageRendering,
          },
          nameHeight: name.getBoundingClientRect().height,
          descriptionHeight: description.getBoundingClientRect().height,
          effectHeight: effect.getBoundingClientRect().height,
          effectText: effect.parentElement?.getAttribute("aria-label"),
          actionFontHeight: action.querySelector<HTMLElement>("[aria-label]")?.getBoundingClientRect().height,
          actionBorder: getComputedStyle(action).borderTopWidth,
          actionPadding: action.style.padding,
          bars: bars.map((bar) => ({
            width: bar.getBoundingClientRect().width,
            height: bar.getBoundingClientRect().height,
          })),
          listOverflow: getComputedStyle(list).overflowY,
          listFits: list.scrollHeight <= list.clientHeight + 1,
          scrollIndicatorVisible: (() => {
            const indicator = panel.querySelector<HTMLElement>('[data-testid="hero-skills-scroll-indicator"]');
            return Boolean(indicator && getComputedStyle(indicator).display !== "none");
          })(),
          closeMarginTop: close.style.marginTop,
          closeTextHeight: closeText.getBoundingClientRect().height,
          closePadding: close.querySelector<HTMLElement>("span")?.style.padding,
          allCardsInside: cards.every((card) => {
            const cardRect = card.getBoundingClientRect();
            return [...card.querySelectorAll<HTMLElement>(
              '[data-testid^="hero-skill-name-"], [data-testid^="hero-skill-description-"], [data-testid^="hero-skill-mp-"], [data-testid^="hero-skill-rank-"], [data-testid$="-button"]',
            )].every((element) => {
              const rect = element.getBoundingClientRect();
              return rect.left >= cardRect.left && rect.right <= cardRect.right &&
                rect.top >= cardRect.top && rect.bottom <= cardRect.bottom;
            });
          }),
          descriptionsFit: cards.every((card) => {
            const description = card.querySelector<HTMLElement>('[data-testid^="hero-skill-description-"]');
            const effect = card.querySelector<HTMLElement>('[data-testid^="hero-skill-effect-"]');
            const box = description?.getBoundingClientRect();
            return !!box && !!effect && box.right <= card.getBoundingClientRect().right &&
              box.bottom <= effect.getBoundingClientRect().top;
          }),
        };
      });
      assert.equal(skillMetrics.panel.position, "absolute");
      assert.ok(skillMetrics.panel.width > 350 && skillMetrics.panel.width <= 390);
      assert.ok(skillMetrics.panel.height > 350);
      assert.equal(skillMetrics.panel.background, "rgb(23, 20, 15)");
      assert.equal(skillMetrics.panel.border, "2px");
      assert.equal(skillMetrics.panel.padding, "1.2cqw");
      assert.equal(skillMetrics.panel.gap, "0.8cqw");
      assert.equal(skillMetrics.panel.overflowY, "auto");
      assert.ok(skillMetrics.headerHeight >= 42);
      assert.ok((skillMetrics.titleHeight ?? 0) > 8);
      assert.ok((skillMetrics.badgeTextHeight ?? 0) > 8);
      assert.equal(skillMetrics.badgePadding, "0.25cqw 0.75cqw");
      assert.ok(skillMetrics.cardHeights.every((height) => height >= 92));
      assert.equal(skillMetrics.cardPadding, "0.75cqw 1.2cqw");
      assert.equal(skillMetrics.cardBorder, "1px");
      assert.ok(skillMetrics.cardGap >= 0);
       assert.ok(skillMetrics.icon.size.every((dimension) => dimension >= 20));
        assert.ok(
          skillMetrics.icon.src?.endsWith("/skill-icons/warrior/icon-skill-whirlwind-tornado.png"),
        );
        assert.ok(skillMetrics.icon.naturalSize.every((dimension) => dimension > 0));
       assert.equal(skillMetrics.icon.rendering, "pixelated");
      assert.ok(skillMetrics.nameHeight > 8);
      assert.ok(skillMetrics.descriptionHeight > 8);
      assert.ok(skillMetrics.effectHeight > 8);
      assert.ok(skillMetrics.effectText?.toUpperCase().includes(" MP - X"));
      assert.ok((skillMetrics.actionFontHeight ?? 0) > 8);
      assert.equal(skillMetrics.actionBorder, "2px");
      assert.equal(skillMetrics.actionPadding, "0.5cqw 1cqw");
      assert.equal(skillMetrics.bars.length, 3);
      assert.ok(skillMetrics.bars.every((bar) => bar.width > 0 && bar.height > 0));
      assert.equal(skillMetrics.listOverflow, "auto");
       assert.ok(
         skillMetrics.listFits || skillMetrics.listOverflow === "auto",
         "skill rows fit or remain scrollable inside the panel at the tested phone size",
       );
        assert.ok(
          skillMetrics.listFits || skillMetrics.scrollIndicatorVisible,
          "a clipped skill list has a visible scroll indicator",
        );
       assert.equal(skillMetrics.closeMarginTop, "auto");
       assert.ok(skillMetrics.closeTextHeight > 8);
      assert.equal(skillMetrics.closePadding, "0.6cqw");
      assert.equal(skillMetrics.allCardsInside, true);
      assert.equal(skillMetrics.descriptionsFit, true, "descriptions stay above their MP/damage line");
      for (const skill of ["whirlwind", "charge", "soulNova"]) {
        await page.getByTestId(`hero-skill-card-${skill}`).waitFor({ state: "visible" });
         const icon = page.getByTestId(`hero-skill-icon-${skill}`);
         await icon.evaluate((image: HTMLImageElement) => image.decode());
         const iconSource = await icon.getAttribute("src");
         const iconWidth = await icon.evaluate((image: HTMLImageElement) => image.naturalWidth);
         if (skill === "whirlwind") {
           assert.match(iconSource ?? "", /^data:image\/svg\+xml,/);
           assert.ok(iconWidth > 0);
         } else {
           assert.equal(iconWidth, 128);
         }
        await page.getByTestId(`skill-${skill}-button`).waitFor({ state: "visible" });
      }
      await page.getByTestId("hero-skills-close").waitFor({ state: "visible" });
      await assertPixelPanelLabelsUseSupportedGlyphs(page, "hero-skills-panel");
      assert.match(
        await page.getByTestId("hero-skill-effect-whirlwind").getAttribute("aria-label") ?? "",
        /x1\.2 DMG/,
      );
      assert.match(
        await page.getByTestId("hero-skill-effect-charge").getAttribute("aria-label") ?? "",
        /x1\.6 DMG/,
      );
      assert.match(
        await page.getByTestId("hero-skill-effect-soulNova").getAttribute("aria-label") ?? "",
        /x1\.9 DMG/,
      );
      await page.screenshot({
        path: resolve(screenshots, "ui-hero-skills-390x844.png"),
        fullPage: false,
      });
      await assertPanelPixelFontsAreCrisp(page, "hero-skills-panel");
      await captureDesktopPanel(
        page,
        "hero-skills-panel",
        resolve(screenshots, "ui-hero-skills-688x844.png"),
      );

      await page.getByTestId("hero-skills-close").click();
      await page.getByTestId("bottom-nav-menu-button").click();
      const optionsPanel = page.getByTestId("options-panel");
      await optionsPanel.waitFor({ state: "visible" });
      assert.equal((await page.getByTestId("options-back").innerText()).trim(), "CLOSE");
      const optionsLayout = await optionsPanel.evaluate((panel) => {
        const rect = panel.getBoundingClientRect();
        const frame = document.querySelector<HTMLElement>(".phone-game-frame")!.getBoundingClientRect();
        return {
          position: getComputedStyle(panel).position,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          frameBottom: frame.bottom,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        };
      });
      assert.equal(optionsLayout.position, "absolute");
      assert.ok(optionsLayout.left >= 0);
      assert.ok(optionsLayout.right <= optionsLayout.viewport.width + 1);
      assert.ok(optionsLayout.top < optionsLayout.frameBottom);
      assert.ok(optionsLayout.bottom <= optionsLayout.frameBottom + 1);
      await page.screenshot({
        path: resolve(screenshots, "ui-options-390x844.png"),
        fullPage: false,
      });
      await page.keyboard.press("Escape");
      await optionsPanel.waitFor({ state: "detached" });

       const iconClassCases = [
         {
           id: "warrior",
            iconDirectory: "warrior/",
            naturalIconSize: 128,
           skills: [
              { id: "whirlwind", icon: "icon-skill-whirlwind-tornado.png", mp: 4 },
             { id: "charge", icon: "icon-skill-charge.png", mp: 5 },
             { id: "soulNova", icon: "icon-skill-soul-nova.png", mp: 8 },
           ],
         },
         {
           id: "ranger",
            iconDirectory: "",
            naturalIconSize: 128,
           skills: [
             { id: "piercingShot", icon: "icon-skill-piercing-shot.png", mp: 3 },
             { id: "evasiveRoll", icon: "icon-skill-evasive-roll.png", mp: 4 },
             { id: "arrowVolley", icon: "icon-skill-arrow-volley.png", mp: 8 },
           ],
         },
         {
           id: "arcanist",
            iconDirectory: "",
          naturalIconSize: 128,
           skills: [
            { id: "fireball", icon: "icon-skill-fireball.png", mp: 5 },
            { id: "blink", icon: "icon-skill-blink-arcanist.png", mp: 6 },
            { id: "graveWave", icon: "icon-skill-grave-wave.png", mp: 7 },
           ],
         },
       ] as const;

       for (const classCase of iconClassCases) {
         const skillIds = classCase.skills.map(({ id }) => id);
         const iconFiles = classCase.skills.map(({ icon }) => icon);
         await page.evaluate(({ classId, skillIds }) => {
           const hero = (window as any).__game.current.hero;
           hero.classId = classId;
           hero.skillRanks = Object.fromEntries(
             skillIds.map((skillId, index) => [skillId, index === 0 ? 1 : 0]),
           );
           hero.skillPending = 3;
           hero.mp = 12;
           hero.cds = [0, 0, 0];
         }, { classId: classCase.id, skillIds });
         await page.getByTestId("bottom-nav-skills").click();
         const classPanel = page.getByTestId("hero-skills-panel");
         await classPanel.waitFor({ state: "visible" });
          await page.waitForFunction(({ files, naturalIconSize, classId, skillIds }) => {
           const icons = [...document.querySelectorAll<HTMLImageElement>(
             '[data-testid^="hero-skill-icon-"]',
           )];
           return icons.length === files.length && icons.every(
              (icon, index) =>
                icon.complete && icon.naturalWidth === naturalIconSize &&
                icon.src.endsWith(`/skill-icons/${files[index]}`),
           );
          }, {
            files: iconFiles.map((file) => `${classCase.iconDirectory}${file}`),
            naturalIconSize: classCase.naturalIconSize,
            classId: classCase.id,
            skillIds,
          });
         const panelIconStyles = await classPanel.locator("img").evaluateAll((images) =>
           images.map((node) => {
             const style = getComputedStyle(node);
             return { filter: style.filter, opacity: style.opacity };
           }),
         );
         assert.deepEqual(panelIconStyles, [
           { filter: "none", opacity: "1" },
           { filter: "grayscale(1)", opacity: "0.35" },
           { filter: "grayscale(1)", opacity: "0.35" },
         ]);
         await page.screenshot({
           path: resolve(screenshots, `skill-panel-${classCase.id}-390x844.png`),
           fullPage: false,
         });
         await page.getByTestId("hero-skills-close").click();

         await page.evaluate(({ classId, skillIds }) => {
           const hero = (window as any).__game.current.hero;
           hero.classId = classId;
           hero.skillRanks = Object.fromEntries(skillIds.map((skillId) => [skillId, 0]));
           hero.skillPending = 1;
           hero.mp = 12;
           hero.cds = [0, 0, 0];
         }, { classId: classCase.id, skillIds });
          await page.getByTestId("bottom-nav-menu-button").click();
         await page.getByRole("button", { name: /CHOOSE SKILLS/ }).click();
         const choiceModal = page.getByTestId("skill-choice-modal");
         await choiceModal.waitFor({ state: "visible" });
         await page.waitForFunction(({ files, naturalIconSize, classId, skillIds }) => {
           const icons = [...document.querySelectorAll<HTMLImageElement>(
             '[data-testid^="skill-choice-icon-"]',
           )];
           return icons.length === files.length && icons.every(
              (icon, index) =>
                icon.complete && icon.naturalWidth === naturalIconSize &&
                icon.src.endsWith(`/skill-icons/${files[index]}`),
           );
          }, {
            files: iconFiles.map((file) => `${classCase.iconDirectory}${file}`),
            naturalIconSize: classCase.naturalIconSize,
           classId: classCase.id,
           skillIds,
          });
         const choiceIconStyles = await choiceModal.locator("img").evaluateAll((images) =>
           images.map((node) => {
             const style = getComputedStyle(node);
             return { filter: style.filter, opacity: style.opacity };
           }),
         );
         assert.ok(choiceIconStyles.every((style) =>
           style.filter === "grayscale(1)" && style.opacity === "0.35"
         ));
         await page.screenshot({
           path: resolve(screenshots, `skill-choice-${classCase.id}-390x844.png`),
           fullPage: false,
         });
         await choiceModal.getByRole("button", { name: "Choose later" }).click();

         await page.evaluate(({ classId, skillIds, firstSkillMp }) => {
           const hero = (window as any).__game.current.hero;
           hero.classId = classId;
           hero.skillRanks = Object.fromEntries(skillIds.map((skillId) => [skillId, 1]));
           hero.skillPending = 0;
           hero.mp = firstSkillMp;
           hero.cds = [0, 0, 120];
         }, {
           classId: classCase.id,
           skillIds,
           firstSkillMp: classCase.skills[0].mp,
         });
         await page.getByTestId("bottom-nav-skills").click();
         await page.getByTestId("hero-skills-panel").waitFor({ state: "visible" });
         await page.getByTestId("hero-skills-close").click();
         const buttonState = await page.evaluate((ids) => ids.map((id) => {
           const icon = document.querySelector<HTMLImageElement>(
             `[data-testid="touch-skill-icon-${id}"]`,
           );
           const button = icon?.closest("button");
           const cost = document.querySelector<HTMLElement>(
             `[data-testid="touch-skill-cost-${id}"]`,
           );
            const ring = button?.querySelector<HTMLImageElement>(".touch-skill-ring");
           const cooldown = document.querySelector<HTMLElement>(
             `[data-testid="touch-skill-cooldown-${id}"]`,
           );
            if (!icon || !button || !cost || !ring) return null;
           const iconStyle = getComputedStyle(icon);
           return {
             opacity: iconStyle.opacity,
             filter: iconStyle.filter,
             cost: cost.textContent,
             costColor: getComputedStyle(cost).color,
              ringSource: ring.src,
              ringSize: [ring.naturalWidth, ring.naturalHeight],
             disabled: button.disabled,
             cooldown: cooldown?.textContent ?? null,
             imageRendering: iconStyle.imageRendering,
           };
         }), skillIds);
         assert.ok(buttonState[0]);
         assert.equal(buttonState[0].opacity, "1");
         assert.equal(buttonState[0].filter, "none");
          assert.equal(buttonState[0].cost, `${classCase.skills[0].mp} MP`);
         assert.notEqual(buttonState[0].costColor, "rgb(224, 90, 90)");
         assert.equal(buttonState[0].disabled, false);
         assert.equal(buttonState[0].cooldown, null);
          assert.ok(buttonState[0].ringSource.includes("atk-button-40.png"));
          assert.deepEqual(buttonState[0].ringSize, [40, 40]);
         assert.equal(buttonState[0].imageRendering, "pixelated");
         assert.equal(buttonState[1]?.opacity, "0.45");
         assert.equal(buttonState[1]?.costColor, "rgb(224, 90, 90)");
         assert.equal(buttonState[1]?.cooldown, null);
         assert.equal(buttonState[2]?.opacity, "1");
         assert.match(buttonState[2]?.cooldown ?? "", /^\d+(\.\d)?s$/);
         assert.equal(buttonState[2]?.imageRendering, "pixelated");
         const touchHitTarget = await page.evaluate((id) => {
           const icon = document.querySelector<HTMLImageElement>(
             `[data-testid="touch-skill-icon-${id}"]`,
           );
           const button = icon?.closest("button");
           if (!button) return null;
           const rect = button.getBoundingClientRect();
           const target = document.elementFromPoint(
             rect.left + rect.width / 2,
             rect.top + rect.height / 2,
           );
           return {
             isButton: target === button,
             touchAction: target ? getComputedStyle(target).touchAction : null,
           };
         }, skillIds[0]);
         assert.deepEqual(touchHitTarget, { isButton: true, touchAction: "none" });
         await page.screenshot({
           path: resolve(screenshots, `skill-buttons-${classCase.id}-states-390x844.png`),
           fullPage: false,
         });

         await page.evaluate(({ classId, skillIds }) => {
           const hero = (window as any).__game.current.hero;
           hero.classId = classId;
           hero.skillRanks = Object.fromEntries(skillIds.map((skillId) => [skillId, 0]));
           hero.skillPending = 0;
           hero.mp = 12;
           hero.cds = [0, 0, 0];
         }, { classId: classCase.id, skillIds });
         await page.getByTestId("bottom-nav-skills").click();
         await page.getByTestId("hero-skills-panel").waitFor({ state: "visible" });
         await page.getByTestId("hero-skills-close").click();
         const lockedButtonState = await page.evaluate((ids) => ids.map((id) => {
           const icon = document.querySelector<HTMLImageElement>(
             `[data-testid="touch-skill-icon-${id}"]`,
           );
           const button = icon?.closest("button");
            const lock = button?.querySelector<HTMLElement>(".touch-skill-lock");
            if (!icon || !button || !lock) return null;
           const style = getComputedStyle(icon);
            const ring = button.querySelector<HTMLElement>(".touch-skill-ring");
            const cost = button.querySelector<HTMLElement>(".touch-skill-cost");
             const lockRect = lock.getBoundingClientRect();
            const ringRect = ring?.getBoundingClientRect();
           return {
             opacity: style.opacity,
             filter: style.filter,
             disabled: button.disabled,
              lockText: lock.textContent,
              lockHasIcon: Boolean(lock.querySelector("svg")),
              ringSource: (ring as HTMLImageElement | null)?.src ?? null,
              lockFitsRing: Boolean(
                ringRect &&
                lockRect.left >= ringRect.left - 0.5 &&
                lockRect.right <= ringRect.right + 0.5 &&
                lockRect.top >= ringRect.top - 0.5 &&
                lockRect.bottom <= ringRect.bottom + 0.5,
              ),
              lockBox: {
                x: lockRect.x,
                y: lockRect.y,
                width: lockRect.width,
                height: lockRect.height,
              },
              ringBox: ringRect ? {
                x: ringRect.x,
                y: ringRect.y,
                width: ringRect.width,
                height: ringRect.height,
              } : null,
              lockCss: {
                 width: getComputedStyle(lock).width,
                 position: getComputedStyle(lock).position,
              },
               costDisplay: cost ? getComputedStyle(cost).display : null,
               costText: cost?.textContent ?? null,
           };
         }), skillIds);
         assert.ok(lockedButtonState.every((state) =>
           state !== null &&
            state.opacity === "0.4" &&
           state.filter === "grayscale(1)" &&
           state.disabled &&
             state.lockText === "" &&
             state.lockHasIcon &&
             state.ringSource?.includes("atk-button-40.png") &&
            state.lockFitsRing &&
             state.costDisplay === "none" &&
             state.costText === ""
          ), `locked skill rendering: ${JSON.stringify(lockedButtonState)}`);
         await page.screenshot({
           path: resolve(screenshots, `skill-buttons-${classCase.id}-locked-390x844.png`),
           fullPage: false,
         });
       }
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
