import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  enterD1FromAshfen,
  openVillageClassSelection,
} from "./ashfenWalkableVillageTestUtils";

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
      if ((await fetch(url)).ok) return { server, url };
    } catch {
      // Vite is still starting.
    }
    await delay(100);
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not become ready.\n${output}`);
}

test("all custom key bindings work after reload without triggering other actions", { timeout: 60_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const key = "gba-diablo-settings-v1";
      const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...settings, storyIntro: false }));
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();

    const customBindings = [
      { action: "moveUp", label: "MOVE UP", code: "KeyW", key: "w" },
      { action: "moveDown", label: "MOVE DOWN", code: "KeyS", key: "s" },
      { action: "moveLeft", label: "MOVE LEFT", code: "KeyA", key: "a" },
      { action: "moveRight", label: "MOVE RIGHT", code: "KeyD", key: "d" },
      { action: "attack", label: "ATTACK", code: "KeyF", key: "f" },
      { action: "skill1", label: "SKILL 1", code: "KeyZ", key: "z" },
      { action: "skill2", label: "SKILL 2", code: "KeyX", key: "x" },
      { action: "skill3", label: "SKILL 3", code: "KeyC", key: "c" },
      { action: "potionHp", label: "HEALTH POTION", code: "KeyH", key: "h" },
      { action: "potionMp", label: "MANA POTION", code: "KeyJ", key: "j" },
      { action: "inventory", label: "INVENTORY", code: "KeyK", key: "k" },
      { action: "menu", label: "GAME MENU", code: "KeyL", key: "l" },
    ] as const;

    await page.getByRole("button", { name: "OPTIONS" }).click();
    await page.getByRole("button", { name: /KEY BINDINGS/ }).click();
    await page.getByRole("button", { name: /ATTACK/ }).click();
    await page.keyboard.press("f");
    await page.getByRole("status").getByText(/ATTACK SET TO F/).waitFor();
    await page.getByRole("button", { name: /MOVE UP/ }).click();
    await page.keyboard.press("f");
    await page.getByRole("status").getByText(/IS USED BY ATTACK/).waitFor();
    await page.keyboard.press("Tab");
    await page.getByRole("status").getByText(/USE A LETTER, NUMBER, ARROW/).waitFor();
    await page.getByRole("button", { name: "CANCEL KEY CHANGE" }).click();

    await page.getByRole("button", { name: /ATTACK/ }).click();
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", {
        key: "z",
        code: "KeyY",
        bubbles: true,
      }));
    });
    await page.getByRole("status").getByText(/ATTACK SET TO Z/).waitFor();
    const internationalBinding = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
    );
    assert.equal(internationalBinding.keyBindings.attack, "KeyY");
    assert.equal(internationalBinding.keyBindingLabels.attack, "Z");

    for (const binding of customBindings) {
      await page.getByRole("button", { name: new RegExp(binding.label) }).click();
      await page.keyboard.press(binding.key);
      await page.getByRole("status")
        .getByText(new RegExp(`${binding.label} SET TO ${binding.key.toUpperCase()}`))
        .waitFor();
    }

    const expectedBindings = Object.fromEntries(
      customBindings.map(({ action, code }) => [action, code]),
    );
    const expectedLabels = Object.fromEntries(
      customBindings.map(({ action, key }) => [action, key.toUpperCase()]),
    );
    const savedBindings = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}").keyBindings,
    );
    const savedLabels = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}").keyBindingLabels,
    );
    assert.deepEqual(savedBindings, expectedBindings, "every action should save its distinct custom key");
    assert.deepEqual(savedLabels, expectedLabels, "each key should save its layout-specific display label");
    await page.getByRole("button", { name: /BACK/ }).click();
    await page.reload({ waitUntil: "networkidle" });
    const reloadedBindings = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}").keyBindings,
    );
    const reloadedLabels = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}").keyBindingLabels,
    );
    assert.deepEqual(reloadedBindings, expectedBindings, "all custom keys should survive page reload");
    assert.deepEqual(reloadedLabels, expectedLabels, "layout-specific labels should survive page reload");

    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /NEW GAME/ }).click();
    await enterD1FromAshfen(page);
    const desktopLayout = await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>(".phone-game-frame")?.getBoundingClientRect();
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')?.getBoundingClientRect();
      const controls = document.querySelector<HTMLElement>(".phone-game-controls");
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        frame: frame ? {
          left: frame.left,
          right: frame.right,
          top: frame.top,
          bottom: frame.bottom,
          width: frame.width,
        } : null,
        canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
        touchControlsDisplay: controls ? getComputedStyle(controls).display : null,
      };
    });
    assert.ok(desktopLayout.frame);
    assert.equal(desktopLayout.touchControlsDisplay, "none", "desktop landscape hides touch controls");
    assert.equal(desktopLayout.scrollWidth, desktopLayout.viewportWidth, "desktop landscape has no horizontal overflow");
    assert.ok(desktopLayout.frame.left >= 0 && desktopLayout.frame.right <= desktopLayout.viewportWidth);
    assert.ok(desktopLayout.frame.top >= 0 && desktopLayout.frame.bottom <= desktopLayout.viewportHeight);
    assert.ok(
      Math.abs(desktopLayout.frame.left + desktopLayout.frame.width / 2 - desktopLayout.viewportWidth / 2) < 1,
      "desktop bezel is centered",
    );
    assert.ok(
      desktopLayout.canvas &&
        Math.abs(desktopLayout.canvas.width / desktopLayout.canvas.height - 1.5) < 0.01,
      "desktop game canvas keeps its 3:2 aspect ratio",
    );
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      // Keep live combat and incidental pickups from changing potion assertions.
      state.enemies = [];
      state.loot = [];
    });
    await page.waitForFunction(() => Boolean((window as any).__touchControls?.current));
    await page.evaluate(() => {
      (window as any).__game.current.hero.skillRanks = {
        whirlwind: 1,
        charge: 1,
        soulNova: 1,
      };
    });
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll<HTMLButtonElement>(".touch-control-skill"))
        .every((button) => !button.disabled),
    );
    const neutralControls = {
      mx: 0,
      my: 0,
      atk: false,
      sk1: false,
      sk2: false,
      sk3: false,
      potHp: false,
      potMp: false,
    };
    const assertControls = async (expected: Record<string, number | boolean>) => {
      const controls = await page.evaluate(() => (window as any).__touchControls.current);
      for (const [name, value] of Object.entries(expected)) {
        assert.equal(controls[name], value, `touch control ${name}`);
      }
    };
    const releaseAndCheck = async (key: string) => {
      await page.keyboard.up(key);
      await page.waitForFunction(() =>
        Object.entries((window as any).__touchControls.current).every(
          ([name, value]) => value === (name === "mx" || name === "my" ? 0 : false),
        ),
      );
      await assertControls(neutralControls);
    };

    for (const [index, binding] of customBindings.slice(0, 4).entries()) {
      await page.keyboard.down(binding.key);
      await page.waitForFunction(
        ({ expectedX, expectedY }) => {
          const controls = (window as any).__touchControls.current;
          return controls.mx === expectedX && controls.my === expectedY;
        },
        {
          expectedX: index === 2 ? -1 : index === 3 ? 1 : 0,
          expectedY: index === 0 ? -1 : index === 1 ? 1 : 0,
        },
      );
      await assertControls({
        ...neutralControls,
        mx: index === 2 ? -1 : index === 3 ? 1 : 0,
        my: index === 0 ? -1 : index === 1 ? 1 : 0,
      });
      await releaseAndCheck(binding.key);
    }

    const attack = customBindings[4];
    await page.keyboard.down(attack.key);
    await page.waitForFunction(() => (window as any).__touchControls.current.atk);
    await assertControls({ ...neutralControls, atk: true });
    await releaseAndCheck(attack.key);

    for (const [index, binding] of customBindings.slice(5, 8).entries()) {
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.cds = [0, 0, 0];
        hero.mp = hero.maxMp;
      });
      await page.keyboard.down(binding.key);
      await page.waitForFunction(
        (skillIndex) => (window as any).__game.current.hero.cds[skillIndex] > 0,
        index,
      );
      const cooldowns = await page.evaluate(() => (window as any).__game.current.hero.cds);
      assert.ok(cooldowns[index] > 0, `${binding.label} should activate its own skill`);
      for (let other = 0; other < cooldowns.length; other += 1) {
        if (other !== index) assert.equal(cooldowns[other], 0, `${binding.label} must not activate skill ${other + 1}`);
      }
      await page.keyboard.up(binding.key);
      await page.waitForFunction(
        (control) => !(window as any).__touchControls.current[control],
        `sk${index + 1}`,
      );
      await assertControls(neutralControls);
    }

    await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      hero.hp = 1;
      hero.potHp = 2;
      hero.mp = hero.maxMp;
      hero.potMp = 1;
      hero.potCd = 0;
    });
    await page.keyboard.press(customBindings[8].key);
    await page.waitForFunction(() => (window as any).__game.current.hero.potHp === 1);
    let potionState = await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
    });
    assert.ok(potionState.hp > 1, "custom health-potion key should heal");
    assert.equal(potionState.mp, await page.evaluate(() => (window as any).__game.current.hero.maxMp));
    assert.equal(potionState.potMp, 1, "health potion must not consume a mana potion");

    await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      hero.hp = 1;
      hero.mp = 0;
      hero.potHp = 1;
      hero.potMp = 1;
      hero.potCd = 0;
    });
    await page.keyboard.press(customBindings[9].key);
    await page.waitForFunction(() => (window as any).__game.current.hero.potMp === 0);
    potionState = await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
    });
    assert.ok(potionState.mp > 0, "custom mana-potion key should restore mana");
    assert.equal(potionState.hp, 1, "mana potion must not heal");
    assert.equal(potionState.potHp, 1, "mana potion must not consume a health potion");

    await page.keyboard.press(customBindings[10].key);
    await page.getByTestId("inventory-panel").waitFor();
    await assertControls(neutralControls);
    await page.keyboard.press(customBindings[10].key);
    await page.getByTestId("inventory-panel").waitFor({ state: "detached" });

    await page.keyboard.press(customBindings[11].key);
    await page.getByText("OPTIONS", { exact: true }).waitFor();
    assert.equal(await page.getByTestId("inventory-panel").count(), 0, "game menu must not open inventory");
    await page.keyboard.press(customBindings[11].key);
    await page.getByText("OPTIONS", { exact: true }).waitFor({ state: "detached" });

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.evaluate(() => {
      const hero = (window as any).__game.current.hero;
      hero.hp = 1;
      hero.mp = 0;
      hero.potHp = 1;
      hero.potMp = 1;
      hero.potCd = 0;
      hero.cds = [0, 0, 0];
    });
    for (const oldDefaultKey of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "q", "e", "r", "1", "2", "i", "Escape"]) {
      await page.keyboard.down(oldDefaultKey);
      await assertControls(neutralControls);
      assert.equal(await page.getByTestId("inventory-panel").count(), 0, `${oldDefaultKey} must not open inventory`);
      assert.equal(await page.getByText("OPTIONS", { exact: true }).count(), 0, `${oldDefaultKey} must not open the game menu`);
      const hero = await page.evaluate(() => {
        const current = (window as any).__game.current.hero;
        return { hp: current.hp, mp: current.mp, potHp: current.potHp, potMp: current.potMp, cds: current.cds };
      });
      assert.equal(hero.potHp, 1, `${oldDefaultKey} must not consume a health potion`);
      assert.equal(hero.potMp, 1, `${oldDefaultKey} must not consume a mana potion`);
      assert.deepEqual(hero.cds, [0, 0, 0], `${oldDefaultKey} must not activate a skill`);
      await page.keyboard.up(oldDefaultKey);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("arrow keys select and start the highlighted class", { timeout: 60_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 874 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      const key = "gba-diablo-settings-v1";
      const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...settings, storyIntro: false }));
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();

    await page.getByRole("button", { name: "NEW GAME" }).click();
    await openVillageClassSelection(page);
    const warrior = page.getByTestId("class-option-warrior");
    const ranger = page.getByTestId("class-option-ranger");
    const arcanist = page.getByTestId("class-option-arcanist");
    await warrior.waitFor();
    assert.equal(await warrior.getAttribute("aria-pressed"), "true");

    await page.keyboard.press("ArrowDown");
    assert.equal(await ranger.getAttribute("aria-pressed"), "true");
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.testid), "class-option-ranger");

    await page.keyboard.press("ArrowDown");
    assert.equal(await arcanist.getAttribute("aria-pressed"), "true");
    await page.keyboard.press("ArrowDown");
    assert.equal(await warrior.getAttribute("aria-pressed"), "true", "Down wraps to the first class");
    await page.keyboard.press("ArrowUp");
    assert.equal(await arcanist.getAttribute("aria-pressed"), "true", "Up wraps to the last class");

    await page.keyboard.press("Enter");
    await page.waitForFunction(() => (window as any).__game?.current?.hero?.classId === "arcanist");
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
