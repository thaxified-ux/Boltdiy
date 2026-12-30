import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceBossStoryScene,
  beginBossStoryScene,
  EMPTY_STORY_PROGRESS,
  getStoryStage,
  restoreStoryProgress,
} from "./storyProgress";

test("story stage follows boss progress and remains disabled for legacy runs", () => {
  assert.equal(getStoryStage(null, { malakarDefeated: true }, true), "after-malakar");
  assert.equal(getStoryStage(null, { thornlordDefeated: true }, true), "after-thornlord");
  assert.equal(getStoryStage(null, { reaperDefeated: true }, true), "after-reaper");
  assert.equal(getStoryStage(null, { malakarDefeated: true }, false), "start");
});

test("Malakar scene advances through its dialogue and fade exactly once", () => {
  const started = beginBossStoryScene(EMPTY_STORY_PROGRESS, "malakar");
  const fading = advanceBossStoryScene(started);
  assert.deepEqual(fading.currentScene, { kind: "malakar", phase: "fade" });
  const done = advanceBossStoryScene(fading);
  assert.equal(done.currentScene, null);
  assert.equal(done.malakarSceneSeen, true);
  assert.equal(beginBossStoryScene(done, "malakar"), done);
});

test("Thornlord scene persists each phase and finishes at the Act III card", () => {
  let progress = beginBossStoryScene(EMPTY_STORY_PROGRESS, "thornlord");
  for (const phase of ["fade", "ghost-dialogue", "roots", "card"] as const) {
    progress = advanceBossStoryScene(progress);
    assert.deepEqual(progress.currentScene, { kind: "thornlord", phase });
    const restored = restoreStoryProgress(progress, { thornlordDefeated: true });
    assert.deepEqual(restored.currentScene, progress.currentScene);
  }
  progress = advanceBossStoryScene(progress);
  assert.equal(progress.currentScene, null);
  assert.equal(progress.thornlordSceneSeen, true);
  assert.equal(progress.stage, "after-thornlord");
});

test("old saves without story fields infer stage from quest progress without replaying scenes", () => {
  assert.deepEqual(restoreStoryProgress(undefined, { malakarDefeated: true }), {
    stage: "after-malakar",
    malakarSceneSeen: true,
    thornlordSceneSeen: false,
    reaperSceneSeen: false,
    currentScene: null,
  });
});

test("Reaper ending advances from silent bells through dawn and thanks to a replayable end card", () => {
  let progress = beginBossStoryScene(EMPTY_STORY_PROGRESS, "reaper");
  assert.deepEqual(progress.currentScene, { kind: "reaper", phase: "bells-stop" });
  for (const phase of ["dawn", "thanks", "end-card"] as const) {
    progress = advanceBossStoryScene(progress);
    assert.deepEqual(progress.currentScene, { kind: "reaper", phase });
    assert.deepEqual(
      restoreStoryProgress(progress, { reaperDefeated: true }).currentScene,
      progress.currentScene,
    );
  }
  progress = advanceBossStoryScene(progress);
  assert.equal(progress.currentScene, null);
  assert.equal(progress.reaperSceneSeen, true);
  assert.equal(progress.stage, "after-reaper");
  assert.equal(beginBossStoryScene(progress, "reaper"), progress);
});
