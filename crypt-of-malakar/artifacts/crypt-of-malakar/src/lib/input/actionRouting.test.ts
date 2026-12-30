import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveActionButtonRoute } from "./actionRouting";
import { createPointerInputHandlers } from "./pointerInput";

test("primary action confirms the active menu before considering game actions", () => {
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: false,
      optionsOpen: true,
      screen: "play",
      classSelectOpen: false,
      isVillage: true,
    }),
    { kind: "menu", screen: "options", classSelectOpen: false },
  );
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: false,
      optionsOpen: false,
      screen: "title",
      classSelectOpen: true,
      isVillage: false,
    }),
    { kind: "menu", screen: "title", classSelectOpen: true },
  );
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: false,
      optionsOpen: false,
      screen: "play",
      classSelectOpen: true,
      isVillage: true,
    }),
    { kind: "menu", screen: "title", classSelectOpen: true },
  );
});

test("primary action is ignored during intro, talks in village, and attacks in play", () => {
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: true,
      optionsOpen: false,
      screen: "play",
      classSelectOpen: false,
      isVillage: true,
    }),
    { kind: "none" },
  );
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: false,
      optionsOpen: false,
      screen: "play",
      classSelectOpen: false,
      isVillage: true,
    }),
    { kind: "village" },
  );
  assert.deepEqual(
    resolveActionButtonRoute({
      introOpen: false,
      optionsOpen: false,
      screen: "play",
      classSelectOpen: false,
      isVillage: false,
    }),
    { kind: "attack" },
  );
});

function createHandlers(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const stateRef = {
    current: { villageOpen: false, walkableVillage: false, villageArrivalT: 0 },
  };
  const handlers = createPointerInputHandlers({
    introOpen: false,
    optionsOpen: false,
    screen: "play",
    classSelectOpen: false,
    classSelectIndex: 0,
    activeOptionRows: [],
    optIdx: 0,
    titleRows: [{ label: "New Game" }],
    menuIdx: 0,
    audio: { init() {}, sfx() {} },
    stateRef,
    touchInputs: {
      pressDirection() {},
      pressControl(_pointerId, control) { calls.push(`control:${control}`); },
      releasePointer() {},
      cancelPointer() {},
    },
    setOptIdx() {},
    setMenuIdx() {},
    setClassSelectOpen() {},
    setClassSelectIndex() {},
    runRow() { calls.push("menu"); },
    chooseClassForNewGame() { calls.push("class"); },
    performVillageAction: (..._args: unknown[]) => calls.push("village-action"),
    lastDpadTouchRef: { current: 0 },
    ...overrides,
  } as Parameters<typeof createPointerInputHandlers>[0]);
  return { handlers, calls, stateRef: (overrides.stateRef as typeof stateRef | undefined) ?? stateRef };
}

test("action-button handler sends a village press to talk and a dungeon press to attack", () => {
  const village = createHandlers({
    stateRef: {
      current: {
        villageOpen: true,
        walkableVillage: true,
        villageArrivalT: 0.5,
      },
    },
  });
  village.handlers.pressAttack(-5);
  assert.deepEqual(village.calls, ["village-action"]);
  assert.equal(village.stateRef.current.villageActionLatch, true);

  const dungeon = createHandlers();
  dungeon.handlers.pressAttack(-5);
  assert.deepEqual(dungeon.calls, ["control:atk"]);
});

test("action-button handler confirms menus and ignores presses during the intro", () => {
  const menu = createHandlers({
    optionsOpen: true,
    activeOptionRows: [{ label: "Sound" }],
  });
  menu.handlers.pressAttack(-5);
  assert.deepEqual(menu.calls, ["menu"]);

  const intro = createHandlers({ introOpen: true });
  intro.handlers.pressAttack(-5);
  assert.deepEqual(intro.calls, []);
});

test("up movement cancels the active south-road prompt instead of moving the hero", () => {
  let cancelled = 0;
  const southRoad = createHandlers({
    onSouthRoadCancel: () => {
      cancelled += 1;
      return true;
    },
  });
  southRoad.handlers.pressDirection(-9, 0, -1);
  assert.equal(cancelled, 1);
  assert.deepEqual(southRoad.calls, []);

  const movement: number[][] = [];
  const normal = createHandlers({
    onSouthRoadCancel: () => false,
    touchInputs: {
      pressDirection: (_pointerId: number, dx: number, dy: number) => movement.push([dx, dy]),
      pressControl() {},
      releasePointer() {},
      cancelPointer() {},
    },
  });
  normal.handlers.pressDirection(-10, 0, -1);
  assert.deepEqual(movement, [[0, -1]]);
});
