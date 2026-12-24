# iOS Native Chrome Contract (Enforced)

Each line is a rule, and the design is locked. The whole of each: the bars, the drawer and the keyboard in [ios-chrome.md](../reference/blocks/ios-chrome.md), the pages in [ios-phone-pages.md](../reference/blocks/ios-phone-pages.md), sync and roaming settings below.

## The bars

- The top veil is static glass: never Liquid Glass, never linked to scrolling. It never takes touches; a control in `TopChromeView` needs its own hit-testing island.
- The veil and the iPad bar carry the page's colour over one plain material (`topScrimColor`). Do not take it out again without asking Anurag.
- What stands behind the web page has the colour the page has at its top (`showPageColor`), never a fixed one: iOS draws its own fade behind the clock in it, bars or no bars. A page that runs up to the clock is read as drawn (`pageTopColorBlock`); a reader that changes its paper there calls `pageTopChangedBlock`.
- The shell writes the safe areas into the page (`tellSafeArea`). CSS uses `--ltm-safe-*`, never `env(safe-area-inset-*)` and never a copy in pixels.
- A native material can never blur web content. Do not bring back any of the four compensations that were tried.
- Bottom chrome collapses Safari-style into one small centred chip; no half-pill fragments.
- The dock's right button is **Search**, one touch from every page with the keyboard up (Anurag, 2026-12-24). Neither bar has a ⋯ menu: its repairs are in Settings. Do not bring back the menu, nor a red count on a bar for what only a developer reads.
- A sync that fails is said outside the bars: a folder that cannot be read by the banner over every page, files that cannot be read on Settings' Folder and sync row, and on its page by name.
- The iPad top bar is one row with a centred tab pill, 64pt high: keep its three places in sync. Search and Refresh stand at its right.
- iPad portrait and landscape reserve the bar's height in different places; do not unify them.
- Tabs are switched in a card grid: a sheet on the phone, a popover off the pill on the iPad.
- The side-panel button shows only where native chrome is the sole way to the panel. New Note has no side panel.
- A full-screen overlay, a modal sheet or a dialog takes the immersion lease (`DialogBlock` for every dialog): the bars go, and the page dims as one.

## The drawer and gestures

- Native owns the left-edge swipe; the web's handler stands down.
- The rail's own rows are native (`RailState.defaultTabs`); a person's tabs come from the web and are remembered. Do not add one to the list.
- On the iPhone an open drawer has the screen to itself: no dock over it; a change of page closes it. A touch on the bars closes an open menu of the page and does nothing else (`menuOpen`).
- The drawer's rail is pinned edge to edge, and nothing opaque lies on it. On the iPad the top bar squeezes beside it.
- Content bounces, the backdrop stays pinned: do not kill the vertical bounce. A canvas sets `touch-action: none`.

## The keyboard

- Its accessory bar is ours, one blue ✓, seen only while keys are on the screen. Whatever replaces it must still dismiss the keyboard: only Search goes without it, for its Cancel (`keyboardDone`). Never `object_setClass` the live view.
- A full-bleed page owns the bottom edge too (`.ltm-page-flush-top`).

## Pages on the phone

- Nothing reserves room for the dock: a page that scrolls pads its own scroller.
- A desktop sidebar used as a phone page draws `PhoneListBlock` rows, inputs `h-11 text-base`, no active-row highlight and no sidebar toggle.
- The large title is web (`PhoneLargeTitleBlock`), a fragment whose parent is the scroller, never a `UINavigationBar`.
- A centred title bar has flanks of a fixed width.
- Two headings on the iPhone: a place of its own has the large title; a page stepped into from a list has one small centred title, by itself (`PageBarBlock` inside `WorkspaceShellBlock`). A note's name is not said twice (`useNameSaidBelowBlock`).
- Home on iPhone is tiles, not documents: each opens a full-screen page. Its transition is scroll-driven CSS, never React state for each frame.
- The explorer's header is one row of icons. The reels deck runs under the clock and gives the edge back when it leaves.
- Electron's corner treatments do not cross to the iPhone.
- A slide-over is the next screen: use `useResizableSheetBlock` with `SheetResizeHandleBlock`, and tag its panel `data-ltm-sheet`.

## Sync

- The refresh pill is the sync indicator on every platform; do not bring back a banner or a hairline.
- The banner is for alerts only. The pill shows a sync after 500 ms and a stall at once; a click on it refreshes the screen, it does not sync.

## Settings that roam

- Settings roam through `.thinking-space/preferences/ui.json` (`vaultUiPreferencesOrch`), never a parallel file. Only the value changed here is saved, on top of the file as it is.
- Settings bound to a device never roam.
- The profile has its own file. Not downloaded is not absent, and a default profile is never written over the vault's.

## Why, and the details

### Vault-Sync Indicator (locked 2026-07-19)

The refresh pill IS the sync indicator on every platform — sync never gets its own surface. Design iterated hard: banner → top-edge hairline (rejected: "very bad UI") → this. Do not resurrect either.
- `backgroundActivityBlock` activities carry `channel: 'ambient' | 'alert'`. Vault syncs (`vaultSyncOrch` full + incremental) publish `ambient`; `BackgroundActivityBannerBlock` renders only alerts (capability calls) — the banner is the escalation surface, never routine sync.
- **Main-thread stalls spin the pill too** (2026-10-21; they were a "Working… Main thread is busy" banner, which read as an error). `mainThreadStallBlock` publishes `kind: 'stall'` on `ambient`; `useAmbientSyncActivityBlock` counts only `sync` and `stall` kinds, shows a stall at once (it already waited its own 350ms), and keeps progress counts from syncs alone. Other ambient work (the RSS reload, `kind: 'generic'`) is labelled only so a stall can name it, and never spins the pill. Each stall logs one `[stall] … during: …` info line to the debug console — that line, not the pill, is how a stall gets diagnosed.
- `useAmbientSyncActivityBlock` (hooks) is the single source of truth: `running` turns true only after a sync has been in flight **500ms** (sub-threshold watcher churn shows nothing anywhere); exposes aggregate progress fraction + completed/total file counts.
- Desktop: `SyncRefreshButtonBlock` (units) — icon-only pill (no "Refresh" word), click still = cheap UI refresh (`handleGlobalRefresh` does NOT sync; that separation is deliberate — sync fires from startup/watcher/manual rebuild). While syncing: icon spins, a small accent progress circle hugs the **icon** (not the capsule — survives the capsule widening), determinate syncs widen the pill with a tabular `completed/total` count, completion = circle closes + fades (min one ~650ms pulse).
- iOS: same threshold/state rides the bridge as `syncActive`/`syncCompleted`/`syncTotal` (TopChromeStateBlock → TopChromePlugin → TopChromeState.syncProgress). `SyncSpinIconView` (ChromePieces.swift) draws the ringed spinning arrow; iPad = top-bar refresh button widens with count, iPhone = bottom pill shows ring+count in the full bar, ring only in the minimized chip.

### Cross-Device Settings Roaming (locked 2026-07-19)

- **The roaming mechanism is `.thinking-space/preferences/ui.json`** via `vaultUiPreferencesOrch` (typed, normalized, read-merge-write). Do NOT invent parallel settings files — extend `VaultUiPreferencesBlock` instead. AI-activity display prefs roam through its `aiActivityPrefs` group (null = unset → device default): startup pull applies vault values through the public storageKeyBlock setters (their events fire, UI updates live), local changes push back debounced via the `registerStorageWriteListenerBlock` hook in storageKeyBlock (`initAiActivityPrefsRoamingOrch`, wired in App.tsx once the vault is ready). Device-bound settings NEVER roam: intelligence provider endpoints, AI-activity range-summary provider (Claude CLI exists only on Electron), vault paths, per-profile nav rail layout. The app saves only the value changed on this device, on top of the file as it is now, never its whole copy: that put old values back over another device's change (fixed 2026-12-22).
- **User profile (name/symbol/memories) roams via `.thinking-space/profile.json`** (its own file, predates ui.json roaming). Two iCloud hazards are guarded: `CapacitorVaultFS.exists` treats `.NAME.icloud` placeholders as existing (undownloaded ≠ absent), and `readUserProfileOrch` never seed-writes a pure-default profile over the vault (`isDefaultUserProfileBlock` guard) — a fresh device once clobbered the real profile with "You" through that path.
- **On iPhone a slide-over is the next screen** (2026-10-23): every resizable sheet tags its panel `data-ltm-sheet`; under `html[data-ltm-ios-phone='true']` `themes/touch.css` makes it full-screen (no side gap, no shadow), pushes it in from the right, and pads it to the safe areas. `SheetResizeHandleBlock` takes the immersion lease while mounted, so the dock and veil hide instead of covering the sheet's header and footer. On iPad too (2026-12-24): its bar had covered the header and the Close button. A new slide-over gets all of this by using `useResizableSheetBlock` + `SheetResizeHandleBlock` and tagging its panel.
