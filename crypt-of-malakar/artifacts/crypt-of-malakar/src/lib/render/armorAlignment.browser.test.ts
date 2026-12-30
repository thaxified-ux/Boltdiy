import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";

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

const RENDER_GALLERY_SCRIPT = `async (animationStyle) => {
  const paperDoll = await import("/src/lib/render/heroPaperDoll.ts");
  const heroAnimations = await import("/src/lib/render/heroAnimations.ts");
  const looks = [
    { label: "CLOTH", base: "Cloth", key: "armor-cloth" },
    { label: "LEATHER VEST", base: "Leather Vest", key: "armor-leather" },
    { label: "CHAIN MAIL · STEEL", base: "Chain Mail", key: "armor-mail" },
    { label: "IRON PLATE", base: "Iron Plate", key: "armor-iron-plate" },
  ];
  const directions = ["down", "left", "right", "up"];
  const animationNames = [
    "idle", "walk", "run", "hurt", "death",
    "attack", "walk-attack", "run-attack",
  ];
  const title = document.createElement("h1");
  title.textContent = animationStyle === "sword"
    ? "WARRIOR · IRON SWORD EQUIPPED"
    : "WARRIOR · NO WEAPON";
  const subtitle = document.createElement("p");
  subtitle.textContent =
    "Rows: down · left · right · up. Columns: idle · walk · run · hurt · death · attack · walk-attack · run-attack." +
    (animationStyle === "unarmed" ? " Unarmed attack uses the current no-weapon fallback." : "");
  document.documentElement.style.background = "#111";
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;padding:12px;background:#111;color:#eee;font:12px monospace";
  const root = document.createElement("main");
  root.style.cssText = "display:grid;gap:16px;width:max-content";
  const styleTag = document.createElement("style");
  styleTag.textContent = "h1{font-size:16px;margin:0 0 4px;color:#e7b56d}p{margin:0 0 8px;color:#c6bcae}h2{font-size:13px;margin:0 0 6px;color:#caa66b}.armor-grid{display:grid;grid-template-columns:48px repeat(8,104px);gap:3px;align-items:center}.dir-label{color:#bbb;text-align:right;padding-right:4px}.anim-label{height:26px;display:grid;place-items:center;background:#211d19;color:#e1d0b4}.armor-panel{border:1px solid #544632;padding:8px;background:#171513}.frame-cell{display:block;width:104px;height:100px;background:#000;image-rendering:pixelated;border:1px solid #302c26}";
  document.head.append(styleTag);
  root.append(title, subtitle);
  let renderedCells = 0;

  for (const look of looks) {
    const section = document.createElement("section");
    section.className = "armor-panel";
    const heading = document.createElement("h2");
    heading.textContent = look.label + (animationStyle === "sword" ? " · SWORD-ALIGNED" : " · UNARMED");
    const grid = document.createElement("div");
    grid.className = "armor-grid";
    const corner = document.createElement("div");
    corner.className = "dir-label";
    corner.textContent = "DIR";
    grid.append(corner);
    for (const animation of animationNames) {
      const label = document.createElement("div");
      label.className = "anim-label";
      label.textContent =
        animationStyle === "unarmed" && animation === "attack"
          ? "attack*"
          : animation;
      grid.append(label);
    }

    for (const direction of directions) {
      const directionLabel = document.createElement("div");
      directionLabel.className = "dir-label";
      directionLabel.textContent = direction.toUpperCase();
      grid.append(directionLabel);
      for (const animation of animationNames) {
        const canvas = document.createElement("canvas");
        canvas.className = "frame-cell";
        canvas.width = 104;
        canvas.height = 100;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Could not create a preview canvas");
        ctx.imageSmoothingEnabled = false;
        const hasUnarmedAttackSheet =
          animationStyle !== "unarmed" || !animation.endsWith("attack");
        const layerAnimation = hasUnarmedAttackSheet ? animation : undefined;
        let bodySheet;
        if (layerAnimation) {
          heroAnimations.getHeroAnimationSheet(animationStyle, layerAnimation);
          bodySheet = await heroAnimations.whenHeroAnimationReady(
            animationStyle,
            layerAnimation,
          );
          if (!bodySheet) {
            throw new Error("Missing hero body sheet: " + animationStyle + "/" + layerAnimation);
          }
          paperDoll.getHeroArmorAnimationSheet(
            look.key,
            layerAnimation,
            animationStyle,
          );
          const armorSheet = await paperDoll.whenHeroArmorAnimationReady(
            look.key,
            layerAnimation,
            animationStyle,
          );
          if (!armorSheet) {
            throw new Error("Missing armor overlay: " + look.key + "/" + layerAnimation);
          }
        } else {
          bodySheet = await paperDoll.whenHeroLayerReady("body");
          paperDoll.getHeroLayerSheet(look.key);
          const armorSheet = await paperDoll.whenHeroLayerReady(look.key);
          if (!armorSheet) throw new Error("Missing fallback armor layer: " + look.key);
        }

        const frame = layerAnimation
          ? Math.floor(heroAnimations.HERO_ANIMATION_FRAME_COUNTS[layerAnimation] / 2)
          : 1;
        const result = paperDoll.drawHeroPaperDoll(
          ctx,
          null,
          {
            classId: "warrior",
            direction,
            frame,
            animation: layerAnimation,
            animationStyle,
            bodySheet,
            feetX: 52,
            feetY: 100,
            height: 100,
            options: { imageSmoothing: false },
            armor: {
              uid: 1,
              slot: "armor",
              name: look.base,
              base: look.base,
              rarity: "common",
              atk: 0,
              def: 1,
              hp: 0,
            },
          },
        );
        if (result !== "layered") {
          throw new Error("Expected layered hero draw, got " + result);
        }
        const pixels = ctx.getImageData(0, 0, 104, 100).data;
        let visiblePixels = 0;
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] > 0) visiblePixels += 1;
        }
        if (visiblePixels < 50) {
          throw new Error("Hero frame rendered mostly transparent: " + look.key + "/" + direction + "/" + animation);
        }
        canvas.dataset.frame = direction + "/" + animation;
        canvas.dataset.look = look.key;
        grid.append(canvas);
        renderedCells += 1;
      }
    }
    section.append(heading, grid);
    root.append(section);
  }

  document.body.append(root);
  return { renderedCells, title: title.textContent };
}`;

const RENDER_ICON_GALLERY_SCRIPT = `async () => {
  const itemArt = await import("/src/lib/itemArt.ts");
  const items = [
    { label: "CLOTH", base: "Cloth", expected: "icon-armor-cloth" },
    { label: "LEATHER VEST", base: "Leather Vest", expected: "icon-armor-leather-vest" },
    { label: "CHAIN MAIL · STEEL", base: "Chain Mail", expected: "icon-armor-chain-mail" },
    { label: "IRON PLATE", base: "Iron Plate", expected: "icon-armor-iron-plate" },
  ].map(({ label, base, expected }) => ({
    label,
    expected,
    item: { slot: "armor", name: base, base, rarity: "common" },
  }));
  document.documentElement.style.background = "#111";
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;padding:20px;background:#111;color:#eee;font:14px monospace";
  const root = document.createElement("main");
  root.style.cssText = "display:flex;gap:20px;align-items:start";
  for (const { label, expected, item } of items) {
    const cell = itemArt.getItemArtCell(item);
    if (cell?.sheet !== expected) {
      throw new Error(label + " mapped to " + cell?.sheet + ", expected " + expected);
    }
    if (!(await itemArt.whenItemArtReady(item))) {
      throw new Error("Missing inventory icon sheet: " + expected);
    }
    const section = document.createElement("section");
    section.style.cssText = "display:grid;gap:8px;justify-items:center;padding:12px;border:1px solid #544632;background:#171513";
    const title = document.createElement("div");
    title.textContent = label;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx || !itemArt.drawItemSheetArt(ctx, item, 0, 0, 64)) {
      throw new Error("Could not draw inventory icon: " + expected);
    }
    section.append(title, canvas);
    root.append(section);
  }
  document.body.append(root);
  return { sheets: items.map(({ expected }) => expected) };
}`;

test("browser renders sword-aligned and unarmed armor galleries in all directions", {
  timeout: 120_000,
}, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  const outputDirectory = path.resolve(process.cwd(), "../../generated-artifacts");
  const failedRequests: string[] = [];
  const consoleErrors: string[] = [];
  const requestedHeroLayers = new Set<string>();
  const expectedSwordLayers: string[] = [];
  await mkdir(outputDirectory, { recursive: true });

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage({
      viewport: { width: 1200, height: 1500 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        failedRequests.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on("request", (request) => {
      const match = request.url().match(
        /hero-layers\/(armor-(?:cloth|leather-vest|chain-mail|iron-plate)(?:-[^/?]+)?\.png)/,
      );
      if (match) requestedHeroLayers.add(match[1]);
    });
    await page.goto(url, { waitUntil: "networkidle" });

    for (const style of ["sword", "unarmed"] as const) {
      const result = await page.evaluate(
        `(${RENDER_GALLERY_SCRIPT})(${JSON.stringify(style)})`,
      );
      assert.equal(result.renderedCells, 128, `${style} should render 4 armors × 8 animations × 4 directions`);
      assert.equal(result.title, style === "sword" ? "WARRIOR · IRON SWORD EQUIPPED" : "WARRIOR · NO WEAPON");
      const screenshotPath = path.join(
        outputDirectory,
        `warrior-armor-${style}-alignment.png`,
      );
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`Warrior ${style} armor screenshot: ${screenshotPath}`);
    }

    const iconResult = await page.evaluate(`(${RENDER_ICON_GALLERY_SCRIPT})()`);
    assert.deepEqual(iconResult.sheets, [
      "icon-armor-cloth",
      "icon-armor-leather-vest",
      "icon-armor-chain-mail",
      "icon-armor-iron-plate",
    ]);
    const iconScreenshotPath = path.join(
      outputDirectory,
      "warrior-armor-final-icons.png",
    );
    await page.screenshot({
      path: iconScreenshotPath,
      clip: { x: 0, y: 0, width: 520, height: 120 },
    });
    console.log(`Final armor icon screenshot: ${iconScreenshotPath}`);

    for (const look of ["armor-cloth", "armor-leather", "armor-mail", "armor-iron-plate"]) {
      const prefix = {
        "armor-cloth": "armor-cloth",
        "armor-leather": "armor-leather-vest",
        "armor-mail": "armor-chain-mail",
        "armor-iron-plate": "armor-iron-plate",
      }[look];
      for (const animation of ["idle", "walk", "run", "hurt", "death"]) {
        expectedSwordLayers.push(`${prefix}-${animation}-sword.png`);
      }
      expectedSwordLayers.push(`${prefix}-attack.png`);
      expectedSwordLayers.push(`${prefix}-walkattack.png`, `${prefix}-runattack.png`);
    }
    for (const filename of expectedSwordLayers) {
      assert.ok(requestedHeroLayers.has(filename), `browser should load ${filename}`);
    }
    for (const look of ["armor-cloth", "armor-leather", "armor-mail", "armor-iron-plate"]) {
      const prefix = {
        "armor-cloth": "armor-cloth",
        "armor-leather": "armor-leather-vest",
        "armor-mail": "armor-chain-mail",
        "armor-iron-plate": "armor-iron-plate",
      }[look];
      for (const animation of ["idle", "walk", "run", "hurt", "death"]) {
        assert.ok(
          requestedHeroLayers.has(`${prefix}-${animation}.png`),
          `unarmed style should keep loading ${prefix}-${animation}.png`,
        );
      }
      assert.ok(
        requestedHeroLayers.has(`${prefix}.png`),
        `unarmed attack fallback should keep using ${prefix}.png`,
      );
    }
    assert.deepEqual(failedRequests, [], "all hero and armor sheets should load");
    assert.deepEqual(consoleErrors, [], "the browser should render the galleries without errors");
  } finally {
    await browser?.close().catch(() => undefined);
    server.kill("SIGTERM");
  }
});
