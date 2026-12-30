import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findFloorSnapshotRecord,
  floorSnapshotKey,
  isPureBossDepth,
  resolveBossFloorStage,
  stageForFloorDepth,
} from "./bossFloorFlow";

test("v6 keeps antechambers and v7 pits lead directly to boss arenas", () => {
  assert.equal(isPureBossDepth(4, 6), true);
  assert.equal(isPureBossDepth(8, 6), true);
  assert.equal(isPureBossDepth(3, 6), false);
  assert.equal(isPureBossDepth(4, 5), false);
  assert.equal(stageForFloorDepth(4, 6), "antechamber");
  assert.equal(stageForFloorDepth(4, 7), "arena");
  assert.equal(stageForFloorDepth(8, 7), "arena");
  assert.equal(stageForFloorDepth(7, 7), "normal");
  assert.equal(stageForFloorDepth(5, 6), "normal");
  assert.equal(floorSnapshotKey(4, 6, "antechamber"), "v6:d4:antechamber");
  assert.equal(floorSnapshotKey(4, 6, "arena"), "v6:d4:arena");
  assert.equal(floorSnapshotKey(4, 5, "normal"), "v5:d4");
  assert.notEqual(floorSnapshotKey(3, 6, "normal"), floorSnapshotKey(3, 7, "normal"));
  assert.deepEqual(
    findFloorSnapshotRecord({ "4:arena": { saved: true } }, 4, 7, "arena"),
    { key: "v7:d4:arena", record: { saved: true }, found: true, legacy: true },
  );
});

test("Continue preserves the stage, while a death retry returns from arena to its antechamber", () => {
  assert.equal(resolveBossFloorStage(4, 6, "antechamber"), "antechamber");
  assert.equal(resolveBossFloorStage(4, 6, "arena"), "arena");
  assert.equal(resolveBossFloorStage(4, 6, "arena", true), "antechamber");
  assert.equal(resolveBossFloorStage(8, 6, undefined), "antechamber");
  assert.equal(resolveBossFloorStage(4, 5, "arena"), "normal");
});
