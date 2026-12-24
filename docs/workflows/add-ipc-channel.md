# Add an Electron IPC channel

**Use when:** the renderer needs something only the main process can do (files outside the page, the network, the system).

For one person's tab, this is not the way: that is an [engine](../personal-tabs/ENGINES.md), and it never edits the app.

The model to copy is the power state, four small files:

| Part | Its file (from `frontend/`) |
|---|---|
| the work, in main | `electron/src/lego_blocks/powerStateBlock.ts` |
| the channel, in main | `electron/src/lego_blocks/systemIpcBlock.ts` |
| the type the page sees | `src/services/lego_blocks/units/systemApiBlock.ts` |
| the page's one caller | `src/services/lego_blocks/integrations/powerStateBlock.ts` |

Between them is one line in `electron/src/preload.ts`.

**No handler goes in `electron/src/index.ts`**: it is the start of the app and the list of what is registered. **No call goes in `units/electronApiBlock.ts`**, which only joins the areas' types with the oldest calls; those are not a pattern to copy.

## Before you write

- **Ask first.** `preload.ts` is on the list of [security-critical files](../contracts/SECURITY.md#security-critical-files): say in plain words what the new call lets the page do, what could go wrong and for whom, and get a yes. So are most `…IpcBlock.ts` files: the header says so. Do not put an unrelated channel in one. Of SECURITY.md, read that section and the one of your area (the table at its top), not the whole file.
- **Find its area.** `grep -rnE "ipcMain\.(handle|on)\(" electron/src` lists every channel there is. It may exist already.

## The steps

1. **The work:** `electron/src/lego_blocks/<thing>Block.ts`, a function that knows nothing of IPC, so a test can call it.
2. **The channel:** a line in the `…IpcBlock.ts` of its area. For a question about the computer that is `systemIpcBlock.ts`:

   ```ts
   ipcMain.handle('<area>:<thing>:<verb>', (_event, given: unknown) => {
     if (typeof given !== 'string') throw new Error('<area>:<thing>:<verb> needs …');
     return doThingBlock(given);
   });
   ```

   Every argument is `unknown` until you have checked it: the page is not trusted. Which page may ask is checked for you (`appPageOnlyIpcBlock.ts`). A vault's folder or a path in it is checked with `vaultPathGuardBlock.ts`, always:

   ```ts
   const root = assertAuthorizedVaultRootBlock(vaultRoot);        // the vault's folder
   const file = resolveInsideVaultBlock(vaultRoot, relPath);      // a file in it
   ```
3. **The bridge:** one line on the `electronAPI` object in `preload.ts`, beside the others of its area, which only passes the call on:

   ```ts
   thingGet: (given: string): Promise<number | null> => ipcRenderer.invoke('<area>:<thing>:<verb>', given),
   ```

   The preload imports nothing but `electron`: no Node module, no file of ours. A type it needs is written out there.
4. **The type:** the same method in the area's `…ApiBlock` (`systemApiBlock.ts`), with a `?`: the web app and the phone do not have it.
5. **The caller:** one service block in `src/services/lego_blocks/integrations/` calls `window.electronAPI?.thingGet?.(…)` and says what comes back when there is no desktop app. Components and hooks use that block. Some components still call `window.electronAPI` themselves; do not add another.
6. **A test** of the work (step 1) in `frontend/tests/`, and, in a file of its own that starts with `// @vitest-environment jsdom`, of the caller without a desktop app. Without that line a test has no `window`.

`tests/ipcChannels.test.ts` fails when a channel is registered before the guard that answers only the app's own page, or takes a `vaultRoot` and does not check it.

## No area fits

Make the area: `electron/src/lego_blocks/<area>IpcBlock.ts` with one `register<Area>IpcBlock()`, and `src/services/lego_blocks/units/<area>ApiBlock.ts`. Neither needs a line in `fsBlock.ts`:

- **The type:** add `<Area>ApiBlock` to what `SystemApiBlock` extends, as `LocalModelControlApiBlock` is. `ElectronAPI` gets it from there.
- **The handlers:** call `register<Area>IpcBlock()` from the `register…IpcBlock` nearest to it, as `tabServicesIpcBlock.ts` does for a tab's mail and its files. Only when none is near, add it to the list at the end of `index.ts`: that file is security-critical, so ask.
- **What it needs of the windows** (whose window asks, the main window for a dialog) is passed in, no more than it uses: `Pick<ElectronCapacitorApp, 'getMainWindow'>`, as in `linkedFoldersIpcBlock.ts`.

## What a handler may reach

Nothing outside the authorized vault root and the listed folders (`~/.thinking-space`, `~/.claude/projects`, `~/.codex/sessions`, `userData`). One that uses the network needs a list of hosts or the guard against private addresses (`publicFetchUrlBlock.ts`). A new origin for a webview goes through `cspWhitelistBlock.ts`. A program it starts gets its folder from `childProcessCwdBlock.ts`.

**Before calling it done:** `cd frontend && npm run check`, then see it run in the hidden desktop app, `npm run look:app`; never a development Electron ([verify-a-change.md](verify-a-change.md)).
