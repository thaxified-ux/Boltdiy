import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { openVillageClassSelection } from "./ashfenWalkableVillageTestUtils";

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

async function readHudVisibility(page: Page) {
  return page.evaluate(() => {
    const bars = document.querySelector<HTMLElement>(".landscape-hud-bars");
    const minimap = document.querySelector<HTMLElement>(".landscape-minimap-canvas");
    if (!bars || !minimap) return null;
    return {
      bars: getComputedStyle(bars).visibility,
      minimap: getComputedStyle(minimap).visibility,
    };
  });
}

test("Ranger starts with equipped class gear and landscape HUD stays behind the bag", {
  timeout: 150_000,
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
      viewport: { width: 844, height: 390 },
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
    assert.equal(
      await page.evaluate(() => window.innerWidth > window.innerHeight),
      true,
      "the shared HUD check runs at a landscape viewport",
    );

    await page.getByTestId("title-press-start-button").click();
    await page.getByTestId("title-screen").getByRole("button", { name: "NEW GAME" }).click();
    await openVillageClassSelection(page);
    await page.getByTestId("class-option-ranger").click();
    await page.waitForFunction(() => {
      const state = (window as any).__game?.current;
      return state?.classChosen && state?.hero?.classId === "ranger";
    });

    const rangerSmithLine = "A bow, a hood, a coat. Wear them well, ranger.";
    const dialogue = page.getByTestId("village-dialogue");
    await dialogue.waitFor({ state: "visible" });
    const advanceDialogue = page.getByTestId("village-dialogue-advance");
    await advanceDialogue.click();
    const renderedDialogue = (await dialogue.locator("p").textContent())?.replace("▌", "").trim();
    assert.equal(
      renderedDialogue,
      "A bow a hood a coat. Wear them well ranger.",
      `unexpected Ranger smith dialogue: ${renderedDialogue}`,
    );
    await advanceDialogue.click();
    await page.waitForFunction(() => !(window as any).__game?.current?.villageConversationOpen);

    const initialRanger = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        classId: state.hero.classId,
        classChosen: state.classChosen,
        firstKillIronSwordDropped: state.firstKillIronSwordDropped,
        newItemsSeen: state.newItemsSeen,
        equipped: {
          weapon: state.hero.equip.weapon?.base ?? null,
          armor: state.hero.equip.armor?.base ?? null,
          helmet: state.hero.equip.helmet?.base ?? null,
        },
        bag: state.hero.bag.map((item: any) => ({
          uid: item.uid,
          name: item.name,
          base: item.base,
          slot: item.slot,
          atk: item.atk,
          def: item.def,
          hp: item.hp,
          rarity: item.rarity,
          classId: item.classId,
          isNew: item.isNew,
        })),
      };
    });
    assert.equal(initialRanger.classId, "ranger");
    assert.equal(initialRanger.classChosen, true);
    assert.equal(initialRanger.firstKillIronSwordDropped, true);
    assert.equal(initialRanger.newItemsSeen, false);
    assert.deepEqual(initialRanger.equipped, {
      weapon: "Worn Shortbow",
      armor: "Scout Leathers",
      helmet: "Scout Hood",
    });
    assert.deepEqual(initialRanger.bag, [], "the auto-equipped starter gear is not duplicated in the bag");

    const visibleBeforeOpen = await readHudVisibility(page);
    assert.deepEqual(visibleBeforeOpen, { bars: "visible", minimap: "visible" });

    await page.getByTestId("inventory-open-button").click();
    const bagPanel = page.getByTestId("inventory-panel");
    await bagPanel.waitFor({ state: "visible" });
    assert.deepEqual(await readHudVisibility(page), { bars: "hidden", minimap: "hidden" });
    assert.equal(await bagPanel.locator('[data-testid^="new-inventory-item-dot-"]').count(), 0);

    const loadedArt = page.getByTestId("ranger-art-loading");
    await loadedArt.waitFor({ state: "detached", timeout: 15_000 });
    await bagPanel.getByRole("button", { name: "CLOSE" }).click();
    await bagPanel.waitFor({ state: "hidden" });
    assert.deepEqual(await readHudVisibility(page), { bars: "visible", minimap: "visible" });
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
