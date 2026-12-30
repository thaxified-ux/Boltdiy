import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import { chooseVillageClass } from "./ashfenWalkableVillageTestUtils";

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
  "Options exports a save code and requires validation plus confirmation to import",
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
        viewport: { width: 402, height: 874 },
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
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await chooseVillageClass(page, "warrior");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "EXPORT SAVE" }).click();
      const exportDialog = page.getByTestId("save-export-dialog");
      await exportDialog.waitFor({ state: "visible" });
      const code = await page.getByTestId("save-export-code").inputValue();
      assert.match(code, /^CRYPT-OF-MALAKAR-SAVE-1:/);
      await exportDialog.getByRole("button", { name: "CLOSE" }).click();

      await page.getByRole("button", { name: "IMPORT SAVE" }).click();
      const importDialog = page.getByTestId("save-import-dialog");
      await importDialog.getByTestId("save-import-code").fill(code);
      await importDialog.getByRole("button", { name: "VALIDATE" }).click();
      assert.match(await importDialog.textContent() ?? "", /VALID SAVE/);
      const confirm = importDialog.getByTestId("confirm-save-import");
      await confirm.waitFor({ state: "visible" });
      await confirm.click();
      await importDialog.waitFor({ state: "detached" });
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
