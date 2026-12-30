import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import {
  CURRENT_MAP_CATALOG_VERSION,
  STATIC_WORLD_SEED,
  STAIRS_UP,
} from "./floorHistory";
import { ASHFEN_HUB_SAVE_VERSION } from "./ashfenVillage";
import { GATE_CLOSED } from "./dungeonGates";
import { enterD1FromAshfen } from "./ashfenWalkableVillageTestUtils";
import { ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION } from "./ashfenWalkableVillage";
import { malakarDepthForMapCatalog } from "./bossLevels";
import { floorSnapshotKey } from "./bossFloorFlow";
import { SAVE_KEY } from "./saveGame";

async function startServer() {
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const port = (listener.address() as { port: number }).port;
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  const server = spawn("pnpm", ["exec", "vite", "--config", "vite.config.ts", "--host", "127.0.0.1"], {
    env: { ...process.env, PORT: String(port), BASE_PATH: "/" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  server.stdout.on("data", (chunk) => logs += chunk);
  server.stderr.on("data", (chunk) => logs += chunk);
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(logs);
    try {
      if ((await fetch(url)).ok) return { server, url };
    } catch { /* server starting */ }
    await delay(100);
  }
  server.kill();
  throw new Error(`Server did not start: ${logs}`);
}

async function useStairs(page: Page, upstairs: boolean) {
  if (!upstairs) {
    const pit = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const record = state.level.teleportPit;
      if (!record) return null;
      return {
        x: record.x,
        y: record.y,
        width: record.width,
        height: record.height,
        destinationDepth: record.destinationDepth,
        requiresRelic: record.requiresRelic,
      };
    });
    if (pit) {
      await page.evaluate((record) => {
        const state = (window as any).__game.current;
        state.level.stairsUnlocked = true;
        if (record.requiresRelic) state.ancientRelics = Math.max(1, state.ancientRelics);
        state.hero.x = (record.x + record.width / 2) * 16;
        state.hero.y = (record.y + record.height / 2) * 16;
        state.hero.atkCd = 0;
      }, pit);
      await page.waitForFunction(() => (window as any).__game.current.nearbyTeleportPit);

      const pressAction = async () => {
        await page.evaluate(() => {
          (window as any).__game.current.hero.atkCd = 0;
          (window as any).__touchControls.current.atk = true;
        });
        await delay(80);
        await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
        await delay(400);
      };

      if (pit.requiresRelic) {
        await pressAction();
        await page.waitForFunction(
          () => (window as any).__game.current.msg === "A SEALED PIT. THE RUNES WANT A RELIC.",
        );
      }
      await pressAction();
      await page.waitForFunction(() => (window as any).__game.current.level.teleportPit?.open);
      await pressAction();
      await page.waitForFunction(
        (target) => (window as any).__game.current.depth === target,
        pit.destinationDepth,
      );
      return;
    }
  }

  const depth = await page.evaluate((up) => {
    const state = (window as any).__game.current;
    const position = up ? state.level.spawn : state.level.stairs;
    state.hero.x = position.x * 16 + 8;
    state.hero.y = position.y * 16 + 8;
    if (!up) {
      state.level.stairsKillCount = state.level.stairsKillGoal;
      state.level.stairsTargetKilled = true;
      state.level.stairsUnlocked = true;
      state.level.tiles[position.y * state.level.w + position.x] = 2;
      if (state.depth === 4 && state.mapCatalogVersion >= 7) {
        state.ashfenQuests = {
          ...state.ashfenQuests,
          malakarDefeated: true,
        };
      }
    }
    // A walk-off/walk-on is represented explicitly for controlled setup.
    state.travelArrivalIndex = -1;
    return state.depth;
  }, upstairs);
  const targetDepth = depth + (upstairs ? -1 : 1);
  const returnsToVillage =
    !upstairs && depth === 4 && targetDepth === 5;
  await page.waitForFunction((target) => {
    const state = (window as any).__game.current;
    return state.depth === target ||
      (target === 5 && state.depth === 4 && state.walkableVillage && state.villageOpen);
  }, targetDepth);

  const arrivedAtVillage = returnsToVillage && await page.evaluate(() => {
    const state = (window as any).__game.current;
    return state.depth === 4 && state.walkableVillage && state.villageOpen;
  });
  if (arrivedAtVillage) {
    const arrival = page.getByTestId("ashfen-arrival");
    if (await arrival.count()) {
      await arrival.waitFor({ state: "visible" });
      await arrival.click();
      await arrival.waitFor({ state: "hidden" });
    }
    await page.evaluate((nextDepth) => {
      const state = (window as any).__game.current;
      state.villageArrivalT = 0;
      state.villageConversationOpen = false;
      state.villagePromptOpen = false;
      state.villageNextDepth = nextDepth;
      state.elderSpokenTo = true;
      state.classChosen = true;
      state.ashfenQuests = {
        ...state.ashfenQuests,
        malakarDefeated: true,
        // The south road opens only after the Warden's Ghost explains the Wilds.
        wildsBriefingHeard: true,
      };
      state.hero.x = 192;
      state.hero.y = 91.7;
    }, targetDepth);
    await page.waitForFunction(() =>
      (window as any).__game.current.nearbyVillageTarget === "bellTower",
    );
    await page.getByRole("button", { name: "Enter bell tower" }).click();
    await page.waitForFunction(() => (window as any).__game.current.villagePromptOpen);
    await page.getByTestId("village-enter-crypt").click();
    await page.waitForFunction((target) => (window as any).__game.current.depth === target, targetDepth);
  }
}

test("new eight-floor layouts repeat, while legacy saves retain all ten floors", { timeout: 90_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
        music: false, sfx: false, storyIntro: false,
      })),
    );
    await page.goto(url);
    const runs: unknown[][] = [];
    for (let run = 0; run < 3; run++) {
      if (run === 2) {
        // Legacy fixed-seed runs cannot be detected by seed alone. They must
        // keep the old catalog on both saved and not-yet-visited floors.
        await page.reload(); // Stop the live run before replacing its save.
        await page.evaluate(() => {
          const saved = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
          delete saved.mapCatalogVersion;
          delete saved.heroPosition;
          delete saved.villageHubVersion;
          delete saved.villageOpen;
          delete saved.villageNextDepth;
          delete saved.villageVictoryPending;
          delete saved.villageBlessingPending;
          delete saved.villageMerchantStock;
          delete saved.ashfenQuests;
          delete saved.tomasPositions;
          saved.depth = saved.deepestDepth = 1;
          saved.floors = {};
          saved.malakarGateOpen = false;
          localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(saved));
        });
      }
      if (run) await page.reload();
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: run === 2 ? /CONTINUE/ : "NEW GAME" }).click();
      if (run !== 2) {
        await enterD1FromAshfen(page);
      }
      const maxDepth = run === 2 ? 10 : 8;
      const maps: unknown[] = [];
      for (let depth = 1; depth <= maxDepth; depth++) {
        const floor = await page.evaluate((currentMapCatalogVersion) => {
          const state = (window as any).__game.current;
          const malakarDepth = state.mapCatalogVersion >= currentMapCatalogVersion
            ? 4
            : state.mapCatalogVersion >= 4 ? 5 : 6;
          const bossAlive = state.bossAlive;
          const enemyKinds = state.enemies.map((enemy: any) => enemy.kind).sort();
          const targetEnemy = state.enemies.find(
            (enemy: any) => enemy.id === state.level.stairsTargetEnemyId,
          );
          const puzzleChamberEnemyCount = state.enemies.filter((enemy: any) => {
            const tile = Math.floor(enemy.y / 16) * state.level.w + Math.floor(enemy.x / 16);
            return state.level.gates.some((gate: any) =>
              gate.guardianChamber?.tileIndices.includes(tile),
            );
          }).length;
          const bossRoom = state.level.bossRoom ?? null;
          const bossRoomEnemyKinds = bossRoom
            ? state.enemies.filter((enemy: any) => {
                const x = Math.floor(enemy.x / 16);
                const y = Math.floor(enemy.y / 16);
                return x > bossRoom.x && x < bossRoom.x + bossRoom.w - 1 &&
                  y > bossRoom.y && y < bossRoom.y + bossRoom.h - 1;
              }).map((enemy: any) => enemy.kind).sort()
            : [];
          state.enemies = [];
          state.bossAlive = false;
          const {
            w, h, spawn, stairs, tiles, scenery, gates, landmarks,
            stairsKillGoal, stairsKillCount, stairsUnlocked,
            stairTargetSpawn, stairsTargetEnemyId, stairsTargetKind, stairsTargetKilled,
            stairsEliteRequired, stairsEliteSpawned,
          } = state.level;
          const result = {
            w, h, spawn, stairs, tiles: Array.from(tiles), scenery: Array.from(scenery), gates, landmarks,
            stairsKillGoal, stairsKillCount, stairsUnlocked,
            stairTargetSpawn, stairsTargetEnemyId, stairsTargetKind, stairsTargetKilled,
            stairsEliteRequired, stairsEliteSpawned,
            targetEnemyElite: targetEnemy?.elite ?? null,
            puzzleChamberEnemyCount,
            bossRoom,
            bossDoor: state.level.bossDoor ?? null,
            teleportPit: state.level.teleportPit ?? null,
            bossStage: state.bossStage,
            enemyKinds,
            bossRoomGateTile: bossRoom ? tiles[bossRoom.gateIndex] : null,
            bossRoomEnemyKinds,
            seed: state.seed, bossAlive, mapCatalogVersion: state.mapCatalogVersion,
          };
          // This layout-only test skips combat, including the relic seal.
          if (state.depth === malakarDepth) {
            state.malakarGateOpen = true;
            if (bossRoom) tiles[bossRoom.gateIndex] = 0;
            tiles[stairs.y * w + stairs.x] = 2;
          }
          return result;
        }, CURRENT_MAP_CATALOG_VERSION);
        assert.equal(floor.seed, STATIC_WORLD_SEED);
        assert.equal(floor.mapCatalogVersion, run === 2 ? 0 : CURRENT_MAP_CATALOG_VERSION);
        assert.equal(floor.landmarks, undefined, `D${depth} keeps the ground clean`);
        if (floor.mapCatalogVersion >= 7 && (depth === 3 || depth === 7)) {
          const expectedPit = depth === 3
            ? { width: 4, height: 2, style: "crypt", destinationDepth: 4, requiresRelic: true }
            : { width: 4, height: 2, style: "wilds", destinationDepth: 8, requiresRelic: false };
          assert.deepEqual(
            Object.fromEntries(Object.keys(expectedPit).map((key) => [
              key,
              floor.teleportPit?.[key],
            ])),
            expectedPit,
            `D${depth} has its versioned boss teleport pit`,
          );
          assert.equal(
            floor.tiles[floor.stairs.y * floor.w + floor.stairs.x],
            0,
            `D${depth} has no down stair beneath its pit`,
          );
          assert.equal(
            floor.tiles.filter((tile: number) => tile === 2).length,
            0,
            `D${depth} has no remaining down-stair tile`,
          );
        }
        assert.ok(!floor.scenery.some((kind) => Number(kind) >= 10), `D${depth} has no landmark ground marks`);
        const grandfatheredLegacyFloor = run === 2 && depth === 1;
        const pureBossDepth = run !== 2 && (depth === 4 || depth === 8);
        assert.equal(
          floor.stairsKillGoal,
          grandfatheredLegacyFloor || pureBossDepth
            ? 0
            : Math.min(7, 3 + Math.floor((depth - 1) / 2)),
        );
        assert.equal(floor.stairsKillCount, 0);
        assert.equal(floor.stairsUnlocked, grandfatheredLegacyFloor || pureBossDepth);
        if (pureBossDepth) {
          if (floor.mapCatalogVersion >= 7) {
            assert.equal(floor.bossStage, "arena");
            assert.equal(floor.bossAlive, true);
            assert.deepEqual(floor.enemyKinds, [depth === 4 ? "malakar" : "thornlord"]);
            assert.equal(floor.tiles.filter((tile: number) => tile === 5).length, 0);
            assert.equal(floor.bossDoor, null);
          } else {
            assert.equal(floor.bossStage, "antechamber");
            assert.equal(floor.bossAlive, false);
            assert.deepEqual(floor.enemyKinds, [], `D${depth} ante-chamber stays safe`);
            assert.equal(floor.tiles.filter((tile: number) => tile === 5).length, 1);
            assert.ok(floor.bossDoor);
          }
          assert.equal(floor.stairTargetSpawn, undefined);
        } else {
          assert.ok(floor.stairTargetSpawn, `D${depth} should place the stair target in an explorable room`);
          const targetTile =
            floor.stairTargetSpawn.y * floor.w + floor.stairTargetSpawn.x;
          assert.ok(
            floor.tiles[targetTile] === 0 || floor.tiles[targetTile] === 3,
            `D${depth} target room should be walkable`,
          );
        }
        assert.equal(
          floor.puzzleChamberEnemyCount,
          0,
          `D${depth} puzzle chambers should stay empty until the chest is opened`,
        );
        if (run !== 2 && depth === 2) {
          const relicGate = floor.gates[0];
          assert.ok(relicGate, "new runs must generate the pre-Malakar D2 relic gate");
          assert.equal(floor.tiles[relicGate.gateIndex], GATE_CLOSED);
          assert.equal(floor.tiles[relicGate.rewardIndex], 8);
          assert.equal(relicGate.runeIndices.length, 3);
        }
        if (floor.teleportPit || floor.bossRoom || floor.gates?.length) {
          assert.equal(
            floor.stairsEliteRequired,
            false,
            `D${depth} boss, gate, or pit floors keep their existing stair rules`,
          );
        }
        if (floor.stairsEliteRequired && !grandfatheredLegacyFloor) {
          assert.equal(
            floor.stairsTargetKilled,
            false,
            `D${depth} in run ${run} should keep its final Elite pending`,
          );
          assert.equal(floor.stairsEliteSpawned, false);
          assert.equal(
            floor.stairsTargetEnemyId,
            undefined,
            "the stair Elite should wait until the ordinary kill quota is complete",
          );
          assert.ok(floor.stairsTargetKind);
          assert.equal(floor.targetEnemyElite, null);
        } else if (
          !grandfatheredLegacyFloor &&
          !pureBossDepth &&
          floor.stairsTargetEnemyId
        ) {
          assert.equal(floor.stairsTargetKilled, false);
          assert.ok(floor.stairsTargetEnemyId);
          assert.ok(floor.stairsTargetKind);
          assert.equal(
            Boolean(floor.targetEnemyElite),
            depth > 1,
            depth === 1 ? "D1 target must not be elite" : `D${depth} target should be elite`,
          );
        }
        const current = runs[0]?.[depth - 1] as typeof floor | undefined;
        if (current && run !== 2) {
          const expectedTiles = current.tiles.slice();
          if (grandfatheredLegacyFloor) {
            expectedTiles[floor.stairs.y * floor.w + floor.stairs.x] = 2;
          }
          assert.deepEqual(floor.tiles, expectedTiles, `D${depth} must preserve its collision and interactive tiles`);
          assert.deepEqual(floor.gates, current.gates, `D${depth} must not change puzzle safeguards`);
          if (!grandfatheredLegacyFloor) {
            assert.deepEqual(
              floor.stairTargetSpawn,
              current.stairTargetSpawn,
              `D${depth} must put its target in the same cave room on every new run`,
            );
            assert.equal(floor.stairsTargetKind, current.stairsTargetKind);
          }
        }
        const malakarDepth = malakarDepthForMapCatalog(floor.mapCatalogVersion);
        assert.equal(
          floor.bossAlive,
          pureBossDepth || depth === malakarDepth || depth === maxDepth,
          "boss fights are reserved for arena entry on the pure-boss layout",
        );
        if (!pureBossDepth) assert.notDeepEqual(floor.spawn, floor.stairs);
        const expectsDedicatedBossFloor =
          run !== 2 && floor.mapCatalogVersion >= 3 &&
          (depth === malakarDepth || depth === maxDepth);
        assert.equal(Boolean(floor.bossRoom), expectsDedicatedBossFloor);
        if (expectsDedicatedBossFloor) {
          assert.deepEqual(
            [floor.w, floor.h],
            depth === malakarDepth ? [36, 26] : [40, 28],
            `D${depth} uses its own boss-level map, not the regular cave layout`,
          );
          assert.equal(
            floor.bossRoomGateTile,
            pureBossDepth && floor.mapCatalogVersion >= 7 ? 0 : GATE_CLOSED,
          );
          assert.deepEqual(
            floor.bossRoomEnemyKinds,
            [depth === malakarDepth ? "malakar" : "thornlord"],
            `D${depth} arena should contain its boss but no roaming enemies`,
          );
        }
        assert.equal(
          floor.tiles[floor.stairs.y * floor.w + floor.stairs.x],
          pureBossDepth
            ? floor.mapCatalogVersion >= 7 ? 0 : STAIRS_UP
            : expectsDedicatedBossFloor ? 0
              : depth === malakarDepth ? GATE_CLOSED
                : grandfatheredLegacyFloor ? 2 : 0,
          `D${depth} keeps its stair/door state for its current floor type`,
        );
        if (depth > 1) {
          assert.equal(
            floor.tiles[floor.spawn.y * floor.w + floor.spawn.x],
            pureBossDepth && floor.mapCatalogVersion >= 7 ? 0 : STAIRS_UP,
          );
        }
        maps.push(floor);
        if (depth < maxDepth) await useStairs(page, false);
      }
      runs.push(maps);
    }
    assert.deepEqual(runs[0], runs[1], "new games must use the same eight maps");
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("catalog 4 saves still restore Malakar on D5 and Thornlord on D10", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
        music: false, sfx: false, storyIntro: false,
      })),
    );
    await page.goto(url);
    for (const { depth, bossKind } of [
      { depth: 5, bossKind: "malakar" },
      { depth: 10, bossKind: "thornlord" },
    ]) {
      await page.evaluate(({ depth }) => {
        const current = (window as any).__game?.current;
        if (current) current.completed = true;
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
          gold: 75, depth, deepestDepth: depth, seed: 24680,
          heroLevel: 1, xp: 0, nextXp: 100_000, hp: 30, maxHp: 30,
          mp: 10, maxMp: 10, dmg: 6, mapCatalogVersion: 4, savedAt: 1,
        }));
      }, { depth });
      await page.reload();
      await page.getByTestId("title-press-start-button").click();
      await page.getByRole("button", { name: /CONTINUE/ }).click();
      await page.waitForFunction((targetDepth) =>
        (window as any).__game.current?.depth === targetDepth,
      depth);
      const restored = await page.evaluate(() => {
        const state = (window as any).__game.current;
        return {
          version: state.mapCatalogVersion,
          boss: state.enemies.find((enemy: any) => enemy.boss)?.kind ?? null,
          hasBossRoom: Boolean(state.level.bossRoom),
        };
      });
      assert.deepEqual(restored, {
        version: 4,
        boss: bossKind,
        hasBossRoom: true,
      });
    }
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("stairs preserve forgotten gear, enemies, floor changes and resources through return and Continue", { timeout: 90_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ storyIntro: false })),
    );
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    const original = await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.hp = 11;
      state.hero.mp = 2;
      // Keep a wounded enemy but make it stationary while testing navigation.
      state.enemies = state.enemies.slice(0, 1);
      state.enemies[0].hp = 5;
      state.enemies[0].spd = 0;
      state.enemies[0].dmg = 0;
      const defeatedEnemyId = state.lastId++;
      state.enemies.push({ ...state.enemies[0], id: defeatedEnemyId, hp: 0 });
      const reservedStairEliteTile = state.level.stairTargetSpawn
        ? state.level.stairTargetSpawn.y * state.level.w + state.level.stairTargetSpawn.x
        : -1;
      const changedIndex = state.level.tiles.findIndex((tile: number, index: number) =>
        tile === 0 && Math.hypot(index % state.level.w - state.level.stairs.x,
          Math.floor(index / state.level.w) - state.level.stairs.y) > 4 &&
          index !== reservedStairEliteTile);
      state.level.tiles[changedIndex] = 9;
      const x = (changedIndex % state.level.w) * 16 + 8;
      const y = Math.floor(changedIndex / state.level.w) * 16 + 8;
      state.loot.push({
        id: state.lastId++, x, y, kind: "item", amount: 0, bob: 0,
        item: { uid: 90001, name: "Forgotten Sword", base: "Short Sword", slot: "weapon", rarity: "common", atk: 7, def: 0, hp: 0 },
      });
      state.explored[changedIndex] = 1;
      return {
        changedIndex, x, y, enemyId: state.enemies[0].id, defeatedEnemyId,
        stairsIndex: state.level.stairs.y * state.level.w + state.level.stairs.x,
        tiles: Array.from(state.level.tiles),
        scenery: Array.from(state.level.scenery),
        landmarks: state.level.landmarks,
      };
    });
    await useStairs(page, false);
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      state.level.stairsKillCount = state.level.stairsKillGoal;
      state.level.stairsUnlocked = true;
      state.level.stairsTargetKilled = true;
    });
    await delay(350);
    assert.equal(await page.evaluate(() => (window as any).__game.current.depth), 2, "arrival must not bounce upstairs");
    await useStairs(page, true);
    await delay(350);
    const returned = await page.evaluate((index) => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth, tiles: Array.from(state.level.tiles),
        scenery: Array.from(state.level.scenery), landmarks: state.level.landmarks,
        loot: state.loot.filter((loot: any) => loot.item?.uid === 90001).length,
        enemies: state.enemies.map((enemy: any) => ({ id: enemy.id, hp: enemy.hp })),
        explored: state.explored[index], hp: state.hero.hp, mp: state.hero.mp,
        heroPosition: { x: state.hero.x, y: state.hero.y },
      };
    }, original.changedIndex);
    assert.equal(returned.depth, 1, "returning must not bounce downstairs");
    const expectedTiles = original.tiles.slice();
    expectedTiles[original.stairsIndex] = 2;
    assert.deepEqual(
      returned.tiles,
      expectedTiles,
      `D1 tile ${original.changedIndex} should persist away from the reserved Elite spawn`,
    );
    assert.deepEqual(returned.scenery, original.scenery);
    assert.deepEqual(returned.landmarks, original.landmarks);
    assert.equal(returned.loot, 1);
    assert.deepEqual(returned.enemies, [{ id: original.enemyId, hp: 5 }]);
    assert.equal(returned.explored, 1);
    assert.deepEqual({ hp: returned.hp, mp: returned.mp }, { hp: 11, mp: 2 });
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    const continued = await page.evaluate((index) => {
      const state = (window as any).__game.current;
      return {
        heroPosition: { x: state.hero.x, y: state.hero.y },
        tiles: Array.from(state.level.tiles),
        scenery: Array.from(state.level.scenery), landmarks: state.level.landmarks,
        loot: state.loot.filter((loot: any) => loot.item?.uid === 90001).length,
        enemies: state.enemies.map((enemy: any) => ({ id: enemy.id, hp: enemy.hp })),
        explored: state.explored[index],
      };
    }, original.changedIndex);
    assert.deepEqual(continued.heroPosition, returned.heroPosition, "Continue must restore the saved position");
    assert.deepEqual(continued.tiles, expectedTiles, "opened chests and other tile changes must persist");
    assert.deepEqual(continued.scenery, original.scenery);
    assert.deepEqual(continued.landmarks, original.landmarks);
    assert.equal(continued.loot, 1, "ordinary dropped loot must remain on the floor");
    assert.deepEqual(continued.enemies, [{ id: original.enemyId, hp: 5 }], "wounded enemies persist and defeated enemies stay gone");
    assert.equal(continued.explored, 1, "the explored map must persist");
    await page.evaluate(({ x, y }) => {
      const state = (window as any).__game.current;
      state.hero.x = x;
      state.hero.y = y;
    }, original);
    await page.waitForFunction(() => (window as any).__game.current.hero.bag.some((item: any) => item.uid === 90001));
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.equal(await page.evaluate(() => (window as any).__game.current.loot.some((loot: any) => loot.item?.uid === 90001)), false, "claimed loot must not duplicate after reload");
    assert.equal(
      await page.evaluate(({ x, y }) => {
        const hero = (window as any).__game.current.hero;
        return hero.x === x && hero.y === y;
      }, original),
      true,
      "Continue must keep the saved position after collecting a floor drop",
    );
    await useStairs(page, false);
    await useStairs(page, true);
    assert.equal(await page.evaluate(() => (window as any).__game.current.hero.bag.filter((item: any) => item.uid === 90001).length), 1);
    assert.equal(await page.evaluate(() => (window as any).__game.current.loot.some((loot: any) => loot.item?.uid === 90001)), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("a fully cleared floor stays empty after descending, returning upstairs, and Continue", { timeout: 90_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
        music: false, sfx: false, storyIntro: false,
      })),
    );
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);

    const cleared = await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      state.level.stairsKillCount = state.level.stairsKillGoal;
      state.level.stairsUnlocked = true;
      state.level.stairsTargetKilled = true;
      delete state.level.stairsTargetEnemyId;
      delete state.level.stairsTargetKind;
      const stairsIndex = state.level.stairs.y * state.level.w + state.level.stairs.x;
      state.level.tiles[stairsIndex] = 2;
      const exploredIndex = state.level.spawn.y * state.level.w + state.level.spawn.x;
      state.explored[exploredIndex] = 1;
      const chestIndex = state.level.tiles.findIndex((tile: number, index: number) =>
        tile === 0 && index !== stairsIndex && index !== exploredIndex,
      );
      state.level.tiles[chestIndex] = 9;
      const lootIndex = state.level.tiles.findIndex((tile: number, index: number) =>
        tile === 0 && Math.hypot(
          index % state.level.w - state.level.spawn.x,
          Math.floor(index / state.level.w) - state.level.spawn.y,
        ) > 5,
      );
      state.loot = [{
        id: state.lastId++,
        x: (lootIndex % state.level.w) * 16 + 8,
        y: Math.floor(lootIndex / state.level.w) * 16 + 8,
        kind: "gold",
        amount: 7,
        bob: 0,
      }];
      return {
        stairsIndex,
        exploredIndex,
        chestIndex,
        killGoal: state.level.stairsKillGoal,
      };
    });
    await useStairs(page, false);
    await useStairs(page, true);

    const assertClearedFloor = async () => {
      const current = await page.evaluate((indices) => {
        const state = (window as any).__game.current;
        return {
          depth: state.depth,
          enemies: state.enemies.length,
          killCount: state.level.stairsKillCount,
          killGoal: state.level.stairsKillGoal,
          stairsUnlocked: state.level.stairsUnlocked,
          stairsTargetKilled: state.level.stairsTargetKilled,
          chest: state.level.tiles[indices.chestIndex],
          explored: state.explored[indices.exploredIndex],
          loot: state.loot.filter((item: any) => item.amount === 7).length,
        };
      }, cleared);
      assert.deepEqual(current, {
        depth: 1,
        enemies: 0,
        killCount: cleared.killGoal,
        killGoal: cleared.killGoal,
        stairsUnlocked: true,
        stairsTargetKilled: true,
        chest: 9,
        explored: 1,
        loot: 1,
      });
    };
    await assertClearedFloor();

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => (window as any).__game.current?.depth === 1);
    await assertClearedFloor();

    await useStairs(page, false);
    await useStairs(page, true);
    await assertClearedFloor();

    const recoveredKey = floorSnapshotKey(1, CURRENT_MAP_CATALOG_VERSION, "normal");
    await page.evaluate(({ saveKey, snapshotKey }) => {
      const save = JSON.parse(localStorage.getItem(saveKey)!);
      delete save.floors[snapshotKey];
      localStorage.setItem(saveKey, JSON.stringify(save));
    }, { saveKey: SAVE_KEY, snapshotKey: recoveredKey });
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => (window as any).__game.current?.depth === 1);
    const recoveredFloor = await page.evaluate(({ saveKey, snapshotKey }) => {
      const state = (window as any).__game.current;
      const saved = JSON.parse(localStorage.getItem(saveKey)!);
      return {
        enemies: state.enemies.length,
        killCount: state.level.stairsKillCount,
        killGoal: state.level.stairsKillGoal,
        stairsUnlocked: state.level.stairsUnlocked,
        stored: Array.isArray(saved.floors[snapshotKey]?.enemies)
          ? saved.floors[snapshotKey].enemies.length
          : null,
      };
    }, { saveKey: SAVE_KEY, snapshotKey: recoveredKey });
    assert.deepEqual(recoveredFloor, {
      enemies: 0,
      killCount: cleared.killGoal,
      killGoal: cleared.killGoal,
      stairsUnlocked: true,
      stored: 0,
    });

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => (window as any).__game.current?.depth === 1);
    assert.equal(await page.evaluate(() => (window as any).__game.current.enemies.length), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("legacy runs retain their seed and can revisit a defeated Malakar without re-locking the portal", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.goto(url);
    await page.evaluate(() => localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
      gold: 100, depth: 7, seed: 24680, heroLevel: 10, xp: 0, nextXp: 1000,
      hp: 22, mp: 3, maxHp: 84, maxMp: 28, dmg: 24, savedAt: 1,
    })));
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.evaluate(() => { (window as any).__game.current.enemies = []; });
    await useStairs(page, true);
    const previous = await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      return {
        seed: state.seed, depth: state.depth, bossAlive: state.bossAlive,
        exit: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        hp: state.hero.hp, mp: state.hero.mp,
      };
    });
    assert.deepEqual(previous, { seed: 24680, depth: 6, bossAlive: false, exit: 4, hp: 22, mp: 3 });
    await useStairs(page, false);
    assert.equal(await page.evaluate(() => (window as any).__game.current.depth), 7);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("fixed-seed dungeon layouts match their recorded route snapshots", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => typeof (window as any).__generateLevelForTests === "function");
    await page.evaluate("window.__name = (fn) => fn");
    const snapshots = await page.evaluate(() => {
      const generate = (window as any).__generateLevelForTests;
      const cases = [
        [0, 1], [0, 5], [0, 10],
        [5, 1], [5, 4], [5, 6], [5, 10],
        [7, 1], [7, 3], [7, 4], [7, 5], [7, 7], [7, 8],
      ] as const;
      const result: string[] = [];
      for (const [version, depth] of cases) {
        const level = generate(depth, 24680, version, false);
        let hash = 0x811c9dc5;
        const feed = (value: number) => {
          hash ^= value & 0xff;
          hash = Math.imul(hash, 0x01000193) >>> 0;
        };
        feed(level.w); feed(level.h);
        feed(level.spawn.x); feed(level.spawn.y);
        feed(level.stairs.x); feed(level.stairs.y);
        for (const tile of level.tiles) feed(tile);
        for (const tile of level.scenery ?? []) feed(tile);
        result.push(`${version}:${depth}:${level.w}x${level.h}:${hash.toString(16).padStart(8, "0")}`);
      }
      return result;
    });
    assert.deepEqual(snapshots, [
      "0:1:30x23:27eab06e",
      "0:5:38x27:040e7df8",
      "0:10:46x32:f79c8ce6",
      "5:1:30x23:295d7c82",
      "5:4:36x26:54df3a0f",
      "5:6:46x32:00371e01",
      "5:10:40x28:04b04b94",
      "7:1:30x23:295d7c82",
      "7:3:34x25:43363330",
      "7:4:36x26:00629bfc",
      "7:5:44x31:4d4ad78d",
      "7:7:46x32:ca3db5d6",
      "7:8:40x28:cbb8025d",
    ]);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("new Wilds rune routes stay reachable across generated seeds", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => typeof (window as any).__generateLevelForTests === "function");
    await page.evaluate("window.__name = (fn) => fn");
    const result = await page.evaluate(() => {
      const generate = (window as any).__generateLevelForTests;
      const failures: string[] = [];
      let diagnosticMap: string[] | null = null;
      const reachable = (tiles: Uint8Array, width: number, height: number, start: number) => {
        const reached = new Uint8Array(tiles.length);
        if (start < 0 || start >= tiles.length || tiles[start] === 1 || tiles[start] === 13) {
          return reached;
        }
        const queue = [start];
        reached[start] = 1;
        for (let head = 0; head < queue.length; head += 1) {
          const index = queue[head];
          const x = index % width;
          const y = Math.floor(index / width);
          for (const next of [
            y > 0 ? index - width : -1,
            x + 1 < width ? index + 1 : -1,
            y + 1 < height ? index + width : -1,
            x > 0 ? index - 1 : -1,
          ]) {
            if (
              next < 0 ||
              reached[next] ||
              tiles[next] === 1 ||
              tiles[next] === 13
            ) continue;
            reached[next] = 1;
            queue.push(next);
          }
        }
        return reached;
      };

      for (const depth of [5, 6]) {
        for (let seed = 1; seed <= 64; seed += 1) {
          const level = generate(depth, seed, 8, false);
          const gate = level.gates?.[0];
          const label = `D${depth}, seed ${seed}`;
          if (!gate) {
            failures.push(`${label}: no rune route generated`);
            diagnosticMap ??= level.tiles.reduce((rows: string[], tile: number, index: number) => {
              const row = Math.floor(index / level.w);
              rows[row] = (rows[row] ?? "") + (tile === 1 ? "#" : ".");
              return rows;
            }, []);
            continue;
          }
          if (
            gate.runeClueIndices?.length !== 3 ||
            gate.runeClueTexts?.length !== 3 ||
            gate.runeClueRead?.length !== 3
          ) {
            failures.push(`${label}: the three inscription fragments are missing`);
          }
          const start = level.spawn.y * level.w + level.spawn.x;
          const before = reachable(level.tiles, level.w, level.h, start);
          const stairs = level.stairs.y * level.w + level.stairs.x;
          if (!gate.runeIndices.every((index: number) => before[index])) {
            failures.push(`${label}: at least one rune is unreachable from spawn`);
          }
          if (!gate.runeClueIndices?.every((index: number) => before[index])) {
            failures.push(`${label}: an inscription fragment is unreachable from spawn`);
          }
          if (gate.runeClueTexts?.some((text: string, index: number) =>
            !text.includes(["FIRST", "THEN", "LAST"][index]) ||
            !text.includes(String(gate.runeOrder[index]).toUpperCase())
          )) {
            failures.push(`${label}: fragments do not hint the generated rune order`);
          }
          if (gate.runeClueIndices?.some((index: number) =>
            gate.runeIndices.includes(index) ||
            gate.guardianChamber?.tileIndices.includes(index)
          )) {
            failures.push(`${label}: inscriptions overlap a rune or the sealed reward chamber`);
          }
          if (!before[stairs]) {
            failures.push(`${label}: the closed optional gate blocks the main route to the stairs`);
          }
          if (before[gate.rewardIndex]) {
            failures.push(`${label}: reward can be reached before opening the gate`);
          }
          const opened = level.tiles.slice();
          opened[gate.gateIndex] = 14;
          const after = reachable(opened, level.w, level.h, start);
          if (!after[gate.rewardIndex]) {
            failures.push(`${label}: reward is unreachable after opening the gate`);
          }
        }
      }
      return { failures, diagnosticMap };
    });
    assert.deepEqual(result.failures, [], JSON.stringify(result.diagnosticMap, null, 2));
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

// This pre-pit route is intentionally retired: active v5 saves at or before D4
// now migrate to the direct arena; migration coverage is provided below.
test.skip("superseded v5 D4 relic-door route", { timeout: 90_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() =>
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ storyIntro: false })),
    );
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: "NEW GAME" }).click();
    await enterD1FromAshfen(page);
    await page.evaluate(() => {
      // Catalog 5 is the exact four-floor-area format used before pure boss floors.
      const state = (window as any).__game.current;
      state.mapCatalogVersion = 5;
      const saved = JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!);
      saved.mapCatalogVersion = 5;
      saved.bossStage = "normal";
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(saved));
    });

    for (let depth = 1; depth < 4; depth++) {
      await page.evaluate(() => { (window as any).__game.current.enemies = []; });
      await useStairs(page, false);
      if ([2, 4].includes(depth + 1)) {
        const reachable = await page.evaluate((closedTile) => {
          const level = (window as any).__game.current.level;
          const gate = level.gates[0];
          if (!gate) return false;
          const visited = new Set([level.spawn.y * level.w + level.spawn.x]);
          const queue = [...visited];
          for (let head = 0; head < queue.length; head++) {
            const index = queue[head];
            for (const next of [index - level.w, index + level.w, index - 1, index + 1]) {
              if (next < 0 || next >= level.tiles.length || visited.has(next) ||
                  level.tiles[next] === 1 || level.tiles[next] === closedTile) continue;
              visited.add(next);
              queue.push(next);
            }
          }
          return gate.runeIndices.every((index: number) => visited.has(index));
        }, GATE_CLOSED);
        assert.equal(reachable, true, `D${depth + 1} runes must be reachable before unlocking Malakar`);
      }
    }
    const sealed = await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.level.stairsUnlocked = true;
      state.level.stairsKillCount = state.level.stairsKillGoal;
      state.enemies = state.enemies.filter((enemy: any) => enemy.kind === "malakar");
      state.hero.hp = state.hero.maxHp = 10000;
      const room = state.level.bossRoom;
      const gateIndex = room?.gateIndex ?? state.level.stairs.y * state.level.w + state.level.stairs.x;
      const gateX = gateIndex % state.level.w;
      const gateY = Math.floor(gateIndex / state.level.w);
      const outside = { x: gateX, y: gateY };
      if (room && gateX === room.x) outside.x -= 1;
      else if (room && gateX === room.x + room.w - 1) outside.x += 1;
      else if (room && gateY === room.y) outside.y -= 1;
      else if (room && gateY === room.y + room.h - 1) outside.y += 1;
      state.hero.x = outside.x * 16 + 8;
      state.hero.y = outside.y * 16 + 8;
      state.hero.atkCd = 0;
      (window as any).__touchControls.current.atk = true;
      return { x: state.enemies[0].x, y: state.enemies[0].y, hp: state.enemies[0].hp };
    });
    await page.waitForFunction(() => (window as any).__game.current.msg === "FIND RELICS IN D2");
    await delay(500);
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies[0];
      (window as any).__touchControls.current.atk = false;
      return {
        x: boss.x, y: boss.y, hp: boss.hp, relics: state.ancientRelics,
        open: state.malakarGateOpen, shots: state.shots.length,
        gateTile: state.level.tiles[state.level.bossRoom?.gateIndex ?? state.level.stairs.y * state.level.w + state.level.stairs.x],
      };
    }), { ...sealed, relics: 0, open: false, shots: 0, gateTile: GATE_CLOSED });

    // Actual floor travel, not regeneration, returns us to the missed D2 key.
    for (let depth = 4; depth > 2; depth--) await useStairs(page, true);
    const runes = await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.enemies = [];
      return state.level.gates[0].runeIndices as number[];
    });
    for (let index = 0; index < runes.length; index++) {
      await page.evaluate((runeIndex) => {
        const state = (window as any).__game.current;
        state.hero.x = (runeIndex % state.level.w) * 16 + 8;
        state.hero.y = Math.floor(runeIndex / state.level.w) * 16 + 8;
        state.hero.atkCd = 0;
        (window as any).__touchControls.current.atk = true;
      }, runes[index]);
      await page.waitForFunction((progress) =>
        (window as any).__game.current.level.gates[0].progress === progress, index + 1);
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      await delay(100);
    }
    const beforePickup = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const relic = state.loot.find((loot: any) => loot.kind === "relic");
      state.enemies = [];
      state.hero.x = relic.x;
      state.hero.y = relic.y;
      return { gold: state.hero.gold, equip: state.hero.equip, bag: state.hero.bag };
    });
    await page.waitForFunction(() => (window as any).__game.current.ancientRelics === 1);
    const afterPickup = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        gold: state.hero.gold, equip: state.hero.equip, bag: state.hero.bag,
        claimed: state.claimedPuzzleRewards,
        relicDrops: state.loot.filter((loot: any) => loot.kind === "relic").length,
      };
    });
    assert.deepEqual(afterPickup, {
      ...beforePickup, gold: beforePickup.gold + 35, claimed: [2], relicDrops: 0,
    });
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.equal(await page.evaluate(() => (window as any).__game.current.ancientRelics), 1);
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="relic-count"]')?.textContent?.includes("Ancient Relics: 1"));

    for (let depth = 2; depth < 4; depth++) await useStairs(page, false);
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const room = state.level.bossRoom;
      const gateIndex = room?.gateIndex ?? state.level.stairs.y * state.level.w + state.level.stairs.x;
      const gateX = gateIndex % state.level.w;
      const gateY = Math.floor(gateIndex / state.level.w);
      const outside = { x: gateX, y: gateY };
      if (room && gateX === room.x) outside.x -= 1;
      else if (room && gateX === room.x + room.w - 1) outside.x += 1;
      else if (room && gateY === room.y) outside.y -= 1;
      else if (room && gateY === room.y + room.h - 1) outside.y += 1;
      state.hero.x = outside.x * 16 + 8;
      state.hero.y = outside.y * 16 + 8;
      state.hero.atkCd = 0;
      (window as any).__touchControls.current.atk = true;
    });
    await page.waitForFunction(() => (window as any).__game.current.malakarGateOpen);
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        relics: state.ancientRelics, boss: state.bossAlive,
        gateTile: state.level.tiles[state.level.bossRoom?.gateIndex ?? state.level.stairs.y * state.level.w + state.level.stairs.x],
        stairsTile: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        saved: JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")! ).malakarGateOpen,
      };
    }), { relics: 0, boss: true, gateTile: 0, stairsTile: 0, saved: true });
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return { open: state.malakarGateOpen, relics: state.ancientRelics, boss: state.bossAlive };
    }), { open: true, relics: 0, boss: true });
    await useStairs(page, true);
    await useStairs(page, false);
    assert.equal(await page.evaluate(() => (window as any).__game.current.malakarGateOpen), true);
    assert.equal(await page.evaluate(() => (window as any).__game.current.ancientRelics), 0);
    // An open seal doesn't bypass the actual boss fight.
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = state.level.stairs.x * 16 + 8;
      state.hero.y = state.level.stairs.y * 16 + 8;
      state.travelArrivalIndex = -1;
    });
    await delay(200);
    assert.equal(await page.evaluate(() => (window as any).__game.current.depth), 4);
    // Finish the released encounter through the ordinary attack/death path.
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.kind === "malakar");
      boss.spd = 0;
      state.hero.x = boss.x - 14;
      state.hero.y = boss.y;
      state.hero.dir = "right";
      state.hero.dmg = 10000;
      state.hero.nextXp = 100000;
      state.hero.atkCd = 0;
      (window as any).__touchControls.current.atk = true;
    });
    await page.waitForFunction(() => !(window as any).__game.current.bossAlive);
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await useStairs(page, false);
    assert.equal(await page.evaluate(() => (window as any).__game.current.depth), 5);
    assert.equal(await page.evaluate(() => (window as any).__game.current.ancientRelics), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("v6 active saves upgrade to pit boss floors and preserve arena retry/Continue", { timeout: 90_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    const save = {
      gold: 0,
      depth: 3,
      deepestDepth: 3,
      seed: 24680,
      mapCatalogVersion: 6,
      heroLevel: 4,
      xp: 0,
      nextXp: 100000,
      hp: 100,
      maxHp: 100,
      mp: 20,
      maxMp: 20,
      dmg: 100,
      classId: "warrior",
      skillRanks: {},
      ancientRelics: 1,
      malakarGateOpen: false,
      bag: [],
      floors: {},
      savedAt: 1,
    };
    await page.addInitScript((savedRun) => {
      if (!sessionStorage.getItem("__pureBossFlowSeeded")) {
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(savedRun));
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
          music: false, sfx: false, storyIntro: false,
        }));
        sessionStorage.setItem("__pureBossFlowSeeded", "1");
      }
    }, save);
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const pit = state.level.teleportPit;
      return [state.mapCatalogVersion, state.depth, pit?.destinationDepth, pit?.open];
    }), [7, 3, 4, false]);
    await page.evaluate(() => { (window as any).__game.current.enemies = []; });

    const usePit = async (expected: "prompt" | "open" | "arena") => {
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        const pit = state.level.teleportPit;
        state.level.stairsUnlocked = true;
        state.hero.x = (pit.x + pit.width / 2) * 16;
        state.hero.y = (pit.y + pit.height / 2) * 16;
        state.hero.atkCd = 0;
        (window as any).__touchControls.current.atk = true;
      });
      await page.waitForFunction((target) => {
        const state = (window as any).__game.current;
        return target === "prompt"
          ? state.msg === "A SEALED PIT. THE RUNES WANT A RELIC."
          : target === "open"
            ? state.level.teleportPit?.open === true
            : state.depth === 4 && state.bossStage === "arena";
      }, expected);
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      await delay(350);
    };

    await usePit("prompt");
    await usePit("open");
    assert.equal(await page.evaluate(() =>
      (window as any).__game.current.ancientRelics), 0);
    await usePit("arena");
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        stage: state.bossStage,
        enemies: state.enemies.map((enemy: any) => enemy.kind),
        bossAlive: state.bossAlive,
        killGoal: state.level.stairsKillGoal,
        gate: state.level.tiles[state.level.bossRoom.gateIndex],
        doorOpen: state.level.bossDoor?.open,
      };
    }), {
      depth: 4,
      stage: "arena",
      enemies: ["malakar"],
      bossAlive: true,
      killGoal: 0,
      gate: 0,
      doorOpen: undefined,
    });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        stage: state.bossStage,
        relics: state.ancientRelics,
        sealOpen: state.malakarGateOpen,
        enemyKinds: state.enemies.map((enemy: any) => enemy.kind),
        stairGoal: state.level.stairsKillGoal,
        checkpoint: Object.keys(state.floors).sort(),
      };
    }), {
      stage: "arena",
      relics: 0,
      sealOpen: true,
      enemyKinds: ["malakar"],
      stairGoal: 0,
      checkpoint: ["v7:d3", "v7:d4:arena"],
    });

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        stage: state.bossStage,
        bossAlive: state.bossAlive,
        enemyKinds: state.enemies.map((enemy: any) => enemy.kind),
      };
    }), { stage: "arena", bossAlive: true, enemyKinds: ["malakar"] });

    // Force one real melee hit after its warning, then use the normal retry flow.
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.boss);
      boss.spd = 0;
      boss.dmg = 500;
      boss.atkCd = 0;
      boss.castCd = 100;
      boss.bossTelegraphKind = undefined;
      boss.bossTelegraphT = undefined;
      state.hero.hp = 1;
      state.hero.hitProtectionT = 0;
      state.hero.x = boss.x - 12;
      state.hero.y = boss.y;
      state.shots = [];
    });
    await page.waitForFunction(() => (window as any).__game.current.hero.hp === 0);
    await page.getByRole("button", { name: /RETRY/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.depth === 3 && state.bossStage === "normal" && state.hero.hp > 0;
    });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        stage: state.bossStage,
        hp: state.hero.hp,
        relics: state.ancientRelics,
        pitOpen: state.level.teleportPit?.open,
        enemies: state.enemies.length,
        savedStage: JSON.parse(localStorage.getItem("cryptOfMalakar.save.v1")!).bossStage,
      };
    }), {
      depth: 3,
      stage: "normal",
      hp: 100,
      relics: 0,
      pitOpen: true,
      enemies: 0,
      savedStage: "normal",
    });

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.equal(await page.evaluate(() => (window as any).__game.current.depth), 3);
    await usePit("arena");
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return [state.bossStage, state.ancientRelics, state.bossAlive] as const;
    }), ["arena", 0, true], "the open seal must not consume a second relic");

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.boss);
      state.hero.hp = state.hero.maxHp = 10000;
      state.hero.dmg = 10000;
      state.hero.x = boss.x - 14;
      state.hero.y = boss.y;
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      boss.hp = 1;
      boss.spd = 0;
      boss.atkCd = 100;
      boss.castCd = 100;
      boss.bossTelegraphKind = undefined;
      (window as any).__touchControls.current.atk = true;
    });
    await page.waitForFunction(() => !(window as any).__game.current.bossAlive);
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await delay(250);
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        portal: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        chests: state.level.tiles.filter((tile: number) => tile === 8 || tile === 10).length,
        stage: state.bossStage,
      };
    }), { portal: 4, chests: 2, stage: "arena" });

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        stage: state.bossStage,
        bossAlive: state.bossAlive,
        portal: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        chests: state.level.tiles.filter((tile: number) => tile === 8 || tile === 10).length,
      };
    }), { depth: 4, stage: "arena", bossAlive: false, portal: 4, chests: 2 });
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = state.level.stairs.x * 16 + 8;
      state.hero.y = state.level.stairs.y * 16 + 8;
      state.travelArrivalIndex = -1;
    });
    await page.waitForFunction(() =>
      (window as any).__game.current.depth === 5);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("v7 pit opens once, enters the arena, retries at the pit, and saves the boss portal", { timeout: 120_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    const save = {
      gold: 0,
      depth: 3,
      deepestDepth: 3,
      seed: 24680,
      mapCatalogVersion: CURRENT_MAP_CATALOG_VERSION,
      villageHubVersion: 1,
      walkableVillageVersion: 1,
      ashfenQuests: {
        relicFound: false,
        malakarDefeated: false,
        wildsReached: false,
        thornlordDefeated: false,
        tomasFound: false,
        boneArchersKilled: 0,
        shrinesPrayed: 0,
        claimed: [],
      },
      bossStage: "normal",
      heroLevel: 4,
      xp: 0,
      nextXp: 100000,
      hp: 1000,
      maxHp: 1000,
      mp: 20,
      maxMp: 20,
      dmg: 100,
      classId: "warrior",
      skillRanks: {},
      ancientRelics: 1,
      malakarGateOpen: false,
      bag: [],
      floors: {},
      savedAt: 1,
    };
    await page.addInitScript((savedRun) => {
      if (!sessionStorage.getItem("__teleportPitFlowSeeded")) {
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(savedRun));
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
          music: false, sfx: false, storyIntro: false,
        }));
        sessionStorage.setItem("__teleportPitFlowSeeded", "1");
      }
    }, save);
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const pit = state.level.teleportPit;
      return {
        depth: state.depth,
        pit: pit && [pit.width, pit.height, pit.destinationDepth, pit.requiresRelic, pit.open],
        stairTile: state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
      };
    }), { depth: 3, pit: [4, 2, 4, true, false], stairTile: 0 });

    const pressAction = async (predicate: string) => {
      await page.evaluate(() => {
        const state = (window as any).__game.current;
        state.level.stairsKillCount = state.level.stairsKillGoal;
        state.level.stairsUnlocked = true;
        state.level.stairsTargetKilled = true;
        state.hero.atkCd = 0;
        const pit = state.level.teleportPit;
        state.hero.x = (pit.x + pit.width / 2) * 16;
        state.hero.y = (pit.y + pit.height / 2) * 16;
        (window as any).__touchControls.current.atk = true;
      });
      await page.waitForFunction((expected) => {
        const state = (window as any).__game.current;
        return expected === "open"
          ? state.level.teleportPit?.open === true
          : expected === "arena"
            ? state.depth === 4 && state.bossStage === "arena"
            : state.msg === expected;
      }, predicate, { timeout: 15_000 });
      await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
      await delay(450);
    };

    await page.evaluate(() => { (window as any).__game.current.enemies = []; });
    await pressAction("A SEALED PIT. THE RUNES WANT A RELIC.");
    assert.equal(await page.evaluate(() => (window as any).__game.current.ancientRelics), 1);
    await pressAction("open");
    assert.equal(await page.evaluate(() => (window as any).__game.current.ancientRelics), 0);
    assert.equal(await page.evaluate(() => (window as any).__game.current.level.teleportPit.relicConsumed), true);

    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return [state.depth, state.level.teleportPit.open, state.ancientRelics];
    }), [3, true, 0], "Continue preserves the opened pit and consumed relic");
    await pressAction("arena");
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        stage: state.bossStage,
        enemies: state.enemies.map((enemy: any) => enemy.kind),
        style: state.level.bossRoomStyle,
        door: state.level.bossDoor,
        relics: state.ancientRelics,
        gateTile: state.level.tiles[
          state.level.bossRoom.gateIndex
        ],
        nearbySeal: Boolean(state.nearbyMalakarSeal),
        bossInsideArena: state.enemies.some((enemy: any) => {
          if (enemy.kind !== "malakar") return false;
          const x = Math.floor(enemy.x / 16);
          const y = Math.floor(enemy.y / 16);
          const room = state.level.bossRoom;
          return x > room.x && x < room.x + room.w - 1 &&
            y > room.y && y < room.y + room.h - 1;
        }),
      };
    }), {
      depth: 4, stage: "arena", enemies: ["malakar"],
      style: "malakar", door: undefined, relics: 0,
      gateTile: 0, nearbySeal: false, bossInsideArena: true,
    });
    const decorationPixels = await page.evaluate(async () => {
      const state = (window as any).__game.current;
      const { drawStaticBossRoomDecor } = await import("/src/lib/render/bossRoomDecor.ts");
      const surface = document.createElement("canvas");
      surface.width = state.level.w * 16;
      surface.height = state.level.h * 16;
      const context = surface.getContext("2d")!;
      drawStaticBossRoomDecor(context, state.level);
      const pixels = context.getImageData(0, 0, surface.width, surface.height).data;
      let banner = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset] === 96 && pixels[offset + 1] === 28 && pixels[offset + 2] === 45) {
          banner += 1;
        }
      }
      return banner;
    });
    assert.ok(decorationPixels > 100, "the Malakar arena draws its red banner decor");

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.boss);
      boss.spd = 0;
      boss.dmg = 500;
      boss.atkCd = 0;
      boss.castCd = 100;
      state.hero.hp = 1;
      state.hero.hitProtectionT = 0;
      state.hero.x = boss.x - 12;
      state.hero.y = boss.y;
      state.shots = [];
    });
    await page.waitForFunction(
      () => (window as any).__game.current.hero.hp === 0,
      undefined,
      { timeout: 15_000 },
    );
    await page.getByRole("button", { name: /RETRY/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.depth === 3 && state.bossStage === "normal" && state.hero.hp > 0;
    }, undefined, { timeout: 20_000 });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const pit = state.level.teleportPit;
      return {
        open: pit.open,
        relics: state.ancientRelics,
        enemies: state.enemies.length,
        near: Math.hypot(
          state.hero.x - (pit.x + pit.width / 2) * 16,
          state.hero.y - (pit.y + pit.height / 2) * 16,
        ) <= 2.2 * 16,
      };
    }), { open: true, relics: 0, enemies: 0, near: true });

    await pressAction("arena");
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.boss);
      state.hero.hp = state.hero.maxHp = 10000;
      state.hero.dmg = 10000;
      state.hero.x = boss.x - 14;
      state.hero.y = boss.y;
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      boss.hp = 1;
      boss.spd = 0;
      boss.atkCd = 100;
      boss.castCd = 100;
      boss.bossTelegraphKind = undefined;
      (window as any).__touchControls.current.atk = true;
    });
    await page.waitForFunction(
      () => !(window as any).__game.current.bossAlive,
      undefined,
      { timeout: 20_000 },
    );
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return state.storyProgress?.currentScene;
    }), { kind: "malakar", phase: "dialogue" }, "Malakar's scene begins before the portal can be used");
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await delay(250);
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return [
        state.depth,
        state.bossStage,
        state.bossAlive,
        state.level.tiles[state.level.stairs.y * state.level.w + state.level.stairs.x],
        state.storyProgress?.currentScene,
      ];
    }), [
      4,
      "arena",
      false,
      4,
      { kind: "malakar", phase: "dialogue" },
    ], "Continue resumes the Malakar story scene after the boss dies");
    await page.getByTestId("story-dialogue-advance").click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="story-dialogue-advance"]')?.textContent === "CHOOSE",
    );
    await page.getByTestId("story-choice-malakar-follow-roots").click();
    assert.equal(
      await page.getByTestId("story-dialogue").locator("span").first().textContent(),
      "YOU",
      "the selected response gives the hero a brief voice",
    );
    await page.getByTestId("story-dialogue-advance").click();
    await page.getByTestId("story-scene-malakar-fade").waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      (window as any).__game.current.storyProgress?.currentScene === null,
      undefined,
      { timeout: 8_000 },
    );
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => (window as any).__game.current.depth === 4);
    assert.equal(
      await page.getByTestId("story-scene-malakar-dialogue").count(),
      0,
      "completed Malakar scene does not replay after Continue",
    );
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = state.level.stairs.x * 16 + 8;
      state.hero.y = state.level.stairs.y * 16 + 8;
      state.travelArrivalIndex = -1;
    });
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.villageOpen && state.walkableVillage;
    }, { timeout: 15_000 });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        village: state.villageOpen,
        malakarDefeated: state.ashfenQuests?.malakarDefeated,
        position: [state.hero.x, state.hero.y],
      };
    }), {
      depth: 4,
      village: true,
      malakarDefeated: true,
      position: [192, 92],
    });
    await page.getByTestId("ashfen-arrival").waitFor({ state: "hidden" });
    assert.equal(
      await page.getByTestId("ashfen-town-guidance").count(),
      0,
      "the town objective is rendered in the canvas HUD instead of an overlapping HTML box",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("Continue upgrades an active v6 D4 run into the direct decorated Malakar arena", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
        gold: 40,
        depth: 4,
        deepestDepth: 4,
        seed: 24680,
        mapCatalogVersion: 6,
        bossStage: "antechamber",
        heroLevel: 4,
        xp: 0,
        nextXp: 100000,
        hp: 1000,
        maxHp: 1000,
        mp: 20,
        maxMp: 20,
        dmg: 100,
        classId: "warrior",
        skillRanks: {},
        ancientRelics: 1,
        malakarGateOpen: false,
        bag: [],
        floors: {},
        savedAt: 1,
      }));
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
        music: false, sfx: false, storyIntro: false,
      }));
    });
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.mapCatalogVersion === 7 &&
        state.depth === 4 &&
        state.bossStage === "arena" &&
        state.enemies.some((enemy: any) => enemy.kind === "malakar");
    });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.kind === "malakar");
      const room = state.level.bossRoom;
      return {
        version: state.mapCatalogVersion,
        depth: state.depth,
        stage: state.bossStage,
        bossSameRoom: Boolean(room) &&
          Math.floor(boss.x / 16) > room.x &&
          Math.floor(boss.x / 16) < room.x + room.w - 1 &&
          Math.floor(boss.y / 16) > room.y &&
          Math.floor(boss.y / 16) < room.y + room.h - 1,
        style: state.level.bossRoomStyle,
        gateTile: state.level.tiles[room.gateIndex],
        door: state.level.bossDoor,
        nearbySeal: Boolean(state.nearbyMalakarSeal),
        relics: state.ancientRelics,
      };
    }), {
      version: 7,
      depth: 4,
      stage: "arena",
      bossSameRoom: true,
      style: "malakar",
      gateTile: 0,
      door: undefined,
      nearbySeal: false,
      relics: 1,
    });
    assert.deepEqual(await page.evaluate(async () => {
      const state = (window as any).__game.current;
      const { drawStaticBossRoomDecor } = await import("/src/lib/render/bossRoomDecor.ts");
      const surface = document.createElement("canvas");
      surface.width = state.level.w * 16;
      surface.height = state.level.h * 16;
      const context = surface.getContext("2d")!;
      drawStaticBossRoomDecor(context, state.level);
      const pixels = context.getImageData(0, 0, surface.width, surface.height).data;
      let banner = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset] === 96 && pixels[offset + 1] === 28 && pixels[offset + 2] === 45) {
          banner += 1;
        }
      }
      return banner > 100;
    }), true);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("Continue upgrades an older active D4 save but leaves a relic unused in the arena", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 412, height: 915 },
      isMobile: true,
      hasTouch: true,
    });
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
        gold: 0,
        depth: 4,
        deepestDepth: 4,
        seed: 24680,
        mapCatalogVersion: 5,
        bossStage: "normal",
        heroLevel: 4,
        xp: 0,
        nextXp: 100000,
        hp: 1000,
        maxHp: 1000,
        mp: 20,
        maxMp: 20,
        dmg: 100,
        classId: "warrior",
        skillRanks: {},
        ancientRelics: 1,
        malakarGateOpen: false,
        bag: [],
        floors: {},
        savedAt: 1,
      }));
      localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({
        music: false, sfx: false, storyIntro: false,
      }));
    });
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.mapCatalogVersion === 7 && state.bossStage === "arena" &&
        state.enemies.some((enemy: any) => enemy.kind === "malakar");
    });
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      const room = state.level.bossRoom;
      return {
        depth: state.depth,
        bossKinds: state.enemies.map((enemy: any) => enemy.kind),
        style: state.level.bossRoomStyle,
        gate: room && state.level.tiles[room.gateIndex],
        nearbySeal: Boolean(state.nearbyMalakarSeal),
        relics: state.ancientRelics,
      };
    }), {
      depth: 4,
      bossKinds: ["malakar"],
      style: "malakar",
      gate: 0,
      nearbySeal: false,
      relics: 1,
    });
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("D8 Thornlord arena returns to Ashfen for Act III and an active catalog 5 D4 save migrates", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    const save = {
      gold: 0,
      depth: 8,
      deepestDepth: 8,
      seed: 13579,
      mapCatalogVersion: CURRENT_MAP_CATALOG_VERSION,
      villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
      walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
      bossStage: "arena",
      heroLevel: 8,
      xp: 0,
      nextXp: 100000,
      hp: 1000,
      maxHp: 1000,
      mp: 20,
      maxMp: 20,
      dmg: 10000,
      classId: "warrior",
      skillRanks: {},
      bag: [],
      floors: {},
      savedAt: 1,
    };
    await page.addInitScript((savedRun) => {
      if (!sessionStorage.getItem("__pureBossFinalSeeded")) {
        localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify(savedRun));
        localStorage.setItem("gba-diablo-settings-v1", JSON.stringify({ music: false, sfx: false }));
        sessionStorage.setItem("__pureBossFinalSeeded", "1");
      }
    }, save);
    await page.goto(url);
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        stage: state.bossStage,
        enemies: state.enemies.map((enemy: any) => enemy.kind),
        goal: state.level.stairsKillGoal,
        villageHubVersion: state.villageHubVersion,
      };
    }), {
      depth: 8,
      stage: "arena",
      enemies: ["thornlord"],
      goal: 0,
      villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    });
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.boss);
      state.hero.hp = state.hero.maxHp = 10000;
      state.hero.dmg = 10000;
      state.hero.x = boss.x - 14;
      state.hero.y = boss.y;
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      boss.hp = 1;
      boss.spd = 0;
      boss.atkCd = 100;
      boss.castCd = 100;
      (window as any).__touchControls.current.atk = true;
    });
    await page.waitForFunction(() => !(window as any).__game.current.bossAlive);
    await page.getByTestId("story-scene-thornlord-dialogue").waitFor({ state: "visible" });
    await page.getByTestId("story-dialogue-advance").click(); // finish typing
    await page.getByTestId("story-dialogue-advance").click(); // continue to the Warden's account
    await page.getByTestId("story-scene-thornlord-ghost-dialogue")
      .waitFor({ state: "visible" });
    await page.getByTestId("story-choice-warden-follow-bells").click();
    await page.getByTestId("story-dialogue-advance").click();
    await page.getByTestId("act-three-card").waitFor({ state: "visible" });
    await page.getByTestId("act-three-card").click();
    await page.waitForFunction(() =>
      (window as any).__game.current.storyProgress?.currentScene === null,
    );
    await page.evaluate(() => { (window as any).__touchControls.current.atk = false; });
    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = state.level.stairs.x * 16 + 8;
      state.hero.y = state.level.stairs.y * 16 + 8;
      state.travelArrivalIndex = -1;
    });
    await page.waitForFunction(() => {
      const state = (window as any).__game.current;
      return state.villageOpen && state.walkableVillage && state.ashfenQuests.thornlordDefeated;
    });
    assert.equal(
      await page.evaluate(() => Boolean((window as any).__game.current.completed)),
      false,
      "the run continues into Act III",
    );

    // Version 5 is a real four-floor-area save, but it predates antechamber stages.
    await page.reload(); // Stop the live run before replacing its save.
    await page.evaluate(() => {
      localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
        gold: 0,
        depth: 4,
        deepestDepth: 4,
        seed: 13579,
        mapCatalogVersion: 5,
        heroLevel: 4,
        xp: 0,
        nextXp: 100000,
        hp: 100,
        maxHp: 100,
        mp: 20,
        maxMp: 20,
        dmg: 100,
        classId: "warrior",
        bag: [],
        floors: {},
        savedAt: 1,
      }));
    });
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();
    assert.deepEqual(await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        catalog: state.mapCatalogVersion,
        stage: state.bossStage,
        bossRoom: Boolean(state.level.bossRoom),
        boss: state.enemies.some((enemy: any) => enemy.kind === "malakar"),
      };
    }), { catalog: 7, stage: "arena", bossRoom: true, boss: true });
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});

test("Thornlord's defeat awards the final boss hoard and completes the run at the D10 exit", { timeout: 60_000 }, async () => {
  const { server, url } = await startServer();
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/crypt-theme.mp3", (route) => route.abort());
    await page.goto(url);
    await page.evaluate(() => localStorage.setItem("cryptOfMalakar.save.v1", JSON.stringify({
      gold: 75,
      depth: 10,
      deepestDepth: 10,
      seed: 24680,
      heroLevel: 1,
      xp: 37,
      nextXp: 100_000,
      hp: 10_000,
      maxHp: 10_000,
      mp: 100,
      maxMp: 100,
      dmg: 10_000,
      savedAt: 1,
    })));
    await page.reload();
    await page.getByTestId("title-press-start-button").click();
    await page.getByRole("button", { name: /CONTINUE/ }).click();

    const initial = await page.evaluate(() => {
      const state = (window as any).__game.current;
      const boss = state.enemies.find((enemy: any) => enemy.kind === "thornlord");
      if (!boss) throw new Error("D10 must spawn Thornlord for a new final-floor record");
      state.enemies = [boss];
      state.loot = [];
      state.level.tiles = Uint8Array.from(
        state.level.tiles,
        (tile: number) => tile === 8 ? 0 : tile,
      );
      const bossTileX = Math.floor(boss.x / 16);
      const bossTileY = Math.floor(boss.y / 16);
      const bossTileIndex = bossTileY * state.level.w + bossTileX;
      for (let y = bossTileY - 3; y <= bossTileY + 3; y++) {
        for (let x = bossTileX - 3; x <= bossTileX + 3; x++) {
          if (x <= 0 || y <= 0 || x >= state.level.w - 1 || y >= state.level.h - 1) continue;
          const index = y * state.level.w + x;
          if (index !== bossTileIndex && state.level.tiles[index] !== 2 && state.level.tiles[index] !== 4) {
            state.level.tiles[index] = 0;
          }
        }
      }
      state.hero.hp = state.hero.maxHp = 10_000;
      state.hero.xp = 37;
      state.hero.nextXp = 100_000;
      state.hero.gold = 75;
      state.hero.dmg = 10_000;
      state.hero.gearAffixTotals = {
        lifesteal: 0,
        critChance: 0,
        mpRestoreBonus: 0,
        moveSpeed: 0,
        goldBonus: 0,
        damageReduction: 0,
        cooldownReduction: 0,
      };
      boss.spd = 0;
      state.hero.x = boss.x - 14;
      state.hero.y = boss.y;
      state.hero.dir = "right";
      state.hero.atkCd = 0;
      (window as any).__touchControls.current.atk = true;
      return { xp: state.hero.xp, gold: state.hero.gold };
    });

    // Use the regular attack input and wait for the game loop's boss-death path.
    await page.waitForFunction(() => !(window as any).__game.current.bossAlive);
    const defeated = await page.evaluate(() => {
      const state = (window as any).__game.current;
      (window as any).__touchControls.current.atk = false;
      const goldDrop = state.loot.find((loot: any) => loot.kind === "gold" && loot.amount === 1200);
      return {
        bossAlive: state.bossAlive,
        bossPresent: state.enemies.some((enemy: any) => enemy.kind === "thornlord"),
        xp: state.hero.xp,
        gold: state.hero.gold,
        chestCount: state.level.tiles.filter(
          (tile: number) => tile === 8 || tile === 10,
        ).length,
        goldDrop: goldDrop && { x: goldDrop.x, y: goldDrop.y, amount: goldDrop.amount },
      };
    });
    assert.deepEqual({
      bossAlive: defeated.bossAlive,
      bossPresent: defeated.bossPresent,
      xp: defeated.xp,
      chestCount: defeated.chestCount,
      goldReward: defeated.goldDrop?.amount ?? defeated.gold - initial.gold,
    }, {
      bossAlive: false,
      bossPresent: false,
      xp: initial.xp + 800,
      chestCount: 2,
      goldReward: 1200,
    });

    if (defeated.gold < initial.gold + 1200) {
      await page.evaluate((drop) => {
        if (!drop) throw new Error("Thornlord's 1,200 gold reward must be on the floor");
        const state = (window as any).__game.current;
        state.hero.x = drop.x;
        state.hero.y = drop.y;
      }, defeated.goldDrop);
      await page.waitForFunction((expectedGold) =>
        (window as any).__game.current.hero.gold === expectedGold, initial.gold + 1200);
    }
    assert.equal(await page.evaluate(() => (window as any).__game.current.hero.gold), initial.gold + 1200);

    await page.evaluate(() => {
      const state = (window as any).__game.current;
      state.hero.x = state.level.stairs.x * 16 + 8;
      state.hero.y = state.level.stairs.y * 16 + 8;
      state.travelArrivalIndex = -1;
    });
    await page.getByRole("button", { name: "RETRY" }).waitFor();
    const completed = await page.evaluate(() => {
      const state = (window as any).__game.current;
      return {
        depth: state.depth,
        bossAlive: state.bossAlive,
        completed: state.completed,
        gold: state.hero.gold,
        xp: state.hero.xp,
        savedRun: localStorage.getItem("cryptOfMalakar.save.v1"),
      };
    });
    assert.deepEqual(completed, {
      depth: 10,
      bossAlive: false,
      completed: true,
      gold: initial.gold + 1200,
      xp: initial.xp + 800,
      savedRun: null,
    }, "using the final exit after Thornlord falls should end and clear the run");
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill("SIGTERM");
  }
});
