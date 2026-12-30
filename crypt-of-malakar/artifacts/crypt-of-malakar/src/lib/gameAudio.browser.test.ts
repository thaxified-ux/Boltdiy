import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";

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
    if (server.exitCode !== null) {
      throw new Error(`Vite stopped before ready.\n${output}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return { server, url };
    } catch {
      // Wait for Vite to open the port.
    }
    await delay(100);
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not become ready.\n${output}`);
}

function createSilentWav() {
  const sampleRate = 8000;
  const sampleCount = sampleRate;
  const dataSize = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataSize, 40);
  return wav;
}

test(
  "background music recovers after audio interruptions and stays off when disabled",
  { timeout: 60_000 },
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
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/crypt-theme.mp3", (route) =>
        route.fulfill({
          status: 200,
          contentType: "audio/wav",
          body: createSilentWav(),
        }),
      );
      await page.addInitScript(() => {
        const stats = {
          musicPlayCalls: 0,
          oscillatorCreations: 0,
          context: null as AudioContext | null,
        };
        const originalPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          if (this.dataset.testid === "crypt-background-music") {
            stats.musicPlayCalls += 1;
          }
          return originalPlay.call(this);
        };
        const audioContext = window.AudioContext;
        if (audioContext) {
          const createGain = audioContext.prototype.createGain;
          audioContext.prototype.createGain = function () {
            stats.context = this;
            return createGain.call(this);
          };
          const createOscillator = audioContext.prototype.createOscillator;
          audioContext.prototype.createOscillator = function () {
            stats.oscillatorCreations += 1;
            return createOscillator.call(this);
          };
        }
        (window as any).__audioInterruptionTest = stats;
      });

      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "OPTIONS" }).click();
      const music = page.locator('audio[data-testid="crypt-background-music"]');
      await music.waitFor({ state: "attached" });
      await page.waitForFunction(() => {
        const audio = document.querySelector(
          'audio[data-testid="crypt-background-music"]',
        ) as HTMLAudioElement | null;
        const stats = (window as any).__audioInterruptionTest;
        return Boolean(audio && !audio.paused && stats.musicPlayCalls > 0);
      });

      const firstPlayCount = await page.evaluate(
        () => (window as any).__audioInterruptionTest.musicPlayCalls as number,
      );
      await page.evaluate(() => {
        (
          document.querySelector(
            'audio[data-testid="crypt-background-music"]',
          ) as HTMLAudioElement
        ).pause();
      });
      await page.waitForFunction(
        (previousCalls) =>
          (window as any).__audioInterruptionTest.musicPlayCalls > previousCalls,
        firstPlayCount,
      );
      await page.waitForFunction(
        () =>
          !(
            document.querySelector(
              'audio[data-testid="crypt-background-music"]',
            ) as HTMLAudioElement
          ).paused,
      );

      const afterPauseRecovery = await page.evaluate(
        () => (window as any).__audioInterruptionTest.musicPlayCalls as number,
      );
      await page.evaluate(() => {
        (
          document.querySelector(
            'audio[data-testid="crypt-background-music"]',
          ) as HTMLAudioElement
        ).pause();
        const context = (window as any).__audioInterruptionTest
          .context as AudioContext;
        context.dispatchEvent(new Event("statechange"));
      });
      await page.waitForFunction(
        (previousCalls) =>
          (window as any).__audioInterruptionTest.musicPlayCalls > previousCalls,
        afterPauseRecovery,
      );
      await page.waitForFunction(
        () =>
          !(
            document.querySelector(
              'audio[data-testid="crypt-background-music"]',
            ) as HTMLAudioElement
          ).paused,
      );

      const oscillatorsBeforeEffect = await page.evaluate(
        () =>
          (window as any).__audioInterruptionTest.oscillatorCreations as number,
      );
      await page.getByRole("button", { name: /PREVIEW EFFECT/ }).click();
      await page.waitForFunction(
        (previousCount) =>
          (window as any).__audioInterruptionTest.oscillatorCreations >
          previousCount,
        oscillatorsBeforeEffect,
      );

      await page.locator('[data-option-index="0"]').click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.music === false;
      });
      const playCallsAfterDisable = await page.evaluate(
        () => (window as any).__audioInterruptionTest.musicPlayCalls as number,
      );
      await page.evaluate(() => {
        (
          document.querySelector(
            'audio[data-testid="crypt-background-music"]',
          ) as HTMLAudioElement
        ).pause();
        const context = (window as any).__audioInterruptionTest
          .context as AudioContext;
        context.dispatchEvent(new Event("statechange"));
      });
      await page.waitForTimeout(1400);
      const finalAudioState = await page.evaluate(() => ({
        musicPlayCalls: (window as any).__audioInterruptionTest.musicPlayCalls,
        musicPaused: (
          document.querySelector(
            'audio[data-testid="crypt-background-music"]',
          ) as HTMLAudioElement
        ).paused,
        settings: JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        ),
      }));
      assert.equal(finalAudioState.musicPaused, true);
      assert.equal(finalAudioState.settings.music, false);
      assert.equal(finalAudioState.musicPlayCalls, playCallsAfterDisable);
      assert.deepEqual(pageErrors, []);
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
