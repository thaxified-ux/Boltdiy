import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser } from "playwright-core";
import {
  chooseVillageClass,
  enterD1FromAshfen,
  skipControlsTutorial,
} from "./ashfenWalkableVillageTestUtils";

const viewports = [
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 1024, height: 600 },
  { width: 780, height: 290 },
  { width: 780, height: 360 },
] as const;

async function startViteServer() {
  const listener = createServer();
  await new Promise<void>((resolveListen, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolveListen);
  });
  const address = listener.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolveClose, reject) =>
    listener.close((error) => error ? reject(error) : resolveClose()),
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

async function capture(page: import("playwright-core").Page, fileName: string) {
  const directory = resolve(process.cwd(), "generated-artifacts", "landscape-layout");
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: resolve(directory, fileName), fullPage: false });
}

async function assertLandscapeGeometry(
  page: import("playwright-core").Page,
  viewport: { width: number; height: number },
) {
  await page.setViewportSize(viewport);
  await page.waitForFunction(() => {
    const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
    return screen?.dataset.landscape === "true" &&
      Number(screen.dataset.viewWidth) === 240;
  });
  await delay(80);

  const metrics = await page.evaluate(() => {
    const frameElement = document.querySelector<HTMLElement>(".phone-game-frame");
    const screenElement = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
    const uiElement = document.querySelector<HTMLElement>(".game-ui-frame");
    const navElement = document.querySelector<HTMLElement>('[data-testid="bottom-nav-menu-button"]');
    const minimapElement = document.querySelector<HTMLElement>(".landscape-minimap-canvas");
    const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]');
    const controlsRoot = document.querySelector<HTMLElement>(".phone-game-controls");
    const controlsRootRect = controlsRoot?.getBoundingClientRect();
    const uiRoot = document.querySelector<HTMLElement>(".game-ui-frame");
    const uiRootRect = uiRoot?.getBoundingClientRect();
    const stage = document.querySelector<HTMLElement>(".phone-game-stage");
    const frameRect = frameElement?.getBoundingClientRect();
    const screenRect = screenElement?.getBoundingClientRect();
    const uiRect = uiElement?.getBoundingClientRect();
    const frameStyle = frameElement ? getComputedStyle(frameElement) : null;
    const navRect = navElement?.getBoundingClientRect();
    const minimapStyle = minimapElement?.style;
    const minimapLeft = Number.parseFloat(minimapStyle?.left ?? "");
    const minimapTop = Number.parseFloat(minimapStyle?.top ?? "");
    const minimapWidth = Number.parseFloat(minimapStyle?.width ?? "");
    const minimapHeight = Number.parseFloat(minimapStyle?.height ?? "");
    const minimapRect = [minimapLeft, minimapTop, minimapWidth, minimapHeight].every(Number.isFinite)
      ? {
        x: minimapLeft,
        y: minimapTop,
        right: minimapLeft + minimapWidth,
        bottom: minimapTop + minimapHeight,
      }
      : null;
    const dpadButtons = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".phone-game-controls .touch-control-direction",
      ),
    ).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        centerX: rect.x + rect.width / 2,
        centerY: rect.y + rect.height / 2,
      };
    });
    const potions = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".phone-game-controls .touch-control-potion-art",
      ),
    ).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        centerX: rect.x + rect.width / 2,
        centerY: rect.y + rect.height / 2,
      };
    });
    const skills = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".phone-game-controls .touch-control-skill",
      ),
    ).map((element) => {
      const lock = element.querySelector<HTMLElement>(".touch-skill-lock");
      const ring = element.querySelector<HTMLElement>(".touch-skill-ring");
      const cost = element.querySelector<HTMLElement>(".touch-skill-cost");
      const lockBox = lock?.getBoundingClientRect();
      const ringBox = ring?.getBoundingClientRect();
      const costBox = cost?.getBoundingClientRect();
      return {
        x: element.getBoundingClientRect().x,
        y: element.getBoundingClientRect().y,
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        centerX: element.getBoundingClientRect().x + element.getBoundingClientRect().width / 2,
        centerY: element.getBoundingClientRect().y + element.getBoundingClientRect().height / 2,
        icon: element.querySelector<HTMLElement>(".touch-skill-icon")?.getBoundingClientRect(),
        iconCount: element.querySelectorAll(".touch-skill-icon").length,
        iconSource: element.querySelector<HTMLImageElement>(".touch-skill-icon")?.getAttribute("src") ?? null,
        ringOpacity: ring ? getComputedStyle(ring).opacity : null,
        ringSource: (ring as HTMLImageElement | null)?.src ?? null,
        ringNaturalSize: ring
          ? [(ring as HTMLImageElement).naturalWidth, (ring as HTMLImageElement).naturalHeight]
          : null,
        locked: Boolean(lock),
        lockText: lock?.textContent ?? null,
        lockHasIcon: Boolean(lock?.querySelector("svg")),
        lockRect: lockBox ? {
          x: lockBox.x,
          y: lockBox.y,
          width: lockBox.width,
          height: lockBox.height,
        } : null,
        ringRect: ringBox ? {
          x: ringBox.x,
          y: ringBox.y,
          width: ringBox.width,
          height: ringBox.height,
        } : null,
        lockInside: Boolean(
          lockBox && ringBox &&
          lockBox.left >= ringBox.left &&
          lockBox.right <= ringBox.right &&
          lockBox.top >= ringBox.top &&
          lockBox.bottom <= ringBox.bottom,
        ),
        costVisible: Boolean(cost && getComputedStyle(cost).visibility !== "hidden"),
        costRect: costBox ? {
          x: costBox.x,
          y: costBox.y,
          width: costBox.width,
          height: costBox.height,
          centerX: costBox.x + costBox.width / 2,
          centerY: costBox.y + costBox.height / 2,
        } : null,
      };
    });
    const attackElement = document.querySelector<HTMLElement>(
      ".phone-game-controls .touch-control-attack",
    );
    const tabs: Array<{
      x: number;
      y: number;
      width: number;
      height: number;
      centerX: number;
      centerY: number;
      right: number;
      bottom: number;
      receivesPointer: boolean;
    }> = [];
    for (const element of document.querySelectorAll<HTMLElement>(".landscape-panel-icons > button")) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      tabs.push({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        centerX: rect.x + rect.width / 2,
        centerY: rect.y + rect.height / 2,
        right: rect.right,
        bottom: rect.bottom,
        receivesPointer: element.contains(document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        )),
      });
    }
    const controls: Array<{
      kind: string;
      x: number;
      y: number;
      width: number;
      height: number;
      right: number;
      bottom: number;
    }> = [];
    for (const [kind, selector] of [
      ["dpad", ".touch-control-dpad"],
      ["attack", ".touch-control-attack"],
      ["skill", ".touch-control-skill"],
      ["potion", ".touch-control-potion"],
    ]) {
      for (const element of document.querySelectorAll<HTMLElement>(selector)) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        controls.push({
          kind,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        });
      }
    }
    const controlArt = Array.from(
      document.querySelectorAll<HTMLImageElement>(".phone-game-controls [data-control-art]"),
    ).map((image) => ({
      name: image.dataset.controlArt,
      loaded: image.complete && image.naturalWidth > 0,
      width: image.naturalWidth,
      height: image.naturalHeight,
      imageRendering: getComputedStyle(image).imageRendering,
    }));
    const touchTargets = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".phone-game-controls .touch-control-direction, " +
          ".phone-game-controls .touch-control-attack, " +
          ".phone-game-controls .touch-control-skill, " +
          ".phone-game-controls .touch-control-potion",
      ),
    ).map((button) => {
      const rect = button.getBoundingClientRect();
      const target = document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      );
      return {
        label: button.getAttribute("aria-label"),
        buttonIsTarget: target === button || button.contains(target),
      };
    });
    const skillLabels = Array.from(
      document.querySelectorAll<HTMLElement>(".phone-game-controls .touch-skill-cost"),
    ).map((label) => {
      const rect = label.getBoundingClientRect();
      return {
        text: label.textContent?.trim() ?? "",
        x: rect.x,
        y: rect.y,
        right: rect.right,
        bottom: rect.bottom,
      };
    });
    return {
      frame: frameRect && frameStyle ? {
        x: frameRect.x,
        y: frameRect.y,
        width: frameRect.width,
        height: frameRect.height,
        right: frameRect.right,
        bottom: frameRect.bottom,
        borderWidth: Number.parseFloat(frameStyle.borderWidth),
        borderImageWidth: Number.parseFloat(frameStyle.getPropertyValue("border-image-width")),
        borderImageSource: frameStyle.getPropertyValue("border-image-source"),
        styleAttribute: frameElement?.getAttribute("style"),
      } : null,
      screen: screenRect ? {
        x: screenRect.x,
        y: screenRect.y,
        width: screenRect.width,
        height: screenRect.height,
        right: screenRect.right,
        bottom: screenRect.bottom,
      } : null,
      ui: uiRect ? {
        x: uiRect.x,
        y: uiRect.y,
        width: uiRect.width,
        height: uiRect.height,
      } : null,
      canvasWidth: canvas?.width,
      canvasHeight: canvas?.height,
      viewWidth: Number(screen?.dataset.viewWidth),
      landscape: screen?.dataset.landscape,
      g: Number.parseFloat(stage?.style.getPropertyValue("--g") ?? "0"),
      menu: navRect ? {
        x: navRect.x,
        y: navRect.y,
        width: navRect.width,
        height: navRect.height,
        right: navRect.right,
        bottom: navRect.bottom,
      } : null,
      minimap: minimapRect ? {
        x: minimapRect.x,
        y: minimapRect.y,
        right: minimapRect.right,
        bottom: minimapRect.bottom,
      } : null,
      attack: attackElement ? (() => {
        const rect = attackElement.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          centerX: rect.x + rect.width / 2,
          centerY: rect.y + rect.height / 2,
        };
      })() : null,
      dpadButtons,
      potions,
      skills,
      tabs,
      controls,
      controlsRoot: controlsRootRect ? {
        x: controlsRootRect.x,
        y: controlsRootRect.y,
        width: controlsRootRect.width,
        height: controlsRootRect.height,
        left: getComputedStyle(controlsRoot!).left,
        right: getComputedStyle(controlsRoot!).right,
        parentX: controlsRoot?.parentElement?.getBoundingClientRect().x,
      } : null,
      uiRoot: uiRootRect ? {
        x: uiRootRect.x,
        y: uiRootRect.y,
        width: uiRootRect.width,
        height: uiRootRect.height,
      } : null,
      controlArt,
      touchTargets,
      skillLabels,
      rootWidth: document.documentElement.scrollWidth,
      rootHeight: document.documentElement.getBoundingClientRect().height,
      shellHeight: document.querySelector<HTMLElement>(".phone-game-shell")
        ?.getBoundingClientRect().height,
      liveViewportHeight: window.visualViewport?.height ?? window.innerHeight,
      frameElement: Boolean(frameElement),
    };
  });

  assert.ok(metrics.frame);
  assert.ok(metrics.screen);
  assert.ok(metrics.ui);
  assert.ok(metrics.minimap);
  assert.equal(metrics.landscape, "true");
  assert.equal(metrics.viewWidth, 240, "landscape keeps the original 240-pixel game viewport");
  // The canvas holds a whole number of pixels for each of the 240x160 world pixels.
  assert.equal(metrics.canvasWidth % 240, 0);
  assert.equal(metrics.canvasHeight / metrics.canvasWidth, 160 / 240);
  assert.equal(metrics.rootWidth, viewport.width, "landscape layout has no horizontal overflow");
  assert.ok(metrics.frame.x >= 0 && metrics.frame.y >= 0);
  assert.ok(metrics.frame.width < viewport.width, "the game box leaves side control panels");
  const u = viewport.height / 200;
  await page.screenshot({ path: `../../generated-artifacts/round3-landscape-${viewport.width}x${viewport.height}.png` });
  const gameWidth = Math.min(
    1.5 * viewport.height,
    viewport.width,
  );
  const panelU = u;
  assert.equal(
    await page.locator(".touch-control-skill").last().evaluate((button) => {
      const box = button.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return hit === button || (!!hit && button.contains(hit));
    }),
    true,
    "the larger skill remains visible and touchable even across the world edge",
  );
  assert.equal(metrics.rootHeight, viewport.height, "root height equals the live viewport height");
  assert.ok(Math.abs(metrics.liveViewportHeight - viewport.height) <= 1);
  assert.ok(Math.abs(metrics.shellHeight - metrics.liveViewportHeight) <= 1);
  const expectedBoxWidth = gameWidth;
  assert.ok(
    Math.abs(metrics.frame.width - expectedBoxWidth) <= 2,
    `game box uses available width: ${JSON.stringify(metrics.frame)}`,
  );
  assert.ok(Math.abs(metrics.frame.height - viewport.height) <= 2);
  assert.ok(
    Math.abs(metrics.frame.x - (viewport.width - metrics.frame.width) / 2) <= 1,
    "side panels remain symmetric while thumb controls may cross the game edge",
  );
  assert.equal(metrics.frame.borderWidth, 0, "landscape has no bezel border");
  assert.ok(
    !metrics.frame.borderImageSource.includes("game-bezel-9slice.png"),
    `no bezel art in landscape: ${JSON.stringify(metrics.frame)}`,
  );
  assert.ok(
    Math.abs(metrics.frame.x + metrics.frame.width / 2 - viewport.width / 2) <= 1,
    "game box is horizontally centred",
  );
  const inner = metrics.screen;
  assert.ok(Math.abs(inner.x - metrics.frame.x) <= 1);
  assert.ok(Math.abs(inner.y - metrics.frame.y) <= 1);
  assert.ok(Math.abs(inner.right - metrics.frame.right) <= 1);
  assert.ok(Math.abs(inner.bottom - metrics.frame.bottom) <= 1);
  assert.equal(metrics.viewWidth, 240);
  assert.equal(metrics.canvasWidth % 240, 0);
  assert.ok(Math.abs(metrics.ui.width / metrics.ui.height - 1.5) < 0.01);
  assert.ok(Math.abs(metrics.ui.x + metrics.ui.width / 2 - (inner.x + inner.width / 2)) < 1);
  assert.ok(metrics.menu);
  assert.ok(Math.abs(metrics.menu.width - 30 * panelU) <= 1);
  assert.ok(Math.abs(metrics.menu.height - Math.max(24, 14 * panelU)) <= 1);
  assert.ok(Math.abs(metrics.menu.x + metrics.menu.width / 2 - 46 * panelU) <= 1);
  assert.ok(Math.abs(metrics.menu.y + metrics.menu.height / 2 - 22 * u) <= 1);
  assert.equal(metrics.tabs.length, 4, "all four navigation icons are in the right panel");
  const tabCenters = metrics.tabs.map((tab) => ({
    x: tab.x + (tab.right - tab.x) / 2,
    y: tab.y + (tab.bottom - tab.y) / 2,
  }));
  for (let index = 0; index < metrics.tabs.length; index += 1) {
    const tab = metrics.tabs[index];
    assert.ok(Math.abs(tab.right - tab.x - 12 * panelU) <= 1, JSON.stringify({ tab, panelU, viewport }));
    assert.ok(Math.abs(tab.bottom - tab.y - 12 * panelU) <= 1);
    assert.ok(Math.abs(tab.y - 8 * u) <= 1);
    if (index > 0) {
      assert.ok(
        Math.abs(tabCenters[index].x - tabCenters[index - 1].x - 14 * panelU) <= 1,
        JSON.stringify({ previous: tabCenters[index - 1], current: tabCenters[index], panelU, viewport }),
      );
    }
  }
  assert.ok(Math.abs(
    tabCenters.reduce((sum, center) => sum + center.x, 0) / tabCenters.length -
      (viewport.width - 41 * panelU),
  ) <= 1);
  assert.ok(metrics.attack);
  assert.ok(Math.abs(metrics.attack.width - 48 * panelU) <= 1);
  assert.ok(Math.abs(metrics.attack.height - 48 * panelU) <= 1);
  assert.ok(
    Math.abs(metrics.tabs.at(-1)!.right - (metrics.attack.x + metrics.attack.width)) <= 1,
    "the icon row shares the attack control's right edge",
  );
  assert.ok(
    Math.abs(metrics.attack.centerX - (viewport.width - 38 * panelU)) <= 1,
    JSON.stringify({
      attack: metrics.attack,
      panelU,
      viewport,
      frame: metrics.frame,
      controlsRoot: metrics.controlsRoot,
      uiRoot: metrics.uiRoot,
      controls: metrics.controls,
    }),
  );
  assert.ok(Math.abs(metrics.attack.centerY - 140 * u) <= 1);
  assert.equal(metrics.skills.length, 3);
  const skillCenters = [
    { right: 38, top: 87 },
    { right: 75, top: 102 },
    { right: 91, top: 140 },
  ];
  for (const [index, expected] of skillCenters.entries()) {
    const skill = metrics.skills[index];
    assert.ok(Math.abs(skill.width - 30 * panelU) <= 1);
    assert.ok(Math.abs(skill.height - 30 * panelU) <= 1);
    assert.ok(Math.abs(skill.width - skill.height) <= 0.5, "skill controls stay circular");
    assert.ok(skill.ringSource?.includes("atk-button-40.png"));
    assert.deepEqual(skill.ringNaturalSize, [40, 40]);
    assert.ok(
      Math.abs(skill.centerX - (viewport.width - expected.right * panelU)) <= 1,
      JSON.stringify({ skill, expected, panelU, viewport, frame: metrics.frame }),
    );
    assert.ok(Math.abs(skill.centerY - expected.top * u) <= 1);
    assert.ok(skill.icon);
    assert.equal(skill.iconCount, 1, "each control uses only its matching skill-art icon");
    assert.ok(
      skill.iconSource?.endsWith([
        "/skill-icons/warrior/icon-skill-whirlwind-tornado.png",
        "/skill-icons/warrior/icon-skill-charge.png",
        "/skill-icons/warrior/icon-skill-soul-nova.png",
      ][index]),
      `skill control icon matches the skill panel art: ${skill.iconSource}`,
    );
    assert.ok(
      Math.abs(skill.icon.width - 22 * panelU) <= 1,
      `skill glyph scales uniformly: ${JSON.stringify({ width: skill.icon.width, expected: 22 * panelU, viewport })}`,
    );
    assert.ok(skill.costRect);
    assert.ok(Math.abs(skill.costRect.centerX - skill.centerX) <= 1);
    assert.ok(Math.abs(skill.costRect.y - (skill.y + skill.height + 2 * u)) <= 1);
    const ownLabelDistance = Math.hypot(
      skill.costRect.centerX - skill.centerX,
      skill.costRect.centerY - skill.centerY,
    );
    for (const [otherIndex, other] of metrics.skills.entries()) {
      if (otherIndex === index) continue;
      assert.ok(
        Math.hypot(
          skill.costRect.centerX - other.centerX,
          skill.costRect.centerY - other.centerY,
        ) > ownLabelDistance,
        `mana label is closest to its own ring (skill ${index + 1})`,
      );
    }
    if (skill.locked) {
      assert.equal(skill.ringOpacity, "0.4");
      assert.equal(skill.lockText, "");
      assert.equal(skill.lockHasIcon, true);
      assert.equal(
        skill.lockInside,
        true,
        `padlock stays within its ring: ${JSON.stringify(skill)}`,
      );
      assert.equal(skill.costVisible, false);
    }
  }
  assert.equal(metrics.dpadButtons.length, 4);
  for (const button of metrics.dpadButtons) {
    assert.ok(Math.abs(button.width - Math.max(32, 19 * panelU)) <= 1);
    assert.ok(Math.abs(button.height - Math.max(32, 19 * panelU)) <= 1);
    assert.ok(
      Math.abs(Math.hypot(
        button.centerX - 46 * panelU,
        button.centerY - 108 * u,
      ) - (Math.max(32, 19 * panelU) + 2 * panelU)) <= 1,
    );
  }
  assert.equal(metrics.potions.length, 2);
  for (const [index, x] of [32, 60].entries()) {
    const potion = metrics.potions[index];
    assert.ok(Math.abs(potion.width - Math.max(32, 17 * panelU)) <= 1);
    assert.ok(Math.abs(potion.height - Math.max(32, 17 * panelU)) <= 1);
    assert.ok(Math.abs(potion.centerX - x * panelU) <= 1);
    assert.ok(Math.abs(potion.centerY - 176 * u) <= 1);
  }
  assert.ok(
    metrics.controlArt.length >= 16,
    `all pixel-art touch control layers are present: ${JSON.stringify(metrics.controlArt)}`,
  );
  assert.equal(
    metrics.controlArt.filter((image) => image.name.startsWith("skill-glyph-")).length,
    0,
    "skill buttons use their real skill art without a mismatched overlay glyph",
  );
  for (const image of metrics.controlArt) {
    assert.equal(image.loaded, true, `${image.name} art image loaded`);
    assert.notEqual(image.imageRendering, "auto", `${image.name} stays pixelated`);
  }
  for (const target of metrics.touchTargets) {
    assert.equal(
      target.buttonIsTarget,
      true,
      `${target.label} art layers pass pointer input through to the control`,
    );
  }
  for (const element of [metrics.menu, ...metrics.tabs, ...metrics.controls]) {
    assert.ok(element.x >= -1, "controls stay inside the viewport on the left");
    assert.ok(element.right <= viewport.width + 1, "controls stay inside the viewport on the right");
    assert.ok(element.y >= -1, "controls stay inside the viewport at the top");
    assert.ok(element.bottom <= viewport.height + 1, "controls stay inside the viewport at the bottom");
    // Thumb-sized controls intentionally may overlap the outer world edge.
  }
  assert.ok(metrics.menu.x >= 0 && metrics.menu.right <= viewport.width, "larger MENU remains within the viewport");
  assert.ok(metrics.tabs.every((tab) => tab.x >= 0 && tab.right <= viewport.width + 1));
  assert.equal(metrics.tabs.length, 4);
  for (const [index, tab] of metrics.tabs.entries()) {
    const expectedRight = [62, 48, 34, 20][index] * panelU;
    assert.ok(Math.abs(tab.width - 12 * panelU) <= 1, "menu ring scales uniformly with its side panel");
    assert.ok(Math.abs(tab.height - 12 * panelU) <= 1, "menu ring stays round");
    assert.ok(Math.abs(tab.centerX - (viewport.width - expectedRight)) <= 1);
    assert.ok(Math.abs(tab.centerY - 14 * u) <= 1, "icon row sits clear of the top edge");
    assert.ok(Math.abs(viewport.width - tab.right - 14 * panelU) <= 1, "icon row keeps a clear right-edge margin");
    assert.equal(tab.receivesPointer, true, "each round icon remains visible and tappable");
    assert.ok(
      tab.right <= metrics.minimap.x ||
        tab.x >= metrics.minimap.right ||
        tab.bottom <= metrics.minimap.y ||
        tab.y >= metrics.minimap.bottom,
      `navigation icon clears the minimap: ${JSON.stringify({ tab, minimap: metrics.minimap })}`,
    );
    if (index > 0) {
      assert.ok(Math.abs(metrics.tabs[index - 1].centerX - tab.centerX - 14 * panelU) <= 1);
    }
  }
  for (const control of metrics.controls) {
    const localLeft = control.x - inner.x;
    const localRight = control.right - inner.x;
    assert.ok(
      localRight <= inner.width * 0.3 || localLeft >= inner.width * 0.7,
      "touch controls leave the middle 40 percent of the game screen clear",
    );
  }
  for (let first = 0; first < metrics.controls.length; first += 1) {
    for (let second = first + 1; second < metrics.controls.length; second += 1) {
      const a = metrics.controls[first];
      const b = metrics.controls[second];
      if (a.kind === "dpad" && b.kind === "dpad") continue;
      if (
        (a.kind === "attack" || a.kind === "skill") &&
        (b.kind === "attack" || b.kind === "skill")
      ) {
        const centerAx = a.x + a.width / 2;
        const centerAy = a.y + a.height / 2;
        const centerBx = b.x + b.width / 2;
        const centerBy = b.y + b.height / 2;
        const centerDistance = Math.hypot(centerAx - centerBx, centerAy - centerBy);
        const radii = Math.min(a.width, a.height) / 2 + Math.min(b.width, b.height) / 2;
        assert.ok(
          centerDistance >= radii - 1,
          `${a.kind} and ${b.kind} circular art does not overlap`,
        );
        continue;
      }
      if (a.kind === "attack" || a.kind === "skill" || b.kind === "attack" || b.kind === "skill") {
        const circle = a.kind === "attack" || a.kind === "skill" ? a : b;
        const rectangle = circle === a ? b : a;
        const centerX = circle.x + circle.width / 2;
        const centerY = circle.y + circle.height / 2;
        const closestX = Math.max(rectangle.x, Math.min(centerX, rectangle.right));
        const closestY = Math.max(rectangle.y, Math.min(centerY, rectangle.bottom));
        const distance = Math.hypot(centerX - closestX, centerY - closestY);
        const radius = Math.min(circle.width, circle.height) / 2;
        assert.ok(
          distance >= radius - 1,
          `${circle.kind} circular art clears ${rectangle.kind} control (${JSON.stringify({
            circle: { x: circle.x, y: circle.y, width: circle.width, height: circle.height },
            rectangle: {
              x: rectangle.x,
              y: rectangle.y,
              width: rectangle.width,
              height: rectangle.height,
            },
            distance,
            radius,
          })})`,
        );
        continue;
      }
      const overlaps = a.x < b.right - 1 && a.right > b.x + 1 &&
        a.y < b.bottom - 1 && a.bottom > b.y + 1;
      assert.equal(overlaps, false, `${a.kind} and ${b.kind} controls do not overlap`);
    }
  }
  const potions = metrics.controls.filter((control) => control.kind === "potion");
  for (const label of metrics.skillLabels) {
    for (const potion of potions) {
      const overlaps = label.x < potion.right - 1 &&
        label.right > potion.x + 1 &&
        label.y < potion.bottom - 1 &&
        label.bottom > potion.y + 1;
      assert.equal(overlaps, false, `${label.text} skill label clears potion controls`);
    }
  }
}

test(
  "portrait gameplay keeps a square map and a clear control stack",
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
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({
            music: false,
            sfx: false,
            shake: false,
            storyIntro: false,
            touchMovementEnabled: true,
            touchActionsEnabled: true,
          }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await skipControlsTutorial(page);
      const arrival = page.getByTestId("ashfen-arrival");
      if (await arrival.isVisible().catch(() => false)) await arrival.click();
      await chooseVillageClass(page, "warrior");
      await enterD1FromAshfen(page);
      await page.waitForFunction(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
        return screen?.dataset.landscape === "false" &&
          screen.dataset.viewWidth === "240" &&
          screen.dataset.viewHeight === "240";
      });

      await page.locator(".phone-game-controls [data-control-layout-id]").evaluateAll((nodes) => {
        for (const node of nodes) {
          const control = node as HTMLElement;
          control.style.translate = "30px 60px";
          control.style.scale = "1.2";
        }
      });

      const layout = await page.evaluate(() => {
        const mapRect = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect();
        const navigationRect = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect();
        const controlsRect = document.querySelector<HTMLElement>(".phone-game-controls")!.getBoundingClientRect();
        const footerRect = document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.getBoundingClientRect();
        const rotateRect = document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.getBoundingClientRect();
        const map = { x: mapRect.x, y: mapRect.y, right: mapRect.right, bottom: mapRect.bottom, width: mapRect.width, height: mapRect.height };
        const navigation = { x: navigationRect.x, y: navigationRect.y, right: navigationRect.right, bottom: navigationRect.bottom, width: navigationRect.width, height: navigationRect.height };
        const controls = { x: controlsRect.x, y: controlsRect.y, right: controlsRect.right, bottom: controlsRect.bottom, width: controlsRect.width, height: controlsRect.height };
        const footer = { x: footerRect.x, y: footerRect.y, right: footerRect.right, bottom: footerRect.bottom, width: footerRect.width, height: footerRect.height };
        const rotate = { x: rotateRect.x, y: rotateRect.y, right: rotateRect.right, bottom: rotateRect.bottom, width: rotateRect.width, height: rotateRect.height };
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]')!;
        const objective = document.querySelector<HTMLElement>(".gui-hud-status")!;
        const objectiveBounds = objective.getBoundingClientRect();
        const stage = document.querySelector<HTMLElement>(".phone-game-stage")!;
        const buttons = [
          ...document.querySelectorAll<HTMLElement>(
            ".touch-control-dpad, .touch-control-attack, .touch-control-skill, .touch-control-potion",
          ),
        ].map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
        });
        const overlaps: number[][] = [];
        for (let first = 0; first < buttons.length; first += 1) {
          for (let second = first + 1; second < buttons.length; second += 1) {
            if (
              buttons[first].x < buttons[second].right - 1 &&
              buttons[first].right > buttons[second].x + 1 &&
              buttons[first].y < buttons[second].bottom - 1 &&
              buttons[first].bottom > buttons[second].y + 1
            ) overlaps.push([first, second]);
          }
        }
        const skills = [...document.querySelectorAll<HTMLElement>(".touch-control-skill")]
          .map((element) => element.getBoundingClientRect());
        const dpad = document.querySelector<HTMLElement>(".touch-control-dpad")!.getBoundingClientRect();
        const attack = document.querySelector<HTMLElement>(".touch-control-attack")!.getBoundingClientRect();
        const potions = [...document.querySelectorAll<HTMLElement>(
          ".touch-control-potion:not(.touch-control-quick-consumable)",
        )]
          .map((element) => element.getBoundingClientRect());
        const quick = document.querySelector<HTMLElement>(".touch-control-quick-consumable")!;
        const quickLabel = quick.querySelector<HTMLElement>(".touch-control-quick-consumable-label")!;
        const quickRect = quick.getBoundingClientRect();
        const quickLabelStyle = getComputedStyle(quickLabel);
        return {
          viewport: { width: innerWidth, height: innerHeight },
          map,
          navigation,
          controls,
          footer,
          rotate,
          canvasSize: [canvas.width, canvas.height],
          objective: {
            text: objective.textContent?.replace(/\s+/g, " ").trim() ?? "",
            x: objectiveBounds.left - map.x,
            y: objectiveBounds.top - map.y,
          },
          navButtons: document.querySelectorAll('[data-testid="game-bottom-navigation"] button').length,
          navIcons: document.querySelectorAll('[data-testid="game-bottom-navigation"] .gui-bottom-icon').length,
          stageContainsHint: stage.contains(document.querySelector('[data-testid="phone-game-context-hint"]')),
          mapNavGap: navigation.y - map.bottom,
          navControlsGap: controls.y - navigation.bottom,
          controlsFooterGap: footer.y - controls.bottom,
          footerRotateGap: rotate.y - footer.bottom,
          footerFits: footer.width >= innerWidth - 1 && footer.bottom <= innerHeight &&
            document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.scrollHeight <=
              document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.clientHeight + 1,
          rotateFits: document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.scrollHeight <=
            document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.clientHeight + 1,
          stageWidth: stage.getBoundingClientRect().width,
          skills: skills.map((rect) => ({
            x: rect.x,
            y: rect.y,
            right: rect.right,
            bottom: rect.bottom,
            centerX: rect.x + rect.width / 2,
          })),
          skillGaps: skills.slice(1).map((rect, index) => rect.x - skills[index].right),
          dpad: {
            top: dpad.y,
            bottom: dpad.bottom,
            centerX: dpad.x + dpad.width / 2,
            centerY: dpad.y + dpad.height / 2,
            y: dpad.y,
          },
          attack: {
            top: attack.y,
            centerX: attack.x + attack.width / 2,
            centerY: attack.y + attack.height / 2,
            right: attack.right,
          },
          potions: potions.map((rect) => ({
            x: rect.x,
            y: rect.y,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
            centerX: rect.x + rect.width / 2,
          })),
          quickConsumable: {
            x: quickRect.x,
            y: quickRect.y,
            right: quickRect.right,
            bottom: quickRect.bottom,
            centerY: quickRect.y + quickRect.height / 2,
            width: quickRect.width,
            height: quickRect.height,
            fontSize: Number.parseFloat(quickLabelStyle.fontSize),
            labelFits: quickLabel.scrollWidth <= quickLabel.clientWidth + 1 &&
              quickLabel.scrollHeight <= quickLabel.clientHeight + 1,
          },
          buffLabel: quick.textContent?.replace(/\s+/g, " ").trim() ?? "",
          overlaps,
          pageHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        };
      });

      assert.ok(Math.abs(layout.map.width - layout.map.height) <= 1, JSON.stringify(layout));
      assert.ok(Math.abs(layout.map.width - layout.viewport.width) <= 1, JSON.stringify(layout));
      assert.equal(layout.canvasSize[0] % 240, 0);
      assert.equal(layout.canvasSize[1], layout.canvasSize[0]);
      assert.ok(Math.abs(layout.mapNavGap) <= 1, JSON.stringify(layout));
      assert.ok(Math.abs(layout.navControlsGap) <= 1, JSON.stringify(layout));
      assert.ok(layout.controlsFooterGap >= -1, JSON.stringify(layout));
      assert.ok(layout.footerRotateGap >= -1, JSON.stringify(layout));
      assert.equal(layout.stageWidth, layout.viewport.width);
      assert.equal(layout.stageContainsHint, true);
      assert.equal(layout.navButtons, 5);
      assert.equal(layout.navIcons, 4);
      assert.match(layout.objective.text, /KILLS/);
      assert.match(layout.objective.text, /SKELETON/);
      assert.ok(layout.objective.x < 15 && layout.objective.y < layout.map.height / 2);
      assert.equal(layout.skills.length, 3);
      assert.ok(layout.skills.every((skill) => Math.abs(skill.y - layout.skills[0].y) < 1));
      assert.ok(layout.skills[0].centerX < layout.skills[1].centerX &&
        layout.skills[1].centerX < layout.skills[2].centerX, JSON.stringify(layout));
      assert.ok(layout.skillGaps.every((gap) => gap >= 17), JSON.stringify(layout));
      assert.ok(
        Math.abs(
          (layout.skills[1].centerX - layout.skills[0].centerX) -
          (layout.skills[2].centerX - layout.skills[1].centerX),
        ) <= 1,
        JSON.stringify(layout),
      );
      assert.ok(Math.abs(layout.skills[1].centerX - layout.attack.centerX) <= 1, JSON.stringify(layout));
      assert.ok(Math.abs(layout.skills[2].right - layout.quickConsumable.right) <= 1, JSON.stringify(layout));
      assert.ok(Math.abs(layout.dpad.top - layout.attack.top) <= 1, JSON.stringify(layout));
      assert.ok(Math.max(...layout.skills.map((skill) => skill.bottom)) < layout.dpad.y);
      assert.ok(layout.dpad.centerX < layout.viewport.width / 2);
      assert.ok(layout.attack.centerX > layout.viewport.width / 2);
      assert.ok(layout.potions.every((potion) => potion.y > layout.attack.centerY));
      assert.ok(Math.abs(
        (layout.potions[0].centerX + layout.potions[1].centerX) / 2 -
        layout.attack.centerX,
      ) <= 1, JSON.stringify(layout));
      assert.ok(layout.potions.every((potion) =>
        Math.abs(potion.y + potion.height / 2 - layout.quickConsumable.centerY) <= 1,
      ), JSON.stringify(layout));
      assert.ok(layout.quickConsumable.width > layout.potions[0].width);
      assert.ok(layout.quickConsumable.height > layout.potions[0].height);
      assert.ok(layout.quickConsumable.fontSize >= 10);
      assert.equal(layout.quickConsumable.labelFits, true, JSON.stringify(layout));
      assert.match(layout.buffLabel, /SET BUFF\s*BAG/i);
      assert.deepEqual(layout.overlaps, []);
      assert.equal(layout.footerFits, true, JSON.stringify(layout));
      assert.equal(layout.rotateFits, true, JSON.stringify(layout));
      assert.ok(layout.pageHeight <= layout.viewport.height + 1);
      await capture(page, "portrait-square-390x844.png");

      await page.setViewportSize({ width: 320, height: 700 });
      await page.waitForFunction(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
        return screen?.dataset.viewWidth === "240" && screen.dataset.viewHeight === "240";
      });
      const compact = await page.evaluate(() => ({
        map: document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect(),
        navigation: document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect(),
        controls: document.querySelector<HTMLElement>(".phone-game-controls")!.getBoundingClientRect(),
        footer: document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.getBoundingClientRect(),
        rotate: document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.getBoundingClientRect(),
        viewport: { width: innerWidth, height: innerHeight },
        pageHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        buttons: [...document.querySelectorAll<HTMLElement>(
          ".touch-control-dpad, .touch-control-attack, .touch-control-skill, .touch-control-potion",
        )].map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
        }),
        skillGaps: (() => {
          const skills = [...document.querySelectorAll<HTMLElement>(".touch-control-skill")]
            .map((element) => element.getBoundingClientRect());
          return skills.slice(1).map((rect, index) => rect.x - skills[index].right);
        })(),
        dpadTop: (() => {
          const rect = document.querySelector<HTMLElement>(".touch-control-dpad")!.getBoundingClientRect();
          return rect.y;
        })(),
        attackTop: (() => {
          const rect = document.querySelector<HTMLElement>(".touch-control-attack")!.getBoundingClientRect();
          return rect.y;
        })(),
      }));
      assert.ok(Math.abs(compact.map.width - compact.map.height) <= 1, JSON.stringify(compact));
      assert.ok(Math.abs(compact.map.width - compact.viewport.width) <= 1, JSON.stringify(compact));
      assert.ok(Math.abs(compact.navigation.y - compact.map.bottom) <= 1, JSON.stringify(compact));
      assert.ok(Math.abs(compact.controls.y - compact.navigation.bottom) <= 1, JSON.stringify(compact));
      assert.ok(compact.footer.bottom <= compact.rotate.y + 1, JSON.stringify(compact));
      assert.ok(compact.rotate.bottom <= compact.viewport.height + 1, JSON.stringify(compact));
      assert.ok(compact.pageHeight <= compact.viewport.height + 1, JSON.stringify(compact));
      assert.ok(compact.buttons.every((button) =>
        button.x >= 0 && button.y >= 0 &&
        button.right <= compact.viewport.width && button.bottom <= compact.viewport.height,
      ), JSON.stringify(compact));
      assert.ok(Math.abs(compact.dpadTop - compact.attackTop) <= 1, JSON.stringify(compact));
      assert.ok(compact.skillGaps.every((gap) => gap >= 17), JSON.stringify(compact));
      await page.setViewportSize({ width: 320, height: 568 });
      const shortPortrait = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll<HTMLElement>(
          ".touch-control-dpad, .touch-control-attack, .touch-control-skill, .touch-control-potion",
        )].map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
        });
        const overlaps: number[][] = [];
        for (let first = 0; first < buttons.length; first += 1) {
          for (let second = first + 1; second < buttons.length; second += 1) {
            if (
              buttons[first].x < buttons[second].right - 1 &&
              buttons[first].right > buttons[second].x + 1 &&
              buttons[first].y < buttons[second].bottom - 1 &&
              buttons[first].bottom > buttons[second].y + 1
            ) overlaps.push([first, second]);
          }
        }
        return {
          map: document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect(),
          navigation: document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect(),
          controls: document.querySelector<HTMLElement>(".phone-game-controls")!.getBoundingClientRect(),
          actions: document.querySelector<HTMLElement>(".phone-game-actions")!.getBoundingClientRect(),
          skillRow: document.querySelector<HTMLElement>(".touch-control-skill-row")!.getBoundingClientRect(),
          skills: [...document.querySelectorAll<HTMLElement>(".touch-control-skill")]
            .map((element) => element.getBoundingClientRect()),
          attack: document.querySelector<HTMLElement>(".touch-control-attack")!.getBoundingClientRect(),
          potionRow: document.querySelector<HTMLElement>(".touch-control-potion-row")!.getBoundingClientRect(),
          potions: [...document.querySelectorAll<HTMLElement>(
            ".touch-control-potion:not(.touch-control-quick-consumable)",
          )].map((element) => element.getBoundingClientRect()),
          quick: document.querySelector<HTMLElement>(".touch-control-quick-consumable")!.getBoundingClientRect(),
          dpad: document.querySelector<HTMLElement>(".touch-control-dpad")!.getBoundingClientRect(),
          footer: document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.getBoundingClientRect(),
          rotate: document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.getBoundingClientRect(),
          viewport: { width: innerWidth, height: innerHeight },
          pageHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
          buttons,
          overlaps,
          footerFits: document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.scrollHeight <=
            document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]')!.clientHeight + 1,
          rotateFits: document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.scrollHeight <=
            document.querySelector<HTMLElement>('[data-testid="rotate-hint"]')!.clientHeight + 1,
        };
      });
      assert.ok(shortPortrait.rotate.bottom <= shortPortrait.viewport.height + 1, JSON.stringify(shortPortrait));
      assert.equal(shortPortrait.footerFits, true, JSON.stringify(shortPortrait));
      assert.equal(shortPortrait.rotateFits, true, JSON.stringify(shortPortrait));
      assert.ok(shortPortrait.pageHeight <= shortPortrait.viewport.height + 1, JSON.stringify(shortPortrait));
      assert.ok(shortPortrait.buttons.every((button) =>
        button.x >= 0 && button.y >= shortPortrait.controls.y &&
        button.right <= shortPortrait.viewport.width &&
        button.bottom <= shortPortrait.controls.bottom + 1,
      ), JSON.stringify(shortPortrait));
      assert.deepEqual(shortPortrait.overlaps, [], JSON.stringify(shortPortrait));
      assert.ok(
        shortPortrait.skills.slice(1).every((skill, index) =>
          skill.x - shortPortrait.skills[index].right >= 21,
        ),
        JSON.stringify(shortPortrait),
      );
      assert.ok(Math.abs(shortPortrait.dpad.y - shortPortrait.attack.y) <= 1, JSON.stringify(shortPortrait));
      assert.ok(Math.abs(
        shortPortrait.skills[1].x + shortPortrait.skills[1].width / 2 -
        shortPortrait.attack.x - shortPortrait.attack.width / 2,
      ) <= 1, JSON.stringify(shortPortrait));
      assert.ok(Math.abs(shortPortrait.skills[2].right - shortPortrait.quick.right) <= 1, JSON.stringify(shortPortrait));
      assert.ok(shortPortrait.quick.width > shortPortrait.potions[0].width, JSON.stringify(shortPortrait));
      assert.ok(shortPortrait.quick.height > shortPortrait.potions[0].height, JSON.stringify(shortPortrait));
      assert.ok(
        Math.abs(
          shortPortrait.quick.y + shortPortrait.quick.height / 2 -
          shortPortrait.potions[0].y - shortPortrait.potions[0].height / 2,
        ) <= 1 &&
        Math.abs(
          shortPortrait.quick.y + shortPortrait.quick.height / 2 -
          shortPortrait.potions[1].y - shortPortrait.potions[1].height / 2,
        ) <= 1,
        JSON.stringify(shortPortrait),
      );
      assert.ok(Math.abs(
        (shortPortrait.potions[0].x + shortPortrait.potions[0].width / 2 +
          shortPortrait.potions[1].x + shortPortrait.potions[1].width / 2) / 2 -
        shortPortrait.attack.x - shortPortrait.attack.width / 2,
      ) <= 1, JSON.stringify(shortPortrait));
      await capture(page, "portrait-square-320x568.png");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByTestId("bottom-nav-menu-button").click();
      const options = page.getByTestId("options-panel");
      await options.waitFor({ state: "visible" });
      const optionsGeometry = await options.evaluate((panel) => {
        const header = panel.firstElementChild as HTMLElement;
        const body = panel.querySelector<HTMLElement>(".portrait-options-body")!;
        body.scrollTop = 150;
        return {
          headerBottom: header.getBoundingClientRect().bottom,
          bodyTop: body.getBoundingClientRect().top,
          scrolled: body.scrollTop,
          panelOverflow: getComputedStyle(panel).overflowY,
        };
      });
      assert.ok(optionsGeometry.bodyTop >= optionsGeometry.headerBottom - 1, JSON.stringify(optionsGeometry));
      assert.ok(optionsGeometry.scrolled > 0, JSON.stringify(optionsGeometry));
      assert.equal(optionsGeometry.panelOverflow, "hidden");
      await capture(page, "portrait-options-scrolled-390x844.png");
      await page.getByTestId("options-back").click();
      await page.getByTestId("bottom-nav-skills").click();
      const skillsPanel = page.getByTestId("hero-skills-panel");
      await skillsPanel.waitFor({ state: "visible" });
      const skillsGeometry = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-testid="hero-skills-panel"]')!.getBoundingClientRect();
        const map = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect();
        const nav = document.querySelector<HTMLElement>('[data-testid="game-bottom-navigation"]')!.getBoundingClientRect();
        return {
          edges: [panel.top - map.top, panel.left - map.left, panel.right - map.right, panel.bottom - map.bottom],
          panelBottom: panel.bottom,
          navTop: nav.top,
        };
      });
      assert.ok(skillsGeometry.edges.every((difference) => Math.abs(difference) <= 1), JSON.stringify(skillsGeometry));
      assert.ok(skillsGeometry.panelBottom <= skillsGeometry.navTop + 1, JSON.stringify(skillsGeometry));
      await capture(page, "portrait-skills-full-map-390x844.png");
      await page.getByTestId("hero-skills-close").click();
      for (const [openId, panelId, screenshot] of [
        ["bottom-nav-stats", "hero-stats-panel", "portrait-stats-full-map-390x844.png"],
        ["inventory-open-button", "inventory-panel", "portrait-bag-full-map-390x844.png"],
        ["bottom-nav-quests", "village-quest-log", "portrait-ledger-full-map-390x844.png"],
      ]) {
        await page.getByTestId(openId).click();
        const panel = page.getByTestId(panelId);
        await panel.waitFor({ state: "visible" });
        const geometry = await panel.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const map = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')!.getBoundingClientRect();
          return [rect.top - map.top, rect.left - map.left, rect.right - map.right, rect.bottom - map.bottom];
        });
        assert.ok(geometry.every((difference) => Math.abs(difference) <= 1), `${panelId}: ${JSON.stringify(geometry)}`);
        await capture(page, screenshot);
        await panel.getByRole("button", { name: /^(CLOSE|DONE)$/i }).click();
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);

test(
  "handheld landscape stays framed and rotation preserves the run and panel sizing",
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
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/*.mp3", (route) => route.abort());
      await page.addInitScript(() => {
        localStorage.setItem(
          "gba-diablo-settings-v1",
          JSON.stringify({
            music: false,
            sfx: false,
            shake: false,
            storyIntro: false,
            touchMovementEnabled: true,
            touchActionsEnabled: true,
          }),
        );
      });
      await page.goto(url, { waitUntil: "networkidle" });
      assert.equal(await page.getByTestId("rotate-hint").isVisible(), true);
      assert.doesNotMatch(await page.locator("body").innerText(), /\bGBA\b/i);
      await page.getByTestId("dismiss-rotate-hint").click();
      assert.equal(await page.getByTestId("rotate-hint").isVisible(), false);
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.getByTestId("rotate-hint").isVisible(), false);
      await page.evaluate(() => window.localStorage.removeItem("crypt-malakar-rotate-hint-dismissed"));
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await page.getByTestId("rotate-hint").isVisible(), true);
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "NEW GAME" }).click();
      await skipControlsTutorial(page);
      const arrival = page.getByTestId("ashfen-arrival");
      if (await arrival.isVisible().catch(() => false)) await arrival.click();
      await chooseVillageClass(page, "warrior");
      await capture(page, "portrait-village-390x844.png");

      await assertLandscapeGeometry(page, viewports[0]);
      await capture(
        page,
        `landscape-village-${viewports[0].width}x${viewports[0].height}.png`,
      );
      const nav = page.getByTestId("game-bottom-navigation");
      const menuButton = page.getByTestId("bottom-nav-menu-button");
      await menuButton.click();
      await page.getByText("OPTIONS", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
      assert.equal(await page.getByTestId("options-back").isVisible(), true);
      await page.keyboard.press("Escape");
      await page.getByText("OPTIONS", { exact: true }).waitFor({ state: "hidden" });
      await page.getByTestId("bottom-nav-stats").click();
      const stats = page.getByTestId("hero-stats-panel");
      await stats.waitFor({ state: "visible" });
      await capture(page, "landscape-stats-844x390.png");
      const statsInside = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-testid="hero-stats-panel"]')!;
        const frame = document.querySelector<HTMLElement>(".game-ui-frame")!;
        const p = panel.getBoundingClientRect();
        const f = frame.getBoundingClientRect();
        return p.left >= f.left && p.right <= f.right && p.top >= f.top && p.bottom <= f.bottom;
      });
      assert.equal(statsInside, true, "stats stay inside the centered UI frame");
      await page.getByTestId("hero-stats-done").click();
      await page.getByTestId("bottom-nav-skills").click();
      await page.getByTestId("hero-skills-panel").waitFor({ state: "visible" });
      await capture(page, "landscape-skills-844x390.png");
      await page.getByTestId("hero-skills-close").click();
      await page.getByTestId("bottom-nav-quests").click();
      await page.getByTestId("village-quest-log").waitFor({ state: "visible" });
      await capture(page, "landscape-quests-844x390.png");
      await page.getByTestId("village-quest-close").click();
      await page.getByTestId("inventory-open-button").click();
      await page.getByTestId("inventory-panel").waitFor({ state: "visible" });
      await capture(page, "landscape-inventory-844x390.png");
      await page.keyboard.press("Escape");
      await page.getByTestId("inventory-panel").waitFor({ state: "hidden" });
      assert.ok(await nav.isVisible());

      for (const viewport of viewports.slice(1)) {
        await assertLandscapeGeometry(page, viewport);
        await capture(page, `landscape-village-${viewport.width}x${viewport.height}.png`);
      }

      await enterD1FromAshfen(page);
      await page.waitForFunction(() => (window as any).__game?.current?.depth === 1);

      const beforeRotation = await page.evaluate(() => {
        const state = (window as any).__game.current;
        const viewWidth = Number(
          document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')?.dataset.viewWidth,
        );
        return {
          depth: state.depth,
          heroX: state.hero.x,
          heroY: state.hero.y,
          heroScreenX: state.hero.x - state.cam.x,
          viewWidth,
          levelWidth: state.level.w * 16,
          cameraX: state.cam.x,
        };
      });
      const edgeClampedCameraX = Math.max(
        0,
        Math.min(
          beforeRotation.levelWidth - beforeRotation.viewWidth,
          beforeRotation.heroX - beforeRotation.viewWidth / 2,
        ),
      );
      assert.ok(
        Math.abs(beforeRotation.cameraX - edgeClampedCameraX) <= 2,
        `fixed-width camera tracks the hero with normal map-edge clamping: ${JSON.stringify(beforeRotation)}`,
      );
      await page.evaluate((targetX) => {
        const state = (window as any).__game.current;
        state.hero.x = targetX;
      }, Math.floor(beforeRotation.levelWidth / 2));
      await page.waitForFunction((viewWidth) => {
        const state = (window as any).__game.current;
        return Math.abs(state.hero.x - state.cam.x - viewWidth / 2) <= 2;
      }, beforeRotation.viewWidth);
      await page.evaluate((heroX) => {
        (window as any).__game.current.hero.x = heroX;
      }, beforeRotation.heroX);
      await page.waitForFunction((expectedCameraX) =>
        Math.abs((window as any).__game.current.cam.x - expectedCameraX) <= 2,
      edgeClampedCameraX);

      await page.evaluate(() => {
        const hero = (window as any).__game.current.hero;
        hero.skillRanks = { whirlwind: 1, charge: 1, soulNova: 1 };
        hero.mp = 100;
        hero.cds = [0, 0, 0];
      });
      await page.waitForFunction(() => {
        const skills = Array.from(
          document.querySelectorAll<HTMLButtonElement>(".touch-control-skill"),
        );
        return skills.length === 3 && skills.every((skill) => {
          const cost = skill.querySelector<HTMLElement>(".touch-skill-cost");
          return !skill.disabled &&
            Boolean(cost?.textContent?.endsWith("MP")) &&
            Boolean(cost && getComputedStyle(cost).visibility !== "hidden");
        });
      });

      for (const viewport of viewports) {
        await assertLandscapeGeometry(page, viewport);
        await capture(
          page,
          `landscape-dungeon-unlocked-${viewport.width}x${viewport.height}.png`,
        );
      }

      await page.setViewportSize(viewports[0]);
      await page.waitForFunction(() =>
        document.querySelector<HTMLElement>('[data-testid="game-screen-container"]')
          ?.dataset.landscape === "true",
      );
      await page.getByTestId("bottom-nav-menu-button").click();
      await page.getByText("OPTIONS", { exact: true }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "EDIT CONTROLS" }).click();
      await page.getByTestId("control-layout-toolbar").waitFor({ state: "visible" });
      const dpad = page.locator('.phone-game-controls [data-control-layout-id="dpad"]');
      const defaultDpad = await dpad.boundingBox();
      assert.ok(defaultDpad);
      await page.getByTestId("control-layout-nudge-right").click();
      await page.waitForFunction(
        (initialX) => {
          const element = document.querySelector<HTMLElement>(
            '.phone-game-controls [data-control-layout-id="dpad"]',
          );
          return Boolean(element && element.getBoundingClientRect().x > initialX + 1);
        },
        defaultDpad.x,
      );
      await page.getByTestId("control-layout-size-increase").click();
      await page.getByTestId("control-layout-opacity-decrease").click();
      assert.equal(
        await page.getByLabel("Size 105 percent").count(),
        1,
        "size changes in 5 percent steps",
      );
      assert.equal(
        await page.getByLabel("Opacity 90 percent").count(),
        1,
        "opacity changes in 10 percent steps",
      );
      await capture(page, "landscape-control-editor-844x390.png");
      const copiedSummary = await page.locator(".clt-position").textContent();
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.getByTestId("control-layout-copy").click();
      const copyFallback = page.getByTestId("control-layout-clipboard-fallback");
      const clipboardCopy = await page.evaluate(async () => {
        try {
          return await navigator.clipboard.readText();
        } catch {
          return "";
        }
      });
      assert.ok(
        clipboardCopy || await copyFallback.isVisible().catch(() => false),
        "COPY uses the clipboard or shows the editable fallback",
      );
      await page.getByTestId("control-layout-nudge-down").click();
      await page.getByTestId("control-layout-paste").click();
      await page.waitForFunction(
        (summary) => document.querySelector(".clt-position")?.textContent === summary,
        copiedSummary,
      );
      await page.getByTestId("control-layout-done").click();
      const savedLayout = await page.evaluate(() =>
        localStorage.getItem("controlLayout.v1.landscape"),
      );
      assert.ok(savedLayout, "DONE saves the custom landscape layout");
      const savedDpad = await dpad.boundingBox();
      assert.ok(savedDpad);

      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: "CONTINUE" }).click();
      await page.getByTestId("title-screen").waitFor({ state: "hidden" });
      await page.waitForFunction(() => {
        const element = document.querySelector<HTMLElement>(
          '.phone-game-controls [data-control-layout-id="dpad"]',
        );
        return Boolean(
          element &&
          element.getBoundingClientRect().width > 0 &&
          element.style.scale === "1.05" &&
          element.style.translate !== "none",
        );
      });
      const reloadedDpad = await dpad.boundingBox();
      assert.ok(reloadedDpad);
      assert.ok(
        Math.abs(reloadedDpad.x - savedDpad.x) < 1,
        JSON.stringify({ savedDpad, reloadedDpad, savedLayout }),
      );
      assert.ok(
        Math.abs(reloadedDpad.y - savedDpad.y) < 1,
        JSON.stringify({ savedDpad, reloadedDpad, savedLayout }),
      );

      await page.getByTestId("bottom-nav-menu-button").click();
      await page.getByText("OPTIONS", { exact: true }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "EDIT CONTROLS" }).click();
      await page.getByTestId("control-layout-toolbar").waitFor({ state: "visible" });
      await page.getByTestId("control-layout-reset-all").click();
      await page.getByTestId("control-layout-done").click();
      assert.equal(
        await page.evaluate(() => localStorage.getItem("controlLayout.v1.landscape")),
        null,
        "RESET ALL removes the saved custom layout",
      );
      const resetDpad = await dpad.boundingBox();
      assert.ok(resetDpad);
      assert.ok(Math.abs(resetDpad.x - defaultDpad.x) < 1);
      assert.ok(Math.abs(resetDpad.y - defaultDpad.y) < 1);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
        return screen?.dataset.landscape === "false" &&
          screen.dataset.viewWidth === "240" &&
          screen.dataset.viewHeight === "240";
      });
      assert.equal(await page.getByTestId("rotate-hint").isVisible(), true);
      const portraitControlSizes = await page.evaluate(() => ({
        attack: document.querySelector<HTMLElement>(".touch-control-attack")?.getBoundingClientRect().width ?? 0,
        attackHeight: document.querySelector<HTMLElement>(".touch-control-attack")?.getBoundingClientRect().height ?? 0,
        attackArt: document.querySelector<HTMLImageElement>(".touch-control-attack-art")?.getBoundingClientRect().width ?? 0,
        attackArtHeight: document.querySelector<HTMLImageElement>(".touch-control-attack-art")?.getBoundingClientRect().height ?? 0,
        potion: document.querySelector<HTMLElement>(".touch-control-potion")?.getBoundingClientRect().width ?? 0,
        potionArt: document.querySelector<HTMLElement>(".touch-control-potion-art")?.getBoundingClientRect().width ?? 0,
        dpad: document.querySelector<HTMLElement>(".touch-control-dpad")?.getBoundingClientRect().width ?? 0,
      }));
      assert.ok(
        portraitControlSizes.attack > 0 && portraitControlSizes.attack < 100,
        `portrait attack art keeps its compact pre-landscape size: ${JSON.stringify(portraitControlSizes)}`,
      );
      assert.ok(
        portraitControlSizes.dpad >= 100 && portraitControlSizes.dpad < 160,
        `portrait D-pad keeps its existing responsive group size: ${JSON.stringify(portraitControlSizes)}`,
      );
      assert.ok(
        portraitControlSizes.attackArt <= portraitControlSizes.attack + 1 &&
          portraitControlSizes.attackArtHeight <= portraitControlSizes.attackHeight + 1,
        `portrait attack art remains inside its button: ${JSON.stringify(portraitControlSizes)}`,
      );
      assert.ok(
        portraitControlSizes.potionArt <= portraitControlSizes.potion + 1,
        `portrait potion art remains inside its button: ${JSON.stringify(portraitControlSizes)}`,
      );
      const getPortraitControlBoxes = () => page.evaluate(() => {
        const dpadElement = document.querySelector<HTMLElement>(".touch-control-dpad");
        const attackElement = document.querySelector<HTMLElement>(".touch-control-attack");
        const frameElement = document.querySelector<HTMLElement>(".phone-game-frame");
        const stageElement = document.querySelector<HTMLElement>(".phone-game-stage");
        const screenElement = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
        const canvasElement = document.querySelector<HTMLCanvasElement>('[data-testid="game-canvas"]');
        const controlsRootElement = document.querySelector<HTMLElement>(".phone-game-controls");
        const navigationElement = document.querySelector<HTMLElement>(
          '[data-testid="game-bottom-navigation"]',
        );
        const footerElement = document.querySelector<HTMLElement>('[data-testid="phone-game-context-hint"]');
        const rotateElement = document.querySelector<HTMLElement>('[data-testid="rotate-hint"]');
        const objectiveElement = document.querySelector<HTMLElement>(".gui-hud-status");
        const quickConsumableElement = document.querySelector<HTMLElement>(
          ".touch-control-quick-consumable",
        );
        const movementElement = document.querySelector<HTMLElement>(".phone-game-movement");
        const actionsElement = document.querySelector<HTMLElement>(".phone-game-actions");
        const dpadRect = dpadElement?.getBoundingClientRect();
        const attackRect = attackElement?.getBoundingClientRect();
        const frameRect = frameElement?.getBoundingClientRect();
        const stageRect = stageElement?.getBoundingClientRect();
        const screenRect = screenElement?.getBoundingClientRect();
        const footerRect = footerElement?.getBoundingClientRect();
        const rotateRect = rotateElement?.getBoundingClientRect();
        const objectiveRect = objectiveElement?.getBoundingClientRect();
        const quickConsumableRect = quickConsumableElement?.getBoundingClientRect();
        const controlsRootRect = controlsRootElement?.getBoundingClientRect();
        const navigationRect = navigationElement?.getBoundingClientRect();
        const movementRect = movementElement?.getBoundingClientRect();
        const actionsRect = actionsElement?.getBoundingClientRect();
        const rectData = (rect: DOMRect) => ({
          x: rect.x,
          y: rect.y,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        });
        const skillElements = Array.from(
          document.querySelectorAll<HTMLElement>(".phone-game-controls .touch-control-skill"),
        );
        const skillRects = skillElements.map((element) =>
          rectData(element.getBoundingClientRect()),
        );
        const skillFrameClearance = navigationRect
          ? Math.min(...skillRects.map((skill) => skill.y - navigationRect.bottom))
          : Number.NEGATIVE_INFINITY;
        const skillCosts = skillElements.map((element) => {
          const cost = element.querySelector<HTMLElement>(".touch-skill-cost");
          const costRect = cost?.getBoundingClientRect();
          return {
            visible: Boolean(cost && getComputedStyle(cost).visibility !== "hidden"),
            text: cost?.textContent?.trim() ?? "",
            bottom: costRect?.bottom ?? 0,
          };
        });
        const potionRects = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".phone-game-controls .touch-control-potion",
          ),
        ).map((element) => rectData(element.getBoundingClientRect()));
        const dpadBox = dpadRect ? rectData(dpadRect) : null;
        const attackBox = attackRect ? rectData(attackRect) : null;
        const allBoxes = [
          ...(dpadBox ? [dpadBox] : []),
          ...(attackBox ? [attackBox] : []),
          ...skillRects,
          ...potionRects,
        ];
        const overlaps = (first: typeof allBoxes[number], second: typeof allBoxes[number]) =>
          first.x < second.right - 1 &&
          first.right > second.x + 1 &&
          first.y < second.bottom - 1 &&
          first.bottom > second.y + 1;
        const overlapPairs: string[] = [];
        const namedBoxes = [
          ...(dpadBox ? [["D-pad", dpadBox] as const] : []),
          ...(attackBox ? [["ATK", attackBox] as const] : []),
          ...skillRects.map((box, index) => [`Skill ${index + 1}`, box] as const),
          ...potionRects.map((box, index) => [`Potion ${index + 1}`, box] as const),
        ];
        for (let first = 0; first < namedBoxes.length; first += 1) {
          for (let second = first + 1; second < namedBoxes.length; second += 1) {
            if (overlaps(namedBoxes[first][1], namedBoxes[second][1])) {
              overlapPairs.push(`${namedBoxes[first][0]} / ${namedBoxes[second][0]}`);
            }
          }
        }
        const insideViewport = allBoxes.every((box) =>
          box.x >= 0 &&
          box.y >= 0 &&
          box.right <= window.innerWidth &&
          box.bottom <= window.innerHeight,
        );
        return {
          dpad: dpadRect ? {
            x: dpadRect.x,
            y: dpadRect.y,
            right: dpadRect.right,
            bottom: dpadRect.bottom,
            width: dpadRect.width,
            height: dpadRect.height,
            inlineLeft: dpadElement?.style.left,
            inlineTop: dpadElement?.style.top,
            transform: getComputedStyle(dpadElement!).transform,
          } : null,
          attack: attackRect ? {
            x: attackRect.x,
            y: attackRect.y,
            right: attackRect.right,
            bottom: attackRect.bottom,
            width: attackRect.width,
            height: attackRect.height,
            inlineLeft: attackElement?.style.left,
            inlineTop: attackElement?.style.top,
            transform: getComputedStyle(attackElement!).transform,
          } : null,
          movement: movementRect ? {
            x: movementRect.x,
            y: movementRect.y,
            width: movementRect.width,
            height: movementRect.height,
            inlineLeft: movementElement?.style.left,
            inlineTop: movementElement?.style.top,
          } : null,
          actions: actionsRect ? {
            x: actionsRect.x,
            y: actionsRect.y,
            width: actionsRect.width,
            height: actionsRect.height,
            inlineLeft: actionsElement?.style.left,
            inlineTop: actionsElement?.style.top,
          } : null,
          handedness: document.querySelector(".phone-game-controls")?.getAttribute("data-left-handed"),
          skills: skillRects,
          frame: frameRect ? rectData(frameRect) : null,
          mapSquareDifference: screenRect
            ? Math.abs(screenRect.width - screenRect.height)
            : Number.POSITIVE_INFINITY,
          mapWidthDifference: screenRect
            ? Math.abs(screenRect.width - window.innerWidth)
            : Number.POSITIVE_INFINITY,
          navigationMapGap: navigationRect && screenRect
            ? navigationRect.top - screenRect.bottom
            : Number.NEGATIVE_INFINITY,
          controlsNavigationGap: navigationRect && controlsRootRect
            ? controlsRootRect.top - navigationRect.bottom
            : Number.NEGATIVE_INFINITY,
          controlsHintGap: footerRect && controlsRootRect
            ? footerRect.top - controlsRootRect.bottom
            : Number.NEGATIVE_INFINITY,
          hintRotateGap: rotateRect && footerRect
            ? rotateRect.top - footerRect.bottom
            : Number.NEGATIVE_INFINITY,
          footerInsideStage: Boolean(stageElement && footerElement && stageElement.contains(footerElement)),
          rotateInsideStage: Boolean(stageElement && rotateElement && stageElement.contains(rotateElement)),
          fullWidthStage: Boolean(stageRect && Math.abs(stageRect.width - window.innerWidth) < 1),
          logicalCanvasSize: canvasElement ? [canvasElement.width, canvasElement.height] : null,
          objective: objectiveRect && screenRect ? {
            x: objectiveRect.left - screenRect.left,
            y: objectiveRect.top - screenRect.top,
            text: objectiveElement?.textContent?.replace(/\s+/g, " ").trim() ?? "",
          } : null,
          quickConsumable: quickConsumableRect
            ? { ...rectData(quickConsumableRect), text: quickConsumableElement?.textContent?.replace(/\s+/g, " ").trim() ?? "" }
            : null,
          navigationIcons: navigationElement?.querySelectorAll(".gui-bottom-icon").length ?? 0,
          navigationButtons: navigationElement?.querySelectorAll("button").length ?? 0,
          footerFits: Boolean(
            footerElement &&
            footerElement.scrollWidth <= footerElement.clientWidth + 1 &&
            footerElement.scrollHeight <= footerElement.clientHeight + 1,
          ),
          rotateFits: Boolean(
            rotateElement &&
            rotateElement.scrollWidth <= rotateElement.clientWidth + 1 &&
            rotateElement.scrollHeight <= rotateElement.clientHeight + 1,
          ),
          pageFits: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) <=
            window.innerHeight + 1,
          skillFrameClearance,
          skillCosts,
          potions: potionRects,
          overlapPairs,
          insideViewport,
        };
      });
      const portraitControlBoxes = await getPortraitControlBoxes();
      assert.equal(
        portraitControlBoxes.skills.length,
        3,
        `portrait keeps all three skill controls visible: ${JSON.stringify(portraitControlBoxes)}`,
      );
      assert.ok(
        portraitControlBoxes.skillCosts.every((cost) => cost.visible && cost.text.endsWith("MP")),
        `portrait shows each unlocked skill's mana cost: ${JSON.stringify(portraitControlBoxes.skillCosts)}`,
      );
      assert.ok(
        portraitControlBoxes.skillFrameClearance >= 8,
        `portrait skill rings start below the navigation bar: ${JSON.stringify(portraitControlBoxes)}`,
      );
      assert.ok(portraitControlBoxes.mapSquareDifference <= 1, JSON.stringify(portraitControlBoxes));
      assert.ok(portraitControlBoxes.mapWidthDifference <= 1, JSON.stringify(portraitControlBoxes));
      assert.ok(Math.abs(portraitControlBoxes.navigationMapGap) <= 1, JSON.stringify(portraitControlBoxes));
      assert.ok(Math.abs(portraitControlBoxes.controlsNavigationGap) <= 1, JSON.stringify(portraitControlBoxes));
      assert.ok(portraitControlBoxes.controlsHintGap >= -1, JSON.stringify(portraitControlBoxes));
      assert.ok(portraitControlBoxes.hintRotateGap >= -1, JSON.stringify(portraitControlBoxes));
      assert.equal(portraitControlBoxes.footerInsideStage, true);
      assert.equal(portraitControlBoxes.rotateInsideStage, true);
      assert.equal(portraitControlBoxes.fullWidthStage, true);
      assert.ok(portraitControlBoxes.logicalCanvasSize);
      assert.equal(portraitControlBoxes.logicalCanvasSize[0] % 240, 0);
      assert.equal(portraitControlBoxes.logicalCanvasSize[1], portraitControlBoxes.logicalCanvasSize[0]);
      assert.match(portraitControlBoxes.objective?.text ?? "", /KILLS/);
      assert.match(portraitControlBoxes.objective?.text ?? "", /SKELETON/);
      assert.ok((portraitControlBoxes.objective?.x ?? Infinity) < 15);
      assert.ok((portraitControlBoxes.objective?.y ?? Infinity) < 0.4 * 390);
      assert.equal(portraitControlBoxes.navigationIcons, 4);
      assert.equal(portraitControlBoxes.navigationButtons, 5);
      assert.ok(
        (portraitControlBoxes.dpad?.x ?? Infinity) + (portraitControlBoxes.dpad?.width ?? 0) / 2 < 195,
        JSON.stringify(portraitControlBoxes),
      );
      assert.ok(
        (portraitControlBoxes.attack?.x ?? 0) + (portraitControlBoxes.attack?.width ?? 0) / 2 > 195,
        JSON.stringify(portraitControlBoxes),
      );
      assert.ok(
        Math.max(...portraitControlBoxes.skills.map((skill) => skill.y)) <
          (portraitControlBoxes.dpad?.y ?? 0),
        JSON.stringify(portraitControlBoxes),
      );
      assert.ok(
        (portraitControlBoxes.quickConsumable?.bottom ?? 0) >
          (portraitControlBoxes.potions[0]?.bottom ?? Infinity) - 1,
        JSON.stringify(portraitControlBoxes),
      );
      assert.match(portraitControlBoxes.quickConsumable?.text ?? "", /SET BUFF BAG/i);
      assert.equal(portraitControlBoxes.footerFits, true, JSON.stringify(portraitControlBoxes));
      assert.equal(portraitControlBoxes.rotateFits, true, JSON.stringify(portraitControlBoxes));
      assert.equal(portraitControlBoxes.pageFits, true, JSON.stringify(portraitControlBoxes));
      assert.deepEqual(
        portraitControlBoxes.overlapPairs,
        [],
        `portrait controls do not overlap: ${JSON.stringify(portraitControlBoxes)}`,
      );
      assert.equal(
        portraitControlBoxes.insideViewport,
        true,
        `portrait controls stay inside the phone viewport: ${JSON.stringify(portraitControlBoxes)}`,
      );
      const afterRotation = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return { depth: state.depth, heroX: state.hero.x, heroY: state.hero.y };
      });
      assert.equal(afterRotation.depth, beforeRotation.depth);
      assert.ok(Math.abs(afterRotation.heroX - beforeRotation.heroX) < 1);
      assert.ok(Math.abs(afterRotation.heroY - beforeRotation.heroY) < 1);
      await capture(page, "portrait-crypt-390x844.png");
      await page.setViewportSize({ width: 320, height: 700 });
      await page.waitForFunction(() => {
        const screen = document.querySelector<HTMLElement>('[data-testid="game-screen-container"]');
        return screen?.dataset.viewWidth === "240" && screen.dataset.viewHeight === "240";
      });
      const compactPortrait = await getPortraitControlBoxes();
      assert.ok(compactPortrait.mapSquareDifference <= 1, JSON.stringify(compactPortrait));
      assert.ok(compactPortrait.mapWidthDifference <= 1, JSON.stringify(compactPortrait));
      assert.ok(Math.abs(compactPortrait.navigationMapGap) <= 1, JSON.stringify(compactPortrait));
      assert.ok(Math.abs(compactPortrait.controlsNavigationGap) <= 1, JSON.stringify(compactPortrait));
      assert.deepEqual(compactPortrait.overlapPairs, [], JSON.stringify(compactPortrait));
      assert.equal(compactPortrait.insideViewport, true, JSON.stringify(compactPortrait));
      assert.equal(compactPortrait.footerFits, true, JSON.stringify(compactPortrait));
      assert.equal(compactPortrait.rotateFits, true, JSON.stringify(compactPortrait));
      assert.equal(compactPortrait.pageFits, true, JSON.stringify(compactPortrait));
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      server.kill("SIGTERM");
    }
  },
);
