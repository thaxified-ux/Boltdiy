# Safari touch verification

**Status: WebKit/Safari native multi-touch and game pointer capture are UNVERIFIED.**
No game behavior was changed for this runner. The Ubuntu recipe below is
configured but has not been executed from this Nix workspace. A green preflight
is not a pass for the game's multi-touch scenario.

## Blocked verification decision — 2026-10-13

The user confirmed: **“No iOS runner available—leave verification blocked.”**
No Safari session was created, so no actual iOS engine/device identity or native
multi-contact event evidence was collected. The neutral probe and portrait game
scenario remain unexecuted; no runnable Appium scenario is claimed.

This workspace reports Linux and has no `xcrun`, `appium`, or `idevice_id`
executable. A remote iOS/Appium integration search returned no matches.
The existing checks produced:

- `pnpm --filter @workspace/crypt-of-malakar run test:webkit-preflight`:
  three guard tests passed. These test the preflight's safeguards, not Safari.
- `pnpm --filter @workspace/crypt-of-malakar run check:safari-touch`:
  exit status 1 with “Safari native multi-touch is UNVERIFIED,” as intended.

Resume only when a real iOS Safari device or Xcode-managed iOS simulator is
available through a native multi-contact runner. First collect the neutral-probe
evidence listed below; only then port and execute the portrait game scenario.
No game behavior, input handling, or verification gate was changed.

## Compatible external runtime: WebKit preflight only

Use an ordinary Ubuntu 24.04 x64 host (or the manually dispatched GitHub Actions
workflow `.github/workflows/webkit-preflight.yml`) with Node.js 24,
pnpm 10.26.1, network access to download browsers, and sudo/apt access to install
the matching system libraries. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @workspace/crypt-of-malakar exec playwright-core install --with-deps webkit
pnpm --filter @workspace/crypt-of-malakar run test:webkit-preflight
pnpm --filter @workspace/crypt-of-malakar run check:webkit
```

The install command uses the lockfile's `playwright-core` version, not an
independently downloaded latest CLI. Reinstall the browser after updating that
version. Do not run `--with-deps` on the Nix workspace: it requires a supported
apt-based host. Do not change global library paths, symlink ICU 78 as ICU 74,
or replace incompatible ICU major versions.

The preflight launches only Playwright's managed WebKit binary. It records the
engine type, executable, browser version, unmodified user agent, and vendor;
rejects Chromium identity; and observes trusted touch and pointer events from a
single browser-input tap. It does not use an iPhone user-agent override, a remote
browser that might select another engine, DOM-dispatched events, or capture mocks.
Playwright WebKit is not the shipping iOS Safari browser.

## Why the existing regression cannot run here as a Safari check

`src/lib/mobileControls.browser.test.ts` uses Chromium's
`newCDPSession()` and `Input.dispatchTouchEvent` to hold independent contacts.
WebKit does not expose this CDP route. Playwright's public `Touchscreen` API
only supports `tap()`; it does not expose simultaneous held press, held move,
or per-contact release. Changing `chromium.launch()` to `webkit.launch()` is
not a valid port. A trusted single tap does not prove multi-contact support.

The verification gate deliberately exits nonzero:

```sh
pnpm --filter @workspace/crypt-of-malakar run check:safari-touch
```

Its failure means **unverified**, not a detected game bug. This command never
substitutes Chromium or synthetic events and cannot be turned green by installing
more Linux libraries.

## Requirements before exercising the scenario in Safari

A separate native-input runner must first prove all of the following, ideally
on iOS Safari on a physical device or an Xcode-managed simulator:

1. Record the session's actual engine, Safari/iOS version, and device identity,
   not just its requested capabilities or emulated phone profile.
2. On a neutral input probe, press three distinct touch contacts in one action
   sequence; preserve their pointer IDs while moving one outside its target;
   release only that contact while the others stay down; then release the
   remaining contacts independently.
3. Observe trusted touch/pointer events and native pointer capture. Never patch
   capture methods or dispatch synthetic `PointerEvent`/`TouchEvent` objects.
4. Prove cancellation support separately before claiming the cancellation part
   of the regression. Multi-touch press/release alone is insufficient.

Appium's XCUITest driver on a macOS/Xcode host is a candidate native action
route, **not a confirmed solution**. Its Safari web/native context coordinate
translation and per-finger hold/release must pass that probe before porting the
scenario. No device session, provider credentials, or compatible native-input
runner is available to this task, so no runnable Safari scenario command is
claimed here.

After that proof, port the assertions from the regression named
“mobile browser keeps independent movement, attack, and skill touches active
through cancellation”: start a game, hold movement/attack/skill independently,
check capture, lift attack without stopping movement, move movement outside its
button while captured, release each finger, and exercise genuine cancellation.
Use the game's supported portrait viewport when porting; the older scenario's
landscape-sized Chromium context is not a Safari device specification.

## References

- [Playwright CI and system dependency installation](https://playwright.dev/docs/ci)
- [Playwright Touchscreen: tap-only API](https://playwright.dev/docs/api/class-touchscreen)
- [Appium XCUITest driver](https://github.com/appium/appium-xcuitest-driver)
