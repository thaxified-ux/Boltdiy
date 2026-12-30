import { getVisibleQuests } from "./questPresentation";
import { getAshfenQuestEntries, normalizeAshfenQuestProgress } from "../ashfenVillage";
import assert from "node:assert/strict";
import test from "node:test";
import {
  clearUnseenQuestUpdate,
  getNextOfferedQuestId,
  markUnseenQuestUpdate,
  shouldShowQuestUpdateBadge,
  shouldShowElderQuestMarker,
} from "./questPresentation";

test("Elder marker disappears for an accepted active quest and returns for an offer or hand-in", () => {
  const quests = [{ id: "relic", complete: false, claimed: true }, { id: "tomas", complete: false, claimed: false }];
  assert.equal(shouldShowElderQuestMarker(quests), true);
  assert.equal(shouldShowElderQuestMarker(quests, ["relic"]), false);
  assert.equal(shouldShowElderQuestMarker([{ ...quests[0], complete: true }, quests[1]], ["relic"]), true);
  assert.equal(shouldShowElderQuestMarker([{ ...quests[1], complete: true }], ["tomas"]), true);
  assert.equal(shouldShowElderQuestMarker([{ ...quests[1], complete: true, claimed: true }], ["tomas"]), false);
});

test("Bellwater side quests are offered by their own NPCs, not Elder Maren", () => {
  assert.equal(
    getNextOfferedQuestId([
      { id: "bellwater-moonmints", complete: false, offerNpc: "bellwater" },
    ]),
    null,
  );
});

test("quest update badge starts hidden, appears for an unseen update, and clears when the log opens", () => {
  const state = { unseenQuestUpdate: false };
  const quests: Array<{ complete: boolean; claimed: boolean }> = [];

  assert.equal(shouldShowQuestUpdateBadge(state, quests), false);
  markUnseenQuestUpdate(state);
  assert.equal(shouldShowQuestUpdateBadge(state, quests), true);
  clearUnseenQuestUpdate(state);
  assert.equal(state.unseenQuestUpdate, false);
  assert.equal(shouldShowQuestUpdateBadge(state, quests), false);
});

test("a completed unclaimed objective keeps the badge visible until it is claimed", () => {
  const state = { unseenQuestUpdate: false };
  assert.equal(
    shouldShowQuestUpdateBadge(state, [{ complete: true, claimed: false }]),
    true,
  );
  assert.equal(
    shouldShowQuestUpdateBadge(state, [{ complete: true, claimed: true }]),
    false,
  );
});

test("the ledger names only the current story step and errands that can be worked on", () => {
  const ids = (progress: object, extra: { id: string; complete: boolean }[] = []) =>
    getVisibleQuests([
      ...getAshfenQuestEntries(normalizeAshfenQuestProgress(progress)), ...extra,
    ]).map((quest) => quest.id);
  assert.deepEqual(ids({}), ["main-relic", "tomas", "archers", "shrines"]);
  assert.deepEqual(ids({ relicFound: true }), ["main-relic", "main-seal", "tomas", "archers", "shrines"]);
  const wilds = ids({ relicFound: true, malakarDefeated: true, wildsReached: true });
  assert.ok(wilds.includes("main-thornlord") && wilds.includes("wilds-hunt"));
  assert.ok(!wilds.includes("main-warlock") && !wilds.includes("main-reaper"));
  const bellwater = ["lantern", "moonmints", "sunken-bell"].map((id, index) => ({
    id: `bellwater-${id}`, complete: index === 0,
  }));
  assert.deepEqual(ids({}, bellwater).slice(-2), ["bellwater-lantern", "bellwater-moonmints"]);
});
