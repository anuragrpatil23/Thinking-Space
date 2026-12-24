# The static web build (GitHub Pages)

**Use when:** changing or checking the build that runs as a plain website.

`BUILD_TARGET=pages npx vite build` (in `frontend/`) produces a fully static app: relative asset paths and hash routes (`vite.config.ts` sets `VITE_HASH_ROUTER`; `main.tsx` picks `HashRouter`), so it runs under any URL prefix and a refresh never needs a server route. `.github/workflows/pages.yml` builds and deploys it on a `v*` tag or a manual run.

- The vault is a folder the visitor opens with the File System Access API (`BrowserVaultFS`), so it works only in Chromium on desktop. iOS browsers are all WebKit and have no folder picker; the native app covers iPhone/iPad.
- A browser folder must be reconnected on every load before anything touches the vault. `useVaultSetupGateBlock` keeps a `browser-fs` vault in setup until `hasBrowserVaultFSBlock()`; `VaultSetupOrch` reconnects silently while Chrome kept the permission, otherwise shows "Reopen <folder>" (Chrome lets a page ask only from a click). The first screen has one button, "Choose folder": the person picks or makes the folder in the system's window, and the app never makes one by itself.
- The opened folder lives in its own slot in `browserVaultFsBlock.ts`, not only in the `getVaultFS()` singleton: `setVaultRoot()` drops the singleton, and a directory handle cannot be rebuilt from the stored root.
- There is no backend on Pages; the setup screen hides "Connect to Backend" in this build.
- The build ships a strict Content-Security-Policy as a `<meta>` tag (`PAGES_CSP` in `vite.config.ts`): the page talks only to its own origin, with no outside fetches, images or frames. So everything that must reach another host is left out of this build too: AI chat and schedules, the Web tab, RSS, and the AI/Google settings tabs. Remote images in notes don't load. Check a change with a `securitypolicyviolation` listener in the served build.
- API keys and OAuth tokens are never stored in this build: `storageKeyBlock.ts` refuses to read or write them, and `purgeStaticWebSecretsBlock()` (from `main.tsx`) deletes any an earlier build left behind.
- The owner's personal tools (Textbooks, and every tab in the private folder's own `*.tab.tsx`) are left out of this build: `staticWebBuildBlock.ts` lists the hidden routes and Settings tabs, nav lists filter on `isHiddenInStaticWebBuildBlock`, and `App.tsx` sends those routes home (pages kept mounted are drawn outside `<Routes>`, so a route redirect alone would miss them). A new personal tool goes on that list.
- Test locally without the native folder dialog: serve the build under a subpath (`python3 -m http.server`), then in the page override `window.showDirectoryPicker` to return a folder from `navigator.storage.getDirectory()`.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
