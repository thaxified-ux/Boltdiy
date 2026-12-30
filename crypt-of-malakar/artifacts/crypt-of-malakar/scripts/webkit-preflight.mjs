import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { webkit } from "playwright-core";

export const capabilities = Object.freeze({
  runner: "playwright-core WebKit",
  nativeTap: true,
  nativeSimultaneousPress: false,
  nativeHeldMove: false,
  nativePerFingerRelease: false,
  safariMultiTouch: "UNVERIFIED",
});

export function assertWebKitIdentity({ browserType, userAgent, vendor }) {
  assert.equal(browserType, "webkit", "The launched engine must be WebKit");
  assert.match(userAgent, /AppleWebKit\//);
  assert.doesNotMatch(userAgent, /Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/);
  assert.equal(vendor, "Apple Computer, Inc.");
}

export async function main(args = process.argv.slice(2)) {
  assert.ok(
    args.every((arg) => arg === "--require-native-multitouch"),
    "Only --require-native-multitouch is supported",
  );
  console.log(JSON.stringify(capabilities, null, 2));
  if (args.includes("--require-native-multitouch")) {
    throw new Error(
      "Safari native multi-touch is UNVERIFIED: Playwright WebKit only exposes tap. " +
        "Held simultaneous press, move, and per-finger release need a proven native input runner. " +
        "See docs/safari-touch-verification.md. No synthetic input or Chromium fallback will run.",
    );
  }

  // Always launch the locally installed Playwright-managed WebKit binary.
  // No remote browser, device-profile UA override, custom executable, or fallback.
  const browser = await webkit.launch({ headless: true, timeout: 30_000 });
  try {
    const context = await browser.newContext({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.setContent(
      '<button style="position:fixed;left:20px;top:20px;width:120px;height:100px;touch-action:none">Tap probe</button>',
    );
    const identity = {
      browserType: browser.browserType().name(),
      browserVersion: browser.version(),
      executable: webkit.executablePath(),
      ...(await page.evaluate(() => ({
        userAgent: navigator.userAgent,
        vendor: navigator.vendor,
      }))),
    };
    assertWebKitIdentity(identity);
    console.log("WebKit identity:", JSON.stringify(identity, null, 2));

    // Observe browser-generated input only. Never dispatch DOM events or
    // override setPointerCapture/hasPointerCapture.
    await page.evaluate(() => {
      window.__tapProbe = [];
      for (const type of ["touchstart", "touchend", "pointerdown", "pointerup"]) {
        document.querySelector("button").addEventListener(type, (event) => {
          window.__tapProbe.push({
            type: event.type,
            trusted: event.isTrusted,
            pointerType: event.pointerType ?? null,
          });
        });
      }
    });
    await page.touchscreen.tap(80, 70);
    await page.waitForFunction(() =>
      window.__tapProbe.some((event) => event.type === "pointerup"),
    );
    const events = await page.evaluate(() => window.__tapProbe);
    for (const type of ["touchstart", "touchend", "pointerdown", "pointerup"]) {
      assert.ok(
        events.some((event) => event.type === type && event.trusted),
        `Expected trusted ${type} from the WebKit tap route`,
      );
    }
    assert.ok(
      events.some((event) => event.type === "pointerdown" && event.pointerType === "touch"),
    );
    console.log("Trusted single-tap probe:", JSON.stringify(events));
    console.log(
      "WebKit launch/identity/single-tap preflight PASSED. " +
        "Safari native multi-touch and game pointer capture remain UNVERIFIED.",
    );
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`WebKit preflight failed: ${error.message}`);
    process.exitCode = 1;
  });
}
