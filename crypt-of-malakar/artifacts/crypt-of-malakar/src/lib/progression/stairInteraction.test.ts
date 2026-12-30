import assert from "node:assert/strict";
import { test } from "node:test";
import { processStairTile } from "./stairInteraction";

function dependencies(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  return {
    calls,
    value: {
      stairsUp: 11,
      villageHubVersion: 1,
      finalDepthForMapCatalog: () => 12,
      getBossForDepth: (depth: number) => depth === 4 ? "malakar" : null,
      isWild: (depth: number) => depth >= 5,
      travelToFloor: (state: any, depth: number) => { calls.push(`travel:${depth}`); state.depth = depth; },
      returnFromBossToVillage: (_state: any, kind: string, walkable: boolean) =>
        calls.push(`village:${kind}:${walkable}`),
      random: () => 0.5,
      ...overrides,
    },
  };
}

test("stairs travel up or down only after leaving the arrival tile", () => {
  const { value, calls } = dependencies();
  const state: any = { depth: 3, travelArrivalIndex: -1, bossAlive: false };
  assert.deepEqual(processStairTile(state, 11, value), {
    kind: "travel",
    depth: 2,
    enteredForest: false,
  });
  assert.deepEqual(processStairTile(state, 2, value), {
    kind: "travel",
    depth: 3,
    enteredForest: false,
  });
  assert.deepEqual(calls, ["travel:2", "travel:3"]);
});

test("a living boss blocks stairs and a defeated boss returns to Ashfen", () => {
  const { value, calls } = dependencies();
  const blocked: any = { depth: 4, travelArrivalIndex: -1, bossAlive: true, msgT: 0 };
  assert.equal(processStairTile(blocked, 4, value).kind, "boss-blocked");
  assert.match(blocked.msg, /MALAKAR BARS THE WAY/);

  const bossCleared: any = {
    depth: 4,
    travelArrivalIndex: -1,
    bossAlive: false,
    villageHubVersion: 1,
    bossStage: "arena",
    walkableVillage: true,
    mapCatalogVersion: 6,
  };
  assert.deepEqual(processStairTile(bossCleared, 4, value), {
    kind: "village-walkable",
    bossKind: "malakar",
  });
  assert.deepEqual(calls, ["village:malakar:true"]);
});

test("the v7 Malakar portal returns to Ashfen so the player can continue through the Wilds road", () => {
  const events: string[] = [];
  const state: any = {
    depth: 4,
    mapCatalogVersion: 7,
    villageHubVersion: 1,
    bossStage: "arena",
    bossAlive: false,
    walkableVillage: true,
    travelArrivalIndex: -1,
    hero: { x: 20, y: 30 },
    particles: [],
    floats: [],
    shake: 0,
  };
  const result = processStairTile(state, 4, {
    stairsUp: 12,
    villageHubVersion: 1,
    finalDepthForMapCatalog: () => 8,
    getBossForDepth: (depth: number) => depth === 4 ? "malakar" : null,
    isWild: (depth: number) => depth >= 5,
    travelToFloor: (_state: any, depth: number) => {
      state.depth = depth;
      events.push(`travel:${depth}`);
    },
    returnFromBossToVillage: () => events.push("village"),
    random: () => 0,
  });
  assert.deepEqual(result, { kind: "village-walkable", bossKind: "malakar" });
  assert.deepEqual(events, ["village"]);
});

test("the final-floor exit reports victory and crossing into Wilds reports the region transition", () => {
  const { value } = dependencies();
  const final: any = { depth: 12, travelArrivalIndex: -1, bossAlive: false, mapCatalogVersion: 6 };
  assert.deepEqual(processStairTile(final, 4, value), { kind: "victory" });
  assert.equal(final.completed, true);

  const crossing: any = {
    depth: 4, travelArrivalIndex: -1, bossAlive: false, mapCatalogVersion: 6,
    hero: { x: 20, y: 30 }, particles: [], floats: [], shake: 0,
  };
  const crossingDeps = dependencies();
  const result = processStairTile(crossing, 4, crossingDeps.value);
  assert.equal(result.kind, "travel");
  assert.equal(result.enteredForest, true);
  assert.equal(crossing.particles.length, 44);
  assert.equal(crossing.msg, "THE FOREST");
});

test("the Thornlord's D8 portal stays sealed until the boss falls, then returns to Ashfen", () => {
  const events: string[] = [];
  const state: any = {
    depth: 8,
    mapCatalogVersion: 7,
    villageHubVersion: 1,
    bossStage: "arena",
    bossAlive: false,
    walkableVillage: true,
    travelArrivalIndex: -1,
    ashfenQuests: { thornlordDefeated: false },
  };
  const deps = {
    stairsUp: 12,
    villageHubVersion: 1,
    finalDepthForMapCatalog: () => 12,
    getBossForDepth: (depth: number) => depth === 8 ? "thornlord" : null,
    isWild: (depth: number) => depth >= 5 && depth <= 8,
    travelToFloor: (_state: any, depth: number) => {
      state.depth = depth;
      events.push(`travel:${depth}`);
    },
    returnFromBossToVillage: () => events.push("village"),
    random: () => 0,
  };
  assert.equal(processStairTile(state, 4, deps).kind, "boss-blocked");
  assert.equal(state.msg, "THE FLOODED STAIR REMAINS SEALED");
  assert.deepEqual(events, []);

  state.ashfenQuests.thornlordDefeated = true;
  const result = processStairTile(state, 4, deps);
  assert.deepEqual(result, { kind: "village-walkable", bossKind: "thornlord" });
  assert.deepEqual(events, ["village"]);
});

test("the Reaper portal returns to Ashfen instead of ending the run on D12", () => {
  const events: string[] = [];
  const state: any = {
    depth: 12,
    mapCatalogVersion: 7,
    bossAlive: false,
    travelArrivalIndex: -1,
    walkableVillage: true,
    ashfenQuests: { reaperDefeated: true },
  };
  const deps = {
    ...dependencies().value,
    getBossForDepth: (depth: number) => depth === 12 ? "reaper" : null,
    returnFromBossToVillage: (_state: any, bossKind: string) => events.push(`village:${bossKind}`),
  };
  assert.deepEqual(processStairTile(state, 4, deps), {
    kind: "village-walkable",
    bossKind: "reaper",
  });
  assert.deepEqual(events, ["village:reaper"]);
  assert.equal(state.completed, undefined);
});

test("legacy ten-floor layouts keep their original D8-to-D9 route", () => {
  const state: any = {
    depth: 8,
    mapCatalogVersion: 4,
    travelArrivalIndex: -1,
    bossAlive: false,
  };
  const { value, calls } = dependencies();
  assert.deepEqual(processStairTile(state, 4, value), {
    kind: "travel",
    depth: 9,
    enteredForest: false,
  });
  assert.deepEqual(calls, ["travel:9"]);
});
