import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  beginEnemyAtlasDeath,
  drawEnemyAtlasAnimation,
  getEnemyAtlasAnimation,
  getEnemyAtlasDeathProgress,
  getEnemyAtlasDefinition,
  getMonsterAtlasFrame,
  shouldRetainEnemyAtlasCorpse,
  TINY_FANTASY_SIZE_SCALE,
} from "./enemyAtlases";
import { drawEnemySprite } from "./sprites";
import type { SpriteEnemy } from "./types";
import { ENEMY_HIT_FLASH_MS } from "../hitProtection";

function makeEnemy(kind = "skeleton"): SpriteEnemy {
  return {
    id: Math.random(),
    kind,
    x: 20,
    y: 30,
    hp: 10,
    maxHp: 10,
    hurtT: 0,
    atkCd: 0,
    dir: "down",
  };
}

test("Tiny Fantasy metadata maps native side-view animation rows and frame counts", () => {
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("skeleton").cellWidth,
      getEnemyAtlasDefinition("skeleton").cellHeight,
      getEnemyAtlasDefinition("skeleton").fps,
      getEnemyAtlasDefinition("skeleton").standingHeight,
    ],
    [58, 29, 8, 18],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("goblin").cellWidth,
      getEnemyAtlasDefinition("goblin").cellHeight,
      getEnemyAtlasDefinition("goblin").fps,
      getEnemyAtlasDefinition("goblin").standingHeight,
    ],
    [58, 29, 8, 18],
  );
  assert.deepEqual(
    getEnemyAtlasDefinition("skeleton").counts,
    { idle: 4, run: 8, jump: 3, attack: 5, attack2: 7, hurt: 4, death: 13 },
  );
  assert.deepEqual(
    getEnemyAtlasDefinition("goblin").counts,
    { idle: 6, run: 8, jump: 3, attack: 6, attack2: 6, hurt: 4, death: 5 },
  );
  assert.deepEqual(
    getEnemyAtlasDefinition("slime").counts,
    { idle: 4, run: 6, jump: 3, attack: 9, attack2: 7, hurt: 4, death: 9 },
  );
  assert.deepEqual(
    getEnemyAtlasDefinition("bat").counts,
    { idle: 4, run: 6, attack: 7, attack2: 12, hurt: 4, death: 10, magicBullet: 4 },
  );
  assert.deepEqual(getEnemyAtlasDefinition("knight").counts, {
    idle: 4, run: 8, jump: 3, attack: 7, attack2: 6, hurt: 5, death: 5,
    shieldUp: 4, deflect: 4,
  });
  assert.deepEqual(getEnemyAtlasDefinition("advancedGoblin").counts, {
    idle: 6, run: 8, jump: 3, attack: 5, attack2: 6, hurt: 4, death: 10,
  });
  assert.deepEqual(getEnemyAtlasDefinition("eliteGoblin").counts, {
    idle: 6, run: 8, jump: 3, attack: 11, attack2: 9, hurt: 4, death: 8,
  });
  assert.deepEqual(getEnemyAtlasDefinition("warlock").counts, {
    idle: 4, run: 4, jump: 3, attack: 5, attack2: 11, hurt: 4, death: 11,
    magicBullet: 4,
  });
  assert.deepEqual(TINY_FANTASY_SIZE_SCALE, {
    goblin: 1, skeleton: 1, slime: 1, eye: 1,
    knight: 1, advancedGoblin: 1, eliteGoblin: 1, warlock: 1.5,
  });
  assert.equal(
    getEnemyAtlasDefinition("warlock").url,
    "/enemies/tiny-fantasy/Warlock-Sheet-90.png",
  );
  assert.equal(getEnemyAtlasDefinition("skeleton").url, "/enemies/tiny-fantasy/Skeleton-Sheet-90.png");
  assert.equal(getEnemyAtlasDefinition("goblin").url, "/enemies/tiny-fantasy/BasicGoblin-Sheet-90.png");
  assert.equal(getEnemyAtlasDefinition("slime").url, "/enemies/tiny-fantasy/Slime-Sheet-90.png");
  assert.equal(getEnemyAtlasDefinition("bat").url, "/enemies/tiny-fantasy/Eye-Sheet-90.png");

  assert.deepEqual(
    [
      getEnemyAtlasDefinition("wolf").cellWidth,
      getEnemyAtlasDefinition("wolf").cellHeight,
      getEnemyAtlasDefinition("wolf").fps,
      getEnemyAtlasDefinition("wolf").standingHeight,
      getEnemyAtlasDefinition("wolf").counts,
    ],
    [36, 21, 10, 18, { down: 7, right: 5, up: 8, attack: 5, hurt: 3, death: 6 }],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("boar").cellWidth,
      getEnemyAtlasDefinition("boar").cellHeight,
      getEnemyAtlasDefinition("boar").fps,
      getEnemyAtlasDefinition("boar").standingHeight,
      getEnemyAtlasDefinition("boar").counts,
    ],
    [28, 21, 10, 18, { down: 7, right: 6, up: 6, attack: 5, hurt: 3, death: 6 }],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("ogre").cellWidth,
      getEnemyAtlasDefinition("ogre").cellHeight,
      getEnemyAtlasDefinition("ogre").fps,
      getEnemyAtlasDefinition("ogre").standingHeight,
      getEnemyAtlasDefinition("ogre").counts,
    ],
    [68, 72, 8, 30, { down: 8, right: 8, up: 8, attack: 7, hurt: 3, death: 6 }],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("wisp").cellWidth,
      getEnemyAtlasDefinition("wisp").cellHeight,
      getEnemyAtlasDefinition("wisp").fps,
      getEnemyAtlasDefinition("wisp").standingHeight,
      getEnemyAtlasDefinition("wisp").counts,
    ],
    [33, 27, 8, 15, { down: 6, right: 6, up: 8, attack: 6, hurt: 3, death: 5 }],
  );
  assert.deepEqual(getMonsterAtlasFrame("skeleton", "walk", "up", 0.2), {
    row: 1,
    column: 1,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("goblin", "walk", "left", 0.34), {
    row: 1,
    column: 2,
    flipX: true,
  });
  assert.deepEqual(getMonsterAtlasFrame("skeleton", "attack", "right", 0.4), {
    row: 3,
    column: 3,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("goblin", "hurt", "down", 0.5), {
    row: 5,
    column: 3,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("skeleton", "death", "left", 0.5), {
    row: 6,
    column: 4,
    flipX: true,
  });
  assert.deepEqual(getMonsterAtlasFrame("bat", "attack", "up", 0.5), {
    row: 2,
    column: 4,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("bat", "death", "right", 9), {
    row: 5,
    column: 9,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("knight", "shieldUp", "right", 0.3), {
    row: 7,
    column: 2,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("knight", "deflect", "left", 0.3), {
    row: 8,
    column: 2,
    flipX: true,
  });
  assert.deepEqual(getMonsterAtlasFrame("bat", "magicBullet", "right", 0.3), {
    row: 6,
    column: 2,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("wolf", "walk", "left", 0.31), {
    row: 1,
    column: 3,
    flipX: true,
  });
  assert.deepEqual(getMonsterAtlasFrame("wisp", "attack", "up", 1), {
    row: 3,
    column: 5,
    flipX: false,
  });
});

test("the Knight uses its shield-up and deflect rows during its guard", () => {
  const knight = makeEnemy("knight");
  knight.knightGuardT = 0.8;
  assert.equal(getEnemyAtlasAnimation(knight, 1)?.animation, "shieldUp");
  knight.knightDeflectT = 0.4;
  assert.equal(getEnemyAtlasAnimation(knight, 1)?.animation, "deflect");
});

test("Tiny Fantasy sheets are installed and old goblin/skeleton sheets are removed", () => {
  const tinyAssets = [
    ["BasicGoblin-Sheet-90.png", 490, 202],
    ["Skeleton-Sheet-90.png", 778, 202],
    ["Slime-Sheet-90.png", 562, 202],
    ["Eye-Sheet-90.png", 734, 202],
    ["Knight-Sheet-90.png", 490, 259],
    ["AdvancedGoblin-Sheet-90.png", 605, 202],
    ["EliteGoblin-Sheet-90.png", 677, 202],
  ] as const;
  const assetDir = new URL("../../../public/enemies/tiny-fantasy/", import.meta.url);
  for (const [filename, width, height] of tinyAssets) {
    const png = readFileSync(new URL(filename, assetDir));
    assert.equal(png.readUInt32BE(16), width, `${filename} width`);
    assert.equal(png.readUInt32BE(20), height, `${filename} height`);
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
  }
  assert.equal(getEnemyAtlasDefinition("knight").url, "/enemies/tiny-fantasy/Knight-Sheet-90.png");
  assert.equal(getEnemyAtlasDefinition("advancedGoblin").url, "/enemies/tiny-fantasy/AdvancedGoblin-Sheet-90.png");
  assert.equal(getEnemyAtlasDefinition("eliteGoblin").url, "/enemies/tiny-fantasy/EliteGoblin-Sheet-90.png");
});

test("Tiny Fantasy idle and run rows animate; side-facing art mirrors only to the left", () => {
  const enemy = makeEnemy("goblin");
  assert.equal(getEnemyAtlasAnimation(enemy, 0, false)?.animation, "idle");
  assert.equal(getEnemyAtlasAnimation(enemy, 0.4, false)?.animation, "idle");
  assert.equal(getEnemyAtlasAnimation(enemy, 0.4, false)?.elapsed, 0.4);
  assert.equal(getEnemyAtlasAnimation(enemy, 1, true)?.animation, "run");
  assert.equal(getEnemyAtlasAnimation(enemy, 1, true)?.elapsed, 0);
  assert.equal(getEnemyAtlasAnimation(enemy, 1.1, true)?.elapsed, 0.1);
  assert.ok(Math.abs((getEnemyAtlasAnimation(enemy, 1.2, true)?.elapsed ?? 0) - 0.2) < 1e-9);
  assert.equal(getEnemyAtlasAnimation(enemy, 1.3, false)?.animation, "idle");
  assert.equal(getMonsterAtlasFrame("goblin", "idle", "down", 0.2).row, 0);
  assert.equal(getMonsterAtlasFrame("goblin", "walk", "right", 0.2).column, 1);
  assert.equal(getMonsterAtlasFrame("goblin", "run", "up", 0.4).row, 1);
  assert.equal(getMonsterAtlasFrame("goblin", "run", "left", 0.4).flipX, true);
});

test("attack row winds up from the existing attack cooldown and reaches strike frame on hit", () => {
  const enemy = makeEnemy("skeleton");
  enemy.atkCd = 0.55;
  const opening = getEnemyAtlasAnimation(enemy, 1, false, 10);
  assert.equal(opening?.animation, "attack");
  assert.ok(Math.abs((opening?.elapsed ?? 0) - 0.075) < 1e-9);

  enemy.atkCd = 0.3;
  const windup = getEnemyAtlasAnimation(enemy, 1.25, false, 10);
  assert.equal(windup?.animation, "attack");
  assert.ok(Math.abs((windup?.elapsed ?? 0) - 0.325) < 1e-9);

  enemy.atkCd = 0.9;
  const strike = getEnemyAtlasAnimation(enemy, 1.3, false, 10);
  assert.equal(strike?.animation, "attack");
  assert.equal(strike?.elapsed, 0.625);
  assert.equal(getEnemyAtlasAnimation(enemy, 1.36, false, 10)?.animation, "idle");
});

test("Tiny Fantasy attack 2 is used occasionally without changing cooldown timing", () => {
  const enemy = makeEnemy("goblin");
  enemy.atkCd = 0.2;
  assert.equal(getEnemyAtlasAnimation(enemy, 1, false, 10)?.animation, "attack");
  enemy.atkCd = 0.4;
  assert.equal(getEnemyAtlasAnimation(enemy, 2, false, 10)?.animation, "attack");
  enemy.atkCd = 0.6;
  const alternate = getEnemyAtlasAnimation(enemy, 3, false, 10);
  assert.equal(alternate?.animation, "attack2");
  assert.equal(enemy.atkCd, 0.6);
  assert.equal(getMonsterAtlasFrame("goblin", "attack2", "right", 1).column, 5);
});

test("bone archer uses the Skeleton attack row while its existing aim telegraph is active", () => {
  const archer = makeEnemy("boneArcher");
  archer.aimT = 0.4;
  const pose = getEnemyAtlasAnimation(archer, 1, false, 80);
  assert.equal(pose?.animation, "attack");
  assert.ok((pose?.elapsed ?? 0) > 0);
  assert.equal(getMonsterAtlasFrame("boneArcher", "attack", "right", pose?.elapsed ?? 0).row, 3);
  assert.equal(archer.aimT, 0.4);
});

test("attack animation reach is kind-specific without changing enemy combat state", () => {
  const cases = [
    ["skeleton", 12],
    ["boneArcher", 12],
    ["goblin", 12],
    ["slime", 12],
    ["bat", 12],
    ["wolf", 14],
    ["boar", 14],
    ["ogre", 20],
    ["wisp", 12],
  ] as const;
  for (const [kind, reach] of cases) {
    const enemy = makeEnemy(kind);
    enemy.atkCd = 0.1;
    assert.equal(getEnemyAtlasAnimation(enemy, 1, false, reach)?.animation, "attack", `${kind} at reach`);
    const idleAnimation = ["skeleton", "boneArcher", "goblin", "slime", "bat"].includes(kind)
      ? "idle"
      : "walk";
    assert.equal(
      getEnemyAtlasAnimation(enemy, 1.01, false, reach + 0.1)?.animation,
      idleAnimation,
      `${kind} beyond reach`,
    );
    assert.equal(enemy.atkCd, 0.1);
    assert.equal(enemy.hp, 10);
  }
});

test("Wolf lunge and Boar charge telegraphs hold matching atlas attack poses", () => {
  const wolf = makeEnemy("wolf");
  wolf.wolfLungeWindup = 0.4;
  assert.equal(getMonsterAtlasFrame(
    "wolf",
    getEnemyAtlasAnimation(wolf, 1)?.animation ?? "walk",
    "down",
    getEnemyAtlasAnimation(wolf, 1)?.elapsed ?? 0,
  ).column, 1);
  wolf.wolfLungeWindup = undefined;
  wolf.wolfLungeT = 0.4;
  assert.equal(getMonsterAtlasFrame(
    "wolf",
    getEnemyAtlasAnimation(wolf, 1.1)?.animation ?? "walk",
    "down",
    getEnemyAtlasAnimation(wolf, 1.1)?.elapsed ?? 0,
  ).column, getEnemyAtlasDefinition("wolf").counts.attack - 1);

  const boar = makeEnemy("boar");
  boar.chargeWindup = 0.4;
  const boarPose = getEnemyAtlasAnimation(boar, 2);
  assert.equal(boarPose?.animation, "attack");
  assert.equal(getMonsterAtlasFrame("boar", "attack", "down", boarPose?.elapsed ?? 0).column, 0);
});

test("Ogre slam attack pose advances across its configured windup", () => {
  const ogre = makeEnemy("ogre");
  ogre.ogreSlamT = 0.4;
  const pose = getEnemyAtlasAnimation(ogre, 3);
  assert.equal(pose?.animation, "attack");
  assert.ok(Math.abs((pose?.elapsed ?? 0) - (7 / 8) / 2) < 1e-9);
});

test("hurt row uses the existing white-flash interval", () => {
  const enemy = makeEnemy();
  enemy.hitFlashT = ENEMY_HIT_FLASH_MS / 1000;
  assert.deepEqual(getEnemyAtlasAnimation(enemy, 2), {
    animation: "hurt",
    elapsed: 0,
    opacity: 1,
  });
  enemy.hitFlashT = 0.04;
  assert.equal(getEnemyAtlasAnimation(enemy, 2.04)?.animation, "hurt");
  assert.equal(getMonsterAtlasFrame("skeleton", "hurt", "down", 0.15).column, 1);
  enemy.hitFlashT = 0;
  assert.equal(getEnemyAtlasAnimation(enemy, 2.08)?.animation, "idle");
});

test("atlased enemies stay out of combat while their death row holds and fades", () => {
  for (const kind of [
    "skeleton", "boneArcher", "goblin", "slime", "bat", "wolf", "boar", "ogre", "wisp",
  ] as const) {
    const enemy = makeEnemy(kind);
    enemy.hp = 0;
    assert.equal(beginEnemyAtlasDeath(enemy, 4), true);
    assert.equal(beginEnemyAtlasDeath(enemy, 4.1), false);
    assert.equal(getEnemyAtlasAnimation(enemy, 4)?.animation, "death");
    const definition = getEnemyAtlasDefinition(kind);
    assert.equal(
      getMonsterAtlasFrame(kind, "death", "down", 9).column,
      definition.counts.death - 1,
    );
    const fadeStart = definition.counts.death / definition.fps + 0.18;
    assert.ok(
      Math.abs((getEnemyAtlasDeathProgress(enemy, 4 + fadeStart)?.opacity ?? 0) - 1) < 1e-9,
    );
    const fading = getEnemyAtlasDeathProgress(enemy, 4 + fadeStart + 0.25);
    assert.equal(fading?.active, true);
    assert.ok(Math.abs((fading?.opacity ?? 1) - 0.5) < 1e-9);
    const fadeEnd = fadeStart + 0.5;
    assert.equal(shouldRetainEnemyAtlasCorpse(enemy, 4 + fadeEnd + 0.001), false);
    assert.equal(getEnemyAtlasAnimation(enemy, 4 + fadeEnd + 0.001), null);
  }
});

test("bosses continue using their existing sprite path", () => {
  assert.equal(getEnemyAtlasAnimation(makeEnemy("thornlord"), 0, true), null);
  assert.equal(beginEnemyAtlasDeath(makeEnemy("thornlord"), 0), false);
});

test("Tiny Fantasy frames draw at native scale with crisp pixels, feet anchors and mirrored left views", () => {
  const originalImageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "Image");
  const drawCalls: unknown[][] = [];
  const scales: number[][] = [];
  const ellipseCalls: number[][] = [];
  class StubImage {
    complete = true;
    naturalWidth = 778;
    naturalHeight = 202;
    src = "";
  }
  Object.defineProperty(globalThis, "Image", {
    configurable: true,
    writable: true,
    value: StubImage,
  });
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: "",
    save() {},
    restore() {},
    beginPath() {},
    ellipse(...args: number[]) { ellipseCalls.push(args); },
    fill() {},
    translate() {},
    scale(x: number, y: number) { scales.push([x, y]); },
    drawImage(...args: unknown[]) { drawCalls.push(args); },
  } as unknown as CanvasRenderingContext2D;
  try {
    const skeleton = makeEnemy("skeleton");
    skeleton.x = 20.6;
    skeleton.y = 30.4;
    assert.equal(drawEnemyAtlasAnimation(ctx, skeleton, "walk", 0), true);
    assert.deepEqual(drawCalls[0]?.slice(1), [0, 29, 58, 29, -8, 1, 58, 29]);
    assert.equal(ctx.imageSmoothingEnabled, false);
    assert.ok(ellipseCalls[0]?.slice(0, 5).every(Number.isInteger));

    const goblin = makeEnemy("goblin");
    goblin.x = 20.6;
    goblin.y = 30.4;
    assert.equal(drawEnemyAtlasAnimation(ctx, goblin, "walk", 0), true);
    assert.deepEqual(drawCalls[1]?.slice(1), [0, 29, 58, 29, -8, 1, 58, 29]);

    for (const [kind, url] of [
      ["slime", "/enemies/tiny-fantasy/Slime-Sheet-90.png"],
      ["bat", "/enemies/tiny-fantasy/Eye-Sheet-90.png"],
    ] as const) {
      const enemy = makeEnemy(kind);
      assert.equal(drawEnemyAtlasAnimation(ctx, enemy, "idle", 0), true);
      assert.equal((drawCalls.at(-1)?.[0] as StubImage).src, url);
    }

    skeleton.dir = "left";
    drawEnemyAtlasAnimation(ctx, skeleton, "walk", 0);
    assert.deepEqual(scales.at(-1), [-1, 1]);
    assert.ok(ellipseCalls.at(-1)?.slice(0, 5).every(Number.isInteger));

    const wisp = makeEnemy("wisp");
    wisp.x = 20.6;
    wisp.y = 30.4;
    wisp.dir = "left";
    drawEnemyAtlasAnimation(ctx, wisp, "walk", 0);
    const wispDraw = drawCalls.at(-1) ?? [];
    assert.equal(wispDraw.length, 9);
    assert.ok(Number.isInteger(wispDraw[5]));
    assert.ok(Number.isInteger(wispDraw[6]));
    assert.deepEqual(scales.at(-1), [-1, 1]);
  } finally {
    if (originalImageDescriptor) {
      Object.defineProperty(globalThis, "Image", originalImageDescriptor);
    } else {
      delete (globalThis as typeof globalThis & { Image?: typeof Image }).Image;
    }
  }
});

test("walk animation keeps advancing when the renderer creates screen-space copies", () => {
  const originalImageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "Image");
  class StubImage {
    complete = true;
    naturalWidth = 778;
    naturalHeight = 202;
    src = "";
  }
  Object.defineProperty(globalThis, "Image", {
    configurable: true,
    writable: true,
    value: StubImage,
  });
  const sourceCells: number[] = [];
  const ctx = {
    globalAlpha: 1,
    filter: "none",
    imageSmoothingEnabled: true,
    fillStyle: "",
    save() {},
    restore() {},
    beginPath() {},
    ellipse() {},
    fill() {},
    translate() {},
    scale() {},
    drawImage(_image: unknown, ...args: number[]) {
      sourceCells.push(args[0] ?? -1);
    },
  } as unknown as CanvasRenderingContext2D;
  try {
    const enemy = makeEnemy("skeleton");
    enemy.dir = "right";
    enemy.moving = true;
    enemy.atkCd = 5;
    const sourcePositions = [0, 0.11, 0.22, 0.33, 0.44];
    for (const time of sourcePositions) {
      drawEnemySprite(
        ctx,
        { ...enemy, x: enemy.x - 40, y: enemy.y },
        time,
        80,
        1,
        enemy,
      );
    }
    assert.deepEqual([...new Set(sourceCells)], [0, 58, 116, 174]);
  } finally {
    if (originalImageDescriptor) {
      Object.defineProperty(globalThis, "Image", originalImageDescriptor);
    } else {
      delete (globalThis as typeof globalThis & { Image?: typeof Image }).Image;
    }
  }
});
