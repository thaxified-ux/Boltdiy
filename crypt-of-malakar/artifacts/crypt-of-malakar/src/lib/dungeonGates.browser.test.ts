import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";
import {
  GATE_CLOSED,
  GATE_OPEN,
  RUNE_EYE,
  RUNE_MOON,
  RUNE_SUN,
} from "./dungeonGates";
import { isValidFloorSnapshot } from "./floorHistory";
import { floorSnapshotKey } from "./bossFloorFlow";

async function prepareGuardianChamber(
  page: Page,
  depth: number,
  closedTile: number,
) {
  return page.evaluate(({ depth, closedTile, runeTiles }) => {
    const state = (window as any).__game.current;
    const level = state.level;
    const hero = state.hero;
    const x = 4;
    const y = 4;
    state.depth = depth;
    level.tiles.fill(1);
    level.tiles[level.spawn.y * level.w + level.spawn.x] = 0;
    level.tiles[level.stairs.y * level.w + level.stairs.x] = 0;
    for (let corridorX = 2; corridorX <= 8; corridorX += 1) {
      level.tiles[y * level.w + corridorX] = 0;
    }
    const chamberTileIndices: number[] = [];
    for (let chamberY = y - 1; chamberY <= y + 1; chamberY += 1) {
      for (let chamberX = x + 4; chamberX <= x + 6; chamberX += 1) {
        const index = chamberY * level.w + chamberX;
        level.tiles[index] = 0;
        chamberTileIndices.push(index);
      }
    }
    hero.x = x * 16 + 8;
    hero.y = y * 16 + 8;
    hero.hp = hero.maxHp;
    hero.atkCd = 0;
    state.enemies = [];
    state.loot = [];
    state.bossAlive = false;
    state.shots = [];
    const gateIndex = y * level.w + x + 2;
    const switchIndex = y * level.w + x + 1;
    const runeIndices = [switchIndex, switchIndex - 1, switchIndex - 2];
    const runeOrder = ["sun", "eye", "moon"];
    level.tiles[gateIndex] = closedTile;
    runeTiles.forEach((tile: number, index: number) => {
      level.tiles[runeIndices[index]] = tile;
    });
    level.gates = [{
      gateIndex,
      switchIndex,
      runeIndices,
      runeOrder,
      progress: 0,
      rewardIndex: y * level.w + x + 4,
      guardianChamber: {
        spawnIndex: y * level.w + x + 5,
        tileIndices: chamberTileIndices,
      },
      orientation: "horizontal",
      floorTile: 0,
      open: false,
    }];
    level.tiles[y * level.w + x + 4] = 8;
    const controls = (window as any).__touchControls.current;
    controls.mx = 0;
    controls.my = 0;
    controls.atk = false;
    return {
      gateIndex,
      switchIndex,
      runeIndices,
      gateX: x + 2,
      startX: hero.x,
      startY: hero.y,
      rewardIndex: y * level.w + x + 4,
      stairsTile: level.tiles[level.stairs.y * level.w + level.stairs.x],
    };
  }, { depth, closedTile, runeTiles: [RUNE_SUN, RUNE_EYE, RUNE_MOON] });
}

async function activatePuzzleRunes(
  page: Page,
  runeIndices: number[],
  startingProgress = 0,
) {
  for (let index = 0; index < runeIndices.length; index += 1) {
    await page.evaluate(({ runeIndex }) => {
      const state = (window as any).__game.current;
      const controls = (window as any).__touchControls.current;
      state.hero.x = (runeIndex % state.level.w) * 16 + 8;
      state.hero.y = Math.floor(runeIndex / state.level.w) * 16 + 8;
      state.hero.atkCd = 0;
      controls.atk = true;
    }, { runeIndex: runeIndices[index] });
    await page.waitForFunction(
      ({ progress }) => {
        const gate = (window as any).__game.current.level.gates[0];
        return gate.open || gate.progress >= progress;
      },
      {
        progress: startingProgress + index + 1,
      },
    );
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await delay(400);
  }
}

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

test("crypt rune clues guide the sequence, open gates, and survive continue", { timeout: 120_000 }, async () => {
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
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ storyIntro: false })),
    );
    await page.goto(url, { waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

    const initialStairState = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const index = state.level.stairs.y * state.level.w + state.level.stairs.x;
      return {
        goal: state.level.stairsKillGoal,
        count: state.level.stairsKillCount,
        unlocked: state.level.stairsUnlocked,
        tile: state.level.tiles[index],
        targetId: state.level.stairsTargetEnemyId,
        targetKind: state.level.stairsTargetKind,
        targetKilled: state.level.stairsTargetKilled,
        eliteRequired: state.level.stairsEliteRequired,
        targetExists: state.enemies.some(
          (enemy: any) => enemy.id === state.level.stairsTargetEnemyId && enemy.stairTarget,
        ),
      };
    });
    assert.deepEqual(
      {
        goal: initialStairState.goal,
        count: initialStairState.count,
        unlocked: initialStairState.unlocked,
        tile: initialStairState.tile,
      },
      { goal: 3, count: 0, unlocked: false, tile: 0 },
      "the first floor starts with hidden stairs and a readable kill objective",
    );
    assert.equal(initialStairState.targetKilled, false);
    assert.equal(initialStairState.eliteRequired, true);
    assert.ok(initialStairState.targetKind);
    assert.equal(initialStairState.targetId, undefined);
    assert.equal(initialStairState.targetExists, false, "the Elite waits until ordinary kills are complete");
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const controls = (window as any).__touchControls.current;
      const original = state.enemies.find(
        (enemy: any) => !enemy.elite && !enemy.boss && !enemy.puzzleElite,
      );
      if (!original) throw new Error("the first floor should contain an ordinary enemy");
      state.level.stairsKillCount = state.level.stairsKillGoal - 2;
      state.enemies = [{
        ...original,
        x: state.hero.x + 14,
        y: state.hero.y,
        hp: 1,
        maxHp: 1,
        dmg: 0,
        spd: 0,
        atkCd: 99,
        xp: 0,
        gold: 0,
        boss: false,
        stairTarget: false,
        stairsElite: false,
      }];
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      controls.atk = true;
    });
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.level.stairsEliteSpawned &&
        state.level.stairsKillCount === 2 &&
        state.enemies.some((enemy: any) =>
          enemy.id === state.level.stairsTargetEnemyId && enemy.stairsElite
        );
    });
    const spawnedElite = await page.evaluate(() => {
      const state = (window as any).__game.current;
      (window as any).__touchControls.current.atk = false;
      const elite = state.enemies.find(
        (enemy: any) => enemy.id === state.level.stairsTargetEnemyId,
      );
      return {
        kills: state.level.stairsKillCount,
        goal: state.level.stairsKillGoal,
        elite: elite?.stairsElite,
        targetKilled: state.level.stairsTargetKilled,
      };
    });
    assert.deepEqual(spawnedElite, {
      kills: 2, goal: 3, elite: true, targetKilled: false,
    });
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const controls = (window as any).__touchControls.current;
      const elite = state.enemies.find(
        (enemy: any) => enemy.id === state.level.stairsTargetEnemyId,
      );
      state.enemies = [{
        ...elite,
        x: state.hero.x + 14,
        y: state.hero.y,
        hp: 1,
        maxHp: 1,
        dmg: 0,
        spd: 0,
        atkCd: 99,
        xp: 0,
        gold: 0,
      }];
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      controls.atk = true;
    });
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.level.stairsUnlocked &&
        state.level.stairsTargetKilled &&
        state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x] === 2;
    });
    const revealedStairs = await page.evaluate(() => {
      const state = (window as any).__game.current;
      (window as any).__touchControls.current.atk = false;
      return {
        kills: state.level.stairsKillCount,
        goal: state.level.stairsKillGoal,
        targetKilled: state.level.stairsTargetKilled,
        bannerStarted: state.stairsOpenedAtDepth === state.depth &&
          Number.isFinite(Number(state.stairsOpenedAt)),
      };
    });
    assert.deepEqual(revealedStairs, {
      kills: 3, goal: 3, targetKilled: true, bannerStarted: true,
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    await page.waitForFunction(() => Boolean((window as any).__game?.current?.hero));

    const legacyTargetId = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const snapshot = {
        level: structuredClone(state.level),
        enemies: structuredClone(state.enemies),
        lastId: state.lastId,
      };
      (window as any).__stairMigrationSnapshot = snapshot;
      const oldTargetBase = state.enemies.find(
        (enemy: any) => !enemy.elite && !enemy.boss && !enemy.puzzleElite,
      );
      const spawn = state.level.stairTargetSpawn;
      const oldTarget = {
        ...oldTargetBase,
        id: state.lastId++,
        x: spawn.x * 16 + 8,
        y: spawn.y * 16 + 8,
        stairTarget: true,
        stairsElite: false,
      };
      state.enemies.push(oldTarget);
      state.level.stairsEliteRequired = undefined;
      state.level.stairsEliteSpawned = undefined;
      state.level.stairsTargetEnemyId = oldTarget.id;
      state.level.stairsTargetKind = oldTarget.kind;
      state.level.stairsTargetKilled = false;
      state.level.stairsKillCount = 1;
      return oldTarget.id;
    });
    await page.waitForFunction((oldId) => {
      const state = (window as any).__game.current;
      return state.level.stairsEliteRequired === true &&
        !state.enemies.some((enemy: any) => enemy.id === oldId) &&
        state.level.stairsKillCount === 1;
    }, legacyTargetId);
    const migratedFloor = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const result = {
        eliteRequired: state.level.stairsEliteRequired,
        eliteSpawned: state.level.stairsEliteSpawned,
        targetKilled: state.level.stairsTargetKilled,
        killCount: state.level.stairsKillCount,
      };
      const snapshot = (window as any).__stairMigrationSnapshot;
      state.level = snapshot.level;
      state.enemies = snapshot.enemies;
      state.lastId = snapshot.lastId;
      state.savePending = true;
      delete (window as any).__stairMigrationSnapshot;
      return result;
    });
    assert.deepEqual(migratedFloor, {
      eliteRequired: true,
      eliteSpawned: false,
      targetKilled: false,
      killCount: 1,
    }, "continuing an older floor keeps its kill count and moves the Elite to the final slot");

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.seed = 1;
      // D4 still has its rune gate in catalog 5. Catalog 6 replaces that
      // floor with the relic-seal antechamber and keeps the guaranteed key on D2.
      state.mapCatalogVersion = 5;
      const save = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
      save.mapCatalogVersion = 5;
      save.bossStage = "normal";
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(save));
    });
    for (const targetDepth of [2, 4]) {
      await page.evaluate((depth) => {
        const state = (window as any).__game.current;
        const heroTileX = Math.floor(state.hero.x / 16);
        const heroTileY = Math.floor(state.hero.y / 16);
        state.depth = depth - 1;
        state.enemies = [];
        state.bossAlive = false;
        state.travelArrivalIndex = -1;
        state.level.tiles[heroTileY * state.level.w + heroTileX] = 2;
        const controls = (window as any).__touchControls.current;
        controls.mx = 0;
        controls.my = 0;
      }, targetDepth);
      await page.waitForFunction(
        (depth) => (window as any).__game.current.depth === depth,
        targetDepth,
      );
      const generatedGateCount = await page.evaluate(
        () => {
          const gate = (window as any).__game.current.level.gates[0];
          const state = (window as any).__game.current;
          return gate
            ? {
                runeCount: gate.runeIndices.length,
                tile: state.level.tiles[gate.gateIndex],
                chest: state.level.tiles[gate.rewardIndex],
                eliteRequired: state.level.stairsEliteRequired,
                chamberEnemies: state.enemies.filter((enemy: any) =>
                  gate.guardianChamber?.tileIndices.includes(
                    Math.floor(enemy.y / 16) * state.level.w + Math.floor(enemy.x / 16),
                  ),
                ).length,
              }
            : null;
        },
      );
      assert.deepEqual(
        generatedGateCount,
        {
          runeCount: 3,
          tile: GATE_CLOSED,
          chest: 8,
          eliteRequired: false,
          chamberEnemies: 0,
        },
        `generated crypt depth ${targetDepth} should show a chest behind the closed gate without chamber enemies`,
      );
    }

    let earlySetup = await prepareGuardianChamber(
      page,
      2,
      GATE_CLOSED,
    );
    await activatePuzzleRunes(page, [earlySetup.runeIndices[0]]);
    const partialSave = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "{}"),
    );
    assert.equal(partialSave.puzzleProgress["2"], 1);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    await page.waitForFunction(() => Boolean((window as any).__game.current?.hero));
    const partialRestore = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        seed: state.seed,
        progress: state.level.gates[0]?.progress,
      };
    });
    assert.deepEqual(partialRestore, {
      depth: 2,
      seed: partialSave.seed,
      progress: 1,
    }, "continuing should restore partial rune progress on the same generated floor");
    earlySetup = await prepareGuardianChamber(page, 2, GATE_CLOSED);
    await page.evaluate(({ runeIndex }) => {
      const state = (window as any).__game.current;
      const controls = (window as any).__touchControls.current;
      state.hero.x = (runeIndex % state.level.w) * 16 + 8;
      state.hero.y = Math.floor(runeIndex / state.level.w) * 16 + 8;
      controls.atk = true;
    }, { runeIndex: earlySetup.runeIndices[1] });
    await page.waitForFunction(
      () => (window as any).__game.current.msg === "WRONG RUNE — ORDER RESET",
    );
    const resetProgress = await page.evaluate(() => {
      const state = (window as any).__game.current;
      (window as any).__touchControls.current.atk = false;
      return state.level.gates[0].progress;
    });
    assert.equal(resetProgress, 0, "choosing a rune out of order should reset the sequence");
    await delay(400);
    await page.evaluate(({ runeIndex }) => {
      const state = (window as any).__game.current;
      state.hero.x = (runeIndex % state.level.w) * 16 + 8;
      state.hero.y = Math.floor(runeIndex / state.level.w) * 16 + 8;
      (window as any).__touchControls.current.atk = true;
    }, { runeIndex: earlySetup.runeIndices[0] });
    await page.waitForFunction(
      () => (window as any).__game.current.level.gates[0].progress === 1,
    );
    await delay(500);
    const heldProgress = await page.evaluate(() =>
      (window as any).__game.current.level.gates[0].progress,
    );
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    assert.equal(heldProgress, 1, "holding attack should not repeat a rune or reset the sequence");
    await delay(400);
    await activatePuzzleRunes(page, earlySetup.runeIndices.slice(1), 1);
    const earlyPuzzleState = await page.evaluate(() => {
      const state = (window as any).__game.current;
      (window as any).__touchControls.current.atk = false;
      return {
        depth: state.depth,
        guardians: state.enemies.filter((enemy: any) => enemy.guardian).length,
        puzzleElites: state.enemies.filter((enemy: any) => enemy.puzzleElite).length,
        chest: state.level.tiles[state.level.gates[0].rewardIndex],
        relicAmount: state.loot.find((loot: any) => loot.kind === "relic")?.amount,
      };
    });
    assert.deepEqual(earlyPuzzleState, {
      depth: 2, guardians: 0, puzzleElites: 0, chest: 8, relicAmount: 35,
    }, "solving the rune puzzle opens the gate to its already-visible chest without spawning the trap");

    const setup = await prepareGuardianChamber(
      page,
      6,
      GATE_CLOSED,
    );

    await page.evaluate(() => { (window as any).__touchControls.current.mx = 1; });
    await delay(900);
    const stoppedAt = await page.evaluate(() => (window as any).__game.current.hero.x);
    assert.ok(stoppedAt > setup.startX, "hero should approach the gate");
    assert.ok(stoppedAt < setup.gateX * 16, "hero should remain before the closed gate");

    await page.evaluate(() => { (window as any).__touchControls.current.mx = 0; });
    await activatePuzzleRunes(page, setup.runeIndices);
    const opened = await page.evaluate(({ gateIndex }) => {
      const state = (window as any).__game.current;
      return {
        gate: state.level.tiles[gateIndex],
        chest: state.level.tiles[state.level.gates[0].rewardIndex],
        runes: state.level.gates[0].runeIndices.map((index: number) => state.level.tiles[index]),
        progress: state.level.gates[0].progress,
        solved: state.solvedPuzzles,
      };
    }, setup);
    assert.equal(opened.gate, GATE_OPEN);
    assert.equal(opened.chest, 8, "solving the rune puzzle should open the gate to the visible chest");
    assert.deepEqual(opened.runes, [RUNE_SUN, RUNE_EYE, RUNE_MOON]);
    assert.equal(opened.progress, 3);
    assert.ok(opened.solved.includes(6));
    assert.equal(GATE_CLOSED, 13);
    const gateReward = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      const reward = state.loot.find((loot: any) => loot.kind === "relic");
      return {
        reward,
        rewardTile: reward
          ? Math.floor(reward.y / 16) * state.level.w + Math.floor(reward.x / 16)
          : -1,
        rewardIndex: gate.rewardIndex,
        chamberTiles: gate.guardianChamber.tileIndices,
      };
    });
    assert.ok(gateReward.reward, "opening an optional gate should reveal its relic reward");
    assert.notEqual(gateReward.rewardTile, gateReward.rewardIndex);
    assert.ok(gateReward.chamberTiles.includes(gateReward.rewardTile));
    assert.equal(gateReward.reward.amount, 55);
    const safeChamber = await page.evaluate(({ rewardIndex }) => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      const chestX = rewardIndex % state.level.w;
      const chestY = Math.floor(rewardIndex / state.level.w);
      const farthest = gate.guardianChamber.tileIndices
        .filter((index: number) => index !== rewardIndex)
        .sort((a: number, b: number) => {
          const ax = a % state.level.w;
          const ay = Math.floor(a / state.level.w);
          const bx = b % state.level.w;
          const by = Math.floor(b / state.level.w);
          return Math.hypot(bx - chestX, by - chestY) - Math.hypot(ax - chestX, ay - chestY);
        })[0];
      state.hero.x = (farthest % state.level.w) * 16 + 8;
      state.hero.y = Math.floor(farthest / state.level.w) * 16 + 8;
      const controls = (window as any).__touchControls.current;
      controls.mx = 0;
      controls.my = 0;
      return {
        gate: state.level.tiles[gate.gateIndex],
        started: gate.chestTrapStarted ?? false,
        elites: state.enemies.filter((enemy: any) => enemy.puzzleElite).length,
        distance: Math.hypot(
          state.hero.x - (chestX * 16 + 8),
          state.hero.y - (chestY * 16 + 8),
        ),
      };
    }, setup);
    assert.equal(safeChamber.gate, GATE_OPEN, "the player can enter before the trap is triggered");
    assert.equal(safeChamber.started, false);
    assert.equal(safeChamber.elites, 0, "the chest chamber is clear until the chest is opened");
    assert.ok(safeChamber.distance > 24);

    await page.evaluate(({ gateClosed }) => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      const chamberTiles = gate.guardianChamber.tileIndices.filter(
        (index: number) => index !== gate.rewardIndex,
      );
      gate.chestTrapStarted = true;
      gate.chestTrapCleared = false;
      gate.chestTrapElitesDefeated = 0;
      gate.open = false;
      state.level.tiles[gate.gateIndex] = gateClosed;
      state.enemies = chamberTiles.slice(0, 2).map((index: number, ordinal: number) => ({
        id: state.lastId++,
        kind: "skeleton",
        x: (index % state.level.w) * 16 + 8,
        y: Math.floor(index / state.level.w) * 16 + 8,
        hp: 50,
        maxHp: 50,
        dmg: 5,
        spd: 30,
        atkCd: 99,
        hurtT: 0,
        dir: "down",
        xp: 0,
        gold: 0,
        guardian: true,
        guardianChamber: gate.guardianChamber.tileIndices,
        puzzleElite: true,
        puzzleGateIndex: gate.gateIndex,
        puzzleDepth: state.depth,
        ordinal,
      }));
    }, { gateClosed: GATE_CLOSED });
    await delay(120);
    const migratedTrap = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      return {
        started: gate.chestTrapStarted ?? false,
        gateOpen: gate.open,
        gateTile: state.level.tiles[gate.gateIndex],
        chestTile: state.level.tiles[gate.rewardIndex],
        elites: state.enemies.filter((enemy: any) => enemy.puzzleElite).length,
      };
    });
    assert.deepEqual(
      migratedTrap,
      { started: false, gateOpen: true, gateTile: GATE_OPEN, chestTile: 8, elites: 0 },
      "an old proximity-triggered ambush should reset until its closed chest is opened",
    );

    const wanderer = await page.evaluate(({ gateIndex, gateOpen }) => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      const chamber = new Set(gate.guardianChamber.tileIndices);
      const outside = gate.guardianChamber.tileIndices
        .flatMap((index: number) => {
          const x = index % state.level.w;
          const y = Math.floor(index / state.level.w);
          return [
            { x: x - 1, y },
            { x: x + 1, y },
            { x, y: y - 1 },
            { x, y: y + 1 },
          ];
        })
        .find((tile: any) => {
          const index = tile.y * state.level.w + tile.x;
          const type = state.level.tiles[index];
          return !chamber.has(index) && (type === 0 || type === 3 || type === gateOpen);
        });
      if (!outside) return { id: -1, outsideIndex: -1, gateIndex };
      const id = state.lastId++;
      state.enemies.push({
        id,
        kind: "skeleton",
        x: outside.x * 16 + 8,
        y: outside.y * 16 + 8,
        hp: 40,
        maxHp: 40,
        dmg: 0,
        spd: 80,
        atkCd: 99,
        hurtT: 0,
        dir: "down",
        xp: 0,
        gold: 0,
      });
      return { id, outsideIndex: outside.y * state.level.w + outside.x, gateIndex };
    }, { gateIndex: setup.gateIndex, gateOpen: GATE_OPEN });
    assert.ok(wanderer.outsideIndex >= 0, "the puzzle chamber should have a connected approach tile");
    await delay(700);
    const blockedWanderer = await page.evaluate(({ id, gateIndex }) => {
      const state = (window as any).__game.current;
      const enemy = state.enemies.find((candidate: any) => candidate.id === id);
      const chamber = state.level.gates[0].guardianChamber.tileIndices;
      const tile = enemy
        ? Math.floor(enemy.y / 16) * state.level.w + Math.floor(enemy.x / 16)
        : -1;
      (window as any).__touchControls.current.atk = false;
      return {
        inside: chamber.includes(tile),
        tile,
        gate: state.level.tiles[gateIndex],
      };
    }, { id: wanderer.id, gateIndex: setup.gateIndex });
    assert.ok(!blockedWanderer.inside, "ordinary monsters must not wander into the chest chamber");
    await page.evaluate(() => { (window as any).__game.current.enemies = []; });

    await page.evaluate(({ rewardIndex }) => {
      const state = (window as any).__game.current;
      state.hero.x = (rewardIndex % state.level.w) * 16 + 8;
      state.hero.y = Math.floor(rewardIndex / state.level.w) * 16 + 8;
      state.hero.xp = 0;
      state.hero.nextXp = 999999;
      state.hero.pending = 0;
      state.hero.perkChoices = [];
      const controls = (window as any).__touchControls.current;
      controls.mx = 0;
      controls.my = 0;
    }, setup);
    await page.waitForFunction(
      ({ rewardIndex }) => {
        const state = (window as any).__game.current;
        return state.level.tiles[rewardIndex] === 9 &&
          state.level.gates[0].chestTrapStarted;
      },
      setup,
    );
    const trap = await page.evaluate(({ gateIndex, rewardIndex }) => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      const elites = state.enemies.filter(
        (enemy: any) => enemy.puzzleElite && enemy.puzzleGateIndex === gateIndex,
      );
      state.hero.xp = 0;
      state.hero.nextXp = 999999;
      state.hero.pending = 0;
      state.hero.perkChoices = [];
      for (const enemy of elites) {
        enemy.spd = 0;
        enemy.dmg = 0;
        enemy.atkCd = 99;
      }
      return {
        gate: state.level.tiles[gateIndex],
        chest: state.level.tiles[rewardIndex],
        started: gate.chestTrapStarted,
        defeated: gate.chestTrapElitesDefeated,
        count: elites.length,
        allElite: elites.every((enemy: any) => Boolean(enemy.elite)),
        allInside: elites.every((enemy: any) =>
          enemy.guardianChamber.includes(
            Math.floor(enemy.y / 16) * state.level.w + Math.floor(enemy.x / 16),
          ),
        ),
      };
    }, { gateIndex: setup.gateIndex, rewardIndex: setup.rewardIndex });
    assert.equal(trap.gate, GATE_CLOSED, "the gate closes after the chest is opened");
    assert.equal(trap.chest, 9, "the chest opens before the elite trap begins");
    assert.equal(trap.started, true);
    assert.equal(trap.defeated, 0);
    assert.equal(trap.count, 2, "the chest spawns exactly two elite enemies");
    assert.equal(trap.allElite, true);
    assert.equal(trap.allInside, true, "both elites remain confined to the chamber");
    assert.equal(gateReward.reward.amount, 55, "the trap does not change relic rewards");

    for (let index = 0; index < 2; index += 1) {
      const nextEliteId = await page.evaluate(({ gateIndex }) =>
        (window as any).__game.current.enemies.find(
          (enemy: any) =>
            enemy.hp > 0 &&
            enemy.puzzleElite &&
            !enemy.stairKillCounted &&
            enemy.puzzleGateIndex === gateIndex,
        )?.id,
      { gateIndex: setup.gateIndex });
      assert.ok(nextEliteId, `trap elite ${index + 1} should still be alive`);
      const beforeAttack = await page.evaluate(({ id }) => {
        const state = (window as any).__game.current;
        const enemy = state.enemies.find((candidate: any) => candidate.id === id);
        return { id: enemy?.id, hp: enemy?.hp, killed: enemy?.stairKillCounted ?? false };
      }, { id: nextEliteId });
      await page.evaluate(({ id }) => {
        const state = (window as any).__game.current;
        const enemy = state.enemies.find((candidate: any) => candidate.id === id);
        const enemyX = Math.floor(enemy.x / 16);
        const enemyY = Math.floor(enemy.y / 16);
        const neighbors = [
          { x: enemyX - 1, y: enemyY, dir: "right" },
          { x: enemyX + 1, y: enemyY, dir: "left" },
          { x: enemyX, y: enemyY - 1, dir: "down" },
          { x: enemyX, y: enemyY + 1, dir: "up" },
        ];
        const heroTile = neighbors.find((tile: any) =>
          enemy.guardianChamber.includes(tile.y * state.level.w + tile.x) &&
          (state.level.tiles[tile.y * state.level.w + tile.x] === 0 ||
            state.level.tiles[tile.y * state.level.w + tile.x] === 3),
        )!;
        state.hero.x = heroTile.x * 16 + 8;
        state.hero.y = heroTile.y * 16 + 8;
        state.hero.dir = heroTile.dir;
        state.hero.atkCd = 0;
        enemy.hp = 1;
        enemy.stairKillCounted = false;
        const controls = (window as any).__touchControls.current;
        controls.atk = true;
        controls.mx = 0;
        controls.my = 0;
      }, { id: nextEliteId });
      await delay(450);
      const attackResult = await page.evaluate(({ id }) => {
        const state = (window as any).__game.current;
        const enemy = state.enemies.find((candidate: any) => candidate.id === id);
        return {
          defeated: state.level.gates[0].chestTrapElitesDefeated,
          hp: enemy?.hp ?? 0,
          killed: enemy?.stairKillCounted ?? true,
          attackCooldown: state.hero.atkCd,
          attacking: state.hero.attacking,
          message: state.msg,
        };
      }, { id: nextEliteId });
      assert.equal(
        attackResult.defeated,
        index + 1,
        `basic attack should defeat trap elite ${index + 1}: ` +
          `${JSON.stringify({ beforeAttack, attackResult })}`,
      );
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      if (index === 0) {
        const afterOne = await page.evaluate(({ gateIndex }) => {
          const state = (window as any).__game.current;
          return {
            gate: state.level.tiles[gateIndex],
            cleared: state.level.gates[0].chestTrapCleared ?? false,
        defeated: state.level.gates[0].chestTrapElitesDefeated,
        alive: state.enemies
          .filter((enemy: any) => enemy.puzzleElite)
          .filter((enemy: any) => enemy.hp > 0 && !enemy.stairKillCounted).length,
          };
        }, { gateIndex: setup.gateIndex });
        assert.equal(afterOne.gate, GATE_CLOSED, "one elite is not enough to reopen the gate");
        assert.equal(afterOne.cleared, false);
      assert.equal(afterOne.defeated, 1);
      assert.equal(afterOne.alive, 1, "one elite should remain after the first defeat");
      }
      await delay(400);
    }
    const trapCleared = await page.evaluate(({ gateIndex, rewardIndex }) => {
      const state = (window as any).__game.current;
      const gate = state.level.gates[0];
      return {
        gate: state.level.tiles[gateIndex],
        chest: state.level.tiles[rewardIndex],
        cleared: gate.chestTrapCleared,
        defeated: gate.chestTrapElitesDefeated,
        bossAlive: state.bossAlive,
        stairsTile: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        openChestCount: state.level.tiles.filter((tile: number) => tile === 9).length,
      };
    }, { gateIndex: setup.gateIndex, rewardIndex: setup.rewardIndex });
    assert.equal(trapCleared.gate, GATE_OPEN, "the gate reopens only after both elites are defeated");
    assert.equal(trapCleared.chest, 9);
    assert.equal(trapCleared.cleared, true);
    assert.equal(trapCleared.defeated, 2);
    assert.equal(trapCleared.bossAlive, false);
    assert.equal(trapCleared.stairsTile, setup.stairsTile);
    assert.equal(trapCleared.openChestCount, 1, "the opened chest remains in the chamber");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
      (window as any).__touchControls.current.mx = 0;
      (window as any).__touchControls.current.my = 0;
    }, { x: gateReward.reward.x, y: gateReward.reward.y });
    await page.waitForFunction(() =>
      (window as any).__game.current.claimedPuzzleRewards.includes(6),
    );
    const savedPuzzle = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1") ?? "{}"),
    );
    const savedFloor = savedPuzzle.floors?.[
      floorSnapshotKey(
        savedPuzzle.depth,
        savedPuzzle.mapCatalogVersion,
        savedPuzzle.bossStage ?? "normal",
      )
    ];
    assert.equal(
      isValidFloorSnapshot(savedFloor, {
        playerPosition: savedPuzzle.heroPosition,
        validatePlayerPosition: true,
      }),
      true,
      "the solved puzzle floor and player position should remain valid snapshots",
    );
    assert.ok(savedPuzzle.solvedPuzzles.includes(6), "solving a puzzle should persist its depth");
    assert.equal(typeof savedPuzzle.seed, "number", "continue should retain the generated level seed");
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "CONTINUE" }).click();
    await page.waitForFunction(() => Boolean((window as any).__game.current?.hero));
    const restored = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        seed: state.seed,
        gate: state.level.tiles[state.level.gates[0].gateIndex],
        open: state.level.gates[0].open,
        progress: state.level.gates[0].progress,
        chestTile: state.level.tiles[state.level.gates[0].rewardIndex],
        trapStarted: state.level.gates[0].chestTrapStarted,
        trapCleared: state.level.gates[0].chestTrapCleared,
        trapDefeated: state.level.gates[0].chestTrapElitesDefeated,
        trapElitePresent: state.enemies.some((enemy: any) => enemy.puzzleElite),
        relicPending: state.loot.some((loot: any) => loot.kind === "relic"),
        rewardClaimed: state.claimedPuzzleRewards.includes(6),
        guardianPresent: state.enemies.some((enemy: any) => enemy.guardian),
      };
    });
    assert.equal(restored.depth, 6);
    assert.equal(restored.seed, savedPuzzle.seed);
    assert.equal(restored.gate, GATE_OPEN);
    assert.equal(restored.open, true);
    assert.equal(restored.progress, 3);
    assert.equal(restored.chestTile, 9, "the opened puzzle chest should stay open after continue");
    assert.equal(restored.trapStarted, true);
    assert.equal(restored.trapCleared, true);
    assert.equal(restored.trapDefeated, 2);
    assert.equal(restored.trapElitePresent, false, "cleared elites should not respawn after continue");
    assert.equal(restored.relicPending, false);
    assert.equal(restored.rewardClaimed, true, "collected puzzle relics should stay collected after continue");
    assert.equal(restored.guardianPresent, false, "a defeated guardian should stay defeated");
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
