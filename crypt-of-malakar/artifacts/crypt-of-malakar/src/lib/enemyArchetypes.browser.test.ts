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
  "bone archer gives a telegraphed shot that can be dodged",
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
        viewport: { width: 412, height: 915 },
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.goto(url, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const x = Math.floor(state.level.w / 2) - 4;
        const y = Math.floor(state.level.h / 2);
        // Create a small open test lane so the result depends on the archer AI,
        // not on whatever random room the current static floor uses.
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = 0; dx <= 7; dx += 1) {
            state.level.tiles[(y + dy) * state.level.w + x + dx] = 0;
          }
        }
        state.hero.x = (x + 1) * 16 + 8;
        state.hero.y = y * 16 + 8;
        state.hero.maxHp = 100;
        state.hero.hp = 100;
        state.enemies = [{
          id: 99001,
          kind: "boneArcher",
          x: (x + 6) * 16 + 8,
          y: y * 16 + 8,
          hp: 13,
          maxHp: 13,
          dmg: 4,
          spd: 13,
          atkCd: 0,
          hurtT: 0,
          dir: "left",
          xp: 0,
          gold: 0,
        }];
        state.shots = [];
        const controls = (window as any).__touchControls.current;
        for (const key of Object.keys(controls)) controls[key] = false;
        controls.mx = 0;
        controls.my = 0;
      });

      await page.waitForFunction(
        () => (window as any).__game.current.enemies[0]?.aimT !== undefined,
        { timeout: 3_000 },
      );
      const aimedPosition = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          target: { x: state.enemies[0].aimX, y: state.enemies[0].aimY },
          hero: { x: state.hero.x, y: state.hero.y },
        };
      });
      assert.deepEqual(aimedPosition.target, aimedPosition.hero, "aim must lock before firing");
      await page.waitForFunction(
        () => (window as any).__game.current.shots.some((shot: any) => shot.kind === "arrow"),
        { timeout: 3_000 },
      );
      await page.waitForFunction(() => (window as any).__game.current.hero.hp < 100, {
        timeout: 3_000,
      });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const archer = state.enemies[0];
        const x = Math.floor(archer.x / 16) - 6;
        const y = Math.floor(archer.y / 16);
        state.hero.x = (x + 1) * 16 + 8;
        state.hero.y = y * 16 + 8;
        state.hero.hp = 100;
        state.shots = [];
        archer.atkCd = 0;
        archer.aimT = undefined;
        archer.aimX = undefined;
        archer.aimY = undefined;
      });
      await page.waitForFunction(
        () => (window as any).__game.current.enemies[0]?.aimT !== undefined,
        { timeout: 3_000 },
      );
      await page.evaluate(() => {
        // Step perpendicular to the locked arrow lane during its warning.
        (window as any).__touchControls.current.my = 1;
      });
      await page.waitForFunction(
        () => (window as any).__game.current.shots.some((shot: any) => shot.kind === "arrow"),
        { timeout: 3_000 },
      );
      await page.evaluate(() => {
        (window as any).__game.current.enemies[0].atkCd = 10;
      });
      await page.waitForFunction(
        () => (window as any).__game.current.shots.length === 0,
        { timeout: 3_000 },
      );
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.hero.hp),
        100,
        "moving off the marked lane must avoid the arrow",
      );
      assert.deepEqual(pageErrors, [], "the encounter should not produce browser errors");
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "Wilds monster atlases draw in the live game scene",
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
        viewport: { width: 412, height: 915 },
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        (window as any).__monsterAtlasDraws = [];
        const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
          const source = image instanceof HTMLImageElement ? image.currentSrc || image.src : "";
          if (/\/monster-(wolf|boar|ogre|wisp)\.png(?:$|\?)/.test(source)) {
            (window as any).__monsterAtlasDraws.push(new URL(source).pathname);
          }
          return originalDrawImage.call(this, image, ...args as [any]);
        };
      });
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.goto(url, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const { x, y } = state.hero;
        state.enemies = [
          {
            id: 99101, kind: "wolf", x: x - 32, y: y - 24, hp: 30, maxHp: 30,
            dmg: 0, spd: 0, atkCd: 10, hurtT: 0, dir: "down", moving: true,
            wolfLungeWindup: 0.5,
          },
          {
            id: 99102, kind: "boar", x: x + 32, y: y - 24, hp: 30, maxHp: 30,
            dmg: 0, spd: 0, atkCd: 10, hurtT: 0, dir: "right", moving: true,
            chargeWindup: 0.5, chargeX: x - 32, chargeY: y - 24,
          },
          {
            id: 99103, kind: "ogre", x: x - 32, y: y + 24, hp: 30, maxHp: 30,
            dmg: 0, spd: 0, atkCd: 10, hurtT: 0, dir: "up", moving: true,
            ogreSlamT: 0.5,
          },
          {
            id: 99104, kind: "wisp", x: x + 32, y: y + 24, hp: 30, maxHp: 30,
            dmg: 0, spd: 0, atkCd: 10, hurtT: 0, dir: "left", moving: true,
          },
        ];
      });

      await page.waitForFunction(
        () => {
          const drawn = new Set((window as any).__monsterAtlasDraws ?? []);
          return ["wolf", "boar", "ogre", "wisp"].every((kind) =>
            [...drawn].some((url) => String(url).endsWith(`/monster-${kind}.png`)),
          );
        },
        { timeout: 10_000 },
      );
      const drawnAtlases = await page.evaluate(() =>
        [...new Set((window as any).__monsterAtlasDraws)].sort(),
      );
      assert.deepEqual(drawnAtlases, [
        "/monster-boar.png",
        "/monster-ogre.png",
        "/monster-wisp.png",
        "/monster-wolf.png",
      ]);
      assert.deepEqual(pageErrors, [], "monster atlas drawing should not create browser errors");
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
