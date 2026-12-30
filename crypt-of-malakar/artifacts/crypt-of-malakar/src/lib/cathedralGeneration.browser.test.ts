import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import { CURRENT_MAP_CATALOG_VERSION } from "./floorHistory";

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

test("D9-D12 generate Cathedral maps and render their tiles at phone viewports", {
  timeout: 90_000,
}, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 780, height: 360 } });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() =>
      typeof (window as any).__generateLevelForTests === "function"
    );

    const floors = await page.evaluate((catalogVersion) => {
      const generate = (window as any).__generateLevelForTests as (
        depth: number,
        seed: number,
        mapVersion: number,
        merchantInDungeon: boolean,
      ) => any;
      return [9, 10, 11, 12].map((depth) => {
        const level = generate(depth, 4711, catalogVersion, false);
        return {
          depth,
          w: level.w,
          h: level.h,
          stairsKillGoal: level.stairsKillGoal,
          stairsEliteRequired: level.stairsEliteRequired,
          stairsUnlocked: level.stairsUnlocked,
          bossRoomStyle: level.bossRoomStyle,
          hasBossRoom: Boolean(level.bossRoom),
          water: Array.from(level.scenery).filter((value) => value === 5).length,
          runner: Array.from(level.scenery).filter((value) => value === 6).length,
          spawnIsWall: level.tiles[level.spawn.y * level.w + level.spawn.x] === 1,
          stairsIsWall: level.tiles[level.stairs.y * level.w + level.stairs.x] === 1,
        };
      });
    }, CURRENT_MAP_CATALOG_VERSION);
    for (const floor of floors.slice(0, 3)) {
      assert.ok(floor.w >= 28 && floor.h >= 22, `D${floor.depth} should generate a floor`);
      assert.ok(floor.stairsKillGoal >= 3, `D${floor.depth} should have a kill goal`);
      assert.equal(floor.stairsEliteRequired, true, `D${floor.depth} should require its final Elite`);
      assert.equal(floor.spawnIsWall, false);
      assert.equal(floor.stairsIsWall, false);
    }
    const finalFloor = floors[3]!;
    assert.equal(finalFloor.stairsKillGoal, 0, "D12 is reserved for the Reaper boss");
    assert.equal(Boolean(finalFloor.stairsEliteRequired), false);
    assert.equal(finalFloor.bossRoomStyle, "reaper");
    assert.equal(finalFloor.hasBossRoom, true);
    assert.equal(finalFloor.stairsUnlocked, true);
    assert.equal(floors[0]?.water > 0, true, "D9 should contain shallow water patches");
    assert.equal(floors[0]?.runner > 0, true, "D9 should dress a large hall with a runner");

    for (const tile of [
      "cathedral_floor.png",
      "cathedral_floor_water.png",
      "cathedral_floor_runner.png",
      "cathedral_wall_face.png",
      "cathedral_wall_face_window.png",
      "cathedral_wall_face_drip.png",
      "cathedral_wall_top.png",
    ]) {
      const status = await page.evaluate(async (name) =>
        (await fetch(`/painted-tiles/${name}`)).status, tile);
      assert.equal(status, 200, `${tile} should load`);
    }
    for (const bossArt of [
      "/bosses/boss-reaper-idle.png",
      "/bosses/boss-reaper-rage.png",
      "/enemies/tiny-fantasy/Warlock-Sheet-90.png",
    ]) {
      const status = await page.evaluate(async (path) =>
        (await fetch(path)).status, bossArt);
      assert.equal(status, 200, `${bossArt} should load`);
    }

    for (const viewport of [
      { width: 780, height: 360, label: "landscape" },
      { width: 390, height: 844, label: "portrait" },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const rendered = await page.evaluate(async (catalogVersion) => {
        const generate = (window as any).__generateLevelForTests as (
          depth: number,
          seed: number,
          mapVersion: number,
          merchantInDungeon: boolean,
        ) => any;
        const {
          drawPaintedFloorBackground,
          getPaintedWallLayer,
          pickCathedralWallFaceVariant,
        } =
          await import("/src/lib/render/paintedFloorBackground.ts");
        const level = generate(9, 4711, catalogVersion, false);
        document.body.innerHTML = "";
        document.body.style.cssText = "margin:0;background:#08080d;display:grid;place-items:center;min-height:100vh";
        const stage = document.createElement("div");
        stage.style.cssText = "position:relative;width:min(100vw,150vh);aspect-ratio:3/2;overflow:hidden;background:#14262e";
        const background = document.createElement("canvas");
        const game = document.createElement("canvas");
        for (const canvas of [background, game]) {
          canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated";
          stage.append(canvas);
        }
        game.style.opacity = "0";
        document.body.append(stage);
        const theme = {
          name: "THE DROWNED CATHEDRAL",
          biome: "cathedral",
          bg: "#14262e",
          floor1: "#526f78",
          floor2: "#3e5e68",
          floorHi: "#83a3a8",
          wallLit: "#63818a",
          wallDark: "#263c47",
          wallTop: "#8ba9ad",
          crack: "#34545e",
          glow: "155,118,234",
          mote: "#9ed9dc",
          outdoor: false,
        };
        let windowTile: { x: number; y: number } | null = null;
        for (let y = 0; y < level.h && !windowTile; y += 1) {
          for (let x = 0; x < level.w; x += 1) {
            if (
              level.tiles[y * level.w + x] === 1 &&
              getPaintedWallLayer(level, x, y, false) === "face" &&
              pickCathedralWallFaceVariant(x, y) === "window"
            ) {
              windowTile = { x, y };
              break;
            }
          }
        }
        const centerX = windowTile ? windowTile.x * 16 : level.w * 8;
        const centerY = windowTile ? (windowTile.y + 1) * 16 : level.h * 8;
        const cameraX = Math.max(0, Math.min(level.w * 16 - 240, centerX - 120));
        const cameraY = Math.max(0, Math.min(level.h * 16 - 160, centerY - 80));
        let lights: unknown = null;
        for (let attempt = 0; attempt < 60; attempt += 1) {
          lights = drawPaintedFloorBackground(
            background,
            game,
            level,
            theme as any,
            cameraX,
            cameraY,
            true,
          );
          if (background.dataset.mapReady === "true") break;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        return {
          ready: background.dataset.mapReady === "true",
          biome: background.dataset.biome,
          canvasWidth: background.width,
          canvasHeight: background.height,
          lights: Array.isArray(lights) ? lights.length : 0,
          hasWindow: windowTile !== null,
        };
      }, CURRENT_MAP_CATALOG_VERSION);
      assert.equal(rendered.ready, true, `D9 background should render in ${viewport.label}`);
      assert.equal(rendered.biome, "cathedral");
      await page.screenshot({
        path: join(tmpdir(), `cathedral-d9-${viewport.label}.png`),
        fullPage: true,
      });
    }
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
