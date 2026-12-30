import type { ActiveStoryScene } from "./storyProgress";

export type StoryDialogueLine = {
  speaker: string;
  text: string;
  portrait: string | null;
  choices?: StoryDialogueChoice[];
};

export type StoryDialogueChoice = {
  id: string;
  label: string;
  response: string;
};

export type StorySceneDescriptor =
  | ActiveStoryScene
  | { kind: "tomas"; phase: "dialogue" };

export const WARLOCK_DEFEAT_WARNING = "THE REAPER WAKES BELOW";

export function getStoryDialogueLine(
  scene: StorySceneDescriptor,
): StoryDialogueLine | null {
  if (scene.kind === "tomas") {
    return {
      speaker: "TOMAS THE BELL-RINGER",
      text: "The bells ring when the seal weakens. Three rang last night. Three! Tell the elder, please... she'll know what it means.",
      portrait: "portrait-tomas.jpg",
    };
  }
  if (scene.kind === "malakar") {
    return {
      speaker: "MALAKAR",
      text: "You broke the seal... but I never commanded the bells. I was its keeper. The roots will carry my warning home...",
      portrait: null,
      choices: [
        {
          id: "malakar-follow-roots",
          label: "FOLLOW THE ROOTS",
          response: "Then I will follow the roots to their source.",
        },
        {
          id: "malakar-protect-ashfen",
          label: "PROTECT ASHFEN",
          response: "You will not reach Ashfen through me.",
        },
      ],
    };
  }
  if (scene.kind === "reaper" && scene.phase === "thanks") {
    return {
      speaker: "ELDER MAREN",
      text: "The bells are silent, child. You have ended what began beneath the old cathedral. Ashfen owes you more than thanks.",
      portrait: null,
    };
  }
  if (scene.kind === "thornlord" && scene.phase === "dialogue") {
    return {
      speaker: "THORNLORD",
      text: "Warden... I was... the Warden...",
      portrait: null,
    };
  }
  if (scene.phase === "ghost-dialogue") {
    return {
      speaker: "THE WARDEN'S GHOST",
      text: "That body was mine. For a hundred years the roots bound me to Malakar's seal. He was a servant, not its master. The bells began when something stirred below. The drowned cathedral holds the answer.",
      portrait: "portrait-ghost.jpg",
      choices: [
        {
          id: "warden-follow-bells",
          label: "FOLLOW THE BELLS",
          response: "Then I will follow the bells beneath the cathedral.",
        },
        {
          id: "warden-free-roots",
          label: "FREE THE WARDEN",
          response: "Your roots will bind you no longer.",
        },
      ],
    };
  }
  return null;
}
