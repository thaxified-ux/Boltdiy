import assert from "node:assert/strict";
import { test } from "node:test";
import { getStoryDialogueLine, WARLOCK_DEFEAT_WARNING } from "./storyScenes";

test("Tomas foreshadows the seal while Malakar hints that he is not the bell master", () => {
  assert.deepEqual(getStoryDialogueLine({ kind: "tomas", phase: "dialogue" }), {
    speaker: "TOMAS THE BELL-RINGER",
    text: "The bells ring when the seal weakens. Three rang last night. Three! Tell the elder, please... she'll know what it means.",
    portrait: "portrait-tomas.jpg",
  });
  const malakarLine = getStoryDialogueLine({ kind: "malakar", phase: "dialogue" });
  assert.deepEqual(malakarLine, {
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
  });
  assert.match(malakarLine?.text ?? "", /bells/);
});

test("Thornlord and the Warden connect the roots to the Cathedral without naming the Reaper early", () => {
  assert.deepEqual(getStoryDialogueLine({ kind: "thornlord", phase: "dialogue" }), {
    speaker: "THORNLORD",
    text: "Warden... I was... the Warden...",
    portrait: null,
  });
  const ghostLine = getStoryDialogueLine({ kind: "thornlord", phase: "ghost-dialogue" });
  assert.deepEqual(ghostLine, {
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
  });
  assert.doesNotMatch(ghostLine?.text ?? "", /Reaper/i);
  assert.equal(getStoryDialogueLine({ kind: "thornlord", phase: "roots" }), null);
});

test("the Warlock's defeat foreshadows the final presence", () => {
  assert.equal(WARLOCK_DEFEAT_WARNING, "THE REAPER WAKES BELOW");
});

test("the Reaper ending gives Elder Maren a closing thank-you", () => {
  assert.deepEqual(getStoryDialogueLine({ kind: "reaper", phase: "thanks" }), {
    speaker: "ELDER MAREN",
    text: "The bells are silent, child. You have ended what began beneath the old cathedral. Ashfen owes you more than thanks.",
    portrait: null,
  });
  assert.equal(getStoryDialogueLine({ kind: "reaper", phase: "dawn" }), null);
});
