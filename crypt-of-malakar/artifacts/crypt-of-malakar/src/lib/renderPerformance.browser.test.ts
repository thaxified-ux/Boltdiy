import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import { skipControlsTutorial } from "./ashfenWalkableVillageTestUtils";

async function startViteServer() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    listener.once("listening", resolve);
    listener.once("error", reject);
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

test("render benchmark measures crowded floor, boss arena, and village on a phone viewport", { timeout: 90_000 }, async () => {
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
      isMobile: true,
      hasTouch: true,
    });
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

    const timings = await page.evaluate(async () => {
      const { drawGameScene } = await import("/src/lib/render/scene.ts");
      const liveState = (window as any).__game?.current;
      if (!liveState?.hero || !liveState.level) throw new Error("Game state was not ready");
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 160;
      const theme = {
        name: "Crypt",
        bg: "#0c0807",
        floor1: "#3b2a1a",
        floor2: "#2d2013",
        floorHi: "#4a3520",
        wallLit: "#6b4a2a",
        wallDark: "#2a1a0f",
        wallTop: "#8a6238",
        crack: "#1b1109",
        glow: "255,132,50",
        mote: "#d6b979",
      };
      const options = {
        theme,
        shakeEnabled: false,
        touchActionsEnabled: true,
        guardianSlamWindup: 0.72,
        guardianSlamRadius: 26,
        isBossRoomSealed: new Function("state", "return false"),
        getBossRoomGatePosition: new Function("level", "return ({x: 1, y: 1})"),
        playerHitOpacity: new Function("remaining", "now", "return 1"),
      };
      const floorSize = 56 * 38;
      const crowded = structuredClone(liveState);
      crowded.villageOpen = false;
      crowded.walkableVillage = false;
      crowded.depth = 3;
      crowded.t = 2;
      crowded.level = {
        ...crowded.level,
        w: 56,
        h: 38,
        tiles: new Uint8Array(floorSize),
        scenery: new Uint8Array(floorSize),
        gates: [],
        stairsUnlocked: true,
        stairsKillCount: 14,
        stairsKillGoal: 14,
        stairsTargetKilled: true,
      };
      for (let y = 0; y < 38; y += 1) {
        for (let x = 0; x < 56; x += 1) {
          crowded.level.tiles[y * 56 + x] =
            x === 0 || y === 0 || x === 55 || y === 37 ? 1 : ((x + y) % 19 === 0 ? 3 : 0);
        }
      }
      crowded.explored = new Uint8Array(floorSize).fill(1);
      crowded.hero.x = 28 * 16;
      crowded.hero.y = 19 * 16;
      crowded.cam = { x: crowded.hero.x - 120, y: crowded.hero.y - 80 };
      crowded.enemies = [];
      for (let i = 0; i < 22; i += 1) {
        crowded.enemies.push({
          id: i + 1,
          kind: ["ogre", "wolf", "boar", "skeleton"][i % 4],
          x: crowded.cam.x + 30 + (i % 6) * 34,
          y: crowded.cam.y + 27 + Math.floor(i / 6) * 29,
          hp: 45,
          maxHp: 70,
          hurtT: 0,
          hitFlashT: 0,
          dir: "down",
          elite: i % 3 === 0 ? "SAVAGE" : null,
        });
      }
      crowded.loot = [];
      for (let i = 0; i < 34; i += 1) {
        crowded.loot.push({
          kind: i % 3 === 0 ? "gold" : i % 3 === 1 ? "hp" : "relic",
          x: crowded.cam.x + (i * 29) % 225,
          y: crowded.cam.y + (i * 17) % 145,
          bob: i * 0.2,
        });
      }
      crowded.particles = [];
      for (let i = 0; i < 260; i += 1) {
        crowded.particles.push({
          x: crowded.cam.x + (i * 23) % 240,
          y: crowded.cam.y + (i * 31) % 160,
          color: i % 2 ? "#ffb05c" : "#d94a2a",
        });
      }
      crowded.floats = [];
      for (let i = 0; i < 18; i += 1) {
        crowded.floats.push({
          x: crowded.cam.x + (i * 19) % 240,
          y: crowded.cam.y + (i * 13) % 160,
          text: "+12",
          color: "#f5c542",
        });
      }

      const bossArena = structuredClone(crowded);
      bossArena.depth = 4;
      bossArena.enemies = [{
        id: 200,
        kind: "malakar",
        x: bossArena.hero.x + 18,
        y: bossArena.hero.y - 16,
        hp: 380,
        maxHp: 380,
        hurtT: 0,
        hitFlashT: 0,
        dir: "left",
        boss: true,
      }];
      bossArena.loot = [];
      bossArena.particles = crowded.particles.slice(0, 100);
      bossArena.floats = [];

      const village = structuredClone(liveState);
      village.villageOpen = true;
      village.walkableVillage = true;
      village.t = 2;
      village.enemies = [];
      village.loot = [];
      village.particles = [];
      village.floats = [];

      const scenes = [
        ["crowded floor", crowded],
        ["boss arena", bossArena],
        ["village", village],
      ] as const;
      const result: Record<string, number> = {};
      for (const [name, scene] of scenes) {
        for (let i = 0; i < 24; i += 1) {
          scene.t += 1 / 60;
          drawGameScene(canvas, scene, options);
        }
        const start = performance.now();
        for (let i = 0; i < 180; i += 1) {
          scene.t += 1 / 60;
          drawGameScene(canvas, scene, options);
        }
        result[name] = (performance.now() - start) / 180;
      }
      drawGameScene(canvas, village, options);
      const context = canvas.getContext("2d")!;
      const fpsOffPixels = new Uint8ClampedArray(
        context.getImageData(0, 0, canvas.width, canvas.height).data,
      );
      drawGameScene(canvas, village, { ...options, showFps: true, fps: 60 });
      const fpsOnPixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let fpsOverlayChangedPixels = false;
      for (let i = 0; i < fpsOffPixels.length; i += 4) {
        if (
          fpsOffPixels[i] !== fpsOnPixels[i] ||
          fpsOffPixels[i + 1] !== fpsOnPixels[i + 1] ||
          fpsOffPixels[i + 2] !== fpsOnPixels[i + 2] ||
          fpsOffPixels[i + 3] !== fpsOnPixels[i + 3]
        ) {
          fpsOverlayChangedPixels = true;
          break;
        }
      }
      return { timings: result, fpsOverlayChangedPixels };
    });
    console.log("Phone viewport 412x915, 240x160 canvas average render ms/frame:", timings);
    assert.deepEqual(Object.keys(timings.timings), ["crowded floor", "boss arena", "village"]);
    assert.ok(
      Object.values(timings.timings).every(
        (duration) => Number.isFinite(duration) && duration > 0,
      ),
    );
    assert.equal(
      timings.fpsOverlayChangedPixels,
      false,
      "FPS text is rendered in the HTML overlay rather than painted onto the canvas",
    );
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
