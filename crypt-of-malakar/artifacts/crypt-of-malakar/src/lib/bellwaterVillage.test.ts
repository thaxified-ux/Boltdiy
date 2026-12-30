import test from "node:test";
import assert from "node:assert/strict";
import {
  BELLWATER_MAP_HEIGHT,
  BELLWATER_MAP_WIDTH,
  BELLWATER_NPCS,
  createBellwaterVillageLevel,
  findNearbyBellwaterTarget,
  isBellwaterPositionBlocked,
  keepShrineEnemiesOnStone,
  resolveBellwaterAction,
  startBellwaterShrineEncounter,
  travelBellwaterArea,
  travelBetweenAshfenAndBellwater,
} from "./bellwaterVillage";
import { updateDrownedBellwarden } from "./combat/drownedBellwarden";
import {
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  getAshfenVillagers,
  isAshfenVillagePositionBlocked,
} from "./ashfenWalkableVillage";

test("Bellwater has a walkable map, distinct NPCs, and clear town bounds", () => {
  const level = createBellwaterVillageLevel();
  assert.deepEqual([level.w, level.h], [24, 17]);
  assert.deepEqual([BELLWATER_MAP_WIDTH, BELLWATER_MAP_HEIGHT], [384, 258]);
  assert.equal(BELLWATER_NPCS.filter((npc) => npc.area === "town").length, 4);
  assert.equal(BELLWATER_NPCS.filter((npc) => npc.area !== "town").length, 2);
  assert.equal(BELLWATER_NPCS.find((npc) => npc.id === "fenkeeper")?.artId, "nera");
  assert.equal(BELLWATER_NPCS.find((npc) => npc.id === "bellkeeper")?.artId, "orin");
  assert.equal(isBellwaterPositionBlocked(20, 137), false);
  assert.equal(isBellwaterPositionBlocked(60, 50), true);
  assert.equal(isBellwaterPositionBlocked(-1, 130), true);
});

test("Bellwater NPCs and the optional lantern can be found and turned in once", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    villageArrivalT: 0,
    hero: { x: 316, y: 115, gold: 12 },
  };
  assert.equal(findNearbyBellwaterTarget(316, 115), "archivist");
  assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  assert.equal(state.bellwaterQuestAccepted, true);

  state.hero.x = 335;
  state.hero.y = 216;
  assert.equal(findNearbyBellwaterTarget(state.hero.x, state.hero.y, false), null);
  assert.equal(findNearbyBellwaterTarget(state.hero.x, state.hero.y), "lostLantern");
  assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  assert.equal(state.bellwaterLanternFound, true);

  state.hero.x = 55;
  state.hero.y = 96;
  const reward = resolveBellwaterAction(state);
  assert.equal(reward.kind, "dialogue");
  assert.equal(state.hero.gold, 87);
  assert.equal(state.bellwaterQuestClaimed, true);
  resolveBellwaterAction(state);
  assert.equal(state.hero.gold, 87);
});

test("the secret area entrances stay locked until their side quests are accepted", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    bellwaterAreaId: "town",
    villageArrivalT: 0,
    hero: { x: 364, y: 137, gold: 0 },
  };
  assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  state.bellwaterFenQuestAccepted = true;
  assert.deepEqual(resolveBellwaterAction(state), {
    kind: "travel-to-area",
    areaId: "moonfen",
  });

  state.bellwaterAreaId = "moonfen";
  state.hero.x = 364;
  state.hero.y = 172;
  assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  state.bellwaterShrineQuestAccepted = true;
  assert.deepEqual(resolveBellwaterAction(state), {
    kind: "travel-to-area",
    areaId: "bellShrine",
  });
});

test("Mira's fen quest gates the shrine quest and both quests persist their rewards", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    bellwaterAreaId: "town",
    villageArrivalT: 0,
    hero: { x: 316, y: 115, gold: 0, dir: "down" },
    cam: { x: 0, y: 0 },
  };

  resolveBellwaterAction(state); // Accept Iven's lantern quest.
  state.hero.x = 335;
  state.hero.y = 216;
  resolveBellwaterAction(state); // Find the lantern.
  state.hero.x = 55;
  state.hero.y = 96;
  resolveBellwaterAction(state); // Turn it in.
  state.hero.x = 196;
  state.hero.y = 124;
  resolveBellwaterAction(state); // Accept Mira's quest.
  assert.equal(state.bellwaterFenQuestAccepted, true);

  travelBellwaterArea(state, "moonfen");
  for (const [x, y] of [[62, 101], [331, 118], [98, 217]]) {
    state.hero.x = x;
    state.hero.y = y;
    assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  }
  assert.equal(state.bellwaterMoonmintsFound.length, 3);
  assert.equal(findNearbyBellwaterTarget(331, 118, state), null);

  travelBellwaterArea(state, "town");
  state.hero.x = 196;
  state.hero.y = 124;
  resolveBellwaterAction(state); // Turn in moonmints.
  assert.equal(state.bellwaterFenQuestClaimed, true);
  assert.equal(state.hero.gold, 200);
  state.hero.x = 316;
  state.hero.y = 115;
  resolveBellwaterAction(state); // Accept Iven's shrine quest.
  assert.equal(state.bellwaterShrineQuestAccepted, true);

  travelBellwaterArea(state, "moonfen");
  state.hero.x = 364;
  state.hero.y = 172;
  assert.deepEqual(resolveBellwaterAction(state), {
    kind: "travel-to-area",
    areaId: "bellShrine",
  });
  travelBellwaterArea(state, "bellShrine");
  state.enemies = [];
  state.bellwaterShrineBattleStarted = false;
  state.bellwaterShrineBattleCleared = true; // The clapper is available after the guardians fall.
  state.hero.x = 288;
  state.hero.y = 212;
  resolveBellwaterAction(state);
  assert.equal(state.bellwaterClapperFound, true);

  travelBellwaterArea(state, "town");
  state.hero.x = 316;
  state.hero.y = 115;
  resolveBellwaterAction(state); // Turn in the clapper.
  assert.equal(state.bellwaterShrineQuestClaimed, true);
  assert.equal(state.hero.gold, 425);
});

/** Every pixel the hero can walk to from the given arrival point. */
function reachableFrom(x: number, y: number, area: string) {
  const seen = new Set<number>([y * 384 + x]);
  const queue = [[x, y]];
  assert.equal(isBellwaterPositionBlocked(x, y, area), false, `${area} arrival is walkable`);
  for (let head = 0; head < queue.length; head += 1) {
    const [cx, cy] = queue[head];
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      const key = ny * 384 + nx;
      if (seen.has(key) || isBellwaterPositionBlocked(nx, ny, area)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return queue;
}

test("every Bellwater villager, errand and exit can be reached on foot", () => {
  const cases = [
    { area: "town", start: [20, 137], state: { bellwaterQuestAccepted: true },
      targets: ["ferryman", "herbalist", "archivist", "boatwright", "lostLantern", "westRoad", "fenGate"] },
    { area: "moonfen", start: [20, 172], state: { bellwaterFenQuestAccepted: true },
      targets: ["fenkeeper", "moonmint", "fenExit", "shrineGate"] },
    { area: "bellShrine", start: [20, 160],
      state: { bellwaterShrineQuestAccepted: true, bellwaterShrineBattleCleared: true },
      targets: ["bellkeeper", "bellClapper", "shrineExit"] },
  ] as const;
  for (const { area, start, state, targets } of cases) {
    const reached = reachableFrom(start[0], start[1], area);
    const found = new Set(reached.map(([x, y]) =>
      findNearbyBellwaterTarget(x, y, { ...state, bellwaterAreaId: area })));
    for (const target of targets) assert.ok(found.has(target), `${target} is reachable in ${area}`);
    if (area === "moonfen") {
      for (const others of [["moonmint-b", "moonmint-c"], ["moonmint-a", "moonmint-c"], ["moonmint-a", "moonmint-b"]]) {
        assert.ok(reached.some(([x, y]) => findNearbyBellwaterTarget(x, y, {
          ...state, bellwaterAreaId: area, bellwaterMoonmintsFound: others,
        }) === "moonmint"), `the mint missing from ${others} is reachable`);
      }
    }
  }
  assert.equal(isBellwaterPositionBlocked(120, 200, "town"), true, "the lake is not walkable");
  assert.equal(isBellwaterPositionBlocked(240, 140, "moonfen"), true, "the fen water is not walkable");
  assert.equal(isBellwaterPositionBlocked(80, 200, "bellShrine"), true, "the shrine water is not walkable");
});

test("the shrine fight is quest-gated and keeps the clapper for after the battle", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestAccepted: false,
    bellwaterShrineBattleCleared: false,
    depth: 4,
    lastId: 20,
    enemies: [],
    shots: [],
  };
  assert.equal(startBellwaterShrineEncounter(state), false);
  assert.deepEqual(state.enemies, []);

  state.bellwaterShrineQuestAccepted = true;
  assert.equal(startBellwaterShrineEncounter(state), true);
  assert.equal(state.enemies.length, 3);
  assert.ok(state.enemies.every((enemy: any) => enemy.bellwaterShrineEnemy));
  assert.ok(state.enemies.every((enemy: any) =>
    !isBellwaterPositionBlocked(enemy.x, enemy.y, "bellShrine"),
  ));
  state.hero = { x: 288, y: 212, gold: 0 };
  assert.equal(findNearbyBellwaterTarget(288, 212, state), null);
  assert.equal(resolveBellwaterAction(state).kind, "none");
  state.bellwaterShrineBattleCleared = true;
  state.bellwaterShrineBattleStarted = false;
  assert.equal(findNearbyBellwaterTarget(288, 212, state), "bellClapper");
});

test("Orin grants Bellkeeper's Echo once, and a full bag does not consume it", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestAccepted: true,
    bellwaterShrineBattleCleared: true,
    bellwaterShrineBattleStarted: false,
    bellwaterShrineRewardClaimed: false,
    villageArrivalT: 0,
    hero: { x: 192, y: 122, gold: 0, bag: [] },
  };
  assert.equal(resolveBellwaterAction(state).kind, "dialogue");
  assert.equal(state.bellwaterShrineRewardClaimed, true);
  assert.equal(state.hero.bag.length, 1);
  assert.equal(state.hero.bag[0].name, "Bellkeeper's Echo");
  resolveBellwaterAction(state);
  assert.equal(state.hero.bag.length, 1);

  const fullBag: any = {
    ...state,
    bellwaterShrineRewardClaimed: false,
    hero: {
      ...state.hero,
      bag: Array.from({ length: 24 }, (_, uid) => ({
        uid,
        slot: "weapon",
        name: `Item ${uid}`,
        rarity: "common",
        atk: 0,
        def: 0,
        hp: 0,
      })),
    },
  };
  fullBag.hero.x = 192;
  fullBag.hero.y = 122;
  resolveBellwaterAction(fullBag);
  assert.equal(fullBag.bellwaterShrineRewardClaimed, false);
  fullBag.hero.bag.pop();
  resolveBellwaterAction(fullBag);
  assert.equal(fullBag.bellwaterShrineRewardClaimed, true);
  assert.equal(fullBag.hero.bag.length, 24);
});

test("the west road returns the hero from Bellwater to Ashfen", () => {
  const state: any = {
    villageOpen: true,
    villageTownId: "bellwater",
    level: createBellwaterVillageLevel(),
    hero: { x: 20, y: 137, dir: "left", gold: 0 },
    cam: { x: 0, y: 0 },
    enemies: [],
    shots: [],
    loot: [],
    depth: 1,
    t: 0,
  };
  assert.equal(resolveBellwaterAction(state).kind, "return-to-ashfen");
  travelBetweenAshfenAndBellwater(state, "ashfen");
  assert.equal(state.villageTownId, "ashfen");
  assert.deepEqual([state.hero.x, state.hero.y], [300, 128]);
  assert.equal(
    isAshfenVillagePositionBlocked(
      state.hero.x,
      state.hero.y,
      getAshfenVillagers(ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION),
      false,
      undefined,
      ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    ),
    false,
  );
});

test("the Drowned Bellwarden hammers close heroes, tolls at range and surfaces beside distant ones", () => {
  const run = (heroX: number, enemyPatch: object = {}) => {
    const state: any = {
      villageOpen: true, villageTownId: "bellwater", bellwaterAreaId: "bellShrine",
      bellwaterShrineQuestAccepted: true, depth: 8, lastId: 1, shots: [], enemies: [],
    };
    startBellwaterShrineEncounter(state);
    const boss = Object.assign(state.enemies[0], enemyPatch);
    const hero = { x: heroX, y: 160 };
    let damage = 0;
    const kinds = new Set<string>();
    for (let tick = 0; tick < 240; tick += 1) {
      boss.atkCd = Math.max(0, boss.atkCd - 1 / 60); // The shared enemy loop counts this down.
      updateDrownedBellwarden(boss, {
        state, hero, dt: 1 / 60,
        moveEnemy: (x, y) => { boss.x = x; boss.y = y; },
        hurtHero: (amount) => { damage += amount; return true; },
        playSound: () => {},
        spawnParticles: () => {},
      });
      if (boss.bossTelegraphKind) kinds.add(boss.bossTelegraphKind);
    }
    return { state, boss, damage, kinds };
  };
  const close = run(180, { castCd: 99 });
  assert.ok(close.kinds.has("melee") && close.damage > 0);
  assert.equal(close.boss.boss, undefined, "shrine boss must not trigger dungeon boss rewards");
  const ranged = run(140, { spd: 0, castCd: 0 });
  assert.ok(ranged.kinds.has("volley") && ranged.state.shots.length >= 3);
  const far = run(40, { spd: 0, castCd: 99, reaperBlinkCooldown: 0 });
  assert.ok(far.kinds.has("ripple"));
  assert.ok(Math.abs(far.boss.x - 40) < 1, "it resurfaces where the hero stood");
  const enraged = run(140, { spd: 0, castCd: 0, hp: 100 });
  assert.equal(enraged.boss.phase, 1);
  assert.ok(enraged.state.shots.length >= 10);
});

test("a shrine guardian knocked over water returns to its last dry footing", () => {
  const enemy: any = { bellwaterShrineEnemy: true, x: 192, y: 160 };
  keepShrineEnemiesOnStone({ enemies: [enemy] });
  enemy.x = 80;
  enemy.y = 200;
  keepShrineEnemiesOnStone({ enemies: [enemy] });
  assert.deepEqual([enemy.x, enemy.y], [192, 160]);
});
