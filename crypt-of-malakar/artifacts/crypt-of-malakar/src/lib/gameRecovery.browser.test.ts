import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  chooseVillageClass,
  enterD1FromAshfen,
} from "./ashfenWalkableVillageTestUtils";

const SAVE_KEY = "cryptOfMalakar.save.v1";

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
        // Wait for the isolated test server to open its port.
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
  "HP and MP recover only through manual potions, with legacy potion counts preserved",
  { timeout: 90_000 },
  async () => {
    const legacySave = {
      gold: 10,
      depth: 1,
      heroLevel: 1,
      xp: 0,
      nextXp: 20,
      maxHp: 30,
      maxMp: 10,
      dmg: 6,
      savedAt: 1,
      potHp: 2,
      potMp: 3,
    };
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
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.goto(url, { waitUntil: "networkidle" });
      await page.evaluate((save) => {
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(save));
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      }, legacySave);
      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

      let initial = await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        state.shots = [];
        return {
          hp: state.hero.hp,
          mp: state.hero.mp,
          potHp: state.hero.potHp,
          potMp: state.hero.potMp,
        };
      });
      assert.deepEqual(initial, { hp: 30, mp: 10, potHp: 2, potMp: 3 });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.hero.hp = 7;
        state.hero.mp = 0;
      });
      await delay(1_400);
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp };
        }),
        { hp: 7, mp: 0 },
        "HP and MP must not regenerate during play",
      );

      const depthBeforePortal = await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        state.bossAlive = false;
        const tileX = Math.floor(hero.x / 16);
        const tileY = Math.floor(hero.y / 16);
        state.level.tiles[tileY * state.level.w + tileX] = 2;
        return state.depth;
      });
      await page.waitForFunction(
        (depth) => (window as any).__game.current.depth === depth + 1,
        depthBeforePortal,
      );
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp };
        }),
        { hp: 7, mp: 0 },
        "entering a new depth must not refill HP or MP",
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        const hero = state.hero;
        hero.maxHp = 30;
        hero.maxMp = 10;
        hero.hp = 7;
        hero.mp = 2;
        hero.xp = hero.nextXp;
        hero.atkCd = 0;
        state.shake = 12;
        (window as any).__touchControls.current.atk = true;
      });
      await page.waitForFunction(() => (window as any).__game.current.hero.level === 2);
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      const levelUpSkillDialog = page.getByRole("dialog", { name: /Choose a .* skill/ });
      assert.equal(
        await levelUpSkillDialog.count(),
        0,
        "leveling up must queue skill choices without opening the skill menu automatically",
      );
      assert.equal(
        await page.getByText(/CHOOSE A PERK/).count(),
        0,
        "leveling up must not automatically open a blocking perk choice",
      );
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return {
            hp: hero.hp,
            mp: hero.mp,
            maxHp: hero.maxHp,
            maxMp: hero.maxMp,
            statPoints: hero.statPoints,
          };
        }),
        { hp: 7, mp: 2, maxHp: 30, maxMp: 10, statPoints: 3 },
        "leveling up grants stat points without automatically raising or refilling resources",
      );
      const shakeAtLevelUp = await page.evaluate(() => (window as any).__game.current.shake);
      await delay(350);
      assert.ok(
        await page.evaluate((previous) => (window as any).__game.current.shake < previous, shakeAtLevelUp),
        "camera shake should continue decaying while level-up choices are queued",
      );

      const timeAtLevelUp = await page.evaluate(() => (window as any).__game.current.t);
      await page.waitForFunction(
        (previous) => (window as any).__game.current.t > previous + 0.15,
        timeAtLevelUp,
        { timeout: 2_000 },
      );
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.hero.pending),
        1,
        "perk choice remains available but does not block the game",
      );
      await page.getByRole("button", { name: "Open or close game menu" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: /CHOOSE PERKS \(1\)/ }).tap();
      const perkHeading = page.getByText(/CHOOSE A PERK/);
      await perkHeading.waitFor();
      await perkHeading.locator("..").getByRole("button").first().tap();
      await page.waitForFunction(() => (window as any).__game.current.hero.pending === 0);
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.hero.skillPending),
        1,
        "the skill choice remains queued after completing the required perk choice",
      );
      await page.evaluate(() => {
        (window as any).__game.current.shake = 4;
      });
      await delay(350);
      assert.ok(
        await page.evaluate(() => (window as any).__game.current.shake) < 4,
        "the game simulation should resume while optional skill choices remain queued",
      );
      await page.getByRole("button", { name: "Open or close game menu" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: /CHOOSE SKILLS \(1\)/ }).tap();
      await levelUpSkillDialog.waitFor();
      await levelUpSkillDialog.getByRole("button").first().tap();
      await page.waitForFunction(() => (window as any).__game.current.hero.skillPending === 0);
      assert.equal(
        await levelUpSkillDialog.count(),
        0,
        "the skill menu closes after the manually selected queued skill",
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        hero.hp = 7;
        hero.mp = 0;
        hero.potHp = 4;
        hero.potMp = 4;
        state.loot = [
          { id: state.lastId++, x: hero.x, y: hero.y, kind: "hp", amount: 9, bob: 0 },
          { id: state.lastId++, x: hero.x, y: hero.y, kind: "mp", amount: 4, bob: 0 },
        ];
      });
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.hero.potHp === 5 && state.hero.potMp === 5 && state.loot.length === 0;
      });
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
        }),
        { hp: 7, mp: 0, potHp: 5, potMp: 5 },
        "restorative drops should add stored potions, not restore current resources",
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        hero.hp = 7;
        hero.mp = 0;
        state.loot = [
          { id: state.lastId++, x: hero.x, y: hero.y, kind: "hp", amount: 9, bob: 0 },
          { id: state.lastId++, x: hero.x, y: hero.y, kind: "mp", amount: 4, bob: 0 },
        ];
      });
      await page.waitForFunction(() => (window as any).__game.current.loot.length === 2);
      await delay(300);
      assert.deepEqual(
        await page.evaluate(() => {
          const state = (window as any).__game.current;
          return {
            hp: state.hero.hp,
            mp: state.hero.mp,
            potHp: state.hero.potHp,
            potMp: state.hero.potMp,
            lootCount: state.loot.length,
          };
        }),
        { hp: 7, mp: 0, potHp: 5, potMp: 5, lootCount: 2 },
        "drops must stay on the ground when their potion stacks are full",
      );

      const shrineTile = async (randomValue: number) => {
        await page.evaluate((fixedRandom) => {
          const state = (window as any).__game.current;
          const hero = state.hero;
          const tileX = Math.floor(hero.x / 16);
          const tileY = Math.floor(hero.y / 16);
          state.level.tiles[tileY * state.level.w + tileX] = 5;
          (window as any).__originalRecoveryRandom ??= Math.random;
          Math.random = () => fixedRandom;
        }, randomValue);
      };
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.hp = 7;
        hero.mp = 0;
        hero.potHp = 4;
        hero.potMp = 5;
      });
      await shrineTile(0);
      const pendingSkillDialog = page.getByRole("dialog", { name: /Choose a .* skill/ });
      while (await pendingSkillDialog.count()) {
        await pendingSkillDialog.getByRole("button").first().click();
      }
      try {
        await page.waitForFunction(() => {
          const state = (window as any).__game.current;
          return state.hero.potHp === 5 && state.level.tiles[
            Math.floor(state.hero.y / 16) * state.level.w + Math.floor(state.hero.x / 16)
          ] === 6;
        }, null, { timeout: 4_000 });
      } catch (error) {
        const snapshot = await page.evaluate(() => {
          const state = (window as any).__game.current;
          const tileX = Math.floor(state.hero.x / 16);
          const tileY = Math.floor(state.hero.y / 16);
          return {
            screen: state.screen,
            hp: state.hero.hp,
            mp: state.hero.mp,
            potHp: state.hero.potHp,
            potMp: state.hero.potMp,
            pending: state.hero.pending,
            skillPending: state.hero.skillPending,
            tile: state.level.tiles[tileY * state.level.w + tileX],
            hero: { x: state.hero.x, y: state.hero.y },
          };
        });
        throw new Error(`Shrine did not resolve: ${JSON.stringify(snapshot)}; ${String(error)}`);
      }
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
        }),
        { hp: 7, mp: 0, potHp: 5, potMp: 5 },
        "healing shrines should add a manual-use flask",
      );
      await page.getByTestId("shrine-blessing-later").click();
      await page.evaluate(() => { Math.random = (window as any).__originalRecoveryRandom; });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        hero.hp = 7;
        hero.mp = 0;
        hero.potHp = 5;
        hero.potMp = 5;
      });
      await shrineTile(0);
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        const tile = state.level.tiles[
          Math.floor(hero.y / 16) * state.level.w + Math.floor(hero.x / 16)
        ];
        return tile === 6 && hero.bless?.id === "atk";
      });
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
        }),
        { hp: 7, mp: 0, potHp: 5, potMp: 5 },
        "a shrine with full potion stacks should grant a non-restorative blessing",
      );
      await page.getByTestId("shrine-blessing-later").click();
      await page.evaluate(() => { Math.random = (window as any).__originalRecoveryRandom; });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        hero.hp = 7;
        hero.mp = 0;
        hero.potHp = 5;
        hero.potMp = 4;
      });
      await shrineTile(0.999);
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.hero.potMp === 5 && state.hero.hp === 7 && state.hero.mp === 0;
      });
      await page.getByTestId("shrine-blessing-later").click();
      await page.evaluate(() => { Math.random = (window as any).__originalRecoveryRandom; });

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.hp = 7;
        hero.mp = 2;
        hero.maxHp = 30;
        hero.maxMp = 10;
        hero.pending = 1;
        hero.perkChoices = ["vitality"];
      });
      await page.getByRole("button", { name: "Open or close game menu" }).tap();
      await page.getByRole("button", { name: /CHOOSE PERKS \(1\)/ }).click();
      const vitality = page.getByRole("button", { name: /VITALITY/ });
      await vitality.waitFor({ state: "visible" });
      await vitality.click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.maxHp === 42 && hero.hp === 7;
      });
      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.pending = 1;
        hero.perkChoices = ["focus"];
      });
      await page.getByRole("button", { name: "Open or close game menu" }).tap();
      await page.getByRole("button", { name: /CHOOSE PERKS \(1\)/ }).click();
      const focus = page.getByRole("button", { name: /FOCUS/ });
      await focus.waitFor({ state: "visible" });
      await focus.click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.maxMp === 14 && hero.mp === 2;
      });

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.hp = 1;
        hero.mp = 0;
        hero.potHp = 3;
        hero.potMp = 2;
        hero.potCd = 0;
      });
      await page.keyboard.press("1");
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.potHp === 2 && hero.hp > 1;
      });
      let afterPotion = await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
      });
      assert.ok(afterPotion.hp > 1);
      assert.equal(afterPotion.mp, 0, "using a health potion must not refill mana");
      await page.evaluate(() => { (window as any).__game.current.hero.potCd = 0; });
      await page.keyboard.press("2");
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.potMp === 1 && hero.mp > 0;
      });
      afterPotion = await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
      });
      const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
      assert.deepEqual(
        { hp: saved.hp, mp: saved.mp, potHp: saved.potHp, potMp: saved.potMp },
        afterPotion,
        "Continue data should retain current HP, MP, and remaining potion counts",
      );

      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      assert.deepEqual(
        await page.evaluate(() => {
          const hero = (window as any).__game.current.hero;
          return { hp: hero.hp, mp: hero.mp, potHp: hero.potHp, potMp: hero.potMp };
        }),
        afterPotion,
        "Continue must not refill HP or MP",
      );
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test("normal-floor death Retry returns to the entrance with cleared enemies still gone", { timeout: 90_000 }, async () => {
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
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

    const cleared = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const spawn = state.level.spawn;
      const previouslyPresentEnemyId = state.enemies[0]?.id;
      state.hero.x = spawn.x * 16 + 8;
      state.hero.y = spawn.y * 16 + 8;
      state.hero.hp = 1;
      for (const enemy of state.enemies) enemy.hp = 0;
      state.shots = [];
      state.saveElapsed = 4.99;
      return {
        depth: state.depth,
        previouslyPresentEnemyId,
        fullHp: state.hero.maxHp + (state.hero.equip.weapon?.hp ?? 0) +
          (state.hero.equip.armor?.hp ?? 0) + (state.hero.equip.helmet?.hp ?? 0),
        spawn: { x: state.hero.x, y: state.hero.y },
      };
    });
    assert.notEqual(cleared.previouslyPresentEnemyId, undefined);
    await page.waitForFunction(() => {
      const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "null");
      return Object.values(save?.floors ?? {}).some(
        (floor: any) => Array.isArray(floor?.enemies) && floor.enemies.length === 0,
      );
    });

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.shots = [{
        id: state.lastId++,
        x: state.hero.x,
        y: state.hero.y,
        vx: 0,
        vy: 0,
        life: 1,
        dmg: 999,
        color: "#f05848",
        kind: "boss",
      }];
    });
    await page.getByRole("button", { name: "RETRY" }).waitFor();
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!).hp),
      0,
      "the death state must be saved before Retry",
    );

    await page.getByRole("button", { name: "RETRY" }).click();
    await page.waitForFunction(() => (window as any).__game.current.hero.hp > 1);
    const retry = await page.evaluate((enemyId) => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        position: { x: state.hero.x, y: state.hero.y },
        spawn: { x: state.level.spawn.x * 16 + 8, y: state.level.spawn.y * 16 + 8 },
        hp: state.hero.hp,
        clearedEnemyReturned: state.enemies.some((enemy: any) => enemy.id === enemyId),
      };
    }, cleared.previouslyPresentEnemyId);
    assert.deepEqual(retry, {
      depth: cleared.depth,
      position: cleared.spawn,
      spawn: cleared.spawn,
      hp: cleared.fullHp,
      clearedEnemyReturned: false,
    });
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test(
  "new characters choose a class, start with only basic attacks, and unlock skills by choice",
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
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.addInitScript(() =>
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ storyIntro: false })),
      );
      await page.goto(url, { waitUntil: "networkidle" });

      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/i }).click();
      await chooseVillageClass(page, "ranger");
      await enterD1FromAshfen(page);
      await page.waitForFunction(
        () => (window as any).__game?.current?.hero?.classId === "ranger",
      );

      const initialHero = await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        return {
          classId: hero.classId,
          hp: hero.maxHp,
          mp: hero.maxMp,
          attack: hero.dmg,
          skills: hero.skillRanks,
          skillPending: hero.skillPending,
        };
      });
      assert.deepEqual(initialHero, {
        classId: "ranger",
        hp: 26,
        mp: 12,
        attack: 5,
        skills: {},
        skillPending: 1,
      });
      const lockedSkillButton = page.getByRole("button", { name: /Piercing Shot locked/i });
      assert.equal(await lockedSkillButton.isDisabled(), true);

      const skillDialog = page.getByRole("dialog", { name: "Choose a Ranger skill" });
      await page.waitForFunction(() => (window as any).__game.current.hero.skillPending === 1);
      assert.equal(
        await skillDialog.count(),
        0,
        "queued skills should stay hidden until the player opens them",
      );
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "CHOOSE SKILLS (1)" }).click();
      await skillDialog.waitFor();
      await skillDialog.getByRole("button", { name: "Choose later" }).click();
      await page.waitForFunction(() => (window as any).__game.current.hero.skillPending === 1);
      assert.equal(await skillDialog.count(), 0, "closing does not consume the pending choice");
      await page.getByTestId("bottom-nav-skills").click();
      await page.getByTestId("hero-skills-panel").waitFor();
      await page.getByTestId("skill-piercingShot-button").click();
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.skillPending === 0 && Object.values(hero.skillRanks).some((rank: any) => rank === 1);
      });
      assert.equal(await page.getByRole("button", { name: /Piercing Shot skill \/ rank 1/i }).isDisabled(), false);
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "Arcanist ATK tap hits a nearby enemy and shows a damage number",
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
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.addInitScript(() =>
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ storyIntro: false })),
      );
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/i }).click();
      await chooseVillageClass(page, "arcanist");
      const equippedStarter = await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        let wand: any;
        let robe: any;
        let hat: any;
        for (const item of hero.bag) {
          if (item.base === "Ash Wand") wand = item;
          if (item.base === "Apprentice Robe") robe = item;
          if (item.base === "Apprentice Hat") hat = item;
        }
        if (!wand || !robe || !hat) {
          throw new Error("Arcanist starter wand, robe, and hat should be in the bag");
        }
        hero.equip.weapon = wand;
        hero.equip.armor = robe;
        hero.equip.helmet = hat;
        const equippedUids = new Set([wand.uid, robe.uid, hat.uid]);
        hero.bag = hero.bag.filter((item: any) => !equippedUids.has(item.uid));
        return [hero.equip.weapon.base, hero.equip.armor.base, hero.equip.helmet.base];
      });
      assert.deepEqual(equippedStarter, ["Ash Wand", "Apprentice Robe", "Apprentice Hat"]);
      await enterD1FromAshfen(page);
      await page.waitForFunction(
        () => (window as any).__game?.current?.hero?.classId === "arcanist",
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const enemy = state.enemies[0];
        if (!enemy) throw new Error("Crypt floor should start with a living enemy");
        state.enemies = [{
          ...enemy,
          x: state.hero.x + 48,
          y: state.hero.y,
          hp: 100,
          maxHp: 100,
          dmg: 0,
          spd: 0,
          atkCd: 99,
          hurtT: 0,
        }];
        state.shots = [];
        state.floats = [];
        state.hero.dir = "right";
        state.hero.atkCd = 0;
        state.hero.attacking = 0;
        state.hero.arcanistCast = null;
      });

      const attackButton = page.getByRole("button", { name: "Attack", exact: true });
      const attackBox = await attackButton.boundingBox();
      assert.ok(attackBox, "the Arcanist attack control should be visible");
      const cdp = await page.context().newCDPSession(page);
      const attackTouch = {
        id: 74,
        x: Math.round(attackBox.x + attackBox.width / 2),
        y: Math.round(attackBox.y + attackBox.height / 2),
        radiusX: 4,
        radiusY: 4,
        force: 1,
      };
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [attackTouch],
      });
      await delay(180);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [attackTouch],
      });
      try {
        await page.waitForFunction(() => {
          const state = (window as any).__game.current;
          return state.enemies[0]?.hp < 100 &&
            state.floats.some((float: any) => /^(?:CRIT! )?\d+$/.test(float.text));
        }, undefined, { timeout: 5_000 });
      } catch {
        const diagnostic = await page.evaluate(() => {
          const state = (window as any).__game.current;
          const hero = state.hero;
          return {
            classId: hero.classId,
            direction: hero.dir,
            attackCooldown: hero.atkCd,
            attacking: hero.attacking,
            cast: hero.arcanistCast && {
              animation: hero.arcanistCast.animation,
              elapsed: hero.arcanistCast.elapsed,
              released: hero.arcanistCast.released,
            },
            shots: state.shots.map((shot: any) => ({
              kind: shot.kind,
              x: shot.x,
              y: shot.y,
              vx: shot.vx,
              vy: shot.vy,
              life: shot.life,
            })),
            enemy: state.enemies[0] && {
              kind: state.enemies[0].kind,
              x: state.enemies[0].x,
              y: state.enemies[0].y,
              hp: state.enemies[0].hp,
            },
            floats: state.floats.map((float: any) => float.text),
          };
        });
        assert.fail(`Arcanist attack did not hit: ${JSON.stringify(diagnostic)}`);
      }
      const result = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          enemyHp: state.enemies[0].hp,
          damageNumbers: state.floats
            .map((float: any) => float.text)
            .filter((text: string) => /^(?:CRIT! )?\d+$/.test(text)),
        };
      });
      assert.ok(result.enemyHp < 100, "the Arcanist projectile should damage the enemy");
      assert.ok(result.damageNumbers.length > 0, "the hit should create a visible damage number");
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "queued level-ups, kill rewards, hidden-tab timing, and malformed Continue snapshots recover safely",
  { timeout: 180_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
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
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        hero.xp = 0;
        hero.nextXp = 10_000;
        hero.pending = 0;
        hero.skillPending = 0;
        hero.atkCd = 0;
        hero.dir = "right";
        state.level.stairsKillGoal = 1;
        state.level.stairsKillCount = 0;
        state.level.stairsUnlocked = false;
        state.level.stairsTargetKilled = false;
        state.level.stairsTargetEnemyId = 9917;
        state.level.stairsTargetKind = "skeleton";
        state.enemies = [{
          id: 9917,
          kind: "skeleton",
          x: hero.x + 14,
          y: hero.y,
          hp: 1,
          maxHp: 1,
          dmg: 0,
          spd: 0,
          atkCd: 99,
          xp: 100,
          gold: 23,
          dir: "left",
          stairTarget: true,
        }];
        state.shots = [{
          id: state.lastId++,
          x: hero.x + 14,
          y: hero.y,
          vx: 0,
          vy: 0,
          life: 1,
          dmg: 99,
          color: "#f05848",
          kind: "hero",
        }];
      });
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        return state.level.stairsUnlocked &&
          !state.enemies.some((enemy: any) => enemy.id === 9917);
      }, { timeout: 20_000 });

      const killSave = await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "null");
        const state = (window as any).__game.current;
        const floor = Object.values(save?.floors ?? {})[0] as any;
        return {
          gold: state.hero.gold,
          initialGold: state.initialGold ?? 0,
          xp: state.hero.xp,
          unlocked: state.level.stairsUnlocked,
          targetKilled: state.level.stairsTargetKilled,
          saved: save && { gold: save.gold, xp: save.xp },
          snapshot: floor && {
            defeatedEnemies: floor.enemies?.length === 0,
            unlocked: floor.level?.stairsUnlocked,
            lootCount: floor.loot?.length,
          },
        };
      });
      assert.equal(killSave.unlocked, true, "the last kill opens the route");
      assert.equal(killSave.targetKilled, true);
      assert.ok(killSave.xp > 0, "kill XP is retained");
      assert.ok(killSave.saved, "the reward/unlock writes a Continue save");
      assert.ok(killSave.snapshot?.defeatedEnemies);
      assert.equal(killSave.snapshot?.unlocked, true);
      assert.ok(
        (killSave.saved?.gold ?? 0) > killSave.initialGold ||
          (killSave.snapshot?.lootCount ?? 0) > 0,
        "the kill's gold is either collected or remains as a saved ground drop",
      );

      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => (window as any).__game.current?.hero?.hp > 0);
      const continuedKill = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          depth: state.depth,
          gold: state.hero.gold,
          xp: state.hero.xp,
          unlocked: state.level.stairsUnlocked,
          targetKilled: state.level.stairsTargetKilled,
          defeatedEnemies: state.enemies.every((enemy: any) => enemy.id !== 9917),
          lootCount: state.loot.length,
        };
      });
      assert.deepEqual(continuedKill, {
        depth: 1,
        gold: killSave.gold,
        xp: killSave.xp,
        unlocked: true,
        targetKilled: true,
        defeatedEnemies: true,
        lootCount: killSave.snapshot?.lootCount,
      });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.hero.xp = 100;
        state.hero.nextXp = 20;
        state.hero.pending = 0;
        state.hero.skillPending = 0;
        (window as any).__touchControls.current.atk = true;
      });
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.level >= 4 && hero.pending >= 3 && hero.skillPending >= 3;
      }, { timeout: 10_000 });
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      await page.getByRole("button", { name: "Open or close game menu" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: /CHOOSE PERKS \(3\)/ }).click();
      for (let choice = 0; choice < 3; choice += 1) {
        const perkHeading = page.getByText(/LEVEL \d+ — CHOOSE A PERK/);
        await perkHeading.waitFor();
        await page.getByTestId("perk-choice-overlay").getByRole("button").first().click();
        await page.waitForFunction((remaining) =>
          (window as any).__game.current.hero.pending === remaining,
        2 - choice, { timeout: 10_000 });
      }
      await page.getByRole("button", { name: "Open or close game menu" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "CHOOSE SKILLS (3)" }).click();
      for (let choice = 0; choice < 3; choice += 1) {
        const skillDialog = page.getByRole("dialog", { name: "Choose a Warrior skill" });
        await skillDialog.waitFor();
        await skillDialog.getByRole("button").first().click();
        await page.waitForFunction((remaining) =>
          (window as any).__game.current.hero.skillPending === remaining,
        2 - choice, { timeout: 10_000 });
      }
      await page.waitForFunction(() => {
        const hero = (window as any).__game.current.hero;
        return hero.pending === 0 && hero.skillPending === 0;
      });
      const resumedAt = await page.evaluate(() => (window as any).__game.current.t);
      await page.waitForFunction(
        (previous) => (window as any).__game.current.t > previous + 0.15,
        resumedAt,
        { timeout: 2_000 },
      );

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [{
          id: 9920, kind: "wolf", x: state.hero.x + 40, y: state.hero.y,
          hp: 50, maxHp: 50, dmg: 1, spd: 42, atkCd: 2, dir: "left",
        }];
        (window as any).__testVisibilityState = "hidden";
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => (window as any).__testVisibilityState,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      const hiddenState = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return { time: state.t, cooldown: state.enemies[0].atkCd };
      });
      await page.waitForTimeout(500);
      assert.deepEqual(await page.evaluate(() => {
        const state = (window as any).__game.current;
        return { time: state.t, cooldown: state.enemies[0].atkCd };
      }), hiddenState, "combat and enemy timers stay frozen while hidden");
      await page.evaluate(() => {
        (window as any).__testVisibilityState = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForFunction((previousTime) =>
        (window as any).__game.current.t > previousTime,
      hiddenState.time, { timeout: 5_000 });
      const expectedBeforeMalformedContinue = await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
        const state = (window as any).__game.current;
        for (const key of Object.keys(save.floors ?? {})) {
          save.floors[key] = { level: null, enemies: "malformed", loot: null };
        }
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(save));
        return { gold: state.hero.gold, level: state.hero.level };
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => (window as any).__game.current?.hero?.hp > 0);
      const continued = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          screen: state.screen,
          depth: state.depth,
          gold: state.hero.gold,
          level: state.hero.level,
          floorWidth: state.level.w,
          floorHeight: state.level.h,
        };
      });
      assert.equal(continued.depth, 1);
      assert.equal(continued.gold, expectedBeforeMalformedContinue.gold);
      assert.equal(continued.level, expectedBeforeMalformedContinue.level);
      assert.ok(continued.floorWidth > 0 && continued.floorHeight > 0);

      await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
        delete save.floors;
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(save));
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.evaluate("window.__name = (fn) => fn");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => (window as any).__game.current?.hero?.hp > 0);
      const continuedWithoutSnapshots = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return { depth: state.depth, gold: state.hero.gold, level: state.hero.level, width: state.level.w };
      });
      assert.deepEqual(continuedWithoutSnapshots, {
        depth: 1,
        gold: expectedBeforeMalformedContinue.gold,
        level: expectedBeforeMalformedContinue.level,
        width: continued.floorWidth,
      });

      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        const centerX = Math.floor(hero.x / 16);
        const centerY = Math.floor(hero.y / 16);
        for (let y = centerY - 2; y <= centerY + 2; y += 1) {
          for (let x = centerX - 1; x <= centerX + 8; x += 1) {
            if (x > 0 && y > 0 && x < state.level.w - 1 && y < state.level.h - 1) {
              state.level.tiles[y * state.level.w + x] = 0;
            }
          }
        }
        state.hero.y = centerY * 16 + 8;
        state.hero.x = centerX * 16 + 8;
        state.enemies = [{
          id: 9930,
          kind: "wolf",
          x: state.hero.x + 68,
          y: state.hero.y,
          hp: 500,
          maxHp: 500,
          dmg: 1,
          spd: 42,
          atkCd: 99,
          wolfCooldown: 0,
          wolfRecoverT: 0,
          elite: "SAVAGE",
          dir: "left",
        }];
      });
      await page.waitForFunction(() =>
        typeof (window as any).__game.current.enemies[0]?.wolfLungeWindup === "number",
      { timeout: 10_000 });
      await page.waitForFunction(() => {
        const state = (window as any).__game.current;
        const wolf = state.enemies[0];
        return state.t > 3 && wolf?.wolfLungeWindup === undefined &&
          wolf?.wolfLungeT === undefined && (wolf?.wolfCooldown ?? 0) > 0;
      }, { timeout: 10_000 });
      const afterSavageLunge = await page.evaluate(() => {
        const state = (window as any).__game.current;
        const wolf = state.enemies[0];
        return { time: state.t, x: state.hero.x, hp: state.hero.hp, cooldown: wolf.wolfCooldown };
      });
      await page.evaluate(() => { (window as any).__touchControls.current.mx = 1; });
      await page.waitForFunction((previousX) =>
        (window as any).__game.current.hero.x > previousX,
      afterSavageLunge.x, { timeout: 5_000 });
      await page.evaluate(() => { (window as any).__touchControls.current.mx = 0; });
      assert.ok(afterSavageLunge.hp > 0);
      assert.ok(afterSavageLunge.cooldown > 0);
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
