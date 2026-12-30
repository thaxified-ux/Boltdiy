import assert from "node:assert/strict";
import test from "node:test";
import {
  drawHudPixelText,
  drawGameHud,
  drawContextualMessages,
  findSafeStairBannerPosition,
  getContextualMessageBannerY,
  getHudVillageObjective,
  measureHudPixelText,
} from "./hud";
import { ASHFEN_HUB_SAVE_VERSION } from "../ashfenVillage";
import { ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION } from "../ashfenWalkableVillage";
import { TELEPORT_PIT_LAYOUT_VERSION, WILDS_RUNE_PUZZLE_LAYOUT_VERSION } from "../areaDefinitions";
import { formatVt323Text } from "./uiText";
import { drawFloatingCombatText } from "./effects";
import { RARITIES, RARITY_COLOR, RARITY_LABEL, rarityFromLabel } from "../rarityColors";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PixelText } from "../../components/PixelText";
import { getTargetArrowPosition, getWorldTargetCue } from "./targetArrow";

function pixelContext() {
  const rects: number[][] = [];
  const colors: string[] = [];
  const texts: string[] = [];
  const textColors: string[] = [];
  const imageDraws: unknown[][] = [];
  const ctx: any = {
    fillStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "top",
    save: () => undefined,
    restore: () => undefined,
    fillRect: (...rect: number[]) => {
      rects.push(rect);
      colors.push(ctx.fillStyle);
    },
    clearRect: () => undefined,
    fillText: (text: string) => {
      texts.push(text);
      textColors.push(ctx.fillStyle);
    },
    measureText: (text: string) => ({ width: text.length * 4 }),
    drawImage: (...args: unknown[]) => imageDraws.push(args),
  };
  return { ctx: ctx as CanvasRenderingContext2D, rects, colors, texts, textColors, imageDraws };
}

function makeHudState(overrides: Record<string, unknown> = {}) {
  return {
    hero: {
      hp: 20,
      maxHp: 20,
      mp: 10,
      maxMp: 10,
      xp: 0,
      nextXp: 100,
      level: 8,
      gold: 81,
      equip: {},
      classId: "warrior",
      bless: null,
      potHp: 0,
      potMp: 0,
    },
    level: {
      stairsUnlocked: false,
      stairsKillCount: 2,
      stairsKillGoal: 4,
      stairsTargetKilled: false,
      stairsTargetKind: "skeleton",
    },
    depth: 5,
    ancientRelics: 1,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    bossStage: "normal",
    bossAlive: false,
    malakarGateOpen: true,
    enemies: [],
    villageOpen: false,
    walkableVillage: false,
    villageConversationOpen: false,
    villagePromptOpen: false,
    nearbyVillageTarget: null,
    nearbyTomas: false,
    ...overrides,
  };
}

test("HUD text uses VT323 and replaces unsupported commas", () => {
  assert.equal(measureHudPixelText("A"), 5);
  assert.equal(measureHudPixelText("AB"), 10);
  assert.equal(measureHudPixelText("ABC"), 14);
  assert.equal(measureHudPixelText(" "), 5);
  assert.equal(measureHudPixelText("A@"), 10);
  assert.equal(measureHudPixelText(""), 0);

  const context = pixelContext();
  drawHudPixelText(context.ctx, "A,B", 2, 3, "#fff");
  assert.deepEqual(context.texts, ["A B"]);
  assert.match(context.ctx.font, /^400 .*px "VT323"$/);
  assert.equal(context.ctx.textBaseline, "top");
});

test("portrait area transition banners center vertically without moving landscape messages", () => {
  assert.equal(getContextualMessageBannerY("CRYPT D1 — UPSTAIRS", 240), 114);
  assert.equal(getContextualMessageBannerY("WILDS D5 — DOWNSTAIRS", 240), 114);
  assert.equal(getContextualMessageBannerY("FOUND RARE: IRON SWORD", 240), 40);
  assert.equal(getContextualMessageBannerY("CRYPT D1 — UPSTAIRS", 160), 40);
});

test("prose has no slash break markers while numeric progress remains intact", () => {
  assert.equal(formatVt323Text("Beneath it, stairs spiral down into the crypt."), "Beneath it stairs spiral down into the crypt.");
  assert.equal(formatVt323Text("Child / before it breaks"), "Child before it breaks");
  assert.equal(formatVt323Text("HP 23/23 · KILLS 0/3"), "HP 23/23 · KILLS 0/3");
});

test("DOM dialogue text uses the same slash-free formatting as canvas text", () => {
  const markup = renderToStaticMarkup(createElement(PixelText, { text: "Beneath it, stairs / HP 23/23" }));
  assert.match(markup, /Beneath it stairs HP 23\/23/);
  assert.doesNotMatch(markup, / \/ /);
});

test("outlined damage text uses white normal numbers and larger critical numbers", () => {
  const { ctx } = pixelContext();
  const painted: { font: string; color: string; x: number; y: number }[] = [];
  let outlines = 0;
  ctx.canvas = { width: 240 };
  ctx.measureText = (text: string) => ({ width: text.length * 5 });
  ctx.strokeText = () => { outlines += 1; };
  ctx.fillText = (_text: string, x: number, y: number) => painted.push({ font: ctx.font, color: ctx.fillStyle, x, y });
  drawFloatingCombatText(ctx, { floats: [
    { x: 90, y: 40, life: 0.8, text: "7", color: "#ffffff" },
    { x: 110, y: 40, life: 0.8, text: "CRIT! 10", color: "#ffd24a", critical: true },
  ] }, 0, 0);
  assert.equal(outlines, 2);
  assert.equal(painted[0].color, "#ffffff");
  assert.ok(Number(painted[0].font.split(" ")[1].replace("px", "")) >= 7);
  assert.ok(Number(painted[1].font.split(" ")[1].replace("px", "")) > Number(painted[0].font.split(" ")[1].replace("px", "")));
  assert.equal(painted[0].x, 90);
});

test("late-floor target arrows point to screen edges without covering the top HUD", () => {
  const right = getTargetArrowPosition({
    heroX: 120, heroY: 80, targetX: 500, targetY: 80,
    cameraX: 0, cameraY: 0, viewWidth: 240, viewHeight: 160,
  });
  assert.ok(right);
  assert.equal(right.x, 233);
  assert.equal(right.y, 80);
  const above = getTargetArrowPosition({
    heroX: 120, heroY: 80, targetX: 300, targetY: -100,
    cameraX: 0, cameraY: 0, viewWidth: 240, viewHeight: 160,
  });
  assert.ok(above);
  assert.ok(above.y >= 24);
  assert.ok(above.x >= 7 && above.x <= 233);
});

test("a dropped seal gets a marker when visible and an edge arrow when offscreen", () => {
  const visible = getWorldTargetCue({
    heroX: 80,
    heroY: 72,
    targetX: 120,
    targetY: 90,
    cameraX: 0,
    cameraY: 0,
    viewWidth: 240,
    viewHeight: 160,
    margin: 8,
    topInset: 25,
  });
  assert.deepEqual(visible, { type: "marker", x: 120, y: 90 });

  const offscreen = getWorldTargetCue({
    heroX: 180,
    heroY: 80,
    targetX: 360,
    targetY: 80,
    cameraX: 0,
    cameraY: 0,
    viewWidth: 240,
    viewHeight: 160,
    margin: 8,
    topInset: 25,
  });
  assert.deepEqual(offscreen, { type: "edge-arrow", x: 232, y: 80, angle: 0 });
});

test("village objective follows onboarding and class progress", () => {
  assert.equal(getHudVillageObjective({}), "START: TALK TO ELDER MAREN.");
  assert.equal(
    getHudVillageObjective({ elderSpokenTo: true }),
    "NEXT: SPEAK TO SMITH BRANNOCH TO CHOOSE YOUR CLASS.",
  );
  assert.equal(
    getHudVillageObjective({ elderSpokenTo: true, classChosen: true }),
    "NEXT: DESCEND BENEATH THE BELL TOWER.",
  );
  for (const progress of [
    {},
    { elderSpokenTo: true },
    { elderSpokenTo: true, classChosen: true },
  ]) {
  }
  const wildsState = {
    villageHubVersion: ASHFEN_HUB_SAVE_VERSION,
    walkableVillageVersion: ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
    mapCatalogVersion: TELEPORT_PIT_LAYOUT_VERSION,
    elderSpokenTo: true,
    classChosen: true,
    villageNextDepth: 5,
    villageVictoryPending: false,
    ashfenQuests: { malakarDefeated: true, thornlordDefeated: false },
  };
  assert.equal(getHudVillageObjective(wildsState), "NEXT SPEAK TO GHOST AT WELL");
  assert.equal(getHudVillageObjective({
    ...wildsState,
    ashfenQuests: {
      malakarDefeated: true,
      wildsBriefingHeard: true,
      thornlordDefeated: false,
    },
  }), "NEXT WALK SOUTH TO ENTER THE WILDS D5");
  assert.equal(getHudVillageObjective({
    ...wildsState,
    ashfenQuests: { malakarDefeated: true, thornlordDefeated: true },
  }), "NEXT TALK TO ELDER MAREN · BELLWATER EAST");
  assert.equal(getHudVillageObjective({
    ...wildsState,
    ashfenQuests: {
      malakarDefeated: true,
      thornlordDefeated: true,
      cathedralBriefingHeard: true,
    },
  }), "NEXT GRAVE CHAPEL STAIR D9 · BELLWATER EAST");
  assert.equal(getHudVillageObjective({ villageTownId: "bellwater" }), "TALK TO IVEN AT THE ARCHIVE");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterQuestAccepted: true,
  }), "FIND THE BRASS LANTERN");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterQuestAccepted: true,
    bellwaterLanternFound: true,
  }), "RETURN THE LANTERN TO EDA");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterQuestAccepted: true,
    bellwaterQuestClaimed: true,
  }), "ASK MIRA TO OPEN MOSSLIGHT FEN");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "moonfen",
    bellwaterFenQuestAccepted: true,
    bellwaterMoonmintsFound: ["moonmint-a", "moonmint-c"],
  }), "GATHER MOONMINT IN THE FEN 2/3");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "moonfen",
    bellwaterFenQuestAccepted: true,
    bellwaterMoonmintsFound: ["moonmint-a", "moonmint-b", "moonmint-c"],
  }), "RETURN 3 MOONMINTS TO MIRA");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "moonfen",
    bellwaterFenQuestAccepted: true,
    bellwaterFenQuestClaimed: true,
    bellwaterShrineQuestAccepted: true,
  }), "GO EAST TO THE SUNKEN SHRINE");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestAccepted: true,
    bellwaterClapperFound: false,
  }), "DEFEAT THE DROWNED BELLWARDEN");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestAccepted: true,
    bellwaterShrineBattleCleared: true,
    bellwaterClapperFound: false,
  }), "FIND THE BELL CLAPPER");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestAccepted: true,
    bellwaterShrineBattleCleared: true,
    bellwaterClapperFound: true,
  }), "RETURN THE CLAPPER TO IVEN");
  assert.equal(getHudVillageObjective({
    villageTownId: "bellwater",
    bellwaterAreaId: "bellShrine",
    bellwaterShrineQuestClaimed: true,
  }), "THE SUNKEN BELL RINGS AGAIN");
});

test("dungeon HUD status renders in DOM and leaves the canvas world unpanelled", () => {
  const { ctx, rects } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  drawGameHud(
    ctx,
    makeHudState(),
    { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay },
  );
  assert.equal(overlay.status.textContent, "KILLS 2/4");
  assert.equal(overlay.target.textContent, "ELITE SKELETON");
  assert.equal(overlay.relic.textContent, "R1");
  assert.equal(overlay.level.textContent, "LV8");
  assert.equal(overlay.gold.textContent, "81G");
  assert.equal(overlay.status.style.color, "#ffd16b");
  assert.equal(rects.length, 0);
  assert.equal(ctx.imageSmoothingEnabled, false);
});

test("Cathedral stair objective names the final Elite Goblin", () => {
  const { ctx } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  const state = makeHudState();
  state.depth = 9;
  state.mapCatalogVersion = 7;
  state.level.stairsEliteRequired = true;
  state.level.stairsKillGoal = 3;
  state.level.stairsKillCount = 2;
  state.level.stairsTargetKind = "eliteGoblin";
  state.level.stairsUnlocked = false;
  state.level.stairsTargetKilled = false;
  drawGameHud(ctx, state, {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    domOverlay: overlay,
  });
  assert.equal(overlay.status.textContent, "SLAY THE ELITE GOBLIN");
  assert.equal(overlay.target.textContent, "ELITE GOBLIN");
});

test("the D10 HUD asks for the dropped Warlock seal, then clears it when stairs open", () => {
  const { ctx } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  const state = makeHudState({
    depth: 10,
    loot: [{ id: 9, x: 120, y: 90, kind: "seal" }],
    level: {
      stairsEliteRequired: true,
      stairsTargetKind: "warlock",
      stairsTargetKilled: false,
      stairsEliteSpawned: true,
      stairsUnlocked: false,
      stairsKillGoal: 3,
      stairsKillCount: 2,
    },
  });
  const options = {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    domOverlay: overlay,
  };
  drawGameHud(ctx, state, options);
  assert.equal(overlay.status.textContent, "COLLECT THE WARLOCK SEAL");
  assert.equal(overlay.target.textContent, "");

  state.loot = [];
  state.level.stairsUnlocked = true;
  drawGameHud(ctx, state, options);
  assert.equal(overlay.status.textContent, "STAIRS OPEN");
});

test("HUD status hides zero relics and uses green for completed stairs", () => {
  const { ctx } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  drawGameHud(ctx, makeHudState({
    ancientRelics: 0,
    level: { stairsUnlocked: true, stairsTargetKilled: true },
  }), { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay });
  assert.equal(overlay.relic.textContent, "");
  assert.equal(overlay.status.textContent, "STAIRS OPEN");
  assert.equal(overlay.status.style.color, "#a5e4b8");
  assert.equal(overlay.target.textContent, "ELITE DOWN");
  assert.equal(overlay.target.style.color, "#a5e4b8");
});

test("Crypt HUD names the monster, then calls out the final Elite", () => {
  const { ctx } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  const options = {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    domOverlay: overlay,
  };
  drawGameHud(ctx, makeHudState({
    depth: 1,
    level: {
      stairsEliteRequired: true,
      stairsUnlocked: false,
      stairsKillCount: 1,
      stairsKillGoal: 3,
      stairsTargetKilled: false,
      stairsTargetKind: "skeleton",
    },
  }), options);
  assert.equal(overlay.status.textContent, "KILLS 1/3");
  assert.equal(overlay.target.textContent, "SKELETON");

  drawGameHud(ctx, makeHudState({
    depth: 1,
    level: {
      stairsEliteRequired: true,
      stairsEliteSpawned: true,
      stairsUnlocked: false,
      stairsKillCount: 2,
      stairsKillGoal: 3,
      stairsTargetKilled: false,
      stairsTargetKind: "skeleton",
    },
  }), options);
  assert.equal(overlay.status.textContent, "SLAY THE ELITE");
  assert.equal(overlay.target.textContent, "SKELETON");

  drawGameHud(ctx, makeHudState({
    depth: 1,
    level: {
      stairsEliteRequired: true,
      stairsUnlocked: true,
      stairsKillCount: 3,
      stairsKillGoal: 3,
      stairsTargetKilled: true,
      stairsTargetKind: "skeleton",
    },
  }), options);
  assert.equal(overlay.status.textContent, "STAIRS OPEN");
  assert.equal(overlay.target.textContent, "ELITE SLAIN");
});

test("Wilds rune HUD tracks exploration without revealing the sequence", () => {
  const { ctx, texts } = pixelContext();
  drawContextualMessages(ctx, {
    ...makeHudState({ depth: 5, mapCatalogVersion: WILDS_RUNE_PUZZLE_LAYOUT_VERSION }),
    msgT: 0,
    nearbyPuzzleControl: {
      gate: {
        progress: 1,
        runeOrder: ["sun", "eye", "moon"],
      },
      runeOrderIndex: 2,
    },
  }, {} as any);
  assert.ok(texts.includes("ROOTBOUND WAY: 1/3"));
  assert.ok(texts.includes("ATK TO AWAKEN THIS MARK"));
  assert.ok(!texts.some((text) => text.includes("SUN > EYE > MOON")));
});

test("nearby Wilds inscriptions prompt the player to read individual fragments", () => {
  const { ctx, texts } = pixelContext();
  drawContextualMessages(ctx, {
    ...makeHudState({ depth: 5, mapCatalogVersion: WILDS_RUNE_PUZZLE_LAYOUT_VERSION }),
    msgT: 0,
    nearbyPuzzleClue: {
      gate: {
        runeClueIndices: [1, 2, 3],
        runeClueRead: [true, false, false],
      },
      cluePosition: 1,
    },
  }, {} as any);
  assert.ok(texts.includes("ROOTBOUND CLUES: 1/3"));
  assert.ok(texts.includes("ATK TO READ FRAGMENT"));
});

test("the stair-opening banner uses a free side and never covers actors", () => {
  const state: any = {
    level: { stairs: { x: 5, y: 5 } },
    hero: { x: 220, y: 140 },
    enemies: [{ x: 88, y: 80, hp: 10 }],
  };
  const below = findSafeStairBannerPosition(state, 0, 0, 70, 240);
  assert.ok(below);
  assert.ok(below.y > 96, "the label moves below the stairs when the upper side is occupied");

  state.enemies.push({ x: 88, y: 120, hp: 10 });
  assert.equal(findSafeStairBannerPosition(state, 0, 0, 70, 240), null);
});

test("the stair-opening banner survives a later transient message", () => {
  const { ctx, texts } = pixelContext();
  (ctx as any).measureText = (text: string) => ({ width: text.length * 4 });
  (ctx as any).strokeRect = () => undefined;

  drawContextualMessages(ctx, {
    msg: "FOUND Common: PLAIN IRON SWORD",
    msgT: 1,
    t: 1.5,
    depth: 1,
    stairsOpenedAt: 0,
    stairsOpenedAtDepth: 1,
    level: { stairs: { x: 5, y: 5 }, stairsKillGoal: 3 },
    hero: { x: 200, y: 100 },
    enemies: [],
  }, { bossRoomSealed: () => false });

  assert.ok(texts.includes("FOUND Common: PLAIN IRON SWORD"));
  assert.ok(texts.includes("THE WAY DOWN IS OPEN"));
});

test("rarity display labels and colors use the canonical five tiers", () => {
  assert.deepEqual(RARITIES, ["common", "magic", "rare", "epic", "legendary"]);
  assert.deepEqual(RARITY_LABEL, {
    common: "Common",
    magic: "Magic",
    rare: "Rare",
    epic: "Epic",
    legendary: "Legendary",
  });
  assert.deepEqual(RARITY_COLOR, {
    common: "#9d9d9d",
    magic: "#4fd14f",
    rare: "#3d8bff",
    epic: "#b25cff",
    legendary: "#ff8a1e",
  });
  assert.equal(rarityFromLabel("Magic"), "magic");
  assert.equal(rarityFromLabel(" MAGIC "), "magic");
  assert.equal(rarityFromLabel("mythic"), null);
});

test("boss health display stays between the bars and minimap, below level and gold", () => {
  const { ctx, rects, texts } = pixelContext();
  drawGameHud(ctx, makeHudState({
    enemies: [{ boss: true, kind: "malakar", hp: 50, maxHp: 100 }],
  }), {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    drawBars: false,
  });

  assert.ok(rects.some(([x, y, width, height]) =>
    x === 96 && y === 14 && width === 92 && height === 13));
  assert.ok(rects.some(([x, y, width, height]) =>
    x === 98 && y === 23 && width === 88 && height === 3));
  assert.ok(rects.some(([x, y, width, height]) =>
    x === 98 && y === 23 && width === 44 && height === 3));
  assert.ok(texts.includes("MALAKAR"));

  const shrine = pixelContext();
  drawGameHud(shrine.ctx, makeHudState({
    enemies: [{ bellwaterShrineBoss: true, kind: "skeleton", hp: 230, maxHp: 460 }],
  }), { touchActionsEnabled: true, bossRoomSealed: () => false, drawBars: false });
  assert.ok(shrine.texts.includes("DROWNED BELLWARDEN"));
});

test("village guidance uses the DOM HUD and hides during an open conversation", () => {
  const { ctx, rects } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  drawGameHud(
    ctx,
    makeHudState({
      villageOpen: true,
      walkableVillage: true,
      villageBannerT: 2,
      elderSpokenTo: false,
      classChosen: false,
    }),
    { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay },
  );
  assert.equal(overlay.villageStatus.textContent, "ASHFEN VILLAGE — SAFE HAVEN");
  assert.equal(overlay.villageStatus.style.display, "block");
  assert.equal(overlay.status.textContent, "START: TALK TO ELDER MAREN.");
  assert.equal(overlay.statusContainer.style.top, "14.583cqw");
  assert.equal(rects.length, 0);
  drawGameHud(ctx, makeHudState({
    villageOpen: true,
    walkableVillage: true,
    villageConversationOpen: true,
  }), { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay });
  assert.equal(overlay.root.style.display, "none");
});

test("village area banner clears when its entry timer ends but the objective stays", () => {
  const { ctx } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {}, dataset: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  drawGameHud(ctx, makeHudState({
    villageOpen: true,
    walkableVillage: true,
    villageBannerT: 0,
    elderSpokenTo: false,
  }), { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay });
  assert.equal(overlay.villageStatus.textContent, "");
  assert.equal(overlay.villageStatus.style.display, "none");
  assert.equal(overlay.status.textContent, "START: TALK TO ELDER MAREN.");
});

test("shrine blessing text and timer use the crisp DOM HUD banner", () => {
  const { ctx, texts, rects } = pixelContext();
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
    blessingPanel: { style: { display: "none", borderTopColor: "" } },
    blessingLabel: span(),
    blessingTimer: { style: { width: "", backgroundColor: "" } },
  };
  const state: any = makeHudState();
  state.hero.bless = {
    name: "MIGHT OF THE",
    color: "#e2bc50",
    t: 21,
    max: 30,
  };
  drawGameHud(ctx, state, {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    domOverlay: overlay,
  });

  assert.equal(overlay.blessingPanel.style.display, "block");
  assert.equal(overlay.blessingPanel.style.borderTopColor, "#e2bc50");
  assert.equal(overlay.blessingLabel.textContent, "MIGHT OF THE 21s");
  assert.equal(overlay.blessingLabel.style.color, "#e2bc50");
  assert.equal(overlay.blessingTimer.style.width, "70%");
  assert.equal(overlay.blessingTimer.style.backgroundColor, "#e2bc50");
  assert.equal(texts.some((text) => text.includes("MIGHT OF THE")), false);
  assert.equal(rects.some(([x, y]) => x === 164 && y === 46), false);
});

test("GUI bar fill crops at zero half and full ratios without smoothing", () => {
  const previousImage = Object.getOwnPropertyDescriptor(globalThis, "Image");
  class FakeImage {
    complete = true;
    naturalWidth = 80;
    naturalHeight = 4;
    private source = "";
    get src() { return this.source; }
    set src(value: string) {
      this.source = value;
      if (value.includes("mp-fill")) this.naturalHeight = 3;
      if (value.includes("xp-fill")) this.naturalHeight = 2;
    }
  }
  Object.defineProperty(globalThis, "Image", {
    configurable: true,
    value: FakeImage,
  });
  try {
    const drawAt = (ratio: number) => {
      const result = pixelContext();
      drawGameHud(result.ctx, makeHudState({
        hero: {
          hp: ratio * 20,
          maxHp: 20,
          mp: ratio * 10,
          maxMp: 10,
          xp: ratio * 100,
          nextXp: 100,
          level: 1,
          gold: 0,
          equip: {},
          classId: "warrior",
          bless: null,
          potHp: 0,
          potMp: 0,
        },
      }), { touchActionsEnabled: true, bossRoomSealed: () => false });
      return result;
    };
    assert.equal(drawAt(0).imageDraws.filter((args) => args.length === 9).length, 0);
    const half = drawAt(0.5);
    const full = drawAt(1);
    assert.deepEqual(
      half.imageDraws.filter((args) => args.length === 9).map((args) => args[3]),
      [34, 34, 34],
    );
    assert.deepEqual(
      full.imageDraws.filter((args) => args.length === 9).map((args) => args[3]),
      [69, 69, 69],
    );
    assert.equal(half.ctx.imageSmoothingEnabled, false);
  } finally {
    if (previousImage) Object.defineProperty(globalThis, "Image", previousImage);
    else delete (globalThis as any).Image;
  }
});

test("pending pit status stays yellow and an opened pit status is green", () => {
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
  };
  const pending = pixelContext();
  drawGameHud(
    pending.ctx,
    makeHudState({
      depth: 3,
      level: {
        stairsUnlocked: true,
        stairsTargetKilled: true,
        teleportPit: { open: false, requiresRelic: true },
      },
    }),
    { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay },
  );
  assert.equal(overlay.status.textContent, "SEALED PIT");
  assert.equal(overlay.status.style.color, "#ffd16b");

  const opened = pixelContext();
  drawGameHud(
    opened.ctx,
    makeHudState({
      depth: 3,
      level: {
        stairsUnlocked: true,
        stairsTargetKilled: true,
        teleportPit: { open: true, requiresRelic: true },
      },
    }),
    { touchActionsEnabled: true, bossRoomSealed: () => false, domOverlay: overlay },
  );
  assert.equal(overlay.status.textContent, "PIT OPEN");
  assert.equal(overlay.status.style.color, "#a5e4b8");
});

test("FPS text is exposed by the DOM overlay instead of canvas text", () => {
  const span = () => ({ textContent: "", style: {} });
  const overlay: any = {
    root: { style: {} },
    level: span(),
    gold: span(),
    relic: span(),
    statusContainer: { style: {} },
    status: span(),
    target: span(),
    villageStatus: span(),
    fps: span(),
    blessingPanel: { style: {} },
    blessingLabel: span(),
    blessingTimer: { style: {} },
  };
  const rendered = pixelContext();
  const options = {
    touchActionsEnabled: true,
    bossRoomSealed: () => false,
    showFps: true,
    fps: 60,
    domOverlay: overlay,
  };

  drawGameHud(rendered.ctx, makeHudState(), options);
  assert.equal(overlay.fps.textContent, "FPS 60");
  assert.equal(overlay.fps.style.display, "block");
  assert.equal(rendered.texts.includes("FPS 60"), false);

  drawGameHud(rendered.ctx, makeHudState(), { ...options, showFps: false });
  assert.equal(overlay.fps.style.display, "none");
});
