import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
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
    [64, 32, 8, 20],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("goblin").cellWidth,
      getEnemyAtlasDefinition("goblin").cellHeight,
      getEnemyAtlasDefinition("goblin").fps,
      getEnemyAtlasDefinition("goblin").standingHeight,
    ],
    [64, 32, 8, 20],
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
    { idle: 4, run: 6, jump: 3, attack: 9, attack2: 7, hurt: 4, death: 8 },
  );
  assert.deepEqual(
    getEnemyAtlasDefinition("bat").counts,
    { idle: 4, run: 6, attack: 7, attack2: 12, hurt: 4, death: 10, magicBullet: 4 },
  );
  assert.deepEqual(getEnemyAtlasDefinition("knight").counts, {
    idle: 4, run: 8, jump: 3, attack: 7, attack2: 6, hurt: 4, death: 4,
    shieldUp: 5, deflect: 5,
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
    goblin: 1, skeleton: 1, boneArcher: 1, slime: 1, eye: 1,
    knight: 1, advancedGoblin: 1, eliteGoblin: 1, warlock: 1.5,
  });
  assert.equal(
    getEnemyAtlasDefinition("warlock").url,
    "/enemies/tiny-fantasy/Warlock.png",
  );
  assert.equal(getEnemyAtlasDefinition("skeleton").url, "/enemies/tiny-fantasy/Skeleton.png");
  assert.equal(getEnemyAtlasDefinition("goblin").url, "/enemies/tiny-fantasy/BasicGoblin.png");
  assert.equal(getEnemyAtlasDefinition("slime").url, "/enemies/tiny-fantasy/Slime.png");
  assert.equal(getEnemyAtlasDefinition("bat").url, "/enemies/tiny-fantasy/Eye.png");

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
    [28, 21, 10, 18, { down: 7, right: 6, up: 6, attack: 5, hurt: 3, death: 5 }],
  );
  assert.deepEqual(
    [
      getEnemyAtlasDefinition("ogre").cellWidth,
      getEnemyAtlasDefinition("ogre").cellHeight,
      getEnemyAtlasDefinition("ogre").fps,
      getEnemyAtlasDefinition("ogre").standingHeight,
      getEnemyAtlasDefinition("ogre").counts,
    ],
    [68, 72, 8, 30, { down: 8, right: 8, up: 8, attack: 6, hurt: 3, death: 6 }],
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
  assert.deepEqual(getMonsterAtlasFrame("skeleton", "attack", "right", 0.25), {
    row: 3,
    column: 3,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("goblin", "hurt", "down", 0.5), {
    row: 5,
    column: 3,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("skeleton", "death", "left", 0.45), {
    row: 6,
    column: 4,
    flipX: true,
  });
  assert.deepEqual(getMonsterAtlasFrame("bat", "attack", "up", 0.35), {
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
    row: 5,
    column: 2,
    flipX: false,
  });
  assert.deepEqual(getMonsterAtlasFrame("knight", "deflect", "left", 0.3), {
    row: 6,
    column: 3,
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
    ["BasicGoblin.png", "goblin"],
    ["Skeleton.png", "skeleton"],
    ["BoneArcher.png", "boneArcher"],
    ["Slime.png", "slime"],
    ["Eye.png", "bat"],
    ["Knight.png", "knight"],
    ["AdvancedGoblin.png", "advancedGoblin"],
    ["EliteGoblin.png", "eliteGoblin"],
    ["Warlock.png", "warlock"],
  ] as const;
  const assetDir = new URL("../../../public/enemies/tiny-fantasy/", import.meta.url);
  for (const [filename, kind] of tinyAssets) {
    const { url, cellWidth, cellHeight, rows, counts } = getEnemyAtlasDefinition(kind);
    assert.equal(url, `/enemies/tiny-fantasy/${filename}`);
    const png = readFileSync(new URL(filename, assetDir));
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    // Every named frame has to exist on the sheet.
    assert.ok(png.readUInt32BE(16) >= Math.max(...Object.values(counts)) * cellWidth, `${filename} width`);
    assert.ok(png.readUInt32BE(20) >= (Math.max(...Object.values(rows)) + 1) * cellHeight, `${filename} height`);
  }
  assert.ok(readdirSync(assetDir).every((name) => !name.includes("-Sheet-90")));
});

const columnOf = (kind: Parameters<typeof getMonsterAtlasFrame>[0], pose: ReturnType<typeof getEnemyAtlasAnimation>) => {
  assert.ok(pose);
  return getMonsterAtlasFrame(kind, pose.animation, "down", pose.elapsed).column;
};

test("Tiny Fantasy idle and run rows animate; side-facing art mirrors only to the left", () => {
  const enemy = makeEnemy("goblin");
  enemy.id = 7;
  enemy.atkCd = 5;
  assert.equal(getEnemyAtlasAnimation(enemy, 0, false)?.animation, "idle");
  assert.equal(getEnemyAtlasAnimation(enemy, 0.4, false)?.elapsed, 0.4);
  assert.equal(getEnemyAtlasAnimation(enemy, 1, true)?.animation, "run");
  assert.equal(getEnemyAtlasAnimation(enemy, 1, true)?.elapsed, 0);
  assert.ok(Math.abs((getEnemyAtlasAnimation(enemy, 1.1, true)?.elapsed ?? 0) - 0.1) < 1e-9);
  assert.equal(getEnemyAtlasAnimation(enemy, 1.3, false)?.animation, "idle");
  assert.equal(getMonsterAtlasFrame("goblin", "idle", "down", 0.2).row, 0);
  assert.equal(getMonsterAtlasFrame("goblin", "walk", "right", 0.2).column, 1);
  assert.equal(getMonsterAtlasFrame("goblin", "run", "up", 0.4).row, 1);
  assert.equal(getMonsterAtlasFrame("goblin", "run", "left", 0.4).flipX, true);
});

test("every kind walks from the ground it covers, even when the AI does not flag it", () => {
  for (const kind of ["slime", "knight", "wolf", "ogre"] as const) {
    const enemy = makeEnemy(kind);
    enemy.atkCd = 5;
    const sideView = getEnemyAtlasDefinition(kind).sideView;
    const columns = new Set<number>();
    for (let frame = 0; frame < 60; frame += 1) {
      enemy.x += 0.5;
      const pose = getEnemyAtlasAnimation(enemy, frame / 60, false, 80, 60);
      if (frame > 0) assert.equal(pose?.animation, sideView ? "run" : "walk", kind);
      columns.add(columnOf(kind, pose));
      // Drawing twice in one frame must not hurry the feet.
      assert.equal(getEnemyAtlasAnimation(enemy, frame / 60, false, 80, 60)?.elapsed, pose?.elapsed);
    }
    assert.ok(columns.size >= 4, `${kind} strides`);
  }
});

test("a melee swing winds up on the cooldown, lands with the hit and follows through", () => {
  const enemy = makeEnemy("skeleton");
  enemy.atkCd = 0.5;
  assert.equal(getEnemyAtlasAnimation(enemy, 1, false, 10)?.animation, "idle");
  enemy.atkCd = 0.1;
  const windup = getEnemyAtlasAnimation(enemy, 1.4, false, 10);
  assert.equal(windup?.animation, "attack");
  assert.ok(columnOf("skeleton", windup) < 2, "still winding up");
  assert.ok((windup?.lunge ?? 0) < 0, "leans back first");

  enemy.atkCd = 0.9;
  const strike = getEnemyAtlasAnimation(enemy, 1.5, false, 10);
  assert.equal(strike?.animation, "attack");
  assert.equal(columnOf("skeleton", strike), 2, "the blow shows on the frame it lands");
  assert.ok((strike?.lunge ?? 0) > 0);
  enemy.atkCd = 0.8;
  assert.ok(columnOf("skeleton", getEnemyAtlasAnimation(enemy, 1.6, false, 10)) > 2);
  enemy.atkCd = 0.5;
  assert.equal(getEnemyAtlasAnimation(enemy, 1.9, false, 10)?.animation, "idle");
});

test("every third swing uses the second attack without changing cooldown timing", () => {
  const enemy = makeEnemy("goblin");
  const swings: string[] = [];
  let time = 1;
  for (let swing = 0; swing < 6; swing += 1) {
    enemy.atkCd = 0.05;
    const windup = getEnemyAtlasAnimation(enemy, time, false, 10)?.animation;
    enemy.atkCd = 1;
    const strike = getEnemyAtlasAnimation(enemy, time + 0.05, false, 10)?.animation;
    assert.equal(strike, windup, "one swing keeps one animation");
    assert.equal(enemy.atkCd, 1);
    swings.push(String(strike));
    enemy.atkCd = 0.4;
    getEnemyAtlasAnimation(enemy, time + 0.65, false, 10);
    time += 1;
  }
  assert.deepEqual(swings, ["attack", "attack", "attack2", "attack", "attack", "attack2"]);
});

test("bone archers draw across their whole aim and loose when it ends", () => {
  const archer = makeEnemy("boneArcher");
  const columns: number[] = [];
  let time = 1;
  for (const aimT of [0.78, 0.6, 0.4, 0.2, 0.02]) {
    archer.aimT = aimT;
    const pose = getEnemyAtlasAnimation(archer, time, false, 80);
    assert.equal(pose?.animation, "attack");
    columns.push(columnOf("boneArcher", pose));
    time += 0.19;
  }
  assert.deepEqual(columns, [...columns].sort((a, b) => a - b));
  assert.equal(columns[0], 0);
  assert.equal(columns.at(-1), 4, "fully drawn just before release");
  archer.aimT = undefined;
  assert.equal(columnOf("boneArcher", getEnemyAtlasAnimation(archer, time, false, 80)), 5);
  assert.equal(getEnemyAtlasAnimation(archer, time + 0.4, false, 80)?.animation, "idle");
});

test("attack animation reach is kind-specific without changing enemy combat state", () => {
  const cases = [
    ["skeleton", 12],
    ["goblin", 12],
    ["slime", 12],
    ["bat", 12],
    ["wolf", 14],
    ["boar", 22],
    ["ogre", 20],
    ["wisp", 12],
  ] as const;
  for (const [kind, reach] of cases) {
    const enemy = makeEnemy(kind);
    enemy.atkCd = 0.1;
    assert.equal(getEnemyAtlasAnimation(enemy, 1, false, reach)?.animation, "attack", `${kind} at reach`);
    const idleAnimation = ["skeleton", "goblin", "slime", "bat"].includes(kind) ? "idle" : "walk";
    assert.equal(
      getEnemyAtlasAnimation(enemy, 1.01, false, reach + 0.1)?.animation,
      idleAnimation,
      `${kind} beyond reach`,
    );
    assert.equal(enemy.atkCd, 0.1);
    assert.equal(enemy.hp, 10);
  }
  // Ranged kinds only attack from their own telegraphs.
  for (const kind of ["boneArcher", "warlock"] as const) {
    const enemy = makeEnemy(kind);
    assert.equal(getEnemyAtlasAnimation(enemy, 1, false, 5)?.animation, "idle", kind);
  }
});

test("Wolves crouch, leap and land; Boars paw the ground before charging", () => {
  const wolf = makeEnemy("wolf");
  wolf.wolfLungeWindup = 0.6;
  assert.equal(columnOf("wolf", getEnemyAtlasAnimation(wolf, 1)), 0);
  wolf.wolfLungeWindup = 0.1;
  assert.equal(columnOf("wolf", getEnemyAtlasAnimation(wolf, 1.5)), 1);
  wolf.wolfLungeWindup = undefined;
  wolf.wolfLungeT = 0.6;
  assert.equal(columnOf("wolf", getEnemyAtlasAnimation(wolf, 1.6)), 2);
  wolf.wolfLungeT = 0.1;
  assert.equal(columnOf("wolf", getEnemyAtlasAnimation(wolf, 2.1)), 3);
  wolf.wolfLungeT = undefined;
  wolf.wolfRecoverT = 0.3;
  assert.equal(columnOf("wolf", getEnemyAtlasAnimation(wolf, 2.2)), 4);

  const boar = makeEnemy("boar");
  const pawing = new Set<number>();
  for (let step = 0; step < 34; step += 1) {
    boar.chargeWindup = 0.68 - step / 50;
    const pose = getEnemyAtlasAnimation(boar, 2 + step / 50);
    assert.equal(pose?.animation, "attack");
    pawing.add(columnOf("boar", pose));
  }
  assert.deepEqual([...pawing].sort(), [0, 4]);
});

test("Ogre slam raises the club for the whole windup and lands as it ends", () => {
  const ogre = makeEnemy("ogre");
  ogre.ogreSlamT = 0.8;
  assert.equal(columnOf("ogre", getEnemyAtlasAnimation(ogre, 3)), 0);
  ogre.ogreSlamT = 0.05;
  assert.equal(columnOf("ogre", getEnemyAtlasAnimation(ogre, 3.75)), 1);
  ogre.ogreSlamT = undefined;
  ogre.atkCd = 2;
  assert.equal(columnOf("ogre", getEnemyAtlasAnimation(ogre, 3.8)), 2);
});

test("hurt row starts with the white flash and plays out while the enemy recoils", () => {
  const enemy = makeEnemy();
  enemy.atkCd = 5;
  enemy.hurtT = 0.2;
  enemy.hitFlashT = ENEMY_HIT_FLASH_MS / 1000;
  const flash = getEnemyAtlasAnimation(enemy, 2);
  assert.equal(flash?.animation, "hurt");
  assert.equal(flash?.elapsed, 0);
  assert.equal(flash?.opacity, 1);
  enemy.hitFlashT = 0;
  enemy.hurtT = 0.05;
  const recoil = getEnemyAtlasAnimation(enemy, 2.15);
  assert.equal(recoil?.animation, "hurt");
  assert.ok(columnOf("skeleton", recoil) >= 2);
  enemy.hurtT = 0;
  assert.equal(getEnemyAtlasAnimation(enemy, 2.25)?.animation, "idle");
});

test("Warlocks fade out before they blink and fade back in", () => {
  const warlock = makeEnemy("warlock");
  warlock.bossTelegraphKind = "ripple";
  warlock.bossTelegraphT = 0.48;
  assert.ok((getEnemyAtlasAnimation(warlock, 1)?.opacity ?? 0) > 0.95);
  warlock.bossTelegraphT = 0.12;
  assert.ok((getEnemyAtlasAnimation(warlock, 1.36)?.opacity ?? 1) < 0.3);
  warlock.bossTelegraphKind = undefined;
  warlock.bossTelegraphT = undefined;
  warlock.x += 90;
  assert.equal(getEnemyAtlasAnimation(warlock, 1.5)?.opacity, 0);
  assert.equal(getEnemyAtlasAnimation(warlock, 1.8)?.opacity, 1);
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
    const fadeStart =
      definition.counts.death / (definition.animationFps?.death ?? definition.fps) + 0.18;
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
    naturalWidth = 832;
    naturalHeight = 224;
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
    assert.deepEqual(drawCalls[0]?.slice(1), [0, 32, 64, 32, -11, -2, 64, 32]);
    assert.equal(ctx.imageSmoothingEnabled, false);
    assert.ok(ellipseCalls[0]?.slice(0, 5).every(Number.isInteger));

    const goblin = makeEnemy("goblin");
    goblin.x = 20.6;
    goblin.y = 30.4;
    assert.equal(drawEnemyAtlasAnimation(ctx, goblin, "walk", 0), true);
    assert.deepEqual(drawCalls[1]?.slice(1), [0, 32, 64, 32, -11, -2, 64, 32]);

    for (const [kind, url] of [
      ["slime", "/enemies/tiny-fantasy/Slime.png"],
      ["bat", "/enemies/tiny-fantasy/Eye.png"],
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
    naturalWidth = 832;
    naturalHeight = 224;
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
    assert.deepEqual([...new Set(sourceCells)], [0, 64, 128, 192]);
  } finally {
    if (originalImageDescriptor) {
      Object.defineProperty(globalThis, "Image", originalImageDescriptor);
    } else {
      delete (globalThis as typeof globalThis & { Image?: typeof Image }).Image;
    }
  }
});
