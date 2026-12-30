import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";
import type { GearItem } from "./gearComparison";
import { gearSellValue } from "./gearComparison";

const SAVE_KEY = "cryptOfMalakar.save.v1";
const oldWeapon: GearItem = {
  uid: 32001, slot: "weapon", name: "Old Iron Blade", base: "Iron Blade",
  rarity: "common", atk: 2, def: 1, hp: 0,
};
const newWeapon: GearItem = {
  uid: 32002, slot: "weapon", name: "Gravesong Falchion", base: "Falchion",
  rarity: "rare", atk: 8, def: 3, hp: 4,
};
const armor: GearItem = {
  uid: 32003, slot: "armor", name: "Bark Armor", base: "Bark Armor",
  rarity: "common", atk: 0, def: 3, hp: 2,
};
const helmet: GearItem = {
  uid: 32004, slot: "helmet", name: "Dustbound Hood", base: "Leather Hood",
  rarity: "magic", atk: 0, def: 2, hp: 1,
};
const rejectedWeapon: GearItem = {
  ...newWeapon, uid: 32005, name: "Unclaimed Edge", atk: 20,
};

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
    "pnpm", ["exec", "vite", "--config", "vite.config.ts", "--host", "127.0.0.1"],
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

async function gearState(page: Page) {
  return page.evaluate(() => {
    const hero = (window as any).__game.current.hero;
    return { equip: hero.equip, bag: hero.bag, gold: hero.gold };
  });
}

test("merchant bag management preserves the offer, pause, and explicit gear choices", { timeout: 60_000 }, async () => {
  const { server, url } = await startViteServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 320, height: 820 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem("crypt-of-malakar-auto-sell-v1", "true");
      localStorage.setItem(
        "gba-diablo-settings-v1",
        JSON.stringify({ music: false, sfx: false, storyIntro: false }),
      );
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /NEW GAME/ }).click();
    await enterD1FromAshfen(page);
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
    // Pause first, then seed a full protected bag and a stable merchant visit.
    await page.getByTestId("inventory-open-button").click();
    const fillers: GearItem[] = Array.from({ length: 23 }, (_, index) => ({
      ...newWeapon, uid: 33000 + index, name: `Protected Blade ${index}`, atk: 100, def: 100, hp: 100,
    }));
    const stock = [newWeapon, armor];
    const initial = { equip: { weapon: oldWeapon, armor, helmet: null }, bag: [helmet, ...fillers], gold: 0 };
    await page.evaluate(({ initial, stock }) => {
      const state = (window as any).__game.current;
      Object.assign(state.hero, initial);
      state.enemies = [];
      state.shots = [];
      state.shop = { stock };
    }, { initial, stock });
    const inventory = page.getByTestId("inventory-panel");
    await inventory.getByRole("button", { name: "Return to merchant" }).click();
    await page.getByTestId(`button-compare-merchant-${newWeapon.uid}`).click();
    const comparison = page.getByTestId("loot-comparison");
    const details = comparison.getByTestId("merchant-purchase-details");
    const price = Number((await details.innerText()).match(/Price: (\d+)g/)![1]);
    assert.equal(await comparison.getByTestId("button-buy-gear").isDisabled(), true);
    const pausedTick = await page.evaluate(() => (window as any).__game.current.t);
    await comparison.getByTestId("button-manage-merchant-bag").click();
    await inventory.waitFor({ state: "visible" });
    assert.equal(await comparison.count(), 0, "merchant comparison must not block inventory actions");
    assert.deepEqual(await gearState(page), initial, "opening the bag must not sell or equip");
    assert.equal(await inventory.locator('[data-testid^="inventory-item-"]').count(), 24);
    const bounds = await inventory.evaluate((panel) => ({
      height: panel.clientHeight, scrollHeight: panel.scrollHeight, width: panel.clientWidth, scrollWidth: panel.scrollWidth,
    }));
    assert.ok(bounds.scrollHeight <= bounds.height && bounds.scrollWidth <= bounds.width, "return control must fit the compact bag");
    await inventory.getByRole("button", { name: "Return to merchant" }).click();
    await comparison.waitFor({ state: "visible" });
    assert.equal(await comparison.getByTestId("text-loot-name").innerText(), newWeapon.name);
    assert.equal(await comparison.getByTestId("button-buy-gear").isDisabled(), true);
    assert.deepEqual(await gearState(page), initial, "returning without changes must preserve all gear and gold");
    await comparison.getByTestId("button-manage-merchant-bag").click();

    // Existing drag actions: equip into an empty slot, then sell stored gear.
    for (const [uid, target] of [[helmet.uid, "helmet"], [fillers[0].uid, "sell"]] as const) {
      const source = await inventory.getByTestId(`inventory-item-${uid}`).boundingBox();
      const destination = await inventory.locator(`[data-drop="${target}"]`).boundingBox();
      assert.ok(source && destination);
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height / 2, { steps: 10 });
      await page.mouse.up();
    }
    const managed = { equip: { ...initial.equip, helmet }, bag: fillers.slice(1), gold: gearSellValue(fillers[0]) };
    assert.deepEqual(await gearState(page), managed);
    await page.keyboard.press("Escape");
    await comparison.waitFor({ state: "visible" });
    assert.equal(await comparison.getByTestId("text-loot-name").innerText(), newWeapon.name);
    assert.match(await details.innerText(), /Affordable · Bag: 22\/24/);
    assert.equal(await comparison.getByTestId("button-buy-gear").isDisabled(), false);
    assert.deepEqual(await page.evaluate(() => (window as any).__game.current.shop.stock), stock);
    assert.equal(await page.evaluate(() => (window as any).__game.current.t), pausedTick, "the entire merchant/bag round trip must stay paused");
    await comparison.getByTestId("button-buy-gear").click();
    assert.deepEqual(await gearState(page), { ...managed, bag: [...managed.bag, newWeapon], gold: managed.gold - price });
    assert.deepEqual(await page.evaluate(() => (window as any).__game.current.shop.stock), [armor]);
    // Opening from the stock list also returns to the same visit.
    await page.getByTestId("button-merchant-bag").click();
    await inventory.getByRole("button", { name: "Return to merchant" }).click();
    assert.equal(await comparison.count(), 0);
    assert.equal(await page.getByTestId(`button-compare-merchant-${armor.uid}`).isVisible(), true);
    assert.equal(await page.evaluate(() => (window as any).__game.current.t), pausedTick);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

// Separate from touch-control tests: only gear choices and their real save path.
test(
  "pickup without a modal, bag equip, full-bag rejection, and Continue preserve every piece of gear",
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
        deviceScaleFactor: 1, isMobile: true, hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/crypt-theme.mp3", (route) => route.abort());
      await page.addInitScript(() => {
        // Full-bag auto-sale is a separate feature; rejection requires it OFF.
        // Never seed the save: all save writes must come from real UI actions.
        localStorage.setItem("crypt-of-malakar-auto-sell-v1", "false");
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ music: false, sfx: false, storyIntro: false }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.evaluate(({ oldWeapon, newWeapon, armor, helmet }) => {
        const state = (window as any).__game.current;
        const hero = state.hero;
        state.enemies = [];
        state.shots = [];
        hero.equip = { weapon: oldWeapon, armor, helmet: null };
        hero.bag = [helmet];
        hero.gold = 410;
        state.loot = [{
          id: state.lastId++, x: hero.x, y: hero.y,
          kind: "item", amount: 0, bob: 0, item: newWeapon,
        }];
      }, { oldWeapon, newWeapon, armor, helmet });

      const comparison = page.getByTestId("loot-comparison");
      await page.waitForFunction((uid) => {
        const state = (window as any).__game.current;
        return state.hero.bag.some((item: GearItem) => item.uid === uid) && state.loot.length === 0;
      }, newWeapon.uid);
      assert.equal(await comparison.count(), 0, "finding gear must not open a full-screen comparison");
      const keptState = {
        equip: { weapon: oldWeapon, armor, helmet: null },
        bag: [helmet, newWeapon], gold: 410,
      };
      assert.deepEqual(await gearState(page), keptState, "pickup must store loot without auto-equipping or selling");

      await page.getByTestId("inventory-open-button").click();
      const inventory = page.getByTestId("inventory-panel");
      await inventory.waitFor({ state: "visible" });
      await inventory.getByTestId(`inventory-item-${newWeapon.uid}`).click();
      assert.equal(await inventory.getByTestId("inventory-selected-item-name").innerText(), newWeapon.name);
      assert.equal(await inventory.getByTestId("inventory-equipped-item-name").innerText(), oldWeapon.name);
      assert.ok(
        (await inventory.locator(".inventory-gba-equipped-comparison").innerText())
          .replace(/\s+/g, " ")
          .includes(`VS ${oldWeapon.name}`),
      );
      assert.equal(await inventory.getByRole("button", { name: "AUTO-SELL: OFF" }).isVisible(), true);
      assert.deepEqual(await gearState(page), keptState, "reopening and inspecting the bag must not equip or sell");

      // Fill the bag with sellable gear while paused. An explicit swap must
      // preserve the old weapon even when there is no spare bag slot.
      const fillers: GearItem[] = Array.from({ length: 22 }, (_, index) => ({
        ...oldWeapon, uid: 32100 + index, name: `Spare Blade ${index + 1}`,
      }));
      await page.evaluate((items) => (window as any).__game.current.hero.bag.push(...items), fillers);
      const source = await inventory.getByTestId(`inventory-item-${newWeapon.uid}`).boundingBox();
      const target = await inventory.locator('[data-drop="weapon"]').boundingBox();
      assert.ok(source && target, "the inspected item and weapon slot must be visible");
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
      await page.mouse.up();
      await page.waitForFunction((uid) => (window as any).__game.current.hero.equip.weapon?.uid === uid, newWeapon.uid);
      const equippedState = {
        equip: { weapon: newWeapon, armor, helmet: null },
        bag: [helmet, ...fillers, oldWeapon], gold: 410,
      };
      assert.deepEqual(await gearState(page), equippedState, "explicit equip must swap at capacity without losing or selling the old item");
      assert.equal(await inventory.getByTestId(`inventory-item-${oldWeapon.uid}`).isVisible(), true);

      await inventory.getByRole("button", { name: "CLOSE", exact: true }).click();
      await inventory.waitFor({ state: "hidden" });
      const tickBeforeRejection = await page.evaluate((item) => {
        const state = (window as any).__game.current;
        state.loot = [{
          id: state.lastId++, x: state.hero.x, y: state.hero.y,
          kind: "item", amount: 0, bob: 0, item,
        }];
        return state.t;
      }, rejectedWeapon);
      await page.waitForFunction((tick) => {
        const state = (window as any).__game.current;
        return state.t > tick + 0.25 && state.msg === "BAG FULL: SELL OR EQUIP GEAR";
      }, tickBeforeRejection);
      assert.deepEqual(await gearState(page), equippedState, "full-bag rejection must not replace, delete, or sell existing gear");
      assert.deepEqual(
        await page.evaluate(() => (window as any).__game.current.loot.map((drop: any) => drop.item)),
        [rejectedWeapon], "rejected loot must remain on the ground",
      );
      assert.equal(await comparison.count(), 0, "rejected loot must not open an equip choice");
      assert.equal(await page.getByTestId("auto-sell-notice").count(), 0);

      const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
      assert.deepEqual(
        { equip: { weapon: saved.weapon, armor: saved.armor, helmet: saved.helmet }, bag: saved.bag, gold: saved.gold },
        equippedState, "the real equip action must persist complete gear data before reloading",
      );
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      // Continue regenerates the level; pause immediately for stable UI checks.
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(await gearState(page), equippedState, "Continue must restore every item field, bag order, equipment, and gold");
      assert.equal(await inventory.getByTestId(`inventory-item-${oldWeapon.uid}`).isVisible(), true);
      assert.equal(await inventory.getByTestId(`inventory-item-${newWeapon.uid}`).count(), 0);
      assert.equal(await inventory.locator('[data-testid^="inventory-item-"]').count(), 24);

      // Make room, then confirm the next ground pickup can be inspected in the bag
      // without opening a blocking comparison dialog.
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        state.shots = [];
        state.loot = [];
        state.hero.bag.splice(1, 1);
      });
      await inventory.getByRole("button", { name: "CLOSE", exact: true }).click();
      await page.evaluate((item) => {
        const state = (window as any).__game.current;
        state.loot = [{
          id: state.lastId++, x: state.hero.x, y: state.hero.y,
          kind: "item", amount: 0, bob: 0, item,
        }];
      }, rejectedWeapon);
      await page.waitForFunction((uid) => {
        const state = (window as any).__game.current;
        return state.hero.bag.some((item: GearItem) => item.uid === uid) && state.loot.length === 0;
      }, rejectedWeapon.uid);
      assert.equal(await comparison.count(), 0, "a later pickup must remain unobtrusive too");
      const finalState = {
        equip: { weapon: newWeapon, armor, helmet: null },
        bag: [helmet, ...fillers.slice(1), oldWeapon, rejectedWeapon], gold: 410,
      };
      assert.deepEqual(await gearState(page), finalState, "found gear should wait in the bag for the player's choice");
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.equal(await inventory.getByTestId("inventory-selected-item-name").innerText(), rejectedWeapon.name);
       assert.equal(await inventory.getByTestId("inventory-equipped-item-name").innerText(), newWeapon.name);
       assert.ok(
         (await inventory.locator(".inventory-gba-equipped-comparison").innerText())
           .replace(/\s+/g, " ")
           .includes(`VS ${newWeapon.name}`),
       );
      assert.deepEqual(await gearState(page), finalState, "inspecting found gear must not equip it");
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.getByTestId("inventory-open-button").click();
      await inventory.waitFor({ state: "visible" });
      assert.deepEqual(await gearState(page), finalState, "stored items must survive reload and Continue");
      assert.deepEqual(pageErrors, [], "the loot and restore journey must not produce browser errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
