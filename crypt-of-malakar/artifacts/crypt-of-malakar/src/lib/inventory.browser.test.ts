import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type CDPSession } from "playwright-core";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";

async function getFreePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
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
      const response = await fetch(url);
      if (response.ok) return { server, url };
    } catch {
      // Wait for Vite to open its port.
    }
    await delay(100);
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not become ready.\n${output}`);
}

test(
  "portrait inventory fits the 6-by-4 grid and keeps compare, equip, and sell working",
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
      const context = await browser.newContext({
        viewport: { width: 320, height: 820 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const cdp: CDPSession = await context.newCDPSession(page);
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.addInitScript(() => {
        const audioConstructor = (window as any).AudioContext;
        const gains: GainNode[] = [];
        if (audioConstructor) {
          const createGain = audioConstructor.prototype.createGain;
          audioConstructor.prototype.createGain = function (this: AudioContext) {
            const gain = createGain.call(this);
            gains.push(gain);
            return gain;
          };
        }
        (window as any).__audioGains = gains;
      });
      await page.addInitScript(() => {
        const key = "gba-diablo-settings-v1";
        const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
        localStorage.setItem(key, JSON.stringify({ ...settings, storyIntro: false }));
      });

      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "OPTIONS" }).click();
      const musicVolume = page.getByRole("button", { name: /music volume/i });
      const sfxVolume = page.getByRole("button", { name: /sound effects volume/i });
      const volumeAnnouncement = page.getByTestId("audio-volume-announcement");
      assert.equal(
        await musicVolume.getAttribute("aria-label"),
        "Music volume, level 5 of 8. Use the left and right arrow keys to adjust.",
      );
      assert.equal(
        await sfxVolume.getAttribute("aria-label"),
        "Sound effects volume, level 5 of 8. Use the left and right arrow keys to adjust.",
      );
      await musicVolume.click();
      assert.equal(
        (await volumeAnnouncement.textContent())?.trim(),
        "Music volume level 6 of 8.",
      );
      assert.equal(
        await musicVolume.evaluate((button) => document.activeElement === button),
        true,
        "announcing the music level should not move focus",
      );
      assert.match(await musicVolume.getAttribute("aria-label") ?? "", /level 6 of 8/);
      await musicVolume.click();
      assert.equal(
        (await volumeAnnouncement.textContent())?.trim(),
        "Music volume level 7 of 8.",
      );
      await sfxVolume.click();
      assert.equal(
        (await volumeAnnouncement.textContent())?.trim(),
        "Sound effects volume level 6 of 8.",
      );
      assert.equal(
        await sfxVolume.evaluate((button) => document.activeElement === button),
        true,
        "announcing the sound-effects level should not move focus",
      );
      assert.deepEqual(
        await page.evaluate(() => {
          const settings = JSON.parse(localStorage.getItem("gba-diablo-settings-v1")!);
          return { musicVolume: settings.musicVolume, sfxVolume: settings.sfxVolume };
        }),
        { musicVolume: 7, sfxVolume: 6 },
        "the two volume controls should save distinct values",
      );
      await page.getByTestId("options-back").click();
      await page.reload({ waitUntil: "networkidle" });
      assert.deepEqual(
        await page.evaluate(() => {
          const settings = JSON.parse(localStorage.getItem("gba-diablo-settings-v1")!);
          return { musicVolume: settings.musicVolume, sfxVolume: settings.sfxVolume };
        }),
        { musicVolume: 7, sfxVolume: 6 },
        "the separate volume levels should persist after reloading",
      );
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      const backgroundMusic = page.locator('audio[data-testid="crypt-background-music"]');
      await backgroundMusic.waitFor({ state: "attached" });
      const musicElementSettings = await backgroundMusic.evaluate((element: HTMLAudioElement) => ({
          preload: element.preload,
          loop: element.loop,
          volume: element.volume,
          source: new URL(element.src).pathname,
      }));
      assert.deepEqual(
        { ...musicElementSettings, volume: undefined },
        { preload: "metadata", loop: true, volume: undefined, source: "/crypt-theme.mp3" },
        "music should stream from the public file only after a title-screen gesture",
      );
      assert.ok(
        Math.abs(musicElementSettings.volume - 0.35) < 0.001,
        "MP3 volume should follow the saved music volume",
      );
      await page.waitForFunction(() => (window as any).__audioGains.length >= 2);
      const audioGainLevels = await page.evaluate(() =>
        (window as any).__audioGains.slice(0, 2).map((gain: GainNode) => gain.gain.value),
      );
      assert.ok(Math.abs(audioGainLevels[0] - 0.245) < 0.001, "music gain should follow music volume");
      assert.ok(Math.abs(audioGainLevels[1] - 0.45) < 0.001, "effect gain should follow SFX volume");
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.equip = {
          weapon: {
            uid: 901,
            slot: "weapon",
            name: "Old Iron Blade",
            base: "Iron Blade",
            rarity: "common",
            atk: 2,
            def: 3,
            hp: 0,
          },
          armor: {
            uid: 906,
            slot: "armor",
            name: "Old Bark Armor",
            base: "Bark Armor",
            rarity: "common",
            atk: 0,
            def: 5,
            hp: 4,
          },
          helmet: null,
        };
        hero.bag = [
          {
            uid: 904,
            slot: "helmet",
            name: "Dustbound Hood",
            base: "Leather Hood",
            rarity: "common",
            atk: 0,
            def: 2,
            hp: 0,
          },
          {
            uid: 902,
            slot: "weapon",
            name: "Gravesong Falchion",
            base: "Falchion",
            rarity: "rare",
            atk: 8,
            def: 0,
            hp: 4,
          },
          {
            uid: 903,
            slot: "armor",
            name: "Crypt-Warden Plate",
            base: "Crypt Plate",
            rarity: "epic",
            atk: 0,
            def: 9,
            hp: 14,
          },
          {
            uid: 905,
            slot: "weapon",
            name: "Starfall Edge",
            base: "Starfall Blade",
            rarity: "magic",
            atk: 1,
            def: 2,
            hp: 0,
          },
        ];
        hero.gold = 410;
      });

      const inventoryButton = page.getByTestId("inventory-open-button");
      await page.evaluate(() => {
        (window as any).__game.current.hero.skillPending = 1;
      });
      await page.waitForFunction(() => {
        const button = document.querySelector(
          '[data-testid="inventory-open-button"]',
        ) as HTMLButtonElement | null;
        return Boolean(button && !button.disabled);
      });
      assert.equal(
        await inventoryButton.isVisible(),
        true,
        "the inventory shortcut should remain available while skill choices are queued",
      );
      assert.equal(await inventoryButton.isDisabled(), false);
      assert.match(
        await inventoryButton.getAttribute("aria-label") ?? "",
        /^Inventory$/,
        "the icon-only inventory button keeps its requested accessible name",
      );
      assert.equal(
        await page.getByRole("button", { name: /^GEAR/ }).count(),
        0,
        "the old duplicate GEAR shortcut should not remain",
      );
      await inventoryButton.click();
      const inventory = page.getByTestId("inventory-panel");
      await inventory.waitFor({ state: "visible" });
      const uploadedArt = await page.evaluate(async () => {
        const artPath = "/src/lib/itemArt.ts";
        const catalogPath = "/src/lib/playerClasses.ts";
        const objectPath = "/src/lib/render/objects.ts";
        const art = await import(/* @vite-ignore */ artPath);
        const catalog = await import(/* @vite-ignore */ catalogPath);
        const objects = await import(/* @vite-ignore */ objectPath);
        const canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext("2d")!;
        const delayedItem = {
          classId: "arcanist", slot: "weapon", base: "Sunfire Staff",
          name: "Sunfire Staff", rarity: "epic",
        };
        const drop = { kind: "item", item: delayedItem, x: 16, y: 16, bob: 0 };
        objects.drawLoot(ctx, drop, 0);
        const fallback = canvas.toDataURL();
        await art.whenItemArtReady(delayedItem);
        ctx.clearRect(0, 0, 32, 32);
        objects.drawLoot(ctx, drop, 0);
        const updatedGroundCache = canvas.toDataURL() !== fallback;

        let drawn = 0;
        let expectedDrawn = 0;
        for (const classId of catalog.PLAYER_CLASS_IDS) {
          for (const area of ["crypt", "wilds"]) {
            for (const slot of ["weapon", "armor", "helmet"]) {
              for (const base of catalog.PLAYER_CLASSES[classId].gear[area][slot]) {
                expectedDrawn += 1;
                const item = { classId, slot, base, name: base };
                if (!await art.whenItemArtReady(item)) throw new Error(`Missing art: ${base}`);
                ctx.clearRect(0, 0, 32, 32);
                if (art.drawItemSheetArt(ctx, item, 0, 0, 32)) drawn += 1;
                const pixels = ctx.getImageData(0, 0, 32, 32).data;
                let visible = 0;
                for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) visible += 1;
                if (!visible || visible === 1024) throw new Error(`Invalid transparency: ${base}`);
              }
            }
          }
        }
        // The public pickup sheet must also load without the JPG's checkerboard.
        const pickup = new Image();
        pickup.src = "/items/pickups.png";
        await pickup.decode();
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(pickup, 0, 0, 32, 32, 0, 0, 32, 32);
        const pickupCornerAlpha = ctx.getImageData(0, 0, 1, 1).data[3];
        return { drawn, expectedDrawn, updatedGroundCache, pickupCornerAlpha };
      });
      assert.equal(
        uploadedArt.drawn,
        uploadedArt.expectedDrawn,
        "all current loot bases have drawable item art",
      );
      assert.ok(uploadedArt.drawn > 0);
      assert.equal(uploadedArt.updatedGroundCache, true);
      assert.equal(uploadedArt.pickupCornerAlpha, 0);
      assert.equal(
        await inventory.locator(".inventory-gba-title").getByText("BAG", { exact: true }).count(),
        1,
        "keep the compact BAG title while the HUD entry point is INVENTORY",
      );
      const autoSellToggle = inventory.getByRole("button", { name: "AUTO-SELL: ON" });
      assert.equal(await autoSellToggle.isVisible(), true);
      assert.equal(await inventory.getByRole("button", { name: /MUSIC:/ }).count(), 0);
      assert.equal(await inventory.getByRole("button", { name: /SOUND:/ }).count(), 0);
      const enabledToggleColor = await autoSellToggle.evaluate((element) =>
        getComputedStyle(element).color);
      assert.deepEqual(
        enabledToggleColor,
        "rgb(124, 224, 106)",
        "the relevant bag toggle uses green text when enabled",
      );
      await autoSellToggle.click();
      assert.equal(await inventory.getByRole("button", { name: "AUTO-SELL: OFF" }).isVisible(), true);
      const disabledToggleColor = await inventory.getByRole("button", { name: "AUTO-SELL: OFF" })
        .evaluate((element) => getComputedStyle(element).color);
      assert.deepEqual(
        disabledToggleColor,
        "rgb(157, 140, 115)",
        "the bag toggle uses muted text when disabled",
      );
      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await page.getByTestId("bottom-nav-menu-button").click();
      const options = page.getByTestId("options-panel");
      await options.waitFor({ state: "visible" });
      await options.locator('[data-option-index="0"]').waitFor({ state: "visible" });
      await options.locator('[data-option-index="1"]').waitFor({ state: "visible" });
      await options.locator('[data-option-index="0"]').click();
      await options.locator('[data-option-index="1"]').click();
      await page.getByTestId("options-back").click();
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(
        await page.evaluate(() => {
          const settings = JSON.parse(localStorage.getItem("gba-diablo-settings-v1")!);
          return { music: settings.music, sfx: settings.sfx };
        }),
        { music: false, sfx: false },
        "music and sound preferences should persist independently",
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem("crypt-of-malakar-auto-sell-v1")),
        "false",
      );
      const visualChrome = await inventory.evaluate((panel) => {
        const title = panel.querySelector(".inventory-gba-title") as HTMLElement;
        const icon = panel.querySelector('[data-testid="inventory-item-902"] canvas') as HTMLElement;
        return {
          shellBackgroundImage: getComputedStyle(panel).backgroundImage,
          titleBackgroundImage: getComputedStyle(title).backgroundImage,
          titleBorderRadius: getComputedStyle(title).borderRadius,
          titleBoxShadow: getComputedStyle(title).boxShadow,
          iconFilter: getComputedStyle(icon).filter,
          iconAnimation: getComputedStyle(icon).animationName,
        };
      });
      assert.equal(visualChrome.shellBackgroundImage, "none");
      assert.equal(visualChrome.titleBackgroundImage, "none");
      assert.equal(visualChrome.titleBorderRadius, "0px");
      assert.equal(visualChrome.titleBoxShadow, "none");
      assert.equal(visualChrome.iconFilter, "none");
      assert.equal(visualChrome.iconAnimation, "none");
      assert.equal(
        await inventory.locator(".inventory-gba-health-segments").count(),
        0,
        "the old segmented HP bar should not render in the redesigned bag",
      );
      assert.match(await inventory.innerText(), /BAG/);
      assert.equal(await inventory.getByTestId("inventory-gold").innerText(), "410G");
      const initialLayout = await inventory.evaluate((panel) => {
        const grid = panel.querySelector('[aria-label="Backpack items"]')!;
        const equipment = panel.querySelector(".inventory-gba-equipment")!;
        const sell = equipment.querySelector('[data-drop="sell"]')!;
        const sellBox = sell.getBoundingClientRect();
        const equipmentBox = equipment.getBoundingClientRect();
        const selectedSlot = panel.querySelector('[data-drop="bag"][data-idx="1"]')!;
        const selectedIcon = panel.querySelector('[data-testid="inventory-item-902"] canvas')!;
        const selectedSlotBox = selectedSlot.getBoundingClientRect();
        const selectedIconBox = selectedIcon.getBoundingClientRect();
        const selectedIconCanvas = selectedIcon as HTMLCanvasElement;
        const equipmentCards = Array.from(
          equipment.querySelectorAll(".inventory-gba-equipment-slot"),
        ) as HTMLElement[];
        const equippedCopy = equipment.querySelector(".inventory-gba-equipped-copy")!;
        const equippedLabel = equipment.querySelector(".inventory-gba-equipped-label")!;
        const equippedItemName = equipment.querySelector(".inventory-gba-equipped-name")!;
        const emptyHelmet = equipment.querySelector('[data-drop="helmet"]') as HTMLElement;
        const emptyHelmetLabel = emptyHelmet.querySelector(".inventory-gba-equipped-label")!;
        const emptyHelmetName = emptyHelmet.querySelector(".inventory-gba-empty-name")!;
        const vitalsValue = equipment.querySelector(".inventory-gba-vitals")!;
        const healthSegments = equipment.querySelector(".inventory-gba-health-segments")!;
        const cardRects = [equippedLabel, equippedItemName].map((element) =>
          element.getBoundingClientRect(),
        );
        const emptyCardRects = [emptyHelmetLabel, emptyHelmetName].map((element) =>
          element.getBoundingClientRect(),
        );
        const cardBox = equipmentCards[0].getBoundingClientRect();
        const copyBox = equippedCopy.getBoundingClientRect();
        const iconBox = equipment.querySelector(".inventory-gba-equipped-icon")!.getBoundingClientRect();
        const emptyIcon = emptyHelmet.querySelector(".inventory-gba-empty-glyph");
        if (!sell || !grid || !panel) {
          throw new Error("Inventory layout is missing the sell area, grid, or panel.");
        }
        const sellStyle = window.getComputedStyle(sell);
        const gridStyle = window.getComputedStyle(grid);
        const panelStyle = window.getComputedStyle(panel);
        const bagSlots = Array.from(panel.querySelectorAll(".inventory-gba-grid .inventory-gba-slot"));
        const bagSlotBoxes = bagSlots.map((slot) => slot.getBoundingClientRect());
        const iconPixels = selectedIconCanvas
          .getContext("2d")!
          .getImageData(0, 0, selectedIconCanvas.width, selectedIconCanvas.height).data;
        let iconLeft = selectedIconCanvas.width;
        let iconTop = selectedIconCanvas.height;
        let iconRight = -1;
        let iconBottom = -1;
        for (let y = 0; y < selectedIconCanvas.height; y += 1) {
          for (let x = 0; x < selectedIconCanvas.width; x += 1) {
            if (iconPixels[(y * selectedIconCanvas.width + x) * 4 + 3] === 0) continue;
            iconLeft = Math.min(iconLeft, x);
            iconTop = Math.min(iconTop, y);
            iconRight = Math.max(iconRight, x);
            iconBottom = Math.max(iconBottom, y);
          }
        }
        const equippedName = equippedItemName;
        const statTag = panel.querySelector(".inventory-gba-stat-tag")!;
        const itemArtTagOverlaps: Array<{
          art: DOMRect;
          badge: DOMRect;
          canvas: DOMRect;
          artContainer: DOMRect;
          slot: DOMRect;
        }> = [];
        const itemArtTagsStaySeparate = Array.from(
          panel.querySelectorAll(".inventory-gba-grid [data-testid^='inventory-item-']"),
        ).every((slot) => {
          const canvas = slot.querySelector("canvas");
          const tag = slot.querySelector(".inventory-gba-stat-tag");
          if (!canvas || !tag) return true;
          const context = canvas.getContext("2d");
          if (!context) return false;
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let minX = canvas.width;
          let minY = canvas.height;
          let maxX = -1;
          let maxY = -1;
          for (let y = 0; y < canvas.height; y += 1) {
            for (let x = 0; x < canvas.width; x += 1) {
              if (pixels[(y * canvas.width + x) * 4 + 3] <= 12) continue;
              minX = Math.min(minX, x);
              minY = Math.min(minY, y);
              maxX = Math.max(maxX, x);
              maxY = Math.max(maxY, y);
            }
          }
          if (maxX < minX || maxY < minY) return true;
          const canvasBox = canvas.getBoundingClientRect();
          const art = {
            left: canvasBox.left + (minX / canvas.width) * canvasBox.width,
            top: canvasBox.top + (minY / canvas.height) * canvasBox.height,
            right: canvasBox.left + ((maxX + 1) / canvas.width) * canvasBox.width,
            bottom: canvasBox.top + ((maxY + 1) / canvas.height) * canvasBox.height,
          };
          const badge = tag.getBoundingClientRect();
          const separated = art.bottom <= badge.top + 0.5
            || art.right <= badge.left + 0.5
            || art.left >= badge.right - 0.5
            || art.top >= badge.bottom - 0.5;
          if (!separated) {
            itemArtTagOverlaps.push({
              art: new DOMRect(art.left, art.top, art.right - art.left, art.bottom - art.top),
              badge,
              canvas: canvasBox,
              artContainer: slot.querySelector(".inventory-gba-slot-art")!.getBoundingClientRect(),
              slot: slot.getBoundingClientRect(),
            });
          }
          return separated;
        });
        const gridBox = grid.getBoundingClientRect();
        const panelBox = panel.getBoundingClientRect();
        const screenWidth = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!
          .getBoundingClientRect().width;
        const columnsBox = panel.querySelector(".inventory-gba-columns")!.getBoundingClientRect();
        const toggleButtons = Array.from(
          panel.querySelectorAll(".inventory-gba-toggle-group button"),
        ) as HTMLElement[];
        const toggleGroupBox = panel.querySelector(".inventory-gba-toggle-group")!.getBoundingClientRect();
        const closeButtonBox = panel.querySelector(".inventory-gba-toggle-group + button")!.getBoundingClientRect();
        const goldBox = panel.querySelector('[data-testid="inventory-gold"]')!.getBoundingClientRect();
        return {
          panelWidth: panelBox.width,
          screenWidth,
          columns: gridStyle.gridTemplateColumns.split(" ").length,
          slotCount: panel.querySelectorAll('[data-drop="bag"]').length,
          equipmentCardCount: equipmentCards.length,
          fitsWithoutScrolling: panel.scrollHeight <= panel.clientHeight + 1,
          panelOverflowY: panelStyle.overflowY,
          equipmentContentFits: equipment.scrollHeight <= equipment.clientHeight + 1,
          sellFitsInsideEquipment:
            sellBox.top >= equipmentBox.top - 1 && sellBox.bottom <= equipmentBox.bottom + 1,
          gridFitsInsidePanel:
            gridBox.top >= panelBox.top - 1 && gridBox.bottom <= panelBox.bottom + 1,
          rows: gridStyle.gridTemplateRows.split(" ").length,
          equipmentPanelRatio: equipmentBox.width / columnsBox.width,
          panelClientHeight: panel.clientHeight,
          panelScrollHeight: panel.scrollHeight,
          equipmentClientHeight: equipment.clientHeight,
          equipmentScrollHeight: equipment.scrollHeight,
          cellWidth: panel.querySelector('[data-drop="bag"]')!.getBoundingClientRect().width,
          cellHeight: panel.querySelector('[data-drop="bag"]')!.getBoundingClientRect().height,
          gridHeight: gridBox.height,
          itemsPanelHeight: panel.querySelector(".inventory-gba-items-panel")!.getBoundingClientRect().height,
          cellSquareRatio: bagSlotBoxes[0].width / bagSlotBoxes[0].height,
          cellsStayInsideGrid: bagSlotBoxes.every(
            (box) =>
              box.left >= gridBox.left - 1 &&
              box.right <= gridBox.right + 1 &&
              box.top >= gridBox.top - 1 &&
              box.bottom <= gridBox.bottom + 1,
          ),
          cardsHaveReadableSeparateLines:
            cardRects[0].bottom <= cardRects[1].top + 1 &&
            cardRects.every(
              (box) =>
                box.left >= cardBox.left - 1 &&
                box.right <= cardBox.right + 1 &&
                box.top >= cardBox.top - 1 &&
                box.bottom <= cardBox.bottom + 1,
            ),
          cardLineRects: cardRects.map(({ top, bottom, left, right }) => ({ top, bottom, left, right })),
          cardBoundingBox: {
            top: cardBox.top,
            bottom: cardBox.bottom,
            height: cardBox.height,
          },
          compactCardTextFits:
            cardRects[0].bottom <= cardRects[1].top + 1 &&
            cardRects.every(
              (box) =>
                box.left >= cardBox.left - 1 &&
                box.right <= cardBox.right + 1 &&
                box.top >= cardBox.top - 1 &&
                box.bottom <= cardBox.bottom + 1,
            ),
          emptyCardTextFits:
            emptyCardRects[0].bottom <= emptyCardRects[1].top + 1 &&
            emptyCardRects.every(
              (box) =>
                box.left >= emptyHelmet.getBoundingClientRect().left - 1 &&
                box.right <= emptyHelmet.getBoundingClientRect().right + 1 &&
                box.top >= emptyHelmet.getBoundingClientRect().top - 1 &&
                box.bottom <= emptyHelmet.getBoundingClientRect().bottom + 1,
            ),
          emptyHelmetLabel: emptyHelmetLabel.textContent?.trim(),
          emptyHelmetName: emptyHelmetName.textContent?.trim(),
          emptyHelmetHasStats: Boolean(emptyHelmet.querySelector(".inventory-gba-equipped-stats")),
          emptyHelmetHasSilhouette: Boolean(emptyIcon),
          emptyCardLineRects: emptyCardRects.map(({ top, bottom, left, right }) => ({ top, bottom, left, right })),
          emptyHelmetBox: (() => {
            const { top, bottom, left, right } = emptyHelmet.getBoundingClientRect();
            return { top, bottom, left, right };
          })(),
          titleControlsHaveClearSpacing:
            toggleGroupBox.right <= closeButtonBox.left - 5 &&
            goldBox.left - closeButtonBox.right >= 5.5 &&
            goldBox.right <= panel.getBoundingClientRect().right + 1,
          titleControlGaps: {
            toggleToClose: closeButtonBox.left - toggleGroupBox.right,
            closeToGold: goldBox.left - closeButtonBox.right,
          },
          titleControlsStayInOneRow:
            Math.max(
              toggleGroupBox.top + toggleGroupBox.height / 2,
              closeButtonBox.top + closeButtonBox.height / 2,
              goldBox.top + goldBox.height / 2,
            ) -
              Math.min(
                toggleGroupBox.top + toggleGroupBox.height / 2,
                closeButtonBox.top + closeButtonBox.height / 2,
                goldBox.top + goldBox.height / 2,
              ) <= 1,
          toggleButtonsHaveEqualWidths:
            Math.max(...toggleButtons.map((button) => button.getBoundingClientRect().width)) -
              Math.min(...toggleButtons.map((button) => button.getBoundingClientRect().width)) <= 1,
          compactToggleLabelsVisible: toggleButtons.every(
            (button) =>
              getComputedStyle(button.querySelector(".inventory-gba-toggle-short")!).display !== "none" &&
              getComputedStyle(button.querySelector(".inventory-gba-toggle-full")!).display === "none",
          ),
          equipmentIconSize: iconBox.width,
          equipmentCopyWidth: copyBox.width,
          sellBorderStyle: sellStyle.borderTopStyle,
          sellBorderWidth: sellStyle.borderTopWidth,
          sellHeight: sellBox.height,
          toggleFontSizes: toggleButtons.map((button) =>
            Number.parseFloat(getComputedStyle(button).fontSize)),
          hasEquippedStats: Boolean(equipment.querySelector(".inventory-gba-equipped-stats")),
          vitalsValueFontSize: Number.parseFloat(getComputedStyle(vitalsValue).fontSize),
          healthBarHeight: healthSegments?.getBoundingClientRect().height ?? 0,
          itemIconFillRatio: Math.min(
            selectedIconBox.width / selectedSlotBox.width,
            selectedIconBox.height / selectedSlotBox.height,
          ),
          itemIconBounds: {
            icon: { width: selectedIconBox.width, height: selectedIconBox.height },
            slot: { width: selectedSlotBox.width, height: selectedSlotBox.height },
          },
          itemArtTagsStaySeparate,
          itemArtTagOverlaps,
          statTagBackgroundColor: getComputedStyle(statTag).backgroundColor,
          iconBackingSize: selectedIconCanvas.width,
          paintedIconWidth: iconRight - iconLeft + 1,
          paintedIconHeight: iconBottom - iconTop + 1,
          equippedNameFontSize: Number.parseFloat(getComputedStyle(equippedName).fontSize),
          itemStatTagFontSize: Number.parseFloat(getComputedStyle(statTag).fontSize),
        };
      });
      assert.equal(initialLayout.columns, 6, "backpack should show six slots per row");
      assert.equal(initialLayout.slotCount, 24, "all twenty-four backpack slots should render");
      assert.equal(initialLayout.equipmentCardCount, 7, "all seven equipment slots should render");
      assert.equal(initialLayout.rows, 4, "the backpack should use four rows");
      assert.ok(
        Math.abs(initialLayout.equipmentPanelRatio - (37 / 96)) < 0.03,
        `equipped panel should occupy about 38% of the bag: ${initialLayout.equipmentPanelRatio}`,
      );
      assert.equal(await inventory.getByText("4/24", { exact: true }).isVisible(), true);
      assert.equal(
        initialLayout.fitsWithoutScrolling || initialLayout.panelOverflowY === "auto",
        true,
        `the default grid should fit or scroll inside the in-frame panel: ${initialLayout.panelScrollHeight}/${initialLayout.panelClientHeight}px`,
      );
      assert.equal(initialLayout.gridFitsInsidePanel, true, "both inventory rows should be on screen");
      assert.equal(initialLayout.cellsStayInsideGrid, true, "all 24 square slots should stay inside the grid");
      assert.ok(
        Math.abs(initialLayout.cellSquareRatio - 1) < 0.08,
        `each backpack cell should remain square: ${initialLayout.cellWidth}x${initialLayout.cellHeight} in ${initialLayout.gridHeight}px grid / ${initialLayout.itemsPanelHeight}px panel`,
      );
      assert.equal(
        initialLayout.equipmentContentFits,
        true,
        `equipment and SELL should fit inside the left panel: ${JSON.stringify({
          content: `${initialLayout.equipmentScrollHeight}/${initialLayout.equipmentClientHeight}`,
          card: initialLayout.cardBoundingBox,
          lines: initialLayout.cardLineRects,
          emptyCard: initialLayout.emptyHelmetBox,
          emptyLines: initialLayout.emptyCardLineRects,
          sellHeight: initialLayout.sellHeight,
        })}`,
      );
      assert.equal(
        initialLayout.sellFitsInsideEquipment,
        true,
        "the SELL target should remain inside the visible equipment panel",
      );
      assert.equal(initialLayout.sellBorderStyle, "dashed", "SELL should have a separated dashed target");
      assert.equal(initialLayout.sellBorderWidth, "2px");
      assert.ok(
        initialLayout.sellHeight >= 42,
        `portrait SELL target remains easy to touch: ${initialLayout.sellHeight}px`,
      );
      assert.equal(
        initialLayout.compactCardTextFits,
        true,
        `narrow equipment text stays compact and contained: ${JSON.stringify({
          rows: initialLayout.cardLineRects,
          card: initialLayout.cardBoundingBox,
          emptyRows: initialLayout.emptyCardLineRects,
        })}`,
      );
      assert.equal(initialLayout.emptyHelmetLabel, "HELMET");
      assert.equal(initialLayout.emptyHelmetName, "Empty");
      assert.equal(initialLayout.emptyHelmetHasStats, false, "empty equipment should not show stats");
      assert.equal(initialLayout.emptyHelmetHasSilhouette, true, "empty equipment should show its slot outline");
      assert.equal(
        initialLayout.emptyCardTextFits,
        true,
        `the empty slot label and name should remain distinct: ${JSON.stringify({
          rows: initialLayout.emptyCardLineRects,
          card: initialLayout.emptyHelmetBox,
        })}`,
      );
      assert.equal(
        initialLayout.titleControlsHaveClearSpacing,
        true,
        `toggles must not touch CLOSE or gold: ${JSON.stringify(initialLayout.titleControlGaps)}`,
      );
      assert.equal(initialLayout.titleControlsStayInOneRow, true, "all title controls should stay on one row");
      assert.equal(initialLayout.toggleButtonsHaveEqualWidths, true, "phone toggles should have equal widths");
      assert.equal(initialLayout.compactToggleLabelsVisible, true, "phone toggles should use short labels");
      assert.ok(
        initialLayout.equipmentIconSize >= 16 && initialLayout.equipmentIconSize <= 30,
        "equipment icons should remain visible inside the compact slot grid",
      );
      assert.ok(initialLayout.equipmentCopyWidth >= 24, "equipment text should have its own readable column");
      assert.ok(
        initialLayout.equippedNameFontSize >= 8 && initialLayout.equippedNameFontSize <= 11,
        `equipment names remain readable and fit the card: ${initialLayout.equippedNameFontSize}px`,
      );
      assert.ok(
        initialLayout.vitalsValueFontSize >= 8 && initialLayout.vitalsValueFontSize <= 11,
        `ATK DEF and HP values should remain compact and visible: ${initialLayout.vitalsValueFontSize}px`,
      );
      assert.equal(initialLayout.healthBarHeight, 0, "the old segmented HP bar stays hidden");
      assert.equal(initialLayout.hasEquippedStats, false, "equipment slots do not repeat stat lines");
      assert.equal(initialLayout.toggleFontSizes.length, 3, "AUTO-SELL, BEST, and SELL LOW stay in the bag header");
      assert.ok(
        initialLayout.toggleFontSizes.every((size) => size >= 12 && size <= 14),
        "the bag actions remain readable at phone width",
      );
      assert.equal(initialLayout.iconBackingSize, 32, "item art should use a high-resolution pixel grid");
      assert.ok(
        initialLayout.paintedIconWidth >= 18 && initialLayout.paintedIconHeight >= 24,
        `the selected item's pixels should use most of its icon canvas; got ${initialLayout.paintedIconWidth}x${initialLayout.paintedIconHeight}`,
      );
      assert.ok(
        initialLayout.itemIconFillRatio >= 0.36,
        `item art should remain crisp and separate from its stat label: ${initialLayout.itemIconFillRatio} ${JSON.stringify(initialLayout.itemIconBounds)}`,
      );
      assert.equal(
        initialLayout.itemArtTagsStaySeparate,
        true,
        `stat chips should not cover pixel art: ${JSON.stringify(initialLayout.itemArtTagOverlaps)}`,
      );

      await inventory.getByTestId("inventory-equipment-slot-weapon").click();
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="inventory-selected-item-name"]')?.textContent
          ?.includes("Old Iron Blade"),
      );
      assert.match(await inventory.getByTestId("inventory-comparison-verdict").innerText(), /EQUIPPED/);
      await inventory.getByTestId("inventory-item-902").click();

      for (const viewport of [
        { width: 780, height: 360 },
        { width: 780, height: 290 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(80);
        const equipmentLayout = await inventory.evaluate((panel) => {
          const equipment = panel.querySelector(".inventory-gba-equipment")!;
          const slots = Array.from(
            equipment.querySelectorAll<HTMLElement>(".inventory-gba-equipment-slot"),
          );
          const rects = slots.map((slot) => slot.getBoundingClientRect());
          const sell = equipment.querySelector<HTMLElement>('[data-drop="sell"]')!
            .getBoundingClientRect();
          const vitals = equipment.querySelector<HTMLElement>(".inventory-gba-vitals")!
            .getBoundingClientRect();
          const equipmentRect = equipment.getBoundingClientRect();
          const noOverlaps = rects.every((rect, index) =>
            rects.slice(index + 1).every((other) =>
              rect.right <= other.left + 0.5 ||
              other.right <= rect.left + 0.5 ||
              rect.bottom <= other.top + 0.5 ||
              other.bottom <= rect.top + 0.5,
            ),
          );
          return {
            slotCount: slots.length,
            slotNames: slots.map((slot) =>
              slot.querySelector(".inventory-gba-equipped-label")?.textContent?.trim(),
            ),
            slotHeights: rects.map((rect) => rect.height),
            noOverlaps,
            sellVisible:
              sell.left >= equipmentRect.left - 1 &&
              sell.right <= equipmentRect.right + 1 &&
              sell.top >= equipmentRect.top - 1 &&
              sell.bottom <= equipmentRect.bottom + 1,
            vitalsVisible:
              vitals.left >= equipmentRect.left - 1 &&
              vitals.right <= equipmentRect.right + 1 &&
              vitals.top >= equipmentRect.top - 1 &&
              vitals.bottom <= equipmentRect.bottom + 1,
          };
        });
        assert.equal(equipmentLayout.slotCount, 7, `${viewport.width}x${viewport.height}: all slots render`);
        assert.deepEqual(
          equipmentLayout.slotNames,
          ["WEAPON", "ARMOR", "HELMET", "AMULET", "RING", "BOOTS", "GLOVES"],
        );
        assert.ok(equipmentLayout.slotHeights.every((height) => height >= 16));
        assert.equal(equipmentLayout.noOverlaps, true, `${viewport.width}x${viewport.height}: slot cards do not overlap`);
        assert.equal(equipmentLayout.sellVisible, true, `${viewport.width}x${viewport.height}: SELL stays visible`);
        assert.equal(equipmentLayout.vitalsVisible, true, `${viewport.width}x${viewport.height}: ATK/DEF/HP stays visible`);
      }
      await page.setViewportSize({ width: 320, height: 820 });
      assert.equal(
        initialLayout.statTagBackgroundColor,
        "rgba(14, 9, 5, 0.88)",
        "item stat chips should use a dark, translucent background",
      );
      assert.ok(
        initialLayout.itemStatTagFontSize >= 4,
        "item stat tags should remain visible inside the scaled cells",
      );
      await page.setViewportSize({ width: 390, height: 820 });
      const mediumPhoneLayout = await inventory.evaluate((panel) => {
        const equipment = panel.querySelector(".inventory-gba-equipment")!;
        const grid = panel.querySelector(".inventory-gba-grid")!;
        const equippedName = panel.querySelector(".inventory-gba-equipped-name")!;
        const statLabel = panel.querySelector(".inventory-gba-equipped-label")!;
        const nameBox = equippedName.getBoundingClientRect();
        const labelBox = statLabel.getBoundingClientRect();
        const cardBox = panel.querySelector(".inventory-gba-equipment-slot")!.getBoundingClientRect();
        const toggleGroup = panel.querySelector(".inventory-gba-toggle-group")!.getBoundingClientRect();
        const closeButton = panel.querySelector(".inventory-gba-toggle-group + button")!.getBoundingClientRect();
        const gold = panel.querySelector('[data-testid="inventory-gold"]')!.getBoundingClientRect();
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const screenWidth = screen.getBoundingClientRect().width;
        return {
          panelWidth: panel.getBoundingClientRect().width,
          screenWidth,
          panelFits: panel.scrollHeight <= panel.clientHeight + 1,
          equipmentFits: equipment.scrollHeight <= equipment.clientHeight + 1,
          slotHeight: cardBox.height,
          equippedNameFontSize: Number.parseFloat(getComputedStyle(equippedName).fontSize),
          vitalsValueFontSize: Number.parseFloat(
            getComputedStyle(panel.querySelector(".inventory-gba-vitals")!).fontSize,
          ),
          healthBarHeight: panel.querySelector(".inventory-gba-health-segments")?.getBoundingClientRect().height ?? 0,
          compactCardLinesFit:
            labelBox.bottom <= nameBox.top + 1 &&
            [labelBox, nameBox].every(
              (box) =>
                box.left >= cardBox.left - 1 &&
                box.right <= cardBox.right + 1 &&
                box.top >= cardBox.top - 1 &&
                box.bottom <= cardBox.bottom + 1,
            ),
          compactCardLineDebug: {
            label: { top: labelBox.top, bottom: labelBox.bottom, left: labelBox.left, right: labelBox.right },
            name: { top: nameBox.top, bottom: nameBox.bottom, left: nameBox.left, right: nameBox.right },
            card: { top: cardBox.top, bottom: cardBox.bottom, left: cardBox.left, right: cardBox.right },
          },
          equipmentIconSize: panel.querySelector(".inventory-gba-equipped-icon")!.getBoundingClientRect().width,
          sellHeight: panel.querySelector('[data-drop="sell"]')!.getBoundingClientRect().height,
          titleControlsHaveClearSpacing:
            toggleGroup.right <= closeButton.left - 5 && gold.left - closeButton.right >= 5.5,
        };
      });
      assert.equal(mediumPhoneLayout.panelFits, true, "the wider portrait layout should still avoid scrolling");
      assert.equal(mediumPhoneLayout.equipmentFits, true, "equipment should fit at a wider phone width too");
      assert.ok(mediumPhoneLayout.slotHeight >= 16, JSON.stringify(mediumPhoneLayout));
      assert.ok(mediumPhoneLayout.equippedNameFontSize >= 8 && mediumPhoneLayout.equippedNameFontSize <= 11);
      assert.ok(mediumPhoneLayout.vitalsValueFontSize >= 8 && mediumPhoneLayout.vitalsValueFontSize <= 11);
      assert.equal(mediumPhoneLayout.healthBarHeight, 0);
      assert.ok(mediumPhoneLayout.equipmentIconSize >= 16 && mediumPhoneLayout.equipmentIconSize <= 30);
      assert.ok(mediumPhoneLayout.sellHeight >= 42);
      assert.equal(
        mediumPhoneLayout.compactCardLinesFit,
        true,
        `wider portrait equipment text should fit its cards: ${JSON.stringify(mediumPhoneLayout.compactCardLineDebug)}`,
      );
      assert.equal(mediumPhoneLayout.titleControlsHaveClearSpacing, true);

      await page.setViewportSize({ width: 474, height: 1006 });
      const fullPhoneLayout = await inventory.evaluate((panel) => {
        const equipment = panel.querySelector(".inventory-gba-equipment")!;
        const grid = panel.querySelector(".inventory-gba-grid")!;
        const slots = Array.from(panel.querySelectorAll(".inventory-gba-slot"));
        const cards = Array.from(equipment.querySelectorAll(".inventory-gba-equipment-slot"));
        const firstCard = cards[0];
        const labelBox = firstCard.querySelector(".inventory-gba-equipped-label")!.getBoundingClientRect();
        const nameBox = firstCard.querySelector(".inventory-gba-equipped-name")!.getBoundingClientRect();
        const cardBox = firstCard.getBoundingClientRect();
        const toggleGroup = panel.querySelector(".inventory-gba-toggle-group")!.getBoundingClientRect();
        const closeButton = panel.querySelector(".inventory-gba-toggle-group + button")!.getBoundingClientRect();
        const gold = panel.querySelector('[data-testid="inventory-gold"]')!.getBoundingClientRect();
        const firstSlot = grid.querySelector(".inventory-gba-slot")!.getBoundingClientRect();
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!;
        const screenWidth = screen.getBoundingClientRect().width;
        return {
          panelWidth: panel.getBoundingClientRect().width,
          screenWidth,
          panelFits: panel.scrollHeight <= panel.clientHeight + 1,
          panelClientHeight: panel.clientHeight,
          equipmentFits: equipment.scrollHeight <= equipment.clientHeight + 1,
          equipmentClientHeight: equipment.clientHeight,
          equipmentScrollHeight: equipment.scrollHeight,
          cardHeights: cards.map((card) => card.getBoundingClientRect().height),
          equipmentCardCount: cards.length,
          itemSlotCount: slots.length,
          slotRatio: firstSlot.width / firstSlot.height,
          threeCardLinesFit:
            labelBox.bottom <= nameBox.top + 1 &&
            [labelBox, nameBox].every(
              (box) =>
                box.left >= cardBox.left - 1 &&
                box.right <= cardBox.right + 1 &&
                box.top >= cardBox.top - 1 &&
                box.bottom <= cardBox.bottom + 1,
            ),
          equippedNameFontSize: Number.parseFloat(
            getComputedStyle(firstCard.querySelector(".inventory-gba-equipped-name")!).fontSize,
          ),
          equipmentIconSize: firstCard.querySelector(".inventory-gba-equipped-icon")!.getBoundingClientRect().width,
          vitalsValueFontSize: Number.parseFloat(
            getComputedStyle(panel.querySelector(".inventory-gba-vitals")!).fontSize,
          ),
          healthBarHeight: panel.querySelector(".inventory-gba-health-segments")?.getBoundingClientRect().height ?? 0,
          sellHeight: panel.querySelector('[data-drop="sell"]')!.getBoundingClientRect().height,
          titleControlsHaveClearSpacing:
            toggleGroup.right <= closeButton.left - 5 && gold.left - closeButton.right >= 5.5,
        };
      });
      assert.equal(fullPhoneLayout.panelFits, true, "the standard portrait bag should not scroll");
      assert.equal(
        fullPhoneLayout.equipmentFits,
        true,
        `equipped panel should fit the fixed bag height: ${JSON.stringify({
          equipment: [fullPhoneLayout.equipmentScrollHeight, fullPhoneLayout.equipmentClientHeight],
          cards: fullPhoneLayout.cardHeights,
          panel: fullPhoneLayout.panelClientHeight,
        })}`,
      );
      assert.equal(fullPhoneLayout.equipmentCardCount, 7);
      assert.equal(fullPhoneLayout.itemSlotCount, 24);
      assert.ok(
        Math.abs(fullPhoneLayout.slotRatio - 1) < 0.08,
        `phone item slots should stay square: ${JSON.stringify(fullPhoneLayout)}`,
      );
      assert.equal(fullPhoneLayout.threeCardLinesFit, true, "equipment slots show separate labels and full item names");
      assert.ok(fullPhoneLayout.equippedNameFontSize >= 8 && fullPhoneLayout.equippedNameFontSize <= 11);
      assert.ok(fullPhoneLayout.equipmentIconSize >= 16 && fullPhoneLayout.equipmentIconSize <= 30);
      assert.ok(fullPhoneLayout.vitalsValueFontSize >= 8 && fullPhoneLayout.vitalsValueFontSize <= 11);
      assert.equal(fullPhoneLayout.healthBarHeight, 0);
      assert.ok(fullPhoneLayout.sellHeight >= 42);
      assert.equal(fullPhoneLayout.titleControlsHaveClearSpacing, true);

      await page.setViewportSize({ width: 800, height: 874 });
      const desktopBagLayout = await inventory.evaluate((panel) => {
        const equipment = panel.querySelector(".inventory-gba-equipment")!;
        const firstCard = equipment.querySelector(".inventory-gba-equipment-slot")!;
        const icon = firstCard.querySelector(".inventory-gba-equipped-icon")!.getBoundingClientRect();
        const toggleGroup = panel.querySelector(".inventory-gba-toggle-group")!;
        const closeButton = panel.querySelector(".inventory-gba-toggle-group + button")!;
        const gold = panel.querySelector('[data-testid="inventory-gold"]')!;
        const fullToggleLabel = toggleGroup.querySelector(".inventory-gba-toggle-full")!;
        const shortToggleLabel = toggleGroup.querySelector(".inventory-gba-toggle-short")!;
        const itemSlot = panel.querySelector(".inventory-gba-grid .inventory-gba-slot")!;
        const itemCanvas = itemSlot.querySelector("canvas")!;
        const itemTag = itemSlot.querySelector(".inventory-gba-stat-tag")!;
        const itemCanvasBox = itemCanvas.getBoundingClientRect();
        const itemSlotBox = itemSlot.getBoundingClientRect();
        const itemTagBox = itemTag.getBoundingClientRect();
        const screenWidth = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!
          .getBoundingClientRect().width;
        return {
          panelWidth: panel.getBoundingClientRect().width,
          screenWidth,
          panelFits: panel.scrollHeight <= panel.clientHeight + 1,
          equipmentWidth: equipment.getBoundingClientRect().width,
          equipmentRatio: equipment.getBoundingClientRect().width / panel.clientWidth,
          equipmentIconWidth: icon.width,
          equipmentIconHeight: icon.height,
          hasEquippedStats: Boolean(firstCard.querySelector(".inventory-gba-equipped-stats")),
          fullToggleVisible: getComputedStyle(fullToggleLabel).display !== "none",
          shortToggleHidden: getComputedStyle(shortToggleLabel).display === "none",
          closeGoldGap: gold.getBoundingClientRect().left - closeButton.getBoundingClientRect().right,
          itemSlotCount: panel.querySelectorAll(".inventory-gba-slot").length,
          itemIconFillRatio: itemCanvasBox.height / itemSlotBox.height,
          itemCanvasBox: {
            width: itemCanvasBox.width,
            height: itemCanvasBox.height,
          },
          itemSlotBox: {
            width: itemSlotBox.width,
            height: itemSlotBox.height,
          },
          itemTagFontSize: Number.parseFloat(getComputedStyle(itemTag).fontSize),
          itemTagDoesNotCoverArt: itemCanvasBox.bottom <= itemTagBox.top + 0.5,
        };
      });
      assert.equal(desktopBagLayout.panelFits, true, "the larger desktop bag should fit without scrolling");
      assert.ok(Math.abs(desktopBagLayout.equipmentWidth - desktopBagLayout.screenWidth * 0.37) < 1);
      assert.ok(Math.abs(desktopBagLayout.equipmentIconWidth - desktopBagLayout.screenWidth * 0.077) < 1);
      assert.ok(Math.abs(desktopBagLayout.equipmentIconHeight - desktopBagLayout.screenWidth * 0.077) < 1);
      assert.equal(desktopBagLayout.hasEquippedStats, false);
      assert.equal(desktopBagLayout.fullToggleVisible, false);
      assert.equal(desktopBagLayout.shortToggleHidden, false);
      assert.ok(desktopBagLayout.closeGoldGap >= 9, JSON.stringify(desktopBagLayout));
      assert.equal(desktopBagLayout.itemSlotCount, 24);
      assert.ok(desktopBagLayout.itemIconFillRatio >= 0.4, JSON.stringify(desktopBagLayout));
      assert.ok(
        desktopBagLayout.itemTagFontSize >= 4 && desktopBagLayout.itemTagFontSize <= 6,
        JSON.stringify(desktopBagLayout),
      );
      assert.equal(desktopBagLayout.itemTagDoesNotCoverArt, true);

      await page.setViewportSize({ width: 320, height: 820 });

      const falchion = page.getByTestId("inventory-item-902");
      const falchionBox = await falchion.boundingBox();
      assert.ok(falchionBox);
      await page.touchscreen.tap(
        falchionBox.x + falchionBox.width / 2,
        falchionBox.y + falchionBox.height / 2,
      );
      const selected = page.getByTestId("inventory-selected-item");
      await selected.waitFor({ state: "visible" });
      const selectedText = (await selected.innerText()).replace(/\s+/g, " ");
      assert.match(selectedText, /Gravesong Falchion/);
      assert.match(selectedText, /VS Old Iron Blade/);
      assert.match(selectedText, /ATK/);
      assert.match(selectedText, /DEF/);
      assert.match(selectedText, /HP/);
      const comparisonLayout = await inventory.evaluate((panel) => {
        const name = panel.querySelector('[data-testid="inventory-selected-item-name"]')!;
        const statBoxes = Array.from(panel.querySelectorAll(".inventory-gba-compare-stat"));
        const verdict = panel.querySelector('[data-testid="inventory-comparison-verdict"]')!;
        const dialog = panel.querySelector(".inventory-gba-dialog")!.getBoundingClientRect();
        const verdictBox = verdict.getBoundingClientRect();
        const screenWidth = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!
          .getBoundingClientRect().width;
        return {
          panelWidth: panel.getBoundingClientRect().width,
          screenWidth,
          nameFontSize: Number.parseFloat(getComputedStyle(name).fontSize),
          statLabelFontSize: Number.parseFloat(
            getComputedStyle(statBoxes[0].querySelector(".font-pixel")!).fontSize,
          ),
          statValueFontSize: Number.parseFloat(
            getComputedStyle(statBoxes[0].querySelector(".flex.items-baseline > .font-display")!).fontSize,
          ),
          statBoxWidths: statBoxes.map((box) => box.getBoundingClientRect().width),
          statsInsideDialog: statBoxes.every((box) => {
            const boxRect = box.getBoundingClientRect();
            return boxRect.top >= dialog.top && boxRect.bottom <= dialog.bottom;
          }),
          verdictInsideDialog:
            verdictBox.left >= dialog.left && verdictBox.right <= dialog.right &&
            verdictBox.top >= dialog.top && verdictBox.bottom <= dialog.bottom,
        };
      });
      assert.ok(comparisonLayout.nameFontSize >= 10, JSON.stringify(comparisonLayout));
      assert.ok(comparisonLayout.statLabelFontSize >= 7, JSON.stringify(comparisonLayout));
      assert.ok(comparisonLayout.statValueFontSize >= 10, JSON.stringify(comparisonLayout));
      assert.ok(
        Math.max(...comparisonLayout.statBoxWidths) - Math.min(...comparisonLayout.statBoxWidths) <= 1,
        "ATK, DEF, and HP comparison boxes should have equal widths",
      );
      assert.equal(comparisonLayout.statsInsideDialog, true, JSON.stringify(comparisonLayout));
      assert.equal(comparisonLayout.verdictInsideDialog, true);
      assert.equal(await inventory.getByTestId("inventory-comparison-verdict").innerText(), "MIXED");
      assert.match(await inventory.getByTestId("inventory-comparison-stat-attack").innerText(), /8[\s\S]*↑ 6/);
      assert.match(await inventory.getByTestId("inventory-comparison-stat-defense").innerText(), /0[\s\S]*↓ 3/);
      assert.match(await inventory.getByTestId("inventory-comparison-stat-health").innerText(), /4[\s\S]*↑ 4/);
      assert.equal(await inventory.locator('[data-testid^="button-compare-"]').count(), 0);

      const selectAndCheckVerdict = async (
        uid: number,
        verdict: string,
        equippedName: string,
      ) => {
        await page.getByTestId(`inventory-item-${uid}`).click();
        assert.equal(
          await inventory.getByTestId("inventory-comparison-verdict").innerText(),
          verdict,
        );
        assert.match(
          await inventory.getByTestId("inventory-equipped-item-name").innerText(),
          new RegExp(equippedName),
        );
      };
      await selectAndCheckVerdict(903, "BETTER", "Old Bark Armor");
      await assert.match(await inventory.getByTestId("inventory-comparison-stat-defense").innerText(), /9[\s\S]*↑ 4/);
      await selectAndCheckVerdict(904, "NEW\nSLOT", "EMPTY SLOT");
      await assert.match(await inventory.getByTestId("inventory-comparison-stat-defense").innerText(), /2[\s\S]*↑ 2/);
      for (const statId of ["attack", "defense", "health"]) {
        assert.match(
          await inventory.getByTestId(`inventory-comparison-stat-${statId}`).innerText(),
          /↑/,
          "an empty equipment slot should show green gains for every stat",
        );
      }
      await selectAndCheckVerdict(905, "WORSE", "Old Iron Blade");
      await assert.match(await inventory.getByTestId("inventory-comparison-stat-attack").innerText(), /1[\s\S]*↓ 1/);
      await page.getByTestId("inventory-item-902").click();
      assert.equal(await inventory.getByTestId("inventory-comparison-verdict").innerText(), "MIXED");
      assert.doesNotMatch(
        await inventory.locator('[aria-label="Backpack items"]').innerText(),
        /[↑↓]/,
        "stat arrows should appear in the comparison box, not in the item grid",
      );
      assert.equal(
        await inventory.evaluate((panel) => panel.scrollHeight <= panel.clientHeight + 1),
        true,
        "the inline comparison should fit without scrolling",
      );

      assert.equal(
        await inventory.locator('[data-drop="bag"][data-idx="1"]').evaluate((slot) =>
          getComputedStyle(slot).borderTopColor,
        ),
        "rgb(61, 139, 255)",
        "the selected rare item should use its rarity-color outline",
      );

      const getGridItemOrder = () =>
        inventory
          .locator('[aria-label="Backpack items"] [data-testid^="inventory-item-"]')
          .evaluateAll((buttons) =>
            buttons.map((button) =>
              Number((button as HTMLElement).dataset.testid!.replace("inventory-item-", "")),
            ),
          );
      const sortBackpack = async (mode: string, expectedOrder: number[]) => {
        await page.getByTestId("inventory-sort").selectOption(mode);
        await page.waitForFunction(
          (expected) => {
            const ids = Array.from(
              document.querySelectorAll(
                '[aria-label="Backpack items"] [data-testid^="inventory-item-"]',
              ),
            ).map((button) =>
              Number((button as HTMLElement).dataset.testid!.replace("inventory-item-", "")),
            );
            return JSON.stringify(ids) === JSON.stringify(expected);
          },
          expectedOrder,
        );
        assert.deepEqual(await getGridItemOrder(), expectedOrder);
      };
      assert.deepEqual(await getGridItemOrder(), [904, 902, 903, 905]);
      await sortBackpack("rarity", [903, 902, 905, 904]);
      await sortBackpack("slot", [902, 905, 903, 904]);
      await sortBackpack("strongest", [903, 902, 905, 904]);
      assert.equal(
        await falchion.getAttribute("aria-pressed"),
        "true",
        "the selected item should remain selected by uid after sorting",
      );
      assert.match(await selected.innerText(), /Gravesong Falchion/);

      assert.equal(await inventory.locator('[data-testid^="button-compare-"]').count(), 0);
      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await inventory.waitFor({ state: "hidden" });
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(
        await getGridItemOrder(),
        [903, 902, 905, 904],
        "the sorted order should remain after closing and reopening the backpack",
      );
      const sortedLayout = await inventory.evaluate((panel) => {
        const grid = panel.querySelector('[aria-label="Backpack items"]')!;
        const gridBox = grid.getBoundingClientRect();
        const panelBox = panel.getBoundingClientRect();
        const firstCell = panel.querySelector('[data-drop="bag"]')!.getBoundingClientRect();
        return {
          columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
          rows: getComputedStyle(grid).gridTemplateRows.split(" ").length,
          slotCount: panel.querySelectorAll('[data-drop="bag"]').length,
          fitsWithoutScrolling: panel.scrollHeight <= panel.clientHeight + 1,
          panelOverflowY: getComputedStyle(panel).overflowY,
          gridFitsInsidePanel:
            gridBox.top >= panelBox.top - 1 && gridBox.bottom <= panelBox.bottom + 1,
          cellWidth: firstCell.width,
          cellHeight: firstCell.height,
        };
      });
      assert.equal(sortedLayout.columns, 6, "sorting should keep six slots per row");
      assert.equal(sortedLayout.rows, 4, "sorting should keep four grid rows");
      assert.equal(sortedLayout.slotCount, 24);
      assert.equal(
        sortedLayout.fitsWithoutScrolling || sortedLayout.panelOverflowY === "auto",
        true,
        "sorting should remain usable within the in-frame scroll area",
      );
      assert.equal(sortedLayout.gridFitsInsidePanel, true);
      assert.ok(
        Math.abs(sortedLayout.cellWidth - initialLayout.cellWidth) < 0.1 &&
          Math.abs(sortedLayout.cellHeight - initialLayout.cellHeight) < 0.1,
        "sorting should keep the item cells the same size",
      );

      await page.getByTestId("inventory-item-904").click();
      await inventory.getByTestId("inventory-comparison-verdict").waitFor({ state: "visible" });
      assert.equal(
        await inventory.locator('[data-action="equip-new-slot"]').count(),
        1,
        "a NEW SLOT verdict should be an actionable equip button",
      );
      await inventory.locator('[data-action="equip-new-slot"]').click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return ["weapon", "armor", "helmet"].some((slot) => hero.equip[slot]?.uid === 904);
      });
      assert.equal(
        await page.getByTestId("inventory-item-904").count(),
        0,
        "the item should leave the bag after tapping NEW SLOT",
      );

      const liftTouch = async (
        type: "touchStart" | "touchMove" | "touchEnd",
        point: { x: number; y: number },
      ) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: [
            {
              id: 41,
              x: Math.round(point.x),
              y: Math.round(point.y),
              radiusX: 4,
              radiusY: 4,
              force: 1,
            },
          ],
        });
      const swipeItemTo = async (itemUid: number, targetSelector: string) => {
        const sourceBox = await page.getByTestId(`inventory-item-${itemUid}`).boundingBox();
        const targetBox = await page.locator(targetSelector).boundingBox();
        assert.ok(sourceBox && targetBox, "drag source and destination must be visible");
        const start = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 };
        const end = { x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 };
        await liftTouch("touchStart", start);
        for (let step = 1; step <= 5; step += 1) {
          const point = {
            x: start.x + (end.x - start.x) * step / 5,
            y: start.y + (end.y - start.y) * step / 5,
          };
          await liftTouch("touchMove", point);
        }
        // Send the contact that is being lifted; CDP needs its final coordinates for pointerup.
        await liftTouch("touchEnd", end);
      };

      await page.getByTestId("inventory-item-902").click();
      await swipeItemTo(902, '[data-drop="weapon"]');
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.equip.weapon?.uid === 902 && hero.bag.some((it: any) => it.uid === 901);
      });
      assert.equal(
        await inventory.getByTestId("inventory-selected-item-name").innerText(),
        "Old Iron Blade",
        "equipping the selected item should select the newly unequipped gear",
      );
      assert.equal(
        await inventory.getByTestId("inventory-equipped-item-name").innerText(),
        "Gravesong Falchion",
      );
      assert.equal(await inventory.getByTestId("inventory-comparison-verdict").innerText(), "MIXED");

      const goldBeforeSale = await page.evaluate(() => (window as any).__game.current.hero.gold);
      await swipeItemTo(903, '[data-drop="sell"]');
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return !hero.bag.some((it: any) => it.uid === 903);
      });
      const goldAfterSale = await page.evaluate(() => (window as any).__game.current.hero.gold);
      assert.ok(goldAfterSale > goldBeforeSale, "dragging gear to SELL should still award gold");
      const goldBeforeSelectedSale = goldAfterSale;
      await swipeItemTo(901, '[data-drop="sell"]');
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return !hero.bag.some((it: any) => it.uid === 901);
      });
      assert.ok(
        (await page.evaluate(() => (window as any).__game.current.hero.gold)) > goldBeforeSelectedSale,
        "selling the selected gear should still award gold",
      );
      assert.equal(
        await inventory.getByTestId("inventory-selected-item-name").innerText(),
        "Starfall Edge",
        "selling the selected item should select another bag item for comparison",
      );
      assert.equal(
        await inventory.getByTestId("inventory-equipped-item-name").innerText(),
        "Gravesong Falchion",
      );
      assert.equal(await inventory.getByTestId("inventory-comparison-verdict").innerText(), "MIXED");

      const smallSavedOrder = await getGridItemOrder();
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(
        await getGridItemOrder(),
        smallSavedOrder,
        "a pre-expansion save with twelve or fewer items should continue to load",
      );

      const merchantItem = {
        uid: 7001,
        slot: "weapon",
        name: "Capacity Test Blade",
        base: "Test Blade",
        rarity: "common",
        atk: 1,
        def: 0,
        hp: 0,
      };
      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await inventory.waitFor({ state: "hidden" });
      await page.evaluate((stockItem) => {
        const state = (window as any).__game.current;
        state.hero.bag = Array.from({ length: 24 }, (_, index) => ({
          ...stockItem,
          uid: 8000 + index,
          name: `Bag Test Item ${index + 1}`,
          rarity: "rare",
        }));
        state.hero.gold = 1000;
        state.shop = { stock: [stockItem] };
      }, merchantItem);

      const inspectMerchant = page.getByTestId("button-compare-merchant-7001");
      await inspectMerchant.click();
      const fullButton = page.getByTestId("button-buy-gear");
      await fullButton.waitFor({ state: "visible" });
      assert.equal(await fullButton.isDisabled(), true, "merchant purchases should stop at 24 items");
      assert.match(await page.getByTestId("merchant-purchase-details").innerText(), /Bag full/);
      await page.getByRole("button", { name: "Back to merchant" }).click();
      const readMerchantState = () => page.evaluate(() => {
        const state = (window as any).__game.current;
        return { gold: state.hero.gold, bag: state.hero.bag, equip: state.hero.equip, stock: state.shop.stock };
      });
      const readGearState = () => page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return { equip: hero.equip, bag: hero.bag, gold: hero.gold };
      });
      const readSavedGearState = () => page.evaluate(() => {
        // Read only: the purchase control must write the save itself.
        const saved = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
        return {
          equip: {
            weapon: saved.weapon ?? null,
            armor: saved.armor ?? null,
            helmet: saved.helmet ?? null,
            amulet: saved.amulet ?? null,
            ring: saved.ring ?? null,
            boots: saved.boots ?? null,
            gloves: saved.gloves ?? null,
          },
          bag: saved.bag,
          gold: saved.gold,
        };
      });
      const beforeInspection = await readMerchantState();
      await inspectMerchant.click();
      await page.keyboard.press("Escape");
      assert.deepEqual(await readMerchantState(), beforeInspection, "canceling inspection must not spend gold or change gear");
      await page.evaluate(() => (window as any).__game.current.hero.gold = 0);
      await inspectMerchant.click();
      assert.equal(await fullButton.isDisabled(), true);
      assert.match(await page.getByTestId("merchant-purchase-details").innerText(), /Not enough gold/);
      await page.getByRole("button", { name: "Back to merchant" }).click();
      await page.evaluate(() => (window as any).__game.current.hero.gold = 1000);
      await page.evaluate(() => (window as any).__game.current.hero.bag.pop());

      await inspectMerchant.click();
      const purchaseButton = page.getByTestId("button-buy-gear");
      await purchaseButton.waitFor({ state: "visible" });
      const purchasePrice = Number((await purchaseButton.innerText()).match(/\d+/)?.[0]);
      assert.ok(Number.isFinite(purchasePrice) && purchasePrice > 0);
      const beforePurchase = await readGearState();
      const expectedPurchase = {
        equip: beforePurchase.equip,
        bag: [...beforePurchase.bag, merchantItem],
        gold: beforePurchase.gold - purchasePrice,
      };
      assert.match(await page.getByTestId("row-stat-Attack").innerText(), /worse|same|better/);
      assert.match(await page.getByTestId("row-stat-Defense").innerText(), /worse|same|better/);
      assert.match(await page.getByTestId("row-stat-Max health").innerText(), /worse|same|better/);
      await purchaseButton.click();
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.hero.bag.length === 24 && state.shop.stock.length === 0;
      });
      assert.deepEqual(
        await readGearState(),
        expectedPurchase,
        "buying must retain every stored item field and equipment without auto-equipping",
      );
      assert.deepEqual(
        await readSavedGearState(),
        expectedPurchase,
        "the real purchase must save complete gear and the exact debited gold before reload",
      );

      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(
        await readGearState(),
        expectedPurchase,
        "Continue must restore purchased gear, every bag item in order, equipment, and exact gold",
      );
      assert.equal(await inventory.getByTestId("inventory-item-7001").isVisible(), true);
      assert.equal(
        await inventory.getByTestId("inventory-gold").innerText(),
        `${expectedPurchase.gold}G`,
      );
      assert.equal(await inventory.getByRole("button", { name: "AUTO-SELL: OFF" }).isVisible(), true);
      assert.equal(await inventory.getByRole("button", { name: /MUSIC:/ }).count(), 0);
      assert.equal(await inventory.getByRole("button", { name: /SOUND:/ }).count(), 0);
      await inventory.getByRole("button", { name: "AUTO-SELL: OFF" }).click();
      assert.equal(await inventory.getByText("24/24", { exact: true }).isVisible(), true);
      assert.equal(await inventory.locator('[data-drop="bag"]').count(), 24);
      assert.equal(
        await inventory.evaluate((panel) => panel.scrollHeight <= panel.clientHeight + 1),
        true,
        "all four rows should remain visible without scrolling",
      );

      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await inventory.waitFor({ state: "hidden" });
      const autoSellItem = {
        uid: 9901,
        slot: "weapon",
        name: "Ember Edge",
        base: "Short Sword",
        rarity: "common",
        atk: 9,
        def: 0,
        hp: 0,
      };
      await page.evaluate((stockItem) => {
        const state = (window as any).__game.current;
        state.hero.bag = Array.from({ length: 24 }, (_, index) => ({
          uid: 9000 + index,
          slot: "weapon",
          name: `Worn Blade ${index + 1}`,
          rarity: "common",
          atk: 1,
          def: 0,
          hp: 0,
        }));
        state.hero.gold = 1000;
        state.shop = { stock: [stockItem] };
      }, autoSellItem);
      await page.getByTestId("button-compare-merchant-9901").click();
      assert.match(await page.getByTestId("merchant-purchase-details").innerText(), /will auto-sell Worn Blade 1/);
      const autoPurchase = page.getByTestId("button-buy-gear");
      await autoPurchase.waitFor({ state: "visible" });
      const autoPurchasePrice = Number((await autoPurchase.innerText()).match(/\d+/)?.[0]);
      assert.ok(Number.isFinite(autoPurchasePrice) && autoPurchasePrice > 0);
      const beforeAutoPurchase = await readGearState();
      const expectedAutoPurchase = {
        equip: beforeAutoPurchase.equip,
        bag: [autoSellItem, ...beforeAutoPurchase.bag.slice(1)],
        gold: beforeAutoPurchase.gold - autoPurchasePrice + 2,
      };
      await autoPurchase.click();
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.hero.bag.some((item: any) => item.uid === 9901) &&
          !state.hero.bag.some((item: any) => item.uid === 9000) &&
          state.shop.stock.length === 0;
      });
      assert.deepEqual(
        await readGearState(),
        expectedAutoPurchase,
        "auto-sale must remove only the weak item and credit its exact sell value",
      );
      assert.match(await page.getByTestId("auto-sell-notice").innerText(), /Sold Worn Blade 1 for Ember Edge/);
      assert.match(await page.getByTestId("auto-sell-notice").innerText(), /\+2G/);
      assert.deepEqual(
        await readSavedGearState(),
        expectedAutoPurchase,
        "the auto-sale purchase must save all remaining gear and both gold adjustments",
      );

      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(
        await readGearState(),
        expectedAutoPurchase,
        "Continue must preserve the auto-sale purchase, bag order, equipment, and exact gold",
      );
      assert.equal(await inventory.getByTestId("inventory-item-9901").isVisible(), true);
      assert.equal(await inventory.getByTestId("inventory-item-9000").count(), 0);
      assert.equal(
        await inventory.getByTestId("inventory-gold").innerText(),
        `${expectedAutoPurchase.gold}G`,
      );
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        state.shots = [];
        const hero = state.hero;
        hero.gold = 500;
        hero.bag = Array.from({ length: 24 }, (_, index) => ({
          uid: 9100 + index,
          slot: "weapon",
          name: `Old Blade ${index + 1}`,
          rarity: "common",
          atk: 1,
          def: 0,
          hp: 0,
        }));
        state.loot = [{
          id: state.lastId++,
          x: hero.x,
          y: hero.y,
          kind: "item",
          amount: 0,
          bob: 0,
          item: {
            uid: 9902,
            slot: "weapon",
            name: "Mossy Edge",
            base: "Short Sword",
            rarity: "common",
            atk: 9,
            def: 0,
            hp: 0,
          },
        }];
      });
      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await inventory.waitFor({ state: "hidden" });
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.hero.bag.some((item: any) => item.uid === 9902) &&
          !state.hero.bag.some((item: any) => item.uid === 9100) &&
          state.loot.length === 0;
      });
      assert.match(await page.getByTestId("auto-sell-notice").innerText(), /Sold Old Blade 1 for Mossy Edge/);
      assert.match(await page.getByTestId("auto-sell-notice").innerText(), /\+2G/);

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.classChosen = true;
        hero.classId = "warrior";
        hero.equip.weapon = {
          uid: 9800, slot: "weapon", name: "Worn Blade", rarity: "common",
          atk: 1, def: 0, hp: 0,
        };
        hero.equip.armor = null;
        hero.bag = [
          { uid: 9801, slot: "weapon", name: "Strong Sword", rarity: "rare", atk: 18, def: 0, hp: 0 },
          { uid: 9802, slot: "armor", name: "Simple Coat", rarity: "common", atk: 0, def: 7, hp: 2 },
        ];
      });
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      const alignedIcon = await inventory.getByTestId("inventory-item-9801").evaluate((button) => {
        const art = button.querySelector(".inventory-gba-slot-art")!.getBoundingClientRect();
        const icon = button.querySelector(".inventory-gba-icon")!.getBoundingClientRect();
        return {
          centerX: Math.abs((art.left + art.right) / 2 - (icon.left + icon.right) / 2),
          centerY: Math.abs((art.top + art.bottom) / 2 - (icon.top + icon.bottom) / 2),
        };
      });
      assert.ok(alignedIcon.centerX < 1 && alignedIcon.centerY < 1, "item icon should be centered in its slot");
      await inventory.getByTestId("inventory-equip-best").click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.equip.weapon?.uid === 9801 && hero.equip.armor?.uid === 9802;
      });
      await inventory.getByRole("button", { name: "CLOSE" }).click();
      await inventory.waitFor({ state: "hidden" });

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.gold = 100;
        hero.bag = [
          { uid: 9810, slot: "weapon", name: "Common Sword", rarity: "common", atk: 2, def: 0, hp: 0 },
          { uid: 9811, slot: "armor", name: "Magic Vest", rarity: "magic", atk: 0, def: 2, hp: 2 },
          { uid: 9812, slot: "ring", name: "Rare Ring", rarity: "rare", atk: 0, def: 1, hp: 1 },
          { uid: 9813, slot: "consumable", kind: "consumable", name: "Health Potion", rarity: "common", atk: 0, def: 0, hp: 0 },
          { uid: 9814, slot: "material", kind: "material", name: "Crypt Shard", rarity: "common", atk: 0, def: 0, hp: 0 },
        ];
      });
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      await inventory.getByTestId("inventory-bulk-sell-open").click();
      const bulkDialog = inventory.getByTestId("inventory-bulk-sell-dialog");
      await bulkDialog.waitFor({ state: "visible" });
      assert.match(await bulkDialog.innerText(), /2 bag gear items/);
      await bulkDialog.getByTestId("inventory-bulk-sell-confirm").click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return !hero.bag.some((item: any) => item.uid === 9810 || item.uid === 9811) &&
          hero.bag.some((item: any) => item.uid === 9812) &&
          hero.bag.some((item: any) => item.uid === 9813) &&
          hero.bag.some((item: any) => item.uid === 9814) &&
          hero.gold > 100;
      });
      assert.deepEqual(pageErrors, [], "the inventory should not produce browser errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
