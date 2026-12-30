import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { assertWebKitIdentity, capabilities } from "./webkit-preflight.mjs";

const identity = {
  browserType: "webkit",
  userAgent: "Mozilla/5.0 AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
  vendor: "Apple Computer, Inc.",
};

test("identity guard rejects Chromium even with a Safari device-profile UA", () => {
  assert.throws(() => assertWebKitIdentity({ ...identity, browserType: "chromium" }));
  assert.throws(() =>
    assertWebKitIdentity({ ...identity, userAgent: `${identity.userAgent} Chrome/130.0` }),
  );
  assert.throws(() => assertWebKitIdentity({ ...identity, vendor: "Google Inc." }));
  assert.doesNotThrow(() => assertWebKitIdentity(identity));
});

test("capability report cannot claim Safari multi-touch verification", () => {
  assert.equal(capabilities.safariMultiTouch, "UNVERIFIED");
  for (const capability of ["nativeSimultaneousPress", "nativeHeldMove", "nativePerFingerRelease"]) {
    assert.equal(capabilities[capability], false);
  }
});

test("Safari touch gate fails explicitly rather than launching a fallback", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./webkit-preflight.mjs", import.meta.url).pathname, "--require-native-multitouch"],
    { encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /native multi-touch is UNVERIFIED/);
  assert.match(result.stderr, /No synthetic input or Chromium fallback/);
  assert.doesNotMatch(result.stdout, /PASSED/);
});
