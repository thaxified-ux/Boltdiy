import {
  normalizeAshfenQuestProgress,
  type AshfenQuestProgress,
} from "./ashfenVillage";

export type StoryStage = "start" | "after-malakar" | "after-thornlord" | "after-reaper";
export type StoryBossKind = "malakar" | "thornlord" | "reaper";
export type StoryScenePhase =
  | "dialogue"
  | "fade"
  | "ghost-dialogue"
  | "roots"
  | "card"
  | "bells-stop"
  | "dawn"
  | "thanks"
  | "end-card";

export type ActiveStoryScene = {
  kind: StoryBossKind;
  phase: StoryScenePhase;
};

export type StoryProgress = {
  stage: StoryStage;
  malakarSceneSeen: boolean;
  thornlordSceneSeen: boolean;
  reaperSceneSeen: boolean;
  currentScene: ActiveStoryScene | null;
};

export const EMPTY_STORY_PROGRESS: StoryProgress = {
  stage: "start",
  malakarSceneSeen: false,
  thornlordSceneSeen: false,
  reaperSceneSeen: false,
  currentScene: null,
};

function stageFromQuests(quests: AshfenQuestProgress): StoryStage {
  if (quests.reaperDefeated) return "after-reaper";
  if (quests.thornlordDefeated) return "after-thornlord";
  if (quests.malakarDefeated) return "after-malakar";
  return "start";
}

export function restoreStoryProgress(value: unknown, questValue: unknown): StoryProgress {
  const quests = normalizeAshfenQuestProgress(questValue);
  const fallbackStage = stageFromQuests(quests);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      stage: fallbackStage,
      malakarSceneSeen: quests.malakarDefeated,
      thornlordSceneSeen: quests.thornlordDefeated,
      reaperSceneSeen: quests.reaperDefeated,
      currentScene: null,
    };
  }

  const raw = value as Partial<StoryProgress>;
  const scene = raw.currentScene;
  const currentScene =
    scene &&
    (scene.kind === "malakar" || scene.kind === "thornlord" || scene.kind === "reaper") &&
    ["dialogue", "fade", "ghost-dialogue", "roots", "card", "bells-stop", "dawn", "thanks", "end-card"].includes(scene.phase)
      ? { kind: scene.kind, phase: scene.phase }
      : null;
  return {
    stage: fallbackStage,
    malakarSceneSeen:
      raw.malakarSceneSeen === true || quests.malakarDefeated,
    thornlordSceneSeen:
      raw.thornlordSceneSeen === true || quests.thornlordDefeated,
    reaperSceneSeen:
      raw.reaperSceneSeen === true || quests.reaperDefeated,
    currentScene,
  };
}

export function getStoryStage(
  progress: unknown,
  quests: unknown,
  enabled: boolean,
): StoryStage {
  if (!enabled) return "start";
  const restored = restoreStoryProgress(progress, quests);
  return restored.currentScene?.kind === "thornlord"
    ? "after-thornlord"
    : restored.currentScene?.kind === "reaper"
      ? "after-reaper"
      : restored.currentScene?.kind === "malakar"
        ? "after-malakar"
        : stageFromQuests(normalizeAshfenQuestProgress(quests));
}

export function beginBossStoryScene(
  progress: StoryProgress,
  kind: StoryBossKind,
): StoryProgress {
  const alreadySeen = kind === "malakar"
    ? progress.malakarSceneSeen
    : kind === "thornlord"
      ? progress.thornlordSceneSeen
      : progress.reaperSceneSeen;
  if (alreadySeen) return progress;
  if (kind === "reaper") {
    return {
      ...progress,
      stage: "after-reaper",
      currentScene: { kind, phase: "bells-stop" },
    };
  }
  return {
    ...progress,
    stage: kind === "malakar" ? "after-malakar" : "after-thornlord",
    currentScene: { kind, phase: "dialogue" },
  };
}

export function advanceBossStoryScene(progress: StoryProgress): StoryProgress {
  const scene = progress.currentScene;
  if (!scene) return progress;
  if (scene.kind === "reaper") {
    if (scene.phase === "bells-stop") {
      return { ...progress, currentScene: { ...scene, phase: "dawn" } };
    }
    if (scene.phase === "dawn") {
      return { ...progress, currentScene: { ...scene, phase: "thanks" } };
    }
    if (scene.phase === "thanks") {
      return { ...progress, currentScene: { ...scene, phase: "end-card" } };
    }
    return {
      ...progress,
      stage: "after-reaper",
      reaperSceneSeen: true,
      currentScene: null,
    };
  }
  if (scene.kind === "malakar") {
    if (scene.phase === "dialogue") {
      return { ...progress, currentScene: { ...scene, phase: "fade" } };
    }
    return {
      ...progress,
      stage: "after-malakar",
      malakarSceneSeen: true,
      currentScene: null,
    };
  }

  if (scene.phase === "dialogue") {
    return { ...progress, currentScene: { ...scene, phase: "fade" } };
  }
  if (scene.phase === "fade") {
    return { ...progress, currentScene: { ...scene, phase: "ghost-dialogue" } };
  }
  if (scene.phase === "ghost-dialogue") {
    return { ...progress, currentScene: { ...scene, phase: "roots" } };
  }
  if (scene.phase === "roots") {
    return { ...progress, currentScene: { ...scene, phase: "card" } };
  }
  return {
    ...progress,
    stage: "after-thornlord",
    thornlordSceneSeen: true,
    currentScene: null,
  };
}
