import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import {
  chromium,
  type Browser,
  type CDPSession,
  type Page,
} from "playwright-core";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";

type TouchPoint = { id: number; x: number; y: number };
type TouchPosition = { x: number; y: number };
type TouchPositions = { movement: TouchPosition; actions: TouchPosition };

const TOUCH_POSITION_EPSILON = 0.003;

function assertTouchPositionClose(
  actual: TouchPosition,
  expected: TouchPosition,
  message: string,
) {
  assert.ok(
    Math.abs(actual.x - expected.x) <= TOUCH_POSITION_EPSILON &&
      Math.abs(actual.y - expected.y) <= TOUCH_POSITION_EPSILON,
    `${message}: expected ${JSON.stringify(expected)} within ${TOUCH_POSITION_EPSILON}, received ${JSON.stringify(actual)}`,
  );
}

function assertTouchPositionsClose(
  actual: TouchPositions,
  expected: TouchPositions,
  message: string,
) {
  assertTouchPositionClose(actual.movement, expected.movement, `${message} (movement)`);
  assertTouchPositionClose(actual.actions, expected.actions, `${message} (actions)`);
}

function readInlineControlPosition(style: string | null): TouchPosition {
  const left = style?.match(/(?:^|;)\s*left:\s*([\d.]+)%/);
  const top = style?.match(/(?:^|;)\s*top:\s*([\d.]+)%/);
  assert.ok(left && top, `control style should contain percentage positions: ${style}`);
  return { x: Number(left[1]) / 100, y: Number(top[1]) / 100 };
}

async function skipStoryIntro(page: Page) {
  await page.addInitScript(() => {
    const key = "gba-diablo-settings-v1";
    const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(key, JSON.stringify({ ...settings, storyIntro: false }));
  });
}

async function unlockWarriorSkills(page: Page) {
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
}

// Native multi-contact input in this suite is Chromium-only (CDP).
// An iPhone profile does not make these tests Safari/WebKit verification.
// See docs/safari-touch-verification.md for the separate WebKit preflight and gap.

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
      throw new Error(`Vite stopped before becoming ready.\n${output}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return { server, url };
    } catch {
      // Vite has not opened the port yet.
    }
    await delay(100);
  }
  server.kill("SIGTERM");
  throw new Error(`Vite did not become ready.\n${output}`);
}

async function touch(
  cdp: CDPSession,
  type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
  points: TouchPoint[],
) {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: points.map(({ id, x, y }) => ({
      id,
      x: Math.round(x),
      y: Math.round(y),
      radiusX: 4,
      radiusY: 4,
      force: 1,
    })),
  });
}

async function pointFor(page: Page, selector: string): Promise<TouchPoint> {
  const box = await page.locator(selector).first().boundingBox();
  assert.ok(box, `Expected ${selector} to be visible in the mobile viewport`);
  return {
    id: 0,
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  };
}

async function swipeUp(cdp: CDPSession, start: TouchPoint) {
  await touch(cdp, "touchStart", [start]);
  let point = start;
  // Multiple paced native moves cross the browser's pan threshold and let
  // Chromium scroll normally; wheel events or synthetic DOM events cannot.
  for (let step = 1; step <= 8; step += 1) {
    point = { ...start, y: start.y - step * 12 };
    await touch(cdp, "touchMove", [point]);
    await delay(25);
  }
  await touch(cdp, "touchEnd", [point]);
}

for (const scenario of [
  { name: "only movement hidden", movementEnabled: false, actionsEnabled: true },
  { name: "only actions hidden", movementEnabled: true, actionsEnabled: false },
  { name: "both hidden", movementEnabled: false, actionsEnabled: false },
]) {
test(
  `${scenario.name} touch groups let native swipes scroll a short portrait page without gameplay input`,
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
        viewport: { width: 320, height: 360 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.evaluate(() => {
        (window as any).__game.current.enemies = [];
        // Supply one screen of scroll room for each visibility combination
        // without changing hit-testing or touch CSS on controls or ancestors.
        const spacer = document.createElement("div");
        spacer.style.height = `${window.innerHeight}px`;
        spacer.setAttribute("aria-hidden", "true");
        document.body.append(spacer);
      });

      await page.locator(".phone-game-actions").scrollIntoViewIfNeeded();
      const regions = [
        { name: "movement", point: await pointFor(page, ".phone-game-movement") },
        { name: "actions", point: await pointFor(page, ".phone-game-actions") },
      ];
      for (const { name, point } of regions) {
        assert.ok(
          point.x > 0 && point.x < 320 && point.y > 96 && point.y < 360,
          `the former ${name} region must allow a full swipe inside the portrait viewport`,
        );
      }
      const menu = page.getByRole("button", { name: "Open or close game menu" });
      await menu.scrollIntoViewIfNeeded();
      const menuPoint = await pointFor(page, '[aria-label="Open or close game menu"]');
      await touch(cdp, "touchStart", [menuPoint]);
      await touch(cdp, "touchEnd", [menuPoint]);
      await page.getByText("OPTIONS", { exact: true }).waitFor();
      if (!scenario.movementEnabled) {
        await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      }
      if (!scenario.actionsEnabled) {
        await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
      }
      await page.getByRole("button", { name: /RESUME/ }).click();
      await page.locator(".phone-game-movement").waitFor({
        state: scenario.movementEnabled ? "visible" : "detached",
      });
      await page.locator(".phone-game-actions").waitFor({
        state: scenario.actionsEnabled ? "visible" : "detached",
      });
      assert.equal(
        await page.locator(".phone-game-controls").getAttribute("data-movement-enabled"),
        String(scenario.movementEnabled),
      );
      assert.equal(
        await page.locator(".phone-game-controls").getAttribute("data-actions-enabled"),
        String(scenario.actionsEnabled),
      );
      await page.evaluate(() => {
        const probe = {
          events: [] as { type: string; controlTarget: boolean; trusted: boolean }[],
          activeInputs: [] as string[],
        };
        (window as any).__hiddenSwipeProbe = probe;
        for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchmove", "touchend"]) {
          document.addEventListener(type, (event) => {
            probe.events.push({
              type: event.type,
              controlTarget: Boolean(
                (event.target as Element).closest(".phone-game-controls"),
              ),
              trusted: event.isTrusted,
            });
            for (const [key, value] of Object.entries((window as any).__touchControls.current)) {
              if (value) probe.activeInputs.push(key);
            }
          }, { capture: true, passive: true });
        }
        setInterval(() => {
          for (const [key, value] of Object.entries((window as any).__touchControls.current)) {
            if (value) probe.activeInputs.push(key);
          }
        }, 8);
      });

      for (const { name, point } of regions) {
        if (
          (name === "movement" && scenario.movementEnabled) ||
          (name === "actions" && scenario.actionsEnabled)
        ) continue;
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForFunction(() => window.scrollY === 0);
        const before = await page.evaluate(({ x, y }) => ({
          scrollY: window.scrollY,
          scrollRoom: document.scrollingElement!.scrollHeight - window.innerHeight,
          controlTarget: Boolean(document.elementFromPoint(x, y)?.closest(".phone-game-controls")),
        }), point);
        assert.ok(before.scrollRoom > 96, "the short portrait fixture must be scrollable");
        assert.equal(before.controlTarget, false, `${name} should hit the page beneath the removed group`);
        await page.evaluate(() => {
          (window as any).__hiddenSwipeProbe.events = [];
          (window as any).__hiddenSwipeProbe.activeInputs = [];
        });
        await swipeUp(cdp, point);
        await page.waitForFunction(
          (initialScroll) => window.scrollY > initialScroll + 20,
          before.scrollY,
        );
        const result = await page.evaluate(() => ({
          scrollY: window.scrollY,
          probe: (window as any).__hiddenSwipeProbe,
          controls: (window as any).__touchControls.current,
        }));
        assert.ok(result.scrollY > before.scrollY + 20, `${name} swipe must scroll the page`);
        assert.ok(result.probe.events.some((event: { type: string }) => event.type === "touchmove"), "the regression must deliver a real touch swipe, not just a tap");
        assert.ok(result.probe.events.every((event: { trusted: boolean }) => event.trusted), "gesture events must come from the browser");
        assert.ok(result.probe.events.every((event: { controlTarget: boolean }) => !event.controlTarget), `no touch-control target may receive the ${name} gesture`);
        assert.deepEqual(result.probe.activeInputs, [], "inputs must stay released throughout the gesture");
        assert.deepEqual(result.controls, {
          mx: 0, my: 0, atk: false, sk1: false, sk2: false, sk3: false,
          potHp: false, potMp: false,
        }, "movement, attack, skills, and potions must remain released after the swipe");
        // Let native inertial scrolling finish before resetting the next swipe.
        await page.waitForFunction(() => {
          const probe = (window as any).__hiddenSwipeProbe;
          if (probe.lastScrollY !== window.scrollY) {
            probe.lastScrollY = window.scrollY;
            probe.stableFrames = 0;
          }
          return ++probe.stableFrames >= 10;
        });
      }
      if (scenario.movementEnabled || scenario.actionsEnabled) {
        const selector = scenario.movementEnabled
          ? '[aria-label="Move right"]'
          : '[aria-label="Attack"]';
        await page.locator(selector).scrollIntoViewIfNeeded();
        const visiblePoint = await pointFor(page, selector);
        await touch(cdp, "touchStart", [visiblePoint]);
        await page.waitForFunction(
          (movementEnabled) => movementEnabled
            ? (window as any).__touchControls.current.mx === 1
            : (window as any).__touchControls.current.atk === true,
          scenario.movementEnabled,
        );
        assert.deepEqual(
          await page.evaluate(() => (window as any).__touchControls.current),
          {
            mx: scenario.movementEnabled ? 1 : 0,
            my: 0,
            atk: scenario.actionsEnabled,
            sk1: false, sk2: false, sk3: false,
            potHp: false, potMp: false,
          },
          "the remaining visible group must work without activating the hidden group",
        );
        await touch(cdp, "touchEnd", [visiblePoint]);
        assert.deepEqual(
          await page.evaluate(() => (window as any).__touchControls.current),
          {
            mx: 0, my: 0, atk: false, sk1: false, sk2: false, sk3: false,
            potHp: false, potMp: false,
          },
          "the remaining visible control must release all gameplay inputs",
        );
      }
      assert.deepEqual(pageErrors, [], "the swipe flow must not raise runtime errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
}

test(
  "enabled movement and attack controls prevent native swipes scrolling a short portrait page",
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
        viewport: { width: 320, height: 360 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.evaluate(() => {
        (window as any).__game.current.enemies = [];
        // Leave enough scroll room after Playwright scrolls controls into view,
        // without overriding production touch rules, hit-testing, or overflow.
        const spacer = document.createElement("div");
        spacer.style.height = `${window.innerHeight * 3}px`;
        spacer.setAttribute("aria-hidden", "true");
        document.body.append(spacer);
        (window as any).__visibleSwipeEvents = [];
        for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchmove", "touchend"]) {
          document.addEventListener(type, (event) => {
            (window as any).__visibleSwipeEvents.push({
              type: event.type,
              trusted: event.isTrusted,
              label: (event.target as Element).getAttribute("aria-label"),
            });
          }, { capture: true, passive: true });
        }
      });
      const controls = page.locator(".phone-game-controls");
      assert.equal(await controls.getAttribute("data-movement-enabled"), "true");
      assert.equal(await controls.getAttribute("data-actions-enabled"), "true");
      const released = {
        mx: 0, my: 0, atk: false, sk1: false, sk2: false, sk3: false,
        potHp: false, potMp: false,
      };

      for (const label of ["Move right", "Attack"]) {
        const selector = `[aria-label="${label}"]`;
        await page.locator(selector).scrollIntoViewIfNeeded();
        const start = await pointFor(page, selector);
        assert.ok(
          start.x > 0 && start.x < 320 && start.y > 96 && start.y < 360,
          `${label} must allow a full swipe inside the portrait viewport`,
        );
        const before = await page.evaluate(({ x, y }) => {
          (window as any).__visibleSwipeEvents = [];
          return {
            scrollY: window.scrollY,
            scrollHeight: document.scrollingElement!.scrollHeight,
            innerHeight: window.innerHeight,
            scrollRoom: document.scrollingElement!.scrollHeight - window.innerHeight - window.scrollY,
            label: document.elementFromPoint(x, y)?.getAttribute("aria-label"),
            touchAction: getComputedStyle(document.elementFromPoint(x, y)!).touchAction,
          };
        }, start);
        assert.ok(
          before.scrollRoom > 96,
          `the fixture must have room to scroll upward: ${JSON.stringify(before)}`,
        );
        assert.equal(before.label, label, "the swipe must start on the actual enabled button");
        assert.equal(before.touchAction, "none", `${label} must disable native panning`);
        const held = {
          ...released,
          mx: label === "Move right" ? 1 : 0,
          atk: label === "Attack",
        };
        await touch(cdp, "touchStart", [start]);
        assert.deepEqual(
          await page.evaluate(() => (window as any).__touchControls.current),
          held,
          `${label} must activate only its own gameplay input`,
        );
        if (label === "Attack") {
          await page.waitForFunction(() => (window as any).__game.current.hero.atkCd > 0);
        }
        let point = start;
        // Use the same paced 96px native pan as the hidden-group regression.
        // Inspect each move so an early release or transient scroll cannot pass.
        for (let step = 1; step <= 8; step += 1) {
          point = { ...start, y: start.y - step * 12 };
          await touch(cdp, "touchMove", [point]);
          // Keep the finger down beyond the potion cooldown as well as long
          // enough to trigger Chromium's native scroll gesture recognition.
          await delay(100);
          const during = await page.evaluate(() => ({
            scrollY: window.scrollY,
            inputs: (window as any).__touchControls.current,
          }));
          assert.equal(during.scrollY, before.scrollY, `${label} must prevent scrolling during the swipe`);
          assert.deepEqual(during.inputs, held, `${label} must remain held while the finger moves`);
        }
        await touch(cdp, "touchEnd", [point]);
        assert.deepEqual(
          await page.evaluate(() => (window as any).__touchControls.current),
          released,
          `${label} must release gameplay input at gesture end`,
        );
        // Allow delayed browser panning/inertia to show up after the finger lifts.
        await delay(250);
        const after = await page.evaluate(() => ({
          scrollY: window.scrollY,
          inputs: (window as any).__touchControls.current,
          events: (window as any).__visibleSwipeEvents as {
            type: string; trusted: boolean; label: string | null;
          }[],
        }));
        assert.equal(after.scrollY, before.scrollY, `${label} must not trigger scrolling after release`);
        assert.deepEqual(after.inputs, released, "no gameplay input may remain stuck after the swipe");
        assert.ok(after.events.every((event) => event.trusted), "swipe events must come from the browser");
        for (const type of ["pointerdown", "pointermove", "pointerup", "touchmove", "touchend"]) {
          assert.ok(
            after.events.some((event) => event.type === type && event.label === label),
            `${label} must receive native ${type} events, including release outside the button`,
          );
        }
        assert.ok(
          !after.events.some((event) => event.type === "pointercancel"),
          "the browser must not cancel gameplay input to take over panning",
        );
      }
      assert.deepEqual(pageErrors, [], "enabled-control swipes must not raise runtime errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "enabled skills and potions prevent native swipes scrolling or repeating actions",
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
        viewport: { width: 320, height: 360 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));
      await page.evaluate(() => {
        (window as any).__game.current.enemies = [];
        // Keep this fixture scrollable without changing production hit-testing,
        // touch styles, or overflow behavior.
        const spacer = document.createElement("div");
        spacer.style.height = `${window.innerHeight}px`;
        spacer.setAttribute("aria-hidden", "true");
        document.body.append(spacer);
        (window as any).__skillPotionSwipeEvents = [];
        for (const type of [
          "pointerdown",
          "pointermove",
          "pointerup",
          "pointercancel",
          "touchstart",
          "touchmove",
          "touchend",
          "mousedown",
        ]) {
          document.addEventListener(
            type,
            (event) => {
              const target = event.target as HTMLElement;
              if (!target.closest(".touch-control-skill, .touch-control-potion")) return;
              (window as any).__skillPotionSwipeEvents.push({
                type: event.type,
                trusted: event.isTrusted,
                label: target.getAttribute("aria-label"),
              });
            },
            { capture: true, passive: true },
          );
        }
      });
      const released = {
        mx: 0,
        my: 0,
        atk: false,
        sk1: false,
        sk2: false,
        sk3: false,
        potHp: false,
        potMp: false,
      };
      const cases = [
        {
          kind: "skill" as const,
          name: "WHIRLWIND",
          labelPrefix: "WHIRLWIND skill",
          selector: 'button[aria-label^="WHIRLWIND skill"]',
          input: "sk1",
          skillIndex: 0,
          manaCost: 4,
        },
        {
          kind: "skill" as const,
          name: "CHARGE",
          labelPrefix: "CHARGE skill",
          selector: 'button[aria-label^="CHARGE skill"]',
          input: "sk2",
          skillIndex: 1,
          manaCost: 5,
        },
        {
          kind: "skill" as const,
          name: "SOUL NOVA",
          labelPrefix: "SOUL NOVA skill",
          selector: 'button[aria-label^="SOUL NOVA skill"]',
          input: "sk3",
          skillIndex: 2,
          manaCost: 8,
        },
        {
          kind: "potion" as const,
          name: "health potion",
          labelPrefix: "Use health potion",
          selector: 'button[aria-label^="Use health potion"]',
          potion: "hp" as const,
        },
        {
          kind: "potion" as const,
          name: "mana potion",
          labelPrefix: "Use mana potion",
          selector: 'button[aria-label^="Use mana potion"]',
          potion: "mp" as const,
        },
      ];

      for (const action of cases) {
        await page.evaluate((kind) => {
          const state = (window as any).__game.current;
          const hero = state.hero;
          state.enemies = [];
          hero.maxHp = 100;
          hero.maxMp = 30;
          hero.hp = kind === "potion" ? 1 : hero.maxHp;
          hero.mp = kind === "skill" ? hero.maxMp : 1;
          hero.cds = [0, 0, 0];
          hero.atkCd = 1;
          hero.potCd = 0;
          hero.potHp = 5;
          hero.potMp = 5;
          hero.mpRegen = -10;
        }, action.kind);
        const button = page.locator(action.selector);
        await button.scrollIntoViewIfNeeded();
        assert.equal(await button.isEnabled(), true, `${action.name} must be enabled for this swipe check`);
        const start = await pointFor(page, action.selector);
        const before = await page.evaluate(({ x, y }) => {
          (window as any).__skillPotionSwipeEvents = [];
          const target = document.elementFromPoint(x, y) as HTMLElement | null;
          const hero = (window as any).__game.current.hero;
          return {
            scrollY: window.scrollY,
            scrollRoom:
              document.scrollingElement!.scrollHeight -
              window.innerHeight -
              window.scrollY,
            label: target?.getAttribute("aria-label"),
            touchAction: target ? getComputedStyle(target).touchAction : "",
            hp: hero.hp,
            mp: hero.mp,
            potHp: hero.potHp,
            potMp: hero.potMp,
          };
        }, start);
        assert.ok(
          start.x > 0 && start.x < 320 && start.y > 96 && start.y < 360,
          `${action.name} must allow the full native swipe within the portrait viewport`,
        );
        assert.ok(before.scrollRoom > 96, "the short portrait fixture must have room to scroll upward");
        assert.match(before.label ?? "", new RegExp(action.name, "i"), "the native swipe must hit its enabled button");
        assert.equal(before.touchAction, "none", `${action.name} must use the production no-pan touch rule`);

        await touch(cdp, "touchStart", [start]);
        if (action.kind === "skill") {
          await page.waitForFunction(
            ({ skillIndex, manaCost, beforeMp }) => {
              const hero = (window as any).__game.current.hero;
              return hero.cds[skillIndex] > 0 && hero.mp === beforeMp - manaCost;
            },
            { skillIndex: action.skillIndex, manaCost: action.manaCost, beforeMp: before.mp },
          );
        } else {
          await page.waitForFunction(
            ({ potion, beforeHp, beforeMp }) => {
              const hero = (window as any).__game.current.hero;
              return potion === "hp"
                ? hero.potHp === 4 && hero.hp > beforeHp
                : hero.potMp === 4 && hero.mp > beforeMp;
            },
            { potion: action.potion, beforeHp: before.hp, beforeMp: before.mp },
          );
        }

        let point = start;
        for (let step = 1; step <= 8; step += 1) {
          point = { ...start, y: start.y - step * 12 };
          await touch(cdp, "touchMove", [point]);
          await delay(25);
          const during = await page.evaluate(() => ({
            scrollY: window.scrollY,
            inputs: (window as any).__touchControls.current,
          }));
          assert.equal(
            during.scrollY,
            before.scrollY,
            `${action.name} swipe must not scroll while the finger moves`,
          );
          for (const [key, value] of Object.entries(released)) {
            if (action.kind === "skill" && key === action.input) continue;
            assert.equal(
              (during.inputs as Record<string, unknown>)[key],
              value,
              `${action.name} swipe must not activate unrelated input ${key}`,
            );
          }
        }
        await touch(cdp, "touchEnd", [point]);
        await delay(800);
        const after = await page.evaluate(() => ({
          scrollY: window.scrollY,
          inputs: (window as any).__touchControls.current,
          hero: (window as any).__game.current.hero,
          events: (window as any).__skillPotionSwipeEvents as {
            type: string;
            trusted: boolean;
            label: string | null;
          }[],
        }));
        assert.equal(after.scrollY, before.scrollY, `${action.name} swipe must not scroll after release`);
        assert.deepEqual(after.inputs, released, "no gameplay input may remain held after the swipe");
        assert.ok(after.events.length > 0, `${action.name} must receive native browser touch events`);
        assert.ok(after.events.every((event) => event.trusted), "gesture events must be trusted browser events");
        assert.ok(
          after.events.every((event) =>
            event.label?.toLowerCase().startsWith(action.labelPrefix.toLowerCase()),
          ),
          `${action.name} swipe must not activate a neighboring control`,
        );
        assert.ok(
          after.events.some((event) => event.type === "touchmove"),
          `${action.name} must receive the native swipe, not just a tap`,
        );
        assert.ok(
          after.events.some((event) => event.type === "touchend"),
          `${action.name} must receive the native gesture end`,
        );
        assert.ok(
          !after.events.some((event) => event.type === "pointercancel"),
          `${action.name} must not be canceled so Chromium can take over page panning`,
        );

        if (action.kind === "skill") {
          assert.equal(
            after.hero.mp,
            before.mp - action.manaCost,
            `${action.name} must consume mana once even while the finger stays down`,
          );
          assert.ok(after.hero.cds[action.skillIndex] > 0, `${action.name} must fire`);
          for (let index = 0; index < after.hero.cds.length; index += 1) {
            if (index !== action.skillIndex) {
              assert.equal(after.hero.cds[index], 0, `${action.name} must not trigger another skill`);
            }
          }
          assert.equal(after.hero.potHp, before.potHp, `${action.name} must not drink a health potion`);
          assert.equal(after.hero.potMp, before.potMp, `${action.name} must not drink a mana potion`);
          assert.ok(
            after.events.some((event) => event.type === "pointerdown" && event.label === before.label),
            `${action.name} must receive pointer activation`,
          );
          assert.equal(
            after.events.filter((event) => event.type === "pointerdown").length,
            1,
            `${action.name} must not receive repeated skill presses during a held swipe`,
          );
        } else if (action.potion === "hp") {
          assert.equal(after.hero.potHp, before.potHp - 1, "health potion must be consumed only once");
          assert.equal(after.hero.potMp, before.potMp, "health potion swipe must not consume a mana potion");
          assert.ok(after.hero.hp > before.hp, "health potion swipe must heal");
          assert.equal(after.hero.mp, before.mp, "health potion swipe must not spend or restore mana");
          assert.deepEqual(after.hero.cds, [0, 0, 0], "health potion swipe must not trigger a skill");
          assert.equal(
            after.events.filter((event) => event.type === "touchstart").length,
            1,
            "one health-potion gesture must have a single touch start",
          );
        } else {
          assert.equal(after.hero.potMp, before.potMp - 1, "mana potion must be consumed only once");
          assert.equal(after.hero.potHp, before.potHp, "mana potion swipe must not consume a health potion");
          assert.equal(after.hero.hp, before.hp, "mana potion swipe must not change health");
          assert.ok(after.hero.mp > before.mp, "mana potion swipe must restore mana");
          assert.deepEqual(after.hero.cds, [0, 0, 0], "mana potion swipe must not trigger a skill");
          assert.equal(
            after.events.filter((event) => event.type === "touchstart").length,
            1,
            "one mana-potion gesture must have a single touch start",
          );
        }
      }
      assert.deepEqual(pageErrors, [], "skill and potion swipes must not raise runtime errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "keyboard users can move and save each touch-control group independently",
  { timeout: 60_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath:
          process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const readPositions = () =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
            ).touchControlPositions as {
              movement: { x: number; y: number };
              actions: { x: number; y: number };
            },
        );

      await page.goto(url, { waitUntil: "networkidle" });
      const movementHandle = page.getByRole("button", {
        name: "Move movement controls",
      });
      const actionsHandle = page.getByRole("button", {
        name: "Move action controls",
      });
      await movementHandle.waitFor();
      await actionsHandle.waitFor();

      const initial = await readPositions();
      await movementHandle.focus();
      assert.equal(
        await movementHandle.getAttribute("aria-describedby"),
        "movement-control-move-help",
        "the movement handle should expose its keyboard instructions",
      );
      assert.equal(
        await page.locator("#movement-control-move-help").isVisible(),
        true,
        "keyboard instructions should appear while the handle has keyboard focus",
      );
      const moveAnnouncement = page.getByTestId("touch-control-move-announcement");
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await moveAnnouncement.textContent(),
        "Movement controls moved right.",
        "screen readers should hear which group moved and in which direction",
      );
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await moveAnnouncement.textContent(),
        "Movement controls moved right.",
        "repeated movement announcements should stay concise",
      );
      const afterMovementKeys = await readPositions();
      assert.ok(afterMovementKeys.movement.x > initial.movement.x + 0.02);
      assertTouchPositionClose(
        afterMovementKeys.actions,
        initial.actions,
        "moving the movement group must not change the action group",
      );
      await page.keyboard.press("Tab");
      const movementButton = page.getByRole("button", {
        name: "Move up",
      });
      assert.equal(
        await movementButton.evaluate((element) =>
          element.matches(":focus-visible"),
        ),
        true,
        "keyboard navigation should visibly focus movement-group buttons",
      );
      assert.equal(
        await movementButton.evaluate(
          (element) => getComputedStyle(element).outlineColor,
        ),
        "rgb(255, 241, 168)",
        "movement controls should use the bright pixel-style focus outline",
      );

      await actionsHandle.focus();
      assert.equal(
        await page.locator("#action-control-move-help").isVisible(),
        true,
        "the action handle should show the same keyboard instructions",
      );
      await page.keyboard.press("Shift+ArrowLeft");
      assert.equal(
        await moveAnnouncement.textContent(),
        "Action controls moved left.",
        "the action group should be identified separately",
      );
      await page.keyboard.press("ArrowUp");
      assert.equal(
        await moveAnnouncement.textContent(),
        "Action controls moved up.",
        "the announcement should reflect the most recent movement direction",
      );
      const afterActionKeys = await readPositions();
      assert.ok(afterActionKeys.actions.x < initial.actions.x - 0.03);
      assert.ok(afterActionKeys.actions.y < initial.actions.y);
      assertTouchPositionClose(
        afterActionKeys.movement,
        afterMovementKeys.movement,
        "moving the action group must not change the movement group",
      );
      await page.keyboard.press("Tab");
      const actionButton = page.getByRole("button", { name: "Attack" });
      assert.equal(
        await actionButton.evaluate((element) =>
          element.matches(":focus-visible"),
        ),
        true,
        "keyboard navigation should visibly focus action-group buttons",
      );
      assert.equal(
        await actionButton.evaluate(
          (element) => getComputedStyle(element).outlineWidth,
        ),
        "2px",
        "action controls should retain a visible outline over their backgrounds",
      );

      const movementHandleBox = await movementHandle.boundingBox();
      assert.ok(movementHandleBox, "the movement handle should be visible");
      await page.mouse.move(
        movementHandleBox.x + movementHandleBox.width / 2,
        movementHandleBox.y + movementHandleBox.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        movementHandleBox.x + movementHandleBox.width / 2 + 24,
        movementHandleBox.y + movementHandleBox.height / 2 + 24,
      );
      await page.mouse.up();
      const afterPointerDrag = await readPositions();
      assert.ok(
        afterPointerDrag.movement.x > afterActionKeys.movement.x + 0.03,
        "pointer dragging should continue to reposition the movement group",
      );
      assertTouchPositionClose(
        afterPointerDrag.actions,
        afterActionKeys.actions,
        "pointer dragging one group must leave the other group unchanged",
      );

      await page.reload({ waitUntil: "networkidle" });
      assertTouchPositionsClose(
        await readPositions(),
        afterPointerDrag,
        "keyboard and pointer positions should remain saved after reload",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "keyboard focus stays clear when touch controls use reduced or low visibility",
  { timeout: 60_000 },
  async () => {
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath:
          process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "networkidle" });

      for (const visibility of [
        { name: "REDUCED", opacity: "0.82" },
        { name: "LOW", opacity: "0.65" },
      ]) {
        if (await page.getByTestId("title-press-start-button").isVisible()) {
          await page.getByTestId("title-press-start-button").click();
        }
        await page.getByRole("button", { name: /OPTIONS/ }).click();
        const visibilityOption = page.getByRole("button", {
          name: /BUTTON VISIBILITY/i,
        });
        const currentValue = await visibilityOption.textContent();
        if (!currentValue?.includes(visibility.name)) {
          await visibilityOption.click();
        }
        await page.getByRole("button", {
          name: new RegExp(`BUTTON VISIBILITY.*${visibility.name}`, "i"),
        }).waitFor();
        await page.getByRole("button", { name: /BACK/ }).click();

        const movementGroup = page.locator(".phone-game-movement");
        const actionsGroup = page.locator(".phone-game-actions");
        const movementHandle = page.getByRole("button", {
          name: "Move movement controls",
        });
        const actionsHandle = page.getByRole("button", {
          name: "Move action controls",
        });
        const movementButton = page.getByRole("button", {
          name: "Move up",
        });
        const actionButton = page.getByRole("button", { name: "Attack" });

        assert.equal(
          await movementGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          visibility.opacity,
          `${visibility.name.toLowerCase()} visibility should dim movement controls`,
        );
        assert.equal(
          await actionsGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          visibility.opacity,
          `${visibility.name.toLowerCase()} visibility should dim action controls`,
        );

        await movementHandle.focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await movementButton.evaluate((button) =>
            button.matches(":focus-visible"),
          ),
          true,
          "keyboard navigation should focus a movement button",
        );
        assert.equal(
          await movementGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          "1",
          "the focused movement group should not dim its focus ring",
        );
        assert.equal(
          await actionsGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          visibility.opacity,
          "the unfocused action group should retain its chosen visibility",
        );
        assert.equal(
          await movementButton.evaluate(
            (button) => getComputedStyle(button).outlineColor,
          ),
          "rgb(255, 241, 168)",
          "movement focus should retain its bright outline",
        );

        await actionsHandle.focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await actionButton.evaluate((button) =>
            button.matches(":focus-visible"),
          ),
          true,
          "keyboard navigation should focus an action button",
        );
        assert.equal(
          await actionsGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          "1",
          "the focused action group should not dim its focus ring",
        );
        assert.equal(
          await actionButton.evaluate(
            (button) => getComputedStyle(button).outlineWidth,
          ),
          "2px",
          "action focus should retain a visible outline",
        );
        assert.equal(
          await movementGroup.evaluate(
            (group) => getComputedStyle(group).opacity,
          ),
          visibility.opacity,
          "the unfocused movement group should retain its chosen visibility",
        );
      }

      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "ambiguous legacy touch positions can be kept or replaced with selected-hand defaults",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 320, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator(".phone-game-actions").waitFor();
      await page.waitForTimeout(75);

      const oldViewportClampedDefaults = await page.evaluate(() => {
        const key = "gba-diablo-settings-v1";
        const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
        const positions = settings.touchControlPositions;
        localStorage.setItem(key, JSON.stringify({
          leftHanded: true,
          touchControlPositions: positions,
        }));
        return positions;
      });
      const resizedPage = await context.newPage();
      await resizedPage.setViewportSize({ width: 402, height: 874 });
      await resizedPage.goto(url, { waitUntil: "networkidle" });
      const migrationDialog = resizedPage.getByRole("dialog", {
        name: "CHECK YOUR TOUCH LAYOUT",
      });
      await migrationDialog.waitFor();
      const beforeChoice = await resizedPage.evaluate(() =>
        JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
      );
      assert.equal(beforeChoice.touchControlPositionsMigrationPending, true);
      assert.deepEqual(beforeChoice.touchControlPositions, oldViewportClampedDefaults);

      const keepSavedButton = migrationDialog.getByRole("button", {
        name: "KEEP SAVED POSITIONS",
      });
      const useDefaultsButton = migrationDialog.getByRole("button", {
        name: "USE SELECTED HAND DEFAULTS",
      });
      assert.equal(
        await keepSavedButton.evaluate((button) => document.activeElement === button),
        true,
        "the migration choice should receive keyboard focus when its dialog opens",
      );
      await resizedPage.keyboard.press("Tab");
      assert.equal(
        await useDefaultsButton.evaluate((button) => document.activeElement === button),
        true,
        "Tab should move between the migration choices",
      );
      await resizedPage.keyboard.press("Tab");
      assert.equal(
        await keepSavedButton.evaluate((button) => document.activeElement === button),
        true,
        "Tab should stay inside the migration dialog",
      );
      await useDefaultsButton.click();
      await resizedPage.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchControlPositionsCustomized === false &&
          settings.touchControlPositionsMigrationPending !== true &&
          settings.touchControlPositions?.movement?.x > 0.5 &&
          settings.touchControlPositions?.actions?.x < 0.5
        );
      });

      const migrated = await resizedPage.evaluate(() => ({
        settings: JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        ),
        actionCenterX: (() => {
          const bounds = document
            .querySelector(".phone-game-actions")!
            .getBoundingClientRect();
          return bounds.left + bounds.width / 2;
        })(),
        movementCenterX: (() => {
          const bounds = document
            .querySelector(".phone-game-movement")!
            .getBoundingClientRect();
          return bounds.left + bounds.width / 2;
        })(),
      }));
      assert.equal(migrated.settings.touchControlPositionsCustomized, false);
      assert.ok(
        migrated.actionCenterX < migrated.movementCenterX,
        "legacy viewport-clamped positions should be replaced with left-handed defaults",
      );
      assert.notDeepEqual(
        migrated.settings.touchControlPositions,
        oldViewportClampedDefaults,
        "migration should not keep the old right-handed default coordinates",
      );

      await resizedPage.setViewportSize({ width: 320, height: 874 });
      await resizedPage.waitForTimeout(75);
      const handPlacedPositions = await resizedPage.evaluate(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        const positions = settings.touchControlPositions;
        return {
          movement: {
            x: positions.movement.x > 0.5
              ? positions.movement.x - 0.025
              : positions.movement.x + 0.025,
            y: positions.movement.y,
          },
          actions: {
            x: positions.actions.x > 0.5
              ? positions.actions.x - 0.025
              : positions.actions.x + 0.025,
            y: positions.actions.y,
          },
        };
      });
      await resizedPage.evaluate((positions) => {
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
          leftHanded: true,
          touchControlPositions: positions,
        }));
      }, handPlacedPositions);
      await resizedPage.reload({ waitUntil: "networkidle" });
      const keepDialog = resizedPage.getByRole("dialog", {
        name: "CHECK YOUR TOUCH LAYOUT",
      });
      await keepDialog.waitFor();
      await keepDialog
        .getByRole("button", { name: "KEEP SAVED POSITIONS" })
        .click();
      await resizedPage.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchControlPositionsCustomized === true &&
          settings.touchControlPositionsMigrationPending !== true
        );
      });
      const kept = await resizedPage.evaluate(() =>
        JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
      );
      assert.deepEqual(
        kept.touchControlPositions,
        handPlacedPositions,
        "keeping the legacy layout should preserve its exact saved positions",
      );
      await resizedPage.reload({ waitUntil: "networkidle" });
      await resizedPage.waitForTimeout(75);
      const keptAfterReload = await resizedPage.evaluate(() =>
        JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
      );
      assert.deepEqual(
        keptAfterReload.touchControlPositions,
        handPlacedPositions,
        "kept positions should remain unchanged after reload",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "legacy touch migration waits for both groups and survives hidden-group reloads",
  { timeout: 90_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "networkidle" });

      const ambiguousPositions = {
        movement: { x: 0.24, y: 0.58 },
        actions: { x: 0.82, y: 0.61 },
      };
      const readSettings = () =>
        page.evaluate(() =>
          JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
        );
      const storeSettings = (value: Record<string, unknown>) =>
        page.evaluate(
          (stored) =>
            localStorage.setItem(
              "gba-diablo-settings-v1",
              JSON.stringify(stored),
            ),
          value,
        );
      const migrationDialog = page.getByRole("dialog", {
        name: "CHECK YOUR TOUCH LAYOUT",
      });

      for (const visibility of [
        { movement: false, actions: true },
        { movement: true, actions: false },
        { movement: false, actions: false },
      ]) {
        await storeSettings({
          leftHanded: false,
          touchMovementEnabled: visibility.movement,
          touchActionsEnabled: visibility.actions,
          touchControlPositions: ambiguousPositions,
        });
        await page.reload({ waitUntil: "networkidle" });
        await page
          .locator(".phone-game-controls")
          .waitFor({ state: "attached" });
        const loadedWhileHidden = await readSettings();
        assert.equal(loadedWhileHidden.touchMovementEnabled, visibility.movement);
        assert.equal(loadedWhileHidden.touchActionsEnabled, visibility.actions);
        assert.equal(
          await migrationDialog.count(),
          0,
          "the migration choice should wait until both groups can be measured",
        );
        assert.deepEqual(
          (await readSettings()).touchControlPositions,
          ambiguousPositions,
          "legacy coordinates should remain unchanged while a group is hidden",
        );

        await page.getByTestId("title-press-start-button").click();
        await page.getByRole("button", { name: /OPTIONS/ }).click();
        await page.getByRole("button", { name: /LEFT-HANDED/ }).click();
        await page.waitForFunction(() => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          return (
            settings.leftHanded === true &&
            settings.touchControlPositionsMigrationPending === true
          );
        });
        assert.deepEqual(
          (await readSettings()).touchControlPositions,
          ambiguousPositions,
          "changing handedness before migration must preserve pending legacy coordinates",
        );

        await page.reload({ waitUntil: "networkidle" });
        await page
          .locator(".phone-game-controls")
          .waitFor({ state: "attached" });
        await page.waitForFunction(() => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          return (
            settings.leftHanded === true &&
            settings.touchControlPositionsMigrationPending === true
          );
        });
        assert.equal(
          await migrationDialog.count(),
          0,
          "pending migration should stay deferred after a hidden-group reload",
        );

        await page.getByTestId("title-press-start-button").click();
        await page.getByRole("button", { name: /OPTIONS/ }).click();
        if (!visibility.movement) {
          await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
        }
        if (!visibility.actions) {
          await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
        }
        await migrationDialog.waitFor();
        await migrationDialog
          .getByRole("button", { name: "USE SELECTED HAND DEFAULTS" })
          .click();
        await page.waitForFunction(() => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          return (
            settings.touchControlPositionsMigrationPending !== true &&
            settings.touchControlPositionsCustomized === false
          );
        });
        const adopted = await readSettings();
        assert.equal(adopted.leftHanded, true);
        assert.ok(
          adopted.touchControlPositions.actions.x <
            adopted.touchControlPositions.movement.x,
          "after both groups return, migration should adopt the latest hand's defaults",
        );
      }

      const customPositions = {
        movement: { x: 0.4, y: 0.5 },
        actions: { x: 0.6, y: 0.5 },
      };
      await storeSettings({
        leftHanded: false,
        touchMovementEnabled: false,
        touchActionsEnabled: false,
        touchControlPositionsCustomized: true,
        touchControlPositionsMigrationPending: true,
        touchControlPositions: customPositions,
      });
      await page.reload({ waitUntil: "networkidle" });
      await page
        .locator(".phone-game-controls")
        .waitFor({ state: "attached" });
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchControlPositionsMigrationPending === true;
      });
      assert.equal(await migrationDialog.count(), 0);

      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /LEFT-HANDED/ }).click();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchControlPositionsMigrationPending !== true &&
          settings.touchControlPositionsCustomized === true
        );
      });
      assert.equal(
        await migrationDialog.count(),
        0,
        "an explicitly customized layout should migrate without replacing positions",
      );
      assert.deepEqual(
        (await readSettings()).touchControlPositions,
        customPositions,
      );

      await page.reload({ waitUntil: "networkidle" });
      await page
        .locator(".phone-game-controls")
        .waitFor({ state: "attached" });
      const customAfterReload = await readSettings();
      assert.equal(customAfterReload.leftHanded, true);
      assert.equal(customAfterReload.touchControlPositionsCustomized, true);
      assert.deepEqual(
        customAfterReload.touchControlPositions,
        customPositions,
        "customized positions should survive the full deferred migration and reload",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "switching handedness preserves focused touch controls and follows the new Tab order",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ leftHanded: true }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();

      const getGroupCenterX = (selector: string) =>
        page.locator(selector).evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.left + bounds.width / 2;
        });
      assert.ok(
        (await getGroupCenterX(".phone-game-actions")) <
          (await getGroupCenterX(".phone-game-movement")),
        "left-handed defaults should put actions on the left",
      );

      const focusedControl = page.getByRole("button", { name: "Move right" });
      await focusedControl.focus();
      assert.equal(
        await focusedControl.evaluate(
          (button) => document.activeElement === button,
        ),
        true,
        "the movement control should receive keyboard focus before switching",
      );

      await page
        .getByRole("button", { name: /LEFT-HANDED/ })
        .evaluate((button: HTMLElement) => {
          button.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              view: window,
            }),
          );
        });
      await page.waitForFunction(
        () =>
          document
            .querySelector(".phone-game-controls")
            ?.getAttribute("data-left-handed") === "false",
      );
      assert.ok(
        (await getGroupCenterX(".phone-game-movement")) <
          (await getGroupCenterX(".phone-game-actions")),
        "right-handed defaults should put movement on the left",
      );
      const focusAfterSwitch = await page.evaluate(() => ({
        tag: document.activeElement?.tagName,
        label: (document.activeElement as HTMLElement | null)?.getAttribute(
          "aria-label",
        ),
        text: document.activeElement?.textContent?.trim(),
      }));
      assert.equal(
        focusAfterSwitch.label,
        "Move right",
        `switching handedness should keep focus on the same labeled touch control; found ${JSON.stringify(focusAfterSwitch)}`,
      );

      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "aria-label",
          ),
        ),
        "Move action controls",
        "the next Tab should follow the right-handed group order",
      );

      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "switching handedness preserves customized touch-control positions",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({
            leftHanded: false,
            touchControlPositionsCustomized: true,
            touchControlPositions: {
              movement: { x: 0.4, y: 0.5 },
              actions: { x: 0.6, y: 0.5 },
            },
          }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /LEFT-HANDED/ }).evaluate((button: HTMLElement) => {
        button.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            view: window,
          }),
        );
      });
      await page.waitForFunction(
        () =>
          document
            .querySelector(".phone-game-controls")
            ?.getAttribute("data-left-handed") === "true",
      );
      const settingsAfterSwitch = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("gba-diablo-settings-v1") ?? "{}"),
      );
      assert.equal(
        settingsAfterSwitch.touchControlPositionsCustomized,
        true,
      );
      assert.ok(
        Math.abs(settingsAfterSwitch.touchControlPositions.movement.x - 0.4) <
            0.001 &&
          Math.abs(settingsAfterSwitch.touchControlPositions.movement.y - 0.5) <
            0.001 &&
          Math.abs(settingsAfterSwitch.touchControlPositions.actions.x - 0.6) <
            0.001 &&
          Math.abs(settingsAfterSwitch.touchControlPositions.actions.y - 0.5) <
            0.001,
        "switching handedness should preserve both exact custom group positions",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "mobile browser keeps independent movement, attack, and skill touches active through cancellation",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 3,
      });

      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.enemies = [];
        state.hero.hitStopT = 0;
        state.hero.hurtT = 0;
      });
      await unlockWarriorSkills(page);
      await page.waitForFunction(() =>
        Boolean((window as any).__game?.current?.hero),
      );
      await page.evaluate(() => {
        (window as any).__pointerTrace = [];
        for (const type of ["pointerdown", "pointerup", "pointercancel"]) {
          window.addEventListener(
            type,
            (event) => {
              const pointer = event as PointerEvent;
              (window as any).__pointerTrace.push({
                type,
                id: pointer.pointerId,
                x: pointer.clientX,
                y: pointer.clientY,
                label: (pointer.target as HTMLElement)?.getAttribute(
                  "aria-label",
                ),
              });
            },
            true,
          );
        }
      });

      const east = page.getByRole("button", { name: "Move right" });
      const attack = page.getByRole("button", { name: "Attack" });
      const skill = page.locator(".touch-control-skill").first();
      const eastPoint = await pointFor(page, '[aria-label="Move right"]');
      const attackPoint = await pointFor(page, '[aria-label="Attack"]');
      const skillPoint = await pointFor(page, ".touch-control-skill");
      const firstTouch = { ...eastPoint, id: 1 };
      const attackTouch = { ...attackPoint, id: 2 };
      const skillTouch = { ...skillPoint, id: 3 };

      await touch(cdp, "touchStart", [firstTouch, attackTouch, skillTouch]);

      const readControls = () =>
        page.evaluate(() => (window as any).__touchControls.current);
      await page.waitForFunction(
        () => (window as any).__game?.current?.hero?.atkCd > 0,
      );
      const held = await readControls();
      assert.equal(held.mx, 1, "the movement pointer should hold right");
      assert.equal(held.atk, true, "the attack pointer should remain held");

      const capturedPointers = await page.evaluate(() =>
        (window as any).__pointerTrace.filter(
          (entry: { type: string }) => entry.type === "pointerdown",
        ),
      );
      const eastPointer = capturedPointers.find(
        (entry: { label: string }) => entry.label === "Move right",
      );
      const attackPointer = capturedPointers.find(
        (entry: { label: string }) => entry.label === "Attack",
      );
      const skillPointer = capturedPointers.find((entry: { label: string }) =>
        entry.label?.includes("skill"),
      );
      assert.ok(eastPointer, "the browser should deliver the movement pointer");
      assert.ok(attackPointer, "the browser should deliver the attack pointer");
      assert.ok(skillPointer, "the browser should deliver the skill pointer");
      assert.equal(
        await east.evaluate(
          (button, id) => button.hasPointerCapture(id),
          eastPointer.id,
        ),
        true,
        "movement should capture its touch pointer",
      );
      assert.equal(
        await attack.evaluate(
          (button, id) => button.hasPointerCapture(id),
          attackPointer.id,
        ),
        true,
        "attack should capture its touch pointer",
      );
      assert.equal(
        await skill.evaluate(
          (button, id) => button.hasPointerCapture(id),
          skillPointer.id,
        ),
        true,
        "skill should capture its touch pointer",
      );

      const skillFired = await page.evaluate(() => {
        const game = (window as any).__game.current;
        return {
          cooldown: game.hero.cds[0],
          mana: game.hero.mp,
        };
      });
      assert.ok(
        skillFired.cooldown > 0,
        "the skill touch should activate the skill",
      );

      await touch(cdp, "touchEnd", [attackTouch]);
      const afterAttackRelease = await readControls();
      assert.equal(
        afterAttackRelease.atk,
        false,
        "ending attack should release attack only",
      );
      assert.equal(
        afterAttackRelease.mx,
        1,
        "ending attack must not release the independent movement pointer",
      );
      assert.equal(
        await attack.evaluate(
          (button, id) => button.hasPointerCapture(id),
          attackPointer.id,
        ),
        false,
        "ending attack should release its pointer capture",
      );

      const outside = { ...firstTouch, x: 426, y: 190 };
      await touch(cdp, "touchMove", [outside, skillTouch]);
      assert.equal(
        await east.evaluate(
          (button, id) => button.hasPointerCapture(id),
          eastPointer.id,
        ),
        true,
        "movement should stay captured after its finger leaves the button",
      );
      assert.equal(
        (await readControls()).mx,
        1,
        "movement should stay active off-button",
      );

      await touch(cdp, "touchEnd", [outside]);
      assert.equal(
        (await readControls()).mx,
        0,
        "ending the off-button touch should release movement",
      );
      await touch(cdp, "touchEnd", [skillTouch]);

      await touch(cdp, "touchStart", [firstTouch, attackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      const latestPointerDowns = await page.evaluate(() =>
        (window as any).__pointerTrace.filter(
          (entry: { type: string }) => entry.type === "pointerdown",
        ),
      );
      const canceledAttackPointer = latestPointerDowns
        .filter((entry: { label: string }) => entry.label === "Attack")
        .at(-1);
      const continuingMovementPointer = latestPointerDowns
        .filter((entry: { label: string }) => entry.label === "Move right")
        .at(-1);
      assert.ok(
        canceledAttackPointer,
        "the attack touch should have a pointer id",
      );
      assert.ok(
        continuingMovementPointer,
        "the movement touch should have a pointer id",
      );

      await attack.evaluate((button, pointerId) => {
        button.dispatchEvent(
          new PointerEvent("pointercancel", {
            bubbles: true,
            pointerId,
            pointerType: "touch",
            isPrimary: false,
          }),
        );
      }, canceledAttackPointer.id);
      await page.waitForFunction(
        () => (window as any).__touchControls.current.atk === false,
      );
      const afterAttackCancel = await readControls();
      assert.equal(
        afterAttackCancel.atk,
        false,
        "canceling attack should release that control",
      );
      assert.equal(
        afterAttackCancel.mx,
        1,
        "canceling attack must not interrupt the other held movement touch",
      );
      assert.equal(
        await page.evaluate(
          (pointerId) =>
            (window as any).__pointerTrace.some(
              (entry: { type: string; id: number }) =>
                entry.type === "pointercancel" && entry.id === pointerId,
            ),
          canceledAttackPointer.id,
        ),
        true,
        "the browser test should deliver a pointercancel for the attack touch",
      );
      assert.equal(
        await east.evaluate(
          (button, id) => button.hasPointerCapture(id),
          continuingMovementPointer.id,
        ),
        true,
        "the other movement touch should remain captured after attack cancellation",
      );

      await touch(cdp, "touchEnd", [attackTouch]);
      assert.equal(
        (await readControls()).mx,
        1,
        "ending the canceled finger must not release movement",
      );
      await touch(cdp, "touchStart", [attackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      const repressedAttack = await page.evaluate(() =>
        (window as any).__pointerTrace
          .filter(
            (entry: { type: string; label: string }) =>
              entry.type === "pointerdown" && entry.label === "Attack",
          )
          .at(-1),
      );
      assert.ok(repressedAttack, "the canceled touch should press attack again");
      await touch(cdp, "touchEnd", [attackTouch]);
      assert.equal(
        await page.evaluate((pointerId) =>
          (window as any).__pointerTrace.some(
            (entry: { type: string; id: number }) =>
              entry.type === "pointerup" && entry.id === pointerId,
          ),
        repressedAttack.id),
        true,
        "ending the re-press should deliver its pointer release",
      );
      const afterRepressRelease = await readControls();
      assert.equal(
        afterRepressRelease.atk,
        false,
        "ending the re-press should release attack",
      );
      assert.equal(
        afterRepressRelease.mx,
        1,
        "ending the re-press must not release the independent movement touch",
      );
      await touch(cdp, "touchEnd", [firstTouch]);
      assert.equal(
        (await readControls()).mx,
        0,
        "movement should release when its own finger ends",
      );

      await touch(cdp, "touchStart", [firstTouch, attackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      const movementCancellationPointerDowns = await page.evaluate(() =>
        (window as any).__pointerTrace.filter(
          (entry: { type: string }) => entry.type === "pointerdown",
        ),
      );
      const canceledMovementPointer = movementCancellationPointerDowns
        .filter((entry: { label: string }) => entry.label === "Move right")
        .at(-1);
      const continuingAttackPointer = movementCancellationPointerDowns
        .filter((entry: { label: string }) => entry.label === "Attack")
        .at(-1);
      assert.ok(
        canceledMovementPointer,
        "the movement touch should have a pointer id",
      );
      assert.ok(
        continuingAttackPointer,
        "the attack touch should have a pointer id",
      );

      await east.evaluate((button, pointerId) => {
        button.dispatchEvent(
          new PointerEvent("pointercancel", {
            bubbles: true,
            pointerId,
            pointerType: "touch",
            isPrimary: true,
          }),
        );
      }, canceledMovementPointer.id);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 0 && controls.atk === true;
      });
      const afterMovementCancel = await readControls();
      assert.equal(
        afterMovementCancel.mx,
        0,
        "canceling movement should stop movement",
      );
      assert.equal(
        afterMovementCancel.atk,
        true,
        "canceling movement must not interrupt the independently held attack",
      );
      assert.equal(
        await page.evaluate(
          (pointerId) =>
            (window as any).__pointerTrace.some(
              (entry: { type: string; id: number }) =>
                entry.type === "pointercancel" && entry.id === pointerId,
            ),
          canceledMovementPointer.id,
        ),
        true,
        "the browser test should deliver a pointercancel for the movement touch",
      );
      assert.equal(
        await attack.evaluate(
          (button, id) => button.hasPointerCapture(id),
          continuingAttackPointer.id,
        ),
        true,
        "the attack touch should remain captured after movement cancellation",
      );

      await touch(cdp, "touchEnd", [attackTouch]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending attack after movement cancellation should release attack",
      );
      await touch(cdp, "touchEnd", [firstTouch]);

      await touch(cdp, "touchStart", [firstTouch, attackTouch, skillTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      const skillCancellationPointerDowns = await page.evaluate(() =>
        (window as any).__pointerTrace.filter(
          (entry: { type: string }) => entry.type === "pointerdown",
        ),
      );
      const continuingSkillMovementPointer = skillCancellationPointerDowns
        .filter((entry: { label: string }) => entry.label === "Move right")
        .at(-1);
      const continuingSkillAttackPointer = skillCancellationPointerDowns
        .filter((entry: { label: string }) => entry.label === "Attack")
        .at(-1);
      const canceledSkillPointer = skillCancellationPointerDowns
        .filter((entry: { label: string }) => entry.label?.includes("skill"))
        .at(-1);
      assert.ok(
        continuingSkillMovementPointer,
        "the movement touch should have a pointer id while skill is held",
      );
      assert.ok(
        continuingSkillAttackPointer,
        "the attack touch should have a pointer id while skill is held",
      );
      assert.ok(
        canceledSkillPointer,
        "the skill touch should have a pointer id to cancel",
      );
      assert.equal(
        await skill.evaluate(
          (button, id) => button.hasPointerCapture(id),
          canceledSkillPointer.id,
        ),
        true,
        "the skill touch should be captured before cancellation",
      );

      await skill.evaluate((button, pointerId) => {
        button.dispatchEvent(
          new PointerEvent("pointercancel", {
            bubbles: true,
            pointerId,
            pointerType: "touch",
            isPrimary: false,
          }),
        );
      }, canceledSkillPointer.id);
      const afterSkillCancel = await readControls();
      assert.equal(
        afterSkillCancel.mx,
        1,
        "canceling skill must not interrupt the held movement touch",
      );
      assert.equal(
        afterSkillCancel.atk,
        true,
        "canceling skill must not interrupt the held attack touch",
      );
      assert.equal(
        await page.evaluate(
          (pointerId) =>
            (window as any).__pointerTrace.some(
              (entry: { type: string; id: number }) =>
                entry.type === "pointercancel" && entry.id === pointerId,
            ),
          canceledSkillPointer.id,
        ),
        true,
        "the browser test should deliver a pointercancel for the skill touch",
      );
      assert.equal(
        await east.evaluate(
          (button, id) => button.hasPointerCapture(id),
          continuingSkillMovementPointer.id,
        ),
        true,
        "movement should remain captured after skill cancellation",
      );
      assert.equal(
        await attack.evaluate(
          (button, id) => button.hasPointerCapture(id),
          continuingSkillAttackPointer.id,
        ),
        true,
        "attack should remain captured after skill cancellation",
      );

      await touch(cdp, "touchEnd", [skillTouch]);
      assert.deepEqual(
        (({ mx, atk }: { mx: number; atk: boolean }) => ({ mx, atk }))(
          await readControls(),
        ),
        { mx: 1, atk: true },
        "ending the canceled skill finger must not release movement or attack",
      );
      await touch(cdp, "touchEnd", [attackTouch]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending attack after skill cancellation should release attack",
      );
      assert.equal(
        (await readControls()).mx,
        1,
        "ending attack after skill cancellation must not release movement",
      );
      await touch(cdp, "touchEnd", [firstTouch]);
      assert.equal(
        (await readControls()).mx,
        0,
        "ending movement after skill cancellation should release movement",
      );

      const attackTouchA = {
        ...attackPoint,
        id: 4,
        x: attackPoint.x - 4,
      };
      const attackTouchB = {
        ...attackPoint,
        id: 5,
        x: attackPoint.x + 4,
      };
      const startTwoAttackTouches = async () => {
        await touch(cdp, "touchStart", [attackTouchA, attackTouchB]);
        await page.waitForFunction(
          () => (window as any).__touchControls.current.atk === true,
        );
        const attackDowns = await page.evaluate(() =>
          (window as any).__pointerTrace
            .filter(
              (entry: { type: string; label: string }) =>
                entry.type === "pointerdown" && entry.label === "Attack",
            )
            .slice(-2),
        );
        assert.equal(
          attackDowns.length,
          2,
          "both distinct attack touches should deliver pointerdown",
        );
        assert.notEqual(
          attackDowns[0].id,
          attackDowns[1].id,
          "each attacking finger should have its own pointer id",
        );
        const pointerForTouchA = attackDowns.find(
          (entry: { x: number; y: number }) =>
            Math.abs(entry.x - attackTouchA.x) < Math.abs(entry.x - attackTouchB.x),
        );
        const pointerForTouchB = attackDowns.find(
          (entry: { x: number; y: number }) => entry !== pointerForTouchA,
        );
        assert.ok(pointerForTouchA && pointerForTouchB);
        return {
          pointerIdA: pointerForTouchA.id as number,
          pointerIdB: pointerForTouchB.id as number,
        };
      };
      const cancelAttackPointer = async (pointerId: number) => {
        await attack.evaluate((button, id) => {
          button.dispatchEvent(
            new PointerEvent("pointercancel", {
              bubbles: true,
              pointerId: id,
              pointerType: "touch",
              isPrimary: false,
            }),
          );
        }, pointerId);
      };

      const firstAttackPair = await startTwoAttackTouches();
      await touch(cdp, "touchEnd", [attackTouchA]);
      assert.equal(
        (await readControls()).atk,
        true,
        "ending the first attack finger should keep attack held by the second",
      );
      assert.equal(
        await attack.evaluate(
          (button, id) => button.hasPointerCapture(id),
          firstAttackPair.pointerIdB,
        ),
        true,
        "the second attack finger should stay captured after the first ends",
      );
      await touch(cdp, "touchEnd", [attackTouchB]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending the final attack finger should release attack",
      );

      await startTwoAttackTouches();
      await touch(cdp, "touchEnd", [attackTouchB]);
      assert.equal(
        (await readControls()).atk,
        true,
        "ending the second attack finger first should keep the first held",
      );
      await touch(cdp, "touchEnd", [attackTouchA]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending the remaining attack finger should release attack",
      );

      const canceledFirstPair = await startTwoAttackTouches();
      await cancelAttackPointer(canceledFirstPair.pointerIdA);
      assert.equal(
        (await readControls()).atk,
        true,
        "canceling one attack finger should keep attack held by the other",
      );
      await touch(cdp, "touchEnd", [attackTouchA]);
      assert.equal(
        (await readControls()).atk,
        true,
        "ending the canceled contact should not release the other attack finger",
      );
      await touch(cdp, "touchEnd", [attackTouchB]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending the surviving attack finger should release attack",
      );

      const canceledSecondPair = await startTwoAttackTouches();
      await cancelAttackPointer(canceledSecondPair.pointerIdB);
      assert.equal(
        (await readControls()).atk,
        true,
        "canceling the second attack finger should keep the first held",
      );
      await touch(cdp, "touchEnd", [attackTouchB]);
      assert.equal(
        (await readControls()).atk,
        true,
        "ending the canceled second contact should not release the first finger",
      );
      await touch(cdp, "touchEnd", [attackTouchA]);
      assert.equal(
        (await readControls()).atk,
        false,
        "ending the remaining first attack finger should release attack",
      );

      const keyboardDirectionCases = [
        ["Move up", "Enter", 0, -1],
        ["Move down", "Space", 0, 1],
        ["Move left", "Enter", -1, 0],
        ["Move right", "Space", 1, 0],
      ] as const;
      for (const [label, key, mx, my] of keyboardDirectionCases) {
        const button = page.getByRole("button", { name: label });
        await button.focus();
        await page.keyboard.down(key);
        assert.deepEqual(
          { mx: (await readControls()).mx, my: (await readControls()).my },
          { mx, my },
          `${label} should stay active while its keyboard key is held`,
        );
        await page.keyboard.up(key);
        assert.deepEqual(
          { mx: (await readControls()).mx, my: (await readControls()).my },
          { mx: 0, my: 0 },
          `${label} should release when its keyboard key is lifted`,
        );
      }

      await attack.focus();
      await page.keyboard.down("Enter");
      assert.equal(
        (await readControls()).atk,
        true,
        "Enter should hold the attack control",
      );
      await page.keyboard.up("Enter");
      assert.equal(
        (await readControls()).atk,
        false,
        "attack should release on keyup",
      );

      for (const [index, key] of ["Enter", "Space", "Enter"].entries()) {
        await page.evaluate((skillIndex) => {
          const hero = (window as any).__game.current.hero;
          hero.mp = 100;
          hero.cds[skillIndex] = 0;
        }, index);
        const skillButton = page.locator(".touch-control-skill").nth(index);
        await skillButton.focus();
        await page.keyboard.press(key);
        await page.waitForFunction(
          (skillIndex) =>
            (window as any).__game.current.hero.cds[skillIndex] > 0,
          index,
        );
      }

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.hp = 10;
        hero.potHp = 2;
        hero.potCd = 0;
      });
      const healthPotion = page.getByRole("button", {
        name: /Use health potion/,
      });
      await healthPotion.focus();
      await page.keyboard.press("Enter");
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.hero.potHp),
        1,
        "keyboard activation should use exactly one health potion",
      );

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.mp = 0;
        hero.potMp = 1;
        hero.potCd = 0;
      });
      const manaPotion = page.getByRole("button", { name: /Use mana potion/ });
      await manaPotion.focus();
      await page.keyboard.press("Space");
      assert.equal(
        await page.evaluate(() => (window as any).__game.current.hero.potMp),
        0,
        "Space should use the mana potion",
      );

      const inventoryButton = page.locator('[data-testid="inventory-open-button"]');
      await inventoryButton.focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() =>
        [...document.querySelectorAll("button")].some(
          (button) => button.textContent?.trim() === "CLOSE",
        ),
      );
      await page.waitForFunction(() =>
        document.activeElement instanceof HTMLButtonElement &&
        document.activeElement.textContent?.trim() === "CLOSE",
      );
      assert.equal(
        await page
          .getByRole("button", { name: "CLOSE", exact: true })
          .isVisible(),
        true,
      );
      await page.keyboard.press("Space");
      await page.waitForFunction(() =>
        ![...document.querySelectorAll("button")].some(
          (button) => button.textContent?.trim() === "CLOSE",
        ),
      );
      assert.equal(
        await page.getByRole("button", { name: "CLOSE", exact: true }).count(),
        0,
      );

      const menuButton = page.getByRole("button", {
        name: "Open or close game menu",
      });
      const optionsText = page.getByText("OPTIONS", { exact: true });
      await menuButton.focus();
      await page.keyboard.press(" ");
      await optionsText.waitFor({ state: "visible" });
      assert.equal(
        await optionsText.isVisible(),
        true,
      );
      await page.keyboard.press("Enter");
      await optionsText.waitFor({ state: "detached" });
      assert.equal(await optionsText.count(), 0);

      assert.deepEqual(
        pageErrors,
        [],
        "the browser page should not report runtime errors",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "switching away releases held movement and attack, then accepts fresh touches on return",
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
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 2,
      });
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() =>
        Boolean((window as any).__game?.current?.hero),
      );
      await page.evaluate(() => {
        // Keep combat from changing the state we use to verify the interruption
        // only releases input and does not reset game progress.
        (window as any).__game.current.enemies = [];
      });

      const movementPoint = await pointFor(page, '[aria-label="Move right"]');
      const attackPoint = await pointFor(page, '[aria-label="Attack"]');
      const movementTouch = { ...movementPoint, id: 1 };
      const attackTouch = { ...attackPoint, id: 2 };
      const readControls = () =>
        page.evaluate(() => (window as any).__touchControls.current);
      const readUnrelatedGameState = () =>
        page.evaluate(() => {
          const game = (window as any).__game.current;
          const hero = game.hero;
          return {
            hp: hero.hp,
            mp: hero.mp,
            gold: hero.gold,
            xp: hero.xp,
            level: hero.level,
            depth: game.depth,
            bag: hero.bag.map((item: { uid: number }) => item.uid),
          };
        });

      await touch(cdp, "touchStart", [movementTouch, attackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      const beforeInterruption = await readUnrelatedGameState();

      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "hidden",
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForFunction(() =>
        Object.values((window as any).__touchControls.current).every(
          (value) => !value,
        ),
      );
      assert.deepEqual(await readControls(), {
        mx: 0,
        my: 0,
        atk: false,
        sk1: false,
        sk2: false,
        sk3: false,
        potHp: false,
        potMp: false,
      }, "hiding the page should clear every held game input");
      assert.deepEqual(
        await readUnrelatedGameState(),
        beforeInterruption,
        "releasing inputs should not reset unrelated game progress",
      );

      await touch(cdp, "touchEnd", [movementTouch, attackTouch]);
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "visible",
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      const newMovementTouch = { ...movementPoint, id: 3 };
      const newAttackTouch = { ...attackPoint, id: 4 };
      await touch(cdp, "touchStart", [newMovementTouch, newAttackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 1 && controls.atk === true;
      });
      await touch(cdp, "touchEnd", [newMovementTouch, newAttackTouch]);
      await page.waitForFunction(() => {
        const controls = (window as any).__touchControls.current;
        return controls.mx === 0 && controls.atk === false;
      });
      assert.deepEqual(pageErrors, [], "the interruption flow should not raise runtime errors");
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "left-handed controls stay visible and usable in a short landscape viewport",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 667, height: 375 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({ leftHanded: true }),
        );
      });
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 2,
      });

      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() =>
        Boolean((window as any).__game?.current?.hero),
      );

      const controlLayout = page.locator(".phone-game-controls");
      assert.equal(
        await controlLayout.getAttribute("data-left-handed"),
        "true",
        "the narrow landscape layout should use the saved left-handed setting",
      );
      const layoutBox = await controlLayout.boundingBox();
      assert.ok(layoutBox && layoutBox.width > 0 && layoutBox.height > 0);
      const layoutMetrics = await page.evaluate(() => {
        const shell = document.querySelector(".phone-game-shell")?.getBoundingClientRect();
        const controls = document.querySelector(".phone-game-controls")?.getBoundingClientRect();
        const movement = document.querySelector(".phone-game-movement")?.getBoundingClientRect();
        const dpad = document.querySelector(".touch-control-dpad")?.getBoundingClientRect();
        return {
          viewport: { width: window.innerWidth, height: window.innerHeight },
          shell: shell ? { x: shell.x, y: shell.y, width: shell.width, height: shell.height } : null,
          controls: controls ? { x: controls.x, y: controls.y, width: controls.width, height: controls.height } : null,
          movement: movement ? { x: movement.x, y: movement.y, width: movement.width, height: movement.height } : null,
          dpad: dpad ? { x: dpad.x, y: dpad.y, width: dpad.width, height: dpad.height } : null,
        };
      });
      const controlBoxes = await page
        .locator(".phone-game-movement button, .phone-game-actions button")
        .evaluateAll((buttons) =>
          buttons
            .filter((button) => button.getClientRects().length > 0)
            .map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              label: button.getAttribute("aria-label"),
              left: rect.left,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
              visible: getComputedStyle(button).visibility !== "hidden",
            };
          }),
        );
      assert.ok(
        controlBoxes.length > 0,
        "both touch-control groups should render",
      );
      for (const control of controlBoxes) {
        assert.equal(
          control.visible,
          true,
          `${control.label} should be visible`,
        );
        assert.ok(
          control.left >= 0 &&
            control.top >= 0 &&
            control.right <= 667 &&
            control.bottom <= 375,
          `${control.label} should remain inside the 667×375 viewport: ${JSON.stringify({ control, layoutBox, layoutMetrics })}`,
        );
        const isMoveHandle = [
          "Move movement controls",
          "Move action controls",
        ].includes(control.label ?? "");
        const isCompactUtility = [
          "Open or close inventory",
          "Open or close game menu",
        ].includes(control.label ?? "");
        const minTouchDimension = isMoveHandle || isCompactUtility ? 24 : 32;
        assert.ok(
          control.width >= minTouchDimension &&
            control.height >= minTouchDimension,
          `${control.label} should retain a usable touch target`,
        );
      }

      const movementPoint = await pointFor(page, '[aria-label="Move right"]');
      const attackPoint = await pointFor(page, '[aria-label="Attack"]');
      const movementTouch = { ...movementPoint, id: 1 };
      const attackTouch = { ...attackPoint, id: 2 };
      await touch(cdp, "touchStart", [movementTouch, attackTouch]);
      await page.waitForFunction(
        () => (window as any).__touchControls.current.mx === 1,
      );
      const activeControls = await page.evaluate(
        () => (window as any).__touchControls.current,
      );
      assert.equal(activeControls.mx, 1, "movement should respond to a touch");
      assert.equal(
        activeControls.atk,
        true,
        "the action group should respond to a touch",
      );

      await touch(cdp, "touchEnd", [attackTouch]);
      await touch(cdp, "touchEnd", [movementTouch]);
      assert.equal(
        (await page.evaluate(() => (window as any).__touchControls.current)).mx,
        0,
        "movement should release after its touch ends",
      );
      assert.deepEqual(
        pageErrors,
        [],
        "the browser page should not report runtime errors",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "resetting the touch layout restores and persists both default positions",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();

      await page.goto(url, { waitUntil: "networkidle" });
      await page.waitForTimeout(50);
      const movement = page.locator(".phone-game-movement");
      const actions = page.locator(".phone-game-actions");
      const defaultPositions = {
        movement: readInlineControlPosition(await movement.getAttribute("style")),
        actions: readInlineControlPosition(await actions.getAttribute("style")),
      };
      await page.evaluate(() => {
        const key = "gba-diablo-settings-v1";
        const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
        settings.touchControlPositions = {
          movement: { x: 0.31, y: 0.68 },
          actions: { x: 0.73, y: 0.54 },
        };
        localStorage.setItem(key, JSON.stringify(settings));
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /RESET TOUCH LAYOUT/ }).click();

      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchControlPositions?.movement?.x !== 0.31 &&
          settings.touchControlPositions?.actions?.x !== 0.73
        );
      });
      const resetPositions = {
        movement: readInlineControlPosition(await movement.getAttribute("style")),
        actions: readInlineControlPosition(await actions.getAttribute("style")),
      };
      assertTouchPositionsClose(
        resetPositions,
        defaultPositions,
        "reset should restore the default visible control positions",
      );

      await page.reload({ waitUntil: "networkidle" });
      assertTouchPositionsClose(
        {
          movement: readInlineControlPosition(await movement.getAttribute("style")),
          actions: readInlineControlPosition(await actions.getAttribute("style")),
        },
        defaultPositions,
        "the reset positions should remain the default positions after reopening",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "resetting movement and action controls independently persists after reloading",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      type Positions = {
        movement: { x: number; y: number };
        actions: { x: number; y: number };
      };
      const getPositions = () =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
            ).touchControlPositions as Positions,
        );
      const setPositions = (positions: Positions) =>
        page.evaluate((nextPositions) => {
          const key = "gba-diablo-settings-v1";
          const settings = JSON.parse(localStorage.getItem(key) ?? "{}");
          settings.touchControlPositionsCustomized = true;
          settings.touchControlPositions = nextPositions;
          localStorage.setItem(key, JSON.stringify(settings));
        }, positions);
      const waitForPositions = (
        expected: Positions,
        options: { timeout?: number } = {},
      ) =>
        page.waitForFunction(({ positions, tolerance }) => {
          const actual = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          ).touchControlPositions;
          return (
            typeof actual?.movement?.x === "number" &&
            Math.abs(actual.movement.x - positions.movement.x) <= tolerance &&
            typeof actual?.movement?.y === "number" &&
            Math.abs(actual.movement.y - positions.movement.y) <= tolerance &&
            typeof actual?.actions?.x === "number" &&
            Math.abs(actual.actions.x - positions.actions.x) <= tolerance &&
            typeof actual?.actions?.y === "number" &&
            Math.abs(actual.actions.y - positions.actions.y) <= tolerance
          );
        }, { positions: expected, tolerance: TOUCH_POSITION_EPSILON }, options);

      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator(".phone-game-movement").waitFor();
      await page.locator(".phone-game-actions").waitFor();
      await page.waitForTimeout(75);
      const defaultPositions = await getPositions();
      const movementCustom = { x: 0.31, y: 0.68 };
      const actionsCustom = { x: 0.73, y: 0.54 };
      await setPositions({
        movement: movementCustom,
        actions: actionsCustom,
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".phone-game-actions").waitFor();
      await page.waitForTimeout(75);
      const beforeMovementReset = await getPositions();
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page
        .getByRole("button", { name: /RESET MOVEMENT POSITION/ })
        .click();
      await waitForPositions({
        movement: defaultPositions.movement,
        actions: beforeMovementReset.actions,
      }, { timeout: 8_000 });
      const afterMovementReset = await getPositions();
      assert.notDeepEqual(
        afterMovementReset.movement,
        beforeMovementReset.movement,
        "the movement position should return to its default",
      );

      await page.reload({ waitUntil: "networkidle" });
      assertTouchPositionsClose(
        await getPositions(),
        afterMovementReset,
        "the movement reset and unchanged action position should survive reload",
      );

      const nextMovementCustom = { x: 0.31, y: 0.68 };
      const nextActionsCustom = { x: 0.73, y: 0.54 };
      await setPositions({
        movement: nextMovementCustom,
        actions: nextActionsCustom,
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".phone-game-actions").waitFor();
      await page.waitForTimeout(75);
      const beforeActionReset = await getPositions();
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page
        .getByRole("button", { name: /RESET ACTION POSITION/ })
        .click();
      await waitForPositions({
        movement: beforeActionReset.movement,
        actions: defaultPositions.actions,
      }, { timeout: 8_000 });
      const afterActionReset = await getPositions();
      assert.notDeepEqual(
        afterActionReset.actions,
        beforeActionReset.actions,
        "the action position should return to its default",
      );

      await page.reload({ waitUntil: "networkidle" });
      assertTouchPositionsClose(
        await getPositions(),
        afterActionReset,
        "the action reset and unchanged movement position should survive reload",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "hiding a touch group preserves both custom positions through reload and resize",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
      await page.addInitScript(() => {
        (window as any).__dragPointerTrace = [];
        for (const type of ["pointerdown", "pointerup"]) {
          window.addEventListener(
            type,
            (event) => {
              const pointer = event as PointerEvent;
              (window as any).__dragPointerTrace.push({
                type,
                id: pointer.pointerId,
                label: (pointer.target as HTMLElement)?.getAttribute(
                  "aria-label",
                ),
              });
            },
            true,
          );
        }
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator(".phone-game-movement").waitFor();
      await page.locator(".phone-game-actions").waitFor();

      const getPosition = (group: "movement" | "actions") =>
        page.evaluate((name) => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          return settings.touchControlPositions[name];
        }, group);
      const getRenderedPosition = (group: "movement" | "actions") =>
        page.evaluate((name) => {
          const overlay = document
            .querySelector(".phone-game-controls")!
            .getBoundingClientRect();
          const element = document
            .querySelector(
              name === "movement"
                ? ".phone-game-movement"
                : ".phone-game-actions",
            )!
            .getBoundingClientRect();
          return {
            x:
              (element.left + element.width / 2 - overlay.left) / overlay.width,
            y:
              (element.top + element.height / 2 - overlay.top) / overlay.height,
          };
        }, group);
      const isInsideOverlay = (group: "movement" | "actions") =>
        page.evaluate((name) => {
          const overlay = document
            .querySelector(".phone-game-controls")!
            .getBoundingClientRect();
          const element = document
            .querySelector(
              name === "movement"
                ? ".phone-game-movement"
                : ".phone-game-actions",
            )!
            .getBoundingClientRect();
          return (
            element.left >= overlay.left + 6 &&
            element.top >= overlay.top + 6 &&
            element.right <= overlay.right - 6 &&
            element.bottom <= overlay.bottom - 6
          );
        }, group);
      const getOverlayAndGroupBounds = (group: "movement" | "actions") =>
        page.evaluate((name) => {
          const overlay = document
            .querySelector(".phone-game-controls")!
            .getBoundingClientRect();
          const element = document
            .querySelector(
              name === "movement"
                ? ".phone-game-movement"
                : ".phone-game-actions",
            )!
            .getBoundingClientRect();
          return {
            overlay: {
              top: overlay.top,
              bottom: overlay.bottom,
              height: overlay.height,
              left: overlay.left,
              right: overlay.right,
              width: overlay.width,
            },
            group: {
              top: element.top,
              bottom: element.bottom,
              height: element.height,
              left: element.left,
              right: element.right,
              width: element.width,
            },
          };
        }, group);
      const isWithinOverlay = async (group: "movement" | "actions") => {
        const { overlay, group: element } =
          await getOverlayAndGroupBounds(group);
        return (
          element.left >= overlay.left &&
          element.top >= overlay.top &&
          element.right <= overlay.right &&
          element.bottom <= overlay.bottom
        );
      };
      const getTargetPoint = (
        group: "movement" | "actions",
        label: string,
        x: number,
        y: number,
        edge?: "top-left" | "bottom-right",
      ) =>
        page.locator(".phone-game-controls").evaluate(
          (overlay, destination) => {
            const bounds = overlay.getBoundingClientRect();
            if (destination.edge) {
              return {
                x:
                  destination.edge === "top-left"
                    ? bounds.left
                    : bounds.right - 1,
                y:
                  destination.edge === "top-left"
                    ? bounds.top
                    : bounds.bottom - 1,
              };
            }
            const group = document
              .querySelector(
                destination.group === "movement"
                  ? ".phone-game-movement"
                  : ".phone-game-actions",
              )!
              .getBoundingClientRect();
            const handle = document
              .querySelector(`[aria-label="${destination.label}"]`)!
              .getBoundingClientRect();
            const offsetX =
              handle.left + handle.width / 2 - (group.left + group.width / 2);
            const offsetY =
              handle.top + handle.height / 2 - (group.top + group.height / 2);
            return {
              x: bounds.left + bounds.width * destination.x + offsetX,
              y: bounds.top + bounds.height * destination.y + offsetY,
            };
          },
          { group, label, x, y, edge },
        );
      const dragGroup = async (
        group: "movement" | "actions",
        pointerId: number,
        x: number,
        y: number,
        edge?: "top-left" | "bottom-right",
      ) => {
        const label =
          group === "movement"
            ? "Move movement controls"
            : "Move action controls";
        const handle = page.getByRole("button", { name: label });
        const start = await pointFor(page, `[aria-label="${label}"]`);
        await touch(cdp, "touchStart", [{ ...start, id: pointerId }]);
        const downEvent = await page.waitForFunction(
          (expectedLabel) =>
            (window as any).__dragPointerTrace.find(
              (entry: { type: string; label: string }) =>
                entry.type === "pointerdown" && entry.label === expectedLabel,
            ),
          label,
        );
        const pointer = (await downEvent.jsonValue()) as {
          id: number;
          label: string;
        };
        assert.equal(
          await handle.evaluate(
            (button, id) => button.hasPointerCapture(id),
            pointer.id,
          ),
          true,
          `${group} drag should capture its touch pointer`,
        );

        const target = await getTargetPoint(group, label, x, y, edge);
        await touch(cdp, "touchMove", [{ ...target, id: pointerId }]);
        if (edge) {
          await page.waitForFunction((name) => {
            const overlay = document
              .querySelector(".phone-game-controls")
              ?.getBoundingClientRect();
            const bounds = document
              .querySelector(
                name === "movement"
                  ? ".phone-game-movement"
                  : ".phone-game-actions",
              )
              ?.getBoundingClientRect();
            return Boolean(
              overlay &&
              bounds &&
              bounds.left >= overlay.left + 7 &&
              bounds.top >= overlay.top + 7 &&
              bounds.right <= overlay.right - 7 &&
              bounds.bottom <= overlay.bottom - 7,
            );
          }, group);
        } else {
          await page.waitForFunction(
            ({ selector, expectedX, expectedY }) => {
              const groupElement = document.querySelector(selector);
              const bounds = groupElement?.getBoundingClientRect();
              const overlay = document
                .querySelector(".phone-game-controls")
                ?.getBoundingClientRect();
              return Boolean(
                bounds &&
                overlay &&
                Math.abs(
                  bounds.left +
                    bounds.width / 2 -
                    (overlay.left + overlay.width * expectedX),
                ) < 3 &&
                Math.abs(
                  bounds.top +
                    bounds.height / 2 -
                    (overlay.top + overlay.height * expectedY),
                ) < 3,
              );
            },
            {
              selector:
                group === "movement"
                  ? ".phone-game-movement"
                  : ".phone-game-actions",
              expectedX: x,
              expectedY: y,
            },
          );
        }
        await touch(cdp, "touchEnd", [{ ...target, id: pointerId }]);
        await page.waitForFunction(
          (expectedLabel) =>
            (window as any).__dragPointerTrace.some(
              (entry: { type: string; label: string }) =>
                entry.type === "pointerup" && entry.label === expectedLabel,
            ),
          label,
        );
      };

      const initialMovement = await getPosition("movement");
      const initialActions = await getPosition("actions");
      await dragGroup("movement", 41, 0.35, 0.5);
      const movedMovement = await getPosition("movement");
      assert.notDeepEqual(
        movedMovement,
        initialMovement,
        "dragging movement should change its saved position",
      );
      assert.equal(
        await page.evaluate(() => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          return settings.touchControlPositionsCustomized;
        }),
        true,
        "dragging a group should mark the layout as customized",
      );
      assertTouchPositionClose(
        await getPosition("actions"),
        initialActions,
        "dragging movement should not change the action position",
      );

      await dragGroup("actions", 42, 0.68, 0.5);
      const movedActions = await getPosition("actions");
      assert.notDeepEqual(
        movedActions,
        initialActions,
        "dragging actions should change its saved position",
      );
      assert.deepEqual(
        await getPosition("movement"),
        movedMovement,
        "dragging actions should not change the movement position",
      );

      const movementGroup = page.locator(".phone-game-movement");
      const actionsGroup = page.locator(".phone-game-actions");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchMovementEnabled === false;
      });
      await page.getByRole("button", { name: /BACK/ }).click();
      assert.equal(
        await movementGroup.count(),
        0,
        "the movement group should be hidden before reload",
      );
      assert.equal(await actionsGroup.count(), 1);
      assert.deepEqual(await getPosition("movement"), movedMovement);
      assert.deepEqual(
        await getPosition("actions"),
        movedActions,
        "hiding movement should not change the visible action group's position",
      );

      await page.reload({ waitUntil: "networkidle" });
      await actionsGroup.waitFor();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchMovementEnabled === false &&
          settings.touchActionsEnabled === true
        );
      });
      assert.deepEqual(
        {
          movement: await getPosition("movement"),
          actions: await getPosition("actions"),
        },
        { movement: movedMovement, actions: movedActions },
        "reload should preserve the hidden group's position and the visible group's position",
      );
      assert.equal(await movementGroup.count(), 0);
      assert.equal(await isInsideOverlay("actions"), true);

      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchMovementEnabled === true;
      });
      await page.getByRole("button", { name: /BACK/ }).click();
      await movementGroup.waitFor();
      assert.deepEqual(
        await getPosition("movement"),
        movedMovement,
        "showing movement again should restore its saved position",
      );
      assert.deepEqual(
        await getPosition("actions"),
        movedActions,
        "showing movement again should not change the action position",
      );
      assert.equal(
        await isWithinOverlay("movement"),
        true,
        `movement should fit after it is restored: ${JSON.stringify(
          await getOverlayAndGroupBounds("movement"),
        )}`,
      );
      assert.equal(await isWithinOverlay("actions"), true);
      for (const group of ["movement", "actions"] as const) {
        const rendered = await getRenderedPosition(group);
        const saved = group === "movement" ? movedMovement : movedActions;
        assert.ok(
          Math.abs(rendered.x - saved.x) < 0.01 &&
            Math.abs(rendered.y - saved.y) < 0.01,
          `${group} should render at its saved position after reload`,
        );
      }

      // Keep this persistence-and-drag test in portrait. Landscape has a
      // separate fixed-position control layout and is covered by
      // landscapeLayout.browser.test.ts.
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForFunction(() =>
        ["movement", "actions"].every((name) => {
          const overlay = document
            .querySelector(".phone-game-controls")
            ?.getBoundingClientRect();
          const element = document
            .querySelector(
              name === "movement"
                ? ".phone-game-movement"
                : ".phone-game-actions",
            )
            ?.getBoundingClientRect();
          return Boolean(
            overlay &&
            element &&
            element.left >= overlay.left + 6 &&
            element.top >= overlay.top + 6 &&
            element.right <= overlay.right - 6 &&
            element.bottom <= overlay.bottom - 6,
          );
        }),
      );
      assert.equal(await isInsideOverlay("movement"), true);
      assert.equal(await isInsideOverlay("actions"), true);

      await dragGroup("movement", 43, 0, 0, "top-left");
      await dragGroup("actions", 44, 1, 1, "bottom-right");
      assert.equal(
        await isInsideOverlay("movement"),
        true,
        "movement should stop at the overlay's top-left edge",
      );
      assert.equal(
        await isInsideOverlay("actions"),
        true,
        "actions should stop at the overlay's bottom-right edge",
      );
      const edgeGeometry = await page.evaluate(() => {
        const overlay = document
          .querySelector(".phone-game-controls")!
          .getBoundingClientRect();
        const movement = document
          .querySelector(".phone-game-movement")!
          .getBoundingClientRect();
        const actions = document
          .querySelector(".phone-game-actions")!
          .getBoundingClientRect();
        return {
          movementLeftGap: movement.left - overlay.left,
          movementTopGap: movement.top - overlay.top,
          actionsRightGap: overlay.right - actions.right,
          actionsBottomGap: overlay.bottom - actions.bottom,
        };
      });
      for (const [edge, gap] of Object.entries(edgeGeometry)) {
        assert.ok(
          Math.abs(gap - 8) <= 2,
          `${edge} should clamp to the 8px inset (actual ${gap}px)`,
        );
      }
      const edgePositions = {
        movement: await getPosition("movement"),
        actions: await getPosition("actions"),
      };
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".phone-game-actions").waitFor();
      assert.deepEqual(
        {
          movement: await getPosition("movement"),
          actions: await getPosition("actions"),
        },
        edgePositions,
        "resized, edge-clamped positions should remain saved after reload",
      );
      assert.equal(await isInsideOverlay("movement"), true);
      assert.equal(await isInsideOverlay("actions"), true);
      for (const group of ["movement", "actions"] as const) {
        const rendered = await getRenderedPosition(group);
        const saved = edgePositions[group];
        assert.ok(
          Math.abs(rendered.x - saved.x) < 0.01 &&
            Math.abs(rendered.y - saved.y) < 0.01,
          `${group} should render at its edge-clamped saved position after reload`,
        );
      }

      // A larger touch size increases each group's bounds. The saved centers
      // should be reclamped for those new bounds, not left at the old edge.
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      const touchSizeOption = page.getByRole("button", { name: /TOUCH SIZE/ });
      await touchSizeOption.click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchControlSize === "LARGE" ||
          settings.touchControlSize === "large"
        );
      });
      const positionsAfterResize = {
        movement: await getPosition("movement"),
        actions: await getPosition("actions"),
      };
      for (const group of ["movement", "actions"] as const) {
        assert.notDeepEqual(
          positionsAfterResize[group],
          edgePositions[group],
          `${group} should move inward when its size grows`,
        );
        assert.equal(
          await isInsideOverlay(group),
          true,
          `${group} should remain fully inside the overlay at large size`,
        );
        const rendered = await getRenderedPosition(group);
        const saved = positionsAfterResize[group];
        assert.ok(
          Math.abs(rendered.x - saved.x) < 0.01 &&
            Math.abs(rendered.y - saved.y) < 0.01,
          `${group}'s reclamped position should match the saved position`,
        );
      }

      // Close and reopen Options before reloading to cover both restored UI
      // state and persistence of the adjusted centers.
      await page.getByRole("button", { name: /BACK/ }).click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /TOUCH SIZE.*LARGE/i }).waitFor();
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".phone-game-actions").waitFor();
      assert.deepEqual(
        {
          movement: await getPosition("movement"),
          actions: await getPosition("actions"),
        },
        positionsAfterResize,
        "both resized positions should persist after reopening and reloading",
      );
      for (const group of ["movement", "actions"] as const) {
        assert.equal(
          await isInsideOverlay(group),
          true,
          `${group} should remain inside the overlay after reload at large size`,
        );
        const rendered = await getRenderedPosition(group);
        const saved = positionsAfterResize[group];
        assert.ok(
          Math.abs(rendered.x - saved.x) < 0.01 &&
            Math.abs(rendered.y - saved.y) < 0.01,
          `${group} should render at its resized saved position after reload`,
        );
      }
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "visible customized touch groups stay inside a 320px portrait phone through medium → large → small → medium",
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
        viewport: { width: 320, height: 568 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
      await page.goto(url, { waitUntil: "networkidle" });
      const groups = ["movement", "actions"] as const;
      const snapshot = () =>
        page.evaluate(() => {
          const settings = JSON.parse(
            localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
          );
          const overlay = document
            .querySelector(".phone-game-controls")!
            .getBoundingClientRect();
          const controls = (["movement", "actions"] as const).map((name) => {
            const bounds = document
              .querySelector(`.phone-game-${name}`)!
              .getBoundingClientRect();
            return {
              name,
              width: bounds.width,
              height: bounds.height,
              gaps: {
                left: bounds.left - overlay.left,
                top: bounds.top - overlay.top,
                right: overlay.right - bounds.right,
                bottom: overlay.bottom - bounds.bottom,
              },
              insideViewport:
                bounds.left >= 0 &&
                bounds.top >= 0 &&
                bounds.right <= window.innerWidth &&
                bounds.bottom <= window.innerHeight,
              rendered: {
                x: (bounds.left + bounds.width / 2 - overlay.left) / overlay.width,
                y: (bounds.top + bounds.height / 2 - overlay.top) / overlay.height,
              },
            };
          });
          return {
            size: settings.touchControlSize,
            positions: settings.touchControlPositions,
            overlay: { width: overlay.width, height: overlay.height },
            controls,
          };
        });
      const assertVisibleAndSaved = async (stage: string) => {
        for (const group of groups) {
          await page.locator(`.phone-game-${group}`).waitFor({ state: "visible" });
        }
        const state = await snapshot();
        for (const control of state.controls) {
          assert.ok(control.width > 0 && control.height > 0);
          assert.equal(
            control.insideViewport,
            true,
            `${control.name} should fit the 320×568 viewport ${stage}`,
          );
          for (const [edge, gap] of Object.entries(control.gaps)) {
            assert.ok(
              gap >= 0,
              `${control.name} ${edge} edge should stay inside the overlay ${stage} (gap ${gap}px)`,
            );
          }
          const saved = state.positions[control.name];
          assert.ok(
            Math.abs(control.rendered.x - saved.x) < 0.01 &&
              Math.abs(control.rendered.y - saved.y) < 0.01,
            `${control.name} should render at its saved center ${stage}`,
          );
        }
        return state;
      };
      const initial = await assertVisibleAndSaved("before dragging");
      assert.equal(initial.size, "medium");

      // Real touch drags place the medium groups at opposite overlay corners.
      // Verify the edge gaps so this cannot pass without exercising reclamping.
      for (const [index, group] of groups.entries()) {
        const label =
          group === "movement" ? "Move movement controls" : "Move action controls";
        const start = await pointFor(page, `[aria-label="${label}"]`);
        const target = await page.locator(".phone-game-controls").evaluate(
          (element, name) => {
            const bounds = element.getBoundingClientRect();
            return name === "movement"
              ? { x: bounds.right - 1, y: bounds.bottom - 1 }
              : { x: bounds.left + 1, y: bounds.top + 1 };
          },
          group,
        );
        const id = index + 1;
        await touch(cdp, "touchStart", [{ ...start, id }]);
        await page.locator(`.phone-game-${group}.is-moving`).waitFor();
        await touch(cdp, "touchMove", [{ ...target, id }]);
        await page.waitForFunction(
          (name) => {
            const overlay = document
              .querySelector(".phone-game-controls")!
              .getBoundingClientRect();
            const bounds = document
              .querySelector(`.phone-game-${name}`)!
              .getBoundingClientRect();
            const gap = name === "movement"
              ? overlay.right - bounds.right
              : bounds.left - overlay.left;
            return Math.abs(gap - 8) <= 2;
          },
          group,
        );
        await touch(cdp, "touchEnd", [{ ...target, id }]);
        await page.locator(`.phone-game-${group}.is-moving`).waitFor({ state: "hidden" });
      }
      const medium = await assertVisibleAndSaved("after dragging");
      for (const control of medium.controls) {
        assert.notDeepEqual(
          medium.positions[control.name],
          initial.positions[control.name],
          `${control.name} should have been repositioned by touch`,
        );
        const edges =
          control.name === "movement"
            ? [control.gaps.right]
            : [control.gaps.left];
        for (const gap of edges) {
          assert.ok(Math.abs(gap - 8) <= 2, `expected an 8px edge gap, got ${gap}px`);
        }
      }

      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /TOUCH SIZE.*MEDIUM/i }).click();
      await page.getByRole("button", { name: /TOUCH SIZE.*LARGE/i }).waitFor();
      const large = await assertVisibleAndSaved("after increasing to large");
      assert.equal(large.size, "large");
      for (const [index, control] of large.controls.entries()) {
        assert.ok(
          control.width > medium.controls[index].width &&
            control.height > medium.controls[index].height,
          `${control.name} should actually grow at large size`,
        );
        assert.notDeepEqual(
          large.positions[control.name],
          medium.positions[control.name],
          `${control.name} should have its edge position adjusted inward`,
        );
      }

      await page.getByRole("button", { name: /BACK/ }).click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /TOUCH SIZE.*LARGE/i }).waitFor();
      const reopened = await assertVisibleAndSaved("after reopening Options");
      assert.deepEqual(reopened.positions, large.positions);
      assert.equal(reopened.size, "large");

      await page.reload({ waitUntil: "networkidle" });
      const reloaded = await assertVisibleAndSaved("after reloading");
      assert.deepEqual(reloaded.positions, large.positions);
      assert.equal(reloaded.size, "large");
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /TOUCH SIZE.*LARGE/i }).waitFor();
      const restoredOptions = await assertVisibleAndSaved("in Options after reload");
      assert.deepEqual(restoredOptions.positions, large.positions);

      // The overlay also shrinks with the controls, so an 8px vertical inset
      // can require a small adjustment. Only allow that bounds-based clamp,
      // never a reset to defaults or the earlier medium custom positions.
      let previous = large;
      for (const size of ["small", "medium"] as const) {
        await page.getByRole("button", {
          name: new RegExp(`TOUCH SIZE.*${previous.size}`, "i"),
        }).click();
        const sizeButton = page.getByRole("button", {
          name: new RegExp(`TOUCH SIZE.*${size}`, "i"),
        });
        await sizeButton.waitFor();
        const resized = await assertVisibleAndSaved(`after cycling to ${size}`);
        assert.equal(resized.size, size);
        for (const [index, control] of resized.controls.entries()) {
          const prior = previous.controls[index];
          const saved = resized.positions[control.name];
          for (const [axis, extent] of [
            ["x", control.width],
            ["y", control.height],
          ] as const) {
            const dimension = axis === "x" ? resized.overlay.width : resized.overlay.height;
            const inset = Math.min(0.5, (extent / 2 + 8) / dimension);
            const expected = Math.max(
              inset,
              Math.min(1 - inset, previous.positions[control.name][axis]),
            );
            assert.ok(
              Math.abs(saved[axis] - expected) < 0.0001,
              `${control.name} ${axis} should preserve its adjusted custom center except for the ${size} bounds clamp`,
            );
          }
          assert.ok(
            size === "small"
              ? control.width < prior.width && control.height < prior.height
              : control.width > prior.width && control.height > prior.height,
            `${control.name} should actually ${size === "small" ? "shrink" : "grow"} at ${size} size`,
          );
        }

        await page.getByRole("button", { name: /BACK/ }).click();
        await page.getByRole("button", { name: /OPTIONS/ }).click();
        await sizeButton.waitFor();
        const reopenedSize = await assertVisibleAndSaved(`after reopening Options at ${size}`);
        assert.equal(reopenedSize.size, size);
        assert.deepEqual(reopenedSize.positions, resized.positions);

        await page.reload({ waitUntil: "networkidle" });
        const reloadedSize = await assertVisibleAndSaved(`after reloading at ${size}`);
        assert.equal(reloadedSize.size, size);
        assert.deepEqual(reloadedSize.positions, resized.positions);
        await page.getByTestId("title-press-start-button").click();
        await page.getByRole("button", { name: /OPTIONS/ }).click();
        await sizeButton.waitFor();
        const restoredSize = await assertVisibleAndSaved(`in Options after reload at ${size}`);
        assert.equal(restoredSize.size, size);
        assert.deepEqual(restoredSize.positions, resized.positions);
        previous = resized;
      }
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "hidden touch groups individually and together let mobile taps pass through after reload on portrait",
  { timeout: 60_000 },
  async () => {
    const executablePath =
      process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium";
    const { server, url } = await startViteServer();
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      });
      const context = await browser.newContext({
        viewport: { width: 402, height: 874 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });

      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await skipStoryIntro(page);
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /NEW GAME/ }).click();
      await enterD1FromAshfen(page);
      await unlockWarriorSkills(page);
      await page.waitForFunction(() =>
        Boolean((window as any).__game?.current?.hero),
      );
      const observeShellTaps = () =>
        page.evaluate(() => {
          (window as any).__gameShellPointerDowns = [];
          const shell = document.querySelector(".phone-game-shell");
          if (!shell) throw new Error("The game shell should be mounted");
          if ((window as any).__observedGameShell === shell) return;
          (window as any).__observedGameShell = shell;
          shell.addEventListener(
            "pointerdown",
            (event) => {
              const target = event.target as HTMLElement;
              (window as any).__gameShellPointerDowns.push({
                targetClass:
                  typeof target.className === "string" ? target.className : "",
                touchControlAncestor: Boolean(
                  target.closest(".phone-game-controls"),
                ),
                x: (event as PointerEvent).clientX,
                y: (event as PointerEvent).clientY,
              });
            },
            true,
          );
        });
      await observeShellTaps();

      const inventoryPoint = await pointFor(
        page,
        '[data-testid="inventory-open-button"]',
      );
      await touch(cdp, "touchStart", [inventoryPoint]);
      await touch(cdp, "touchEnd", [inventoryPoint]);
      await page.getByTestId("inventory-panel").waitFor({ state: "visible" });
      await page.getByRole("button", { name: "CLOSE", exact: true }).click();
      await page.getByTestId("inventory-panel").waitFor({ state: "hidden" });

      const layout = page.locator(".phone-game-controls");
      const movementGroup = page.locator(".phone-game-movement");
      const actionsGroup = page.locator(".phone-game-actions");
      const pointAtGroup = async (group: typeof movementGroup) => {
        const box = await group.boundingBox();
        assert.ok(
          box,
          "the visible touch group should have a measurable position",
        );
        return { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const tapPoint = async (point: TouchPoint) => {
        await touch(cdp, "touchStart", [point]);
        await touch(cdp, "touchEnd", [point]);
      };
      const openOptionsFromGame = async () => {
        const menu = page.getByRole("button", {
          name: "Open or close game menu",
        });
        await tapPoint(
          await pointFor(page, '[aria-label="Open or close game menu"]'),
        );
        await page.getByText("OPTIONS", { exact: true }).waitFor();
        return menu;
      };
      const verifyActiveGame = async () => {
        await page.getByTestId("inventory-open-button").waitFor();
        await page
          .getByText("OPTIONS", { exact: true })
          .waitFor({ state: "detached" });
        const tick = await page.evaluate(
          () => (window as any).__game.current.t,
        );
        await page.waitForFunction(
          (previousTick) => (window as any).__game.current.t > previousTick,
          tick,
        );
      };
      const continueActiveGame = async () => {
        const pressStart = page.getByTestId("title-press-start-button");
        if (await pressStart.isVisible()) await pressStart.click();
        await page.getByRole("button", { name: /CONTINUE/ }).click();
        await page.evaluate(() => {
          // Keep this input-routing test independent of enemy movement.
          (window as any).__game.current.enemies = [];
        });
        await verifyActiveGame();
      };
      const verifyTapPassesThrough = async (
        point: TouchPoint,
        hiddenSelector: string,
      ) => {
        const eventCount = await page.evaluate(
          () => (window as any).__gameShellPointerDowns.length,
        );
        const hit = await page.evaluate(({ x, y }) => {
          const target = document.elementFromPoint(x, y) as HTMLElement | null;
          return {
            targetClass:
              typeof target?.className === "string" ? target.className : "",
            hiddenGroupAncestor: Boolean(
              target?.closest(".phone-game-movement, .phone-game-actions"),
            ),
            pointerEvents: getComputedStyle(
              document.querySelector(".phone-game-controls")!,
            ).pointerEvents,
          };
        }, point);
        assert.equal(
          hit.hiddenGroupAncestor,
          false,
          "the removed group must not be hit-tested",
        );
        assert.equal(
          hit.pointerEvents,
          "none",
          "the empty overlay should not intercept touches",
        );

        await tapPoint(point);
        await page.waitForFunction(
          (previousCount) =>
            (window as any).__gameShellPointerDowns.length > previousCount,
          eventCount,
        );
        const event = await page.evaluate(
          (previousCount) =>
            (window as any).__gameShellPointerDowns[previousCount],
          eventCount,
        );
        assert.ok(
          event,
          "the tap should bubble to the game shell beneath the hidden group",
        );
        assert.equal(
          event.targetClass.includes(hiddenSelector),
          false,
          "the hidden group should not receive the pointer event",
        );
        assert.equal(
          event.touchControlAncestor,
          false,
          "no touch-control target should receive the tap",
        );
        assert.equal(event.x, Math.round(point.x));
        assert.equal(event.y, Math.round(point.y));
      };

      const hiddenActionsPoint = await pointAtGroup(actionsGroup);
      await openOptionsFromGame();
      await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchActionsEnabled === false;
      });
      await page.getByRole("button", { name: /RESUME/ }).click();
      await actionsGroup.waitFor({ state: "detached" });
      assert.equal(
        await movementGroup.count(),
        1,
        "movement should stay visible when actions are hidden",
      );
      await verifyTapPassesThrough(hiddenActionsPoint, "phone-game-actions");

      const eastPoint = await pointFor(page, '[aria-label="Move right"]');
      await touch(cdp, "touchStart", [eastPoint]);
      await page.waitForFunction(
        () => (window as any).__touchControls.current.mx === 1,
      );
      await touch(cdp, "touchEnd", [eastPoint]);
      assert.equal(
        (await page.evaluate(() => (window as any).__touchControls.current)).mx,
        0,
        "the remaining movement controls should still drive gameplay",
      );

      await openOptionsFromGame();
      await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchActionsEnabled === true;
      });
      await page.getByRole("button", { name: /RESUME/ }).click();
      await actionsGroup.waitFor();

      const hiddenMovementPoint = await pointAtGroup(movementGroup);
      await openOptionsFromGame();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return settings.touchMovementEnabled === false;
      });
      await page.getByRole("button", { name: /RESUME/ }).click();
      await movementGroup.waitFor({ state: "detached" });
      assert.equal(
        await actionsGroup.count(),
        1,
        "actions should stay visible when movement is hidden",
      );
      await verifyTapPassesThrough(hiddenMovementPoint, "phone-game-movement");

      const attackPoint = await pointFor(page, '[aria-label="Attack"]');
      await touch(cdp, "touchStart", [attackPoint]);
      await page.waitForFunction(
        () => (window as any).__touchControls.current.atk === true,
      );
      await touch(cdp, "touchEnd", [attackPoint]);
      assert.equal(
        (await page.evaluate(() => (window as any).__touchControls.current))
          .atk,
        false,
        "the remaining action controls should still drive gameplay",
      );

      await openOptionsFromGame();
      await page.getByRole("button", { name: /RESUME/ }).click();
      await verifyActiveGame();

      await page.reload({ waitUntil: "networkidle" });
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchMovementEnabled === false &&
          settings.touchActionsEnabled === true
        );
      });
      assert.equal(await layout.getAttribute("data-movement-enabled"), "false");
      assert.equal(await layout.getAttribute("data-actions-enabled"), "true");
      assert.equal(
        await movementGroup.count(),
        0,
        "the hidden movement group should remain hidden after reload",
      );
      assert.equal(
        await actionsGroup.count(),
        1,
        "the enabled action group should be restored after reload",
      );

      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /OPTIONS/ }).click();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchMovementEnabled === true &&
          settings.touchActionsEnabled === true
        );
      });
      assert.equal(
        await movementGroup.count(),
        1,
        "movement should be independently showable again",
      );
      assert.equal(
        await actionsGroup.count(),
        1,
        "showing movement should not change action visibility",
      );

      // Return from title Options to active gameplay before hiding both groups.
      await page.getByRole("button", { name: /BACK/ }).click();
      await continueActiveGame();
      const bothHiddenMovementPoint = await pointAtGroup(movementGroup);
      const bothHiddenActionsPoint = await pointAtGroup(actionsGroup);
      await openOptionsFromGame();
      await page.getByRole("button", { name: /MOVEMENT TOUCH/ }).click();
      await page.getByRole("button", { name: /ACTION TOUCH/ }).click();
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchMovementEnabled === false &&
          settings.touchActionsEnabled === false
        );
      });
      await page.getByRole("button", { name: /RESUME/ }).click();
      await movementGroup.waitFor({ state: "detached" });
      await actionsGroup.waitFor({ state: "detached" });
      assert.equal(await layout.getAttribute("data-movement-enabled"), "false");
      assert.equal(await layout.getAttribute("data-actions-enabled"), "false");
      assert.equal(
        await layout.locator("button").count(),
        0,
        "the old separate MENU button is removed from the touch-control groups",
      );
      assert.equal(
        await page.getByTestId("bottom-nav-menu-button").count(),
        1,
        "MENU remains reachable from the bottom bar when both touch groups are hidden",
      );
      await verifyActiveGame();
      await observeShellTaps();
      await verifyTapPassesThrough(
        bothHiddenMovementPoint,
        "phone-game-movement",
      );
      await verifyTapPassesThrough(
        bothHiddenActionsPoint,
        "phone-game-actions",
      );

      await page.reload({ waitUntil: "networkidle" });
      await page.waitForFunction(() => {
        const settings = JSON.parse(
          localStorage.getItem("gba-diablo-settings-v1") ?? "{}",
        );
        return (
          settings.touchMovementEnabled === false &&
          settings.touchActionsEnabled === false
        );
      });
      assert.equal(await layout.getAttribute("data-movement-enabled"), "false");
      assert.equal(await layout.getAttribute("data-actions-enabled"), "false");
      assert.equal(
        await movementGroup.count(),
        0,
        "movement should stay hidden after reload",
      );
      assert.equal(
        await actionsGroup.count(),
        0,
        "actions should stay hidden after reload",
      );
      assert.equal(
        await layout.locator("button").count(),
        0,
        "the title screen should not show the in-game MENU target",
      );
      await continueActiveGame();
      await openOptionsFromGame();
      await page.getByRole("button", { name: /RESUME/ }).click();
      await verifyActiveGame();
      await observeShellTaps();
      await verifyTapPassesThrough(
        bothHiddenMovementPoint,
        "phone-game-movement",
      );
      await verifyTapPassesThrough(
        bothHiddenActionsPoint,
        "phone-game-actions",
      );
      assert.deepEqual(
        pageErrors,
        [],
        "the browser page should not report runtime errors",
      );
      await context.close();
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
