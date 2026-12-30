# Energy Contract (Enforced)

Battery is a first-class constraint: a long reading session on a device that is not plugged in is the normal case.

Each line is a rule. What was measured, tried and fixed: [ENERGY-WHY.md](../history/ENERGY-WHY.md).

## The bar

- Smooth on a base MacBook Air in Low Power Mode, on its efficiency cores; main counts as much as the renderer.
- Idle for 60 s: under 1% of a processor over all processes, and no periodic wakeup that is not tied to something visible.
- Reading or panning: steady 60 fps, under 15%. Resident: under 600 MB in all, the graphics process under 250 MB.

## Timers and frames

- No unconditional periodic timer. Gate it on the page being visible and the feature being on screen; prefer events and observers.
- In a component use `useVisibleIntervalBlock`, never a hand-made `setInterval`.
- "Gated on mount" is not gated: it says where a timer runs, not whether anyone looks.
- A blurred window that is still visible never fires `visibilitychange`: only `focus` says that the person is back.
- Decoration that never ends is stepped and comes to rest (`useSteppedMotionBlock`); what cannot be seen does not move.
- Nothing that moves, a caret included, lies inside a rounded clip, a blend, a backdrop blur or a group that fades as one: each costs some 200 MB of graphics memory ([weak-computers.md](../reference/blocks/weak-computers.md)).
- A subtree that animates without end has its own compositing layer.
- One cheap animating element costs a whole frame: whatever else is on screen.
- A world-sized masked layer is expensive; what replaces it must be smaller at every zoom.

## Memory

What is not needed is let go of; what has not changed is not made again. `scripts/heavy-code.mjs` finds the first four in the source: a personal tab may have none (`npm run tabs:check`), the app's count per file only goes down (`npm run check`). `npm run look:app -- weigh places` measures every place and tab against its limit before each ship; a limit is never raised to make a run pass.

- **Few sizes of text.** Every new size of the system font costs 0.8 MB for long. A drawing or canvas that zooms scales its context, never its font size.
- **No layer at rest.** `translate3d`, `translateZ` and `will-change` are for the time something moves. A `<canvas>` is for what changes, not for dots that stand still.
- **No round clip inside another, no glass, over anything that moves.** Paint a corner round (`data-ltm-corner-paper`), do not cut it.
- **A cache has an end**: an age, and a number of entries (`defineTabReadCacheBlock` with `maxAgeMs` and `atMost`; in the app also `keptForBlock`). A date beside a value lets nothing go.
- **A piece cut out of a large text keeps the whole text in memory.** What is kept from a file is a copy of the piece.
- **A change costs what the change costs.** One record changed writes one record; what is dear and derived is written minutes apart, and before the app goes behind or quits.
- **The same answer stays the same object.** A list read again and found equal is not a new array, or everything worked out from it is worked out again. What is asked for each row is worked out once.
- **A page behind another does nothing.** It stays mounted: `useReadSeldomBlock` for what is dear, `useRouteActivityBlock` to know.
- Keep what makes coming back instant. A kept page costs 2 MB; throwing it away wins nothing.

What each of these cost: [weak-computers.md](../reference/blocks/weak-computers.md). How to find the next one: [find-what-holds-memory.md](../workflows/find-what-holds-memory.md).

## Files and disk

- Do not reintroduce polling in the vault's watcher. What syncs down from another device is found on focus.
- What the app writes must not wake its own watcher into another sync.
- A folder of the vault whose attributes alone changed is no news: the watcher neither reads it again nor tells the page (`dropFolderAttributeEventsBlock`).
- A file that only grows is read on from where the last read stopped (`followTranscriptBlock`), and not at all for a view nobody sees.
- A vault sync that finds nothing writes nothing.
- A built-in launchd agent is installed only while it has work.

## Models

- Automatic runs of many minutes need wall power (`powerStateBlock`).
- That gate sees automatic runs only, never a person's `refresh: true`.
- Blocked is not failed: what is stored still shows, and the screen says why.
- An unreadable power state permits. The probe is cached and no timer keeps it warm.

## The display

- Reading holds the display awake; nothing else does. One lease (`useScreenWakeLockBlock`), drawings included; do not add a second place for it.
- The web's wake lock is taken again on `visibilitychange`.

## Measuring

- Measure before believing an argument about cost, and before optimizing: with the frame recorder, at both zoom extremes, not with your eyes.
- Confirm which process id is which before believing a number for one.
- A new `.swift` file needs four entries in `project.pbxproj`, and a native change a real `cap sync` and build.

## Why, and the details

- **No unconditional periodic timers.** A repeating `setInterval` is the single most reliable way to keep a CPU out of its deep idle states, so every interval must be gated on something. `startStallDetector` (`mainThreadStallBlock`) ran at 100ms forever from App mount and merely *reset* its heartbeat on `visibilitychange`; it now **stops** the interval while hidden and restarts on return (fixed 2026-07-25), and rests while nobody touches the app (`onUntouchedBlock`, 2026-12-25). When adding a timer: gate it on `document.visibilityState === 'visible'` AND on the feature actually being on screen, and prefer event/observer-driven updates over polling.

  **Use `useVisibleIntervalBlock` (`hooks/shared/`) — do not hand-roll a `setInterval` in a component.** It stops on `visibilitychange` and re-fires the callback on resume, so nothing is stale on the frame the user returns to; pass `null` as the period to disable. All ten renderer pollers were migrated to it 2026-08-11 (250ms sync clock, 500ms banner clock, 700ms `UrlDocumentBlock` webview probe, 1s `DebugPanelBlock` ×2, 3s `AiAskedRunsBlock` (was `AiSettingsOrch`), 15s `ScheduleListBlock`, 30s moon messages, 60s `useTimeOfDayBlock` + `useSessionTelemetryBlock`).

  **"Gated on mount" is not gated.** Every one of those ten was already conditional — inside a page that only renders on that route, or behind an `enabled` flag — and every one still ran forever in a backgrounded window. Mount-scoping bounds *where* a timer runs, not *whether* it runs while nobody is looking. Grepping for `visibilityState` to find offenders will also mislead you in the other direction: several sites early-return on an empty work queue and look ungated to a grep while being perfectly well behaved. Read the effect.

  The two webview probes gate in place rather than through the hook, because their callbacks are defined inside effects that also wire `did-finish-load` listeners. `useSessionTelemetryBlock` keeps a `focus` listener *alongside* the hook: **in Electron a blurred-but-visible window never fires `visibilitychange`**, so `focus` is the only event that catches "user came back to the window."
- **Reading holds the display awake; nothing else does.** WKWebView does NOT expose the Screen Wake Lock web API, so iOS goes through native `UIApplication.isIdleTimerDisabled` (`IdleTimerPlugin.swift`, registered in `AppDelegate.capacitorDidLoad`). Renderer surface is `screenWakeLockBlock.ts` (unit): **counter-based leases** mirroring `nativeChromeImmersionBlock` so overlapping readers compose, native on iOS / `navigator.wakeLock` elsewhere / silent no-op if neither (never surface an error for a comfort feature). Every reader holds it through `useReadingAttentionBlock` (book, PDF, ruled notebook, feed, note): **do not lease it per reader**, that is how books went without until 2026-12-30 while Low Power Mode, which locks after 30 seconds, made it show. Only a page that is worked on (`working-app`) does not. `useDocumentAttentionBlock` holds it also for notes whose time is not counted, and in edit mode only on an Excalidraw canvas, where a hovering Pencil is not a touch. **After 15 minutes without a touch it is let go** (`SCREEN_AWAKE_WITHOUT_TOUCH_MS`) until the next one, so falling asleep over a book does not empty the battery. The plugin puts the flag back when the scene comes to the front and when Low Power Mode changes. What the battery did over a sitting is in its record (`battery`, `devicePowerBlock`), iPhone and iPad only. Setting: Settings ▸ Reading and writing, `getReadingKeepScreenAwake()`, **default ON** (safe because iOS drops the flag itself the moment the app backgrounds, so a stuck lease cannot drain the battery in the background). The **web** wake lock is dropped on hide and NOT auto-restored by the browser, so `screenWakeLockBlock` re-acquires on `visibilitychange` — without that, one app-switch silently kills the lock for the rest of the session.

- **Automatic multi-minute model runs require wall power.** A session digest is a local-model run that routinely takes 400–600s (visible in the debug console's AI runs tab), and opening the AI Activity panel over a wide range asks for one per session — so a single panel mount can turn into hours of GPU on a laptop that is unplugged. The gate lives in `powerStateBlock` (renderer integration; main-process probe in `electron/src/lego_blocks/powerStateBlock.ts`) and is applied at three call sites, all of which take the same `{ refresh }` option: `ensureSessionDigestOrch`, the chain stitch in `ensureChainDigestOrch`, and `ensureRangeSummaryOrch`.

  Three rules make it safe:
  1. **The gate only sees automatic runs.** `refresh: true` — the regenerate button, and the bulk regenerate in `useAiActivityHeatmapMenuBlock` — never reaches it. A person asking is not a background loop deciding, and the override is the escape hatch that lets the gate be strict.
  2. **Blocked is not failed.** Any stored digest still surfaces; the refusal returns the un-persisted rule-based fallback plus a `blocked` reason, so plugging in and reopening generates the real thing. The UI must say why (`heavyWorkBlockedLabelBlock`), or a rule-based title reads as the model's bad answer rather than as a pause.
  3. **Unreadable power state is permissive.** Web and iOS have no power API; blocking there would silently kill digests on surfaces with no battery problem. `known: false` disables only the Low Power Mode half — Electron's `powerMonitor.onBatteryPower` is native and still counts.

  **The pmset key is `powermode`, not `lowpowermode`.** On Apple Silicon `pmset -g` prints ` powermode 0|1|2` (automatic / low / high) for the currently-active source; `lowpowermode` is the Intel-era spelling and appears valueless in `pmset -g everything`. The first version of this block looked only for `lowpowermode` and would have parsed nothing and never fired — a gate that fails open fails silently, which is why `parseLowPowerModeBlock` is unit-tested against verbatim `pmset -g` output. Only mode 1 blocks; High Power (2) is the opposite of a reason to hold back. The probe is cached (30s in main, 15s in the renderer) and invalidated on `on-ac`/`on-battery`/`resume` — **no timer keeps it warm**, per the rule above.
