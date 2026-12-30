import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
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

test("portrait dungeon keeps the area name, MENU, and four navigation icons below the square map", {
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
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    page.on("pageerror", (error) => assert.fail(error.message));
    await page.addInitScript(() => {
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
    const nav = page.getByTestId("game-bottom-navigation");
    await nav.waitFor({ state: "visible" });
    assert.equal(await nav.locator("button:not(.gui-bottom-menu)").count(), 4);
    assert.equal(await nav.getByTestId("bottom-nav-menu-button").isVisible(), true);
    assert.match((await nav.getByTestId("game-location-label").textContent()) ?? "", /ASHFEN/i);
    // Reproduce stale free-position entries without altering the player's save.
    // The portrait strip must stay visible despite these inline transforms.
    await nav.evaluate((element) => {
      for (const button of element.querySelectorAll<HTMLButtonElement>("button")) {
        button.style.translate = "1000px -1000px";
        button.style.scale = "0.2";
        button.style.opacity = "0";
      }
    });
    const villageNav = await nav.evaluate((element) => {
      const navRect = element.getBoundingClientRect();
      const buttons = [...element.querySelectorAll<HTMLButtonElement>(
        'button:not([data-testid="bottom-nav-menu-button"])',
      )];
      return {
        right: navRect.right,
        icons: buttons.map((button) => {
          const rect = button.getBoundingClientRect();
          const icon = button.querySelector<HTMLImageElement>(".gui-bottom-icon")!;
          return {
            label: button.getAttribute("aria-label"),
            left: rect.left,
            right: rect.right,
            centerX: rect.left + rect.width / 2,
            visible: getComputedStyle(button).display !== "none" &&
              getComputedStyle(button).visibility === "visible" &&
              icon.complete && icon.naturalWidth > 0,
          };
        }),
      };
    });
    assert.deepEqual(villageNav.icons.map((icon) => icon.label), ["Quests", "Inventory", "Stats", "Skills"]);
    assert.ok(villageNav.icons.every((icon) => icon.visible), JSON.stringify(villageNav));
    assert.ok(villageNav.icons.at(-1)!.right <= villageNav.right);
    for (let index = 1; index < villageNav.icons.length; index += 1) {
      assert.ok(Math.abs(villageNav.icons[index].centerX - villageNav.icons[index - 1].centerX - 44) <= 1);
    }
    await mkdir("generated-artifacts/navigation-layout", { recursive: true });
    await page.screenshot({ path: "generated-artifacts/navigation-layout/portrait-village.png" });
    await enterD1FromAshfen(page);
    await nav.waitFor({ state: "visible" });
    const metrics = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!;
      const frame = document.querySelector<HTMLElement>(".phone-game-frame")!;
      const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
      const location = nav.querySelector<HTMLElement>('[data-testid="game-location-label"]')!;
      const menu = nav.querySelector<HTMLButtonElement>('[data-testid="bottom-nav-menu-button"]')!;
      const locationRect = location.getBoundingClientRect();
      const buttons = [...nav.querySelectorAll<HTMLButtonElement>(
        'button:not([data-testid="bottom-nav-menu-button"])',
      )];
      const navRect = nav.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      const screenRect = screen.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      return {
        display: getComputedStyle(nav).display,
        visibility: getComputedStyle(nav).visibility,
        opacity: getComputedStyle(nav).opacity,
        nav: { left: navRect.left, right: navRect.right, top: navRect.top, bottom: navRect.bottom, width: navRect.width, height: navRect.height },
        frame: { left: frameRect.left, right: frameRect.right, top: frameRect.top, bottom: frameRect.bottom, width: frameRect.width, height: frameRect.height },
        screen: { left: screenRect.left, right: screenRect.right, top: screenRect.top, bottom: screenRect.bottom, width: screenRect.width, height: screenRect.height },
        location: location.textContent?.trim() ?? "",
        locationBounds: { left: locationRect.left, right: locationRect.right },
        menu: { left: menuRect.left, right: menuRect.right, top: menuRect.top, bottom: menuRect.bottom, width: menuRect.width, height: menuRect.height },
        icons: buttons.map((button) => {
          const buttonRect = button.getBoundingClientRect();
          const surface = button.querySelector<HTMLElement>(".gui-bottom-tab")!;
          const icon = button.querySelector<HTMLImageElement>(".gui-bottom-icon")!;
          const style = getComputedStyle(surface);
          return {
            left: buttonRect.left, right: buttonRect.right,
            top: buttonRect.top, bottom: buttonRect.bottom,
            width: buttonRect.width, height: buttonRect.height,
            centerX: buttonRect.left + buttonRect.width / 2,
            visible: getComputedStyle(button).display !== "none" &&
              getComputedStyle(button).visibility === "visible" &&
              getComputedStyle(icon).display !== "none" &&
              icon.getBoundingClientRect().width >= 20 &&
              icon.getBoundingClientRect().height >= 20 &&
              icon.complete && icon.naturalWidth > 0,
            ringBackground: style.backgroundImage.includes("skill-ring-24.png"),
          };
        }),
      };
    });

    assert.equal(metrics.display, "flex");
    assert.equal(metrics.visibility, "visible");
    assert.equal(metrics.opacity, "1");
    assert.match(metrics.location, /CRYPT D1/i);
    assert.ok(Math.abs(metrics.screen.width - metrics.screen.height) < 1);
    assert.ok(Math.abs(metrics.nav.top - metrics.screen.bottom) < 1, JSON.stringify(metrics));
    assert.ok(metrics.nav.left >= metrics.frame.left);
    assert.ok(metrics.nav.right <= metrics.frame.right);
    assert.ok(metrics.nav.bottom <= metrics.frame.bottom);
    assert.equal(metrics.icons.length, 4);
    assert.ok(metrics.menu.left < metrics.locationBounds.left, "MENU sits at the left edge of the navigation row");
    assert.ok(metrics.locationBounds.right <= metrics.icons[0].left + 1, "area name stays between MENU and the four icons");
    for (const control of [metrics.menu, ...metrics.icons]) {
      assert.ok(control.width > 0 && control.height > 0);
      assert.ok(control.left >= metrics.nav.left);
      assert.ok(control.right <= metrics.nav.right);
      assert.ok(control.top >= metrics.nav.top);
      assert.ok(control.bottom <= metrics.nav.bottom);
    }
    for (const [index, icon] of metrics.icons.entries()) {
      assert.ok(icon.visible, `portrait navigation icon ${index + 1} visibly loads`);
      assert.ok(icon.ringBackground, `portrait navigation icon ${index + 1} has a visible ring`);
      if (index > 0) {
        assert.ok(Math.abs(icon.centerX - metrics.icons[index - 1].centerX - 44) <= 1);
      }
    }
    assert.ok(Math.abs(metrics.nav.right - metrics.icons.at(-1)!.right - 6) <= 1);
    const screenshotDir = "generated-artifacts/navigation-layout";
    await mkdir(screenshotDir, { recursive: true });
    await page.screenshot({ path: `${screenshotDir}/portrait-dungeon.png` });

    for (const viewport of [
      { width: 844, height: 390 },
      { width: 780, height: 290 },
      { width: 932, height: 430 },
    ]) {
      await page.setViewportSize(viewport);
      await page.locator(".landscape-panel-icons").waitFor({ state: "visible" });
      await delay(300);
      const geometry = await page.evaluate(() => {
        const map = document.querySelector<HTMLElement>(".landscape-minimap-canvas");
        const minimapStyle = map?.style;
        const minimapLeft = Number.parseFloat(minimapStyle?.left ?? "");
        const minimapTop = Number.parseFloat(minimapStyle?.top ?? "");
        const minimapWidth = Number.parseFloat(minimapStyle?.width ?? "");
        const minimapHeight = Number.parseFloat(minimapStyle?.height ?? "");
        const minimap = [minimapLeft, minimapTop, minimapWidth, minimapHeight].every(Number.isFinite)
          ? {
            left: minimapLeft,
            right: minimapLeft + minimapWidth,
            top: minimapTop,
            bottom: minimapTop + minimapHeight,
          }
          : null;
        const attack = document.querySelector<HTMLElement>(
          ".phone-game-controls .touch-control-attack",
        )?.getBoundingClientRect();
        const icons = [...document.querySelectorAll<HTMLButtonElement>(
          ".landscape-panel-icons > button",
        )].map((button) => {
          const rect = button.getBoundingClientRect();
          return {
            left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
            centerX: rect.left + rect.width / 2,
            receivesPointer: button.contains(document.elementFromPoint(
              rect.left + rect.width / 2, rect.top + rect.height / 2,
            )),
          };
        });
        return {
          minimap,
          attack: attack && { left: attack.left, right: attack.right, width: attack.width, centerX: attack.left + attack.width / 2 },
          icons,
        };
      });
      assert.equal(geometry.icons.length, 4);
      assert.ok(geometry.minimap, "minimap remains visible");
      assert.ok(geometry.attack, "ATK control remains visible");
      const unit = viewport.height / 200;
      for (const [index, icon] of geometry.icons.entries()) {
        assert.ok(icon.receivesPointer, "all four icons are exposed above the map");
        assert.ok(icon.left >= 8 && icon.right <= viewport.width - 8, JSON.stringify(geometry));
        assert.ok(icon.top >= 0 && icon.bottom <= viewport.height);
        assert.ok(Math.abs(icon.left - (viewport.width - [68, 54, 40, 26][index] * unit)) <= 1);
        assert.ok(Math.abs(icon.right - icon.left - 12 * unit) <= 1);
        assert.ok(Math.abs(icon.top - 8 * unit) <= 1);
        assert.ok(Math.abs(icon.bottom - icon.top - 12 * unit) <= 1);
        if (index === geometry.icons.length - 1) {
          assert.ok(
            Math.abs(viewport.width - icon.right - 14 * unit) <= 1,
            JSON.stringify({ viewport, icon, unit, geometry }),
          );
        }
        if (index > 0) {
          assert.ok(Math.abs(icon.centerX - geometry.icons[index - 1].centerX - 14 * unit) <= 1);
        }
        const minimap = geometry.minimap!;
        assert.ok(
          icon.right <= minimap.left || icon.left >= minimap.right ||
            icon.bottom <= minimap.top || icon.top >= minimap.bottom,
          "navigation icons stay clear of the minimap",
        );
      }
      assert.ok(Math.abs(
        geometry.icons.at(-1)!.right - geometry.attack.right,
      ) <= 1, "landscape icon row aligns with the ATK button's right edge");
      await page.screenshot({ path: `${screenshotDir}/landscape-${viewport.width}x${viewport.height}.png` });
    }
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
