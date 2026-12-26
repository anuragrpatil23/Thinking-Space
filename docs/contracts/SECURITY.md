# Security Contract (Enforced)

Each line is a rule, and so is every limit in it. How they came to be, who asked for them and when: [SECURITY-WHY.md](../history/SECURITY-WHY.md).

**Read this page, then the file of your area.** Work that touches two areas reads both. A comment in the code that names a rule by its words ("Opening a vault file") means one here or in an area's file: search `docs/contracts/` for it.

| Area | Read it when you touch |
|---|---|
| [Windows, and what loads in them](security/windows.md) | a window, the content policy, the preload, a webview, HTML from the vault, books, printing |
| [The vault and files on this Mac](security/vault-and-files.md) | a file handler, opening or walking files, a folder the person picks, transcripts, the error log |
| [Linked folders, GitHub and Threads](security/linked-folders-and-github.md) | linked folders, the GitHub source, the saved token, Threads |
| [The network, and programs main starts](security/network-and-programs.md) | a request main makes, a child process, a prompt, a schedule, an engine, another program's config |
| [Claude Code sessions in the app](security/claude-code-sessions.md) | showing, starting, storing or closing a session or its tab |
| [Keys and secrets](security/keys-and-secrets.md) | AI keys, sign-ins, the Keychain name, anything encrypted |
| [Personal tabs](security/personal-tabs.md) | what a tab may keep, read, write or fetch: secrets, files, documents, mail, SQL |
| [Drawings and live pages](security/drawings-and-live-pages.md) | what a page in a drawing or a chapter may send and get |
| [Sessions from the command line](security/sessions-from-the-command-line.md) | `thinkspc sessions` |
| [Who may change a setting](security/who-may-change-a-setting.md) | `thinkspc settings`, a new setting |
| [Security-critical files](#security-critical-files), below | **any** file named in it: ask first |

## Trust posture

- Preserve local-first privacy guarantees.
- No hidden remote calls in "local-only" flows.

## What holds everywhere

Electron hardening that must not regress (renderer runs user markdown + arbitrary webviews, so the main process is the trust boundary):

- **`nodeIntegration: false`** on every BrowserWindow (`electron/src/setup.ts`). The renderer reaches main only through the `preload.ts` contextBridge; it never needs Node. Do not flip this on.
- **`contextIsolation: true`** stays on for every window.
- **`sandbox: true`** on every BrowserWindow. This requires the preload (`build/src/preload.js`) to stay a single self-contained file whose only `require()` is `electron` — no relative `require`, no Node builtins (`fs`/`path`/`crypto`). If you must add a Node/relative dependency to the preload, bundle it (esbuild) first or sandbox breaks silently (renderer loses `electronAPI`).
- **No inline scripts in `index.html`.** Production `script-src` omits `'unsafe-inline'` (dev-only for Vite HMR). Entry-time scripts go in `main.tsx`/unit blocks (e.g. `iphoneViewportBlock.ts`), never inline `<script>`. After touching HTML/CSP, verify `dist/index.html` has zero `<script>` (only the external module).
- **Every vault-scoped IPC handler** validates the renderer `vaultRoot` via `assertAuthorizedVaultRootBlock`/`resolveInsideVaultBlock` (`vaultPathGuardBlock.ts`) — never trust a renderer path.
- **Only the app's own page may use the bridge** (`appPageOnlyIpcBlock.ts`). Every `ipcMain.handle` and `ipcMain.on` answers only the top page of a window, and only while it shows the app's own document (its scheme, or the live source server's address). It is put in front of all handlers at once in `index.ts`, before the first is registered. Do not register one earlier or around it.
- **The renderer never authorizes a folder by naming it**. A path becomes trusted only through a main-side moment: the native folder picker, state main owns (the persisted root, `profiles.json`), or a native confirmation dialog main shows itself. So: `vault:root:setPersisted` stores an absolute path only if it is already authorized, and otherwise asks the user (the one legitimate case is an old install whose root lived in localStorage); a value that is not an absolute path is a renderer-side marker and is stored but never authorized. `nativeAiSessions:setRoots` asks before taking a new folder, and reads under a sessions root serve `.jsonl` files only. `source:config:set` takes a new source folder only if it was just picked in that folder's own dialog (`source:selectFolder`), because `npm install` and the build run there; a folder picked as a vault does not count, since a page can write in it. `source:rebuild:apply` installs the app main itself just built, not a path the renderer sends. `capabilities:invoke` runs the vault-root check like every other vault IPC. A new handler that takes a folder follows the same rule.
- **Every child process must run with `cwd` pinned to the vault root** (fallback: userData / `~/.thinking-space`), never inherit the app's cwd (`/` when Finder-launched) or `$HOME` (`childProcessCwdBlock.ts` `resolveChildCwdBlock`, which every child in main uses unless it needs its own folder, such as a source build; `runner.mjs defaultExecutionCwd`). The app's TCC prompt budget is exactly one: the vault folder. Related: TCC keys on bundle id + signing-cert leaf hash — the stable local cert in `checkpoint-ship.sh` must not regress.

## Security-critical files

These files are trust boundaries. A fork user may change anything in their copy — **but never
unknowingly**: before modifying any of these for a user request, explain the risk in plain
language (what could leak, to whom) and get an explicit yes. Each carries a
`⚠ SECURITY-CRITICAL` header; `scripts/checkpoint-ship.sh` refuses to ship builds that break
the core invariants (sandbox flags, preload purity, path guard wiring, no inline scripts);
upstream PRs touching them require maintainer review (`.github/CODEOWNERS`).

| File | Boundary |
|---|---|
| `electron/src/preload.ts` | the only renderer↔main bridge; must import nothing but `electron` |
| `electron/src/setup.ts` | the app's windows and their sandbox flags |
| `electron/src/index.ts` | what runs at the start, and the list of every channel, behind the guard; the handlers are in the `*IpcBlock.ts` files below, and all validate untrusted renderer input |
| `electron/src/lego_blocks/vaultFilesIpcBlock.ts` | what a page may read and change in a vault |
| `electron/src/lego_blocks/vaultFolderIpcBlock.ts` | which folder is a window's vault: picked or confirmed in a dialog main shows |
| `electron/src/lego_blocks/externalFilesIpcBlock.ts` | markdown files outside every vault: only the ones macOS handed over |
| `electron/src/lego_blocks/linkedFoldersIpcBlock.ts` | the folders outside the vault that the person linked, and which channels answer which kind |
| `electron/src/lego_blocks/githubSourceIpcBlock.ts` | linked GitHub repos and the saved token, which no handler gives back |
| `electron/src/lego_blocks/schedulesIpcBlock.ts` | what runs on a schedule and after the daily pass |
| `electron/src/lego_blocks/sourceIpcBlock.ts` | the folder with the app's code, where `npm install` and the build run, and which app is installed |
| `electron/src/lego_blocks/nativeAiSessionsIpcBlock.ts` | the Claude Code and Codex transcripts, and the folders they are read from |
| `electron/src/lego_blocks/profilesIpcBlock.ts` | the workspace profiles: which vault a window gets |
| `electron/src/lego_blocks/windowsIpcBlock.ts` | a new window, in the profile of the one that asked |
| `electron/src/lego_blocks/capabilitiesIpcBlock.ts` | the capabilities, run as a child process in a vault the person chose |
| `electron/src/lego_blocks/networkIpcBlock.ts` | what main fetches or opens for a page |
| `electron/src/lego_blocks/aiPlanUsageIpcBlock.ts` | the one place the app writes to another program's settings, without arguments |
| `electron/src/lego_blocks/intelligenceIpcBlock.ts` | questions to the person's own `claude`, and the cache of answers |
| `electron/src/lego_blocks/appIpcBlock.ts` | the app's version, the debug panel and the restart that clears the GPU cache |
| `electron/src/lego_blocks/flushBeforeQuitBlock.ts` | the one answer main waits for when the app quits |
| `electron/src/lego_blocks/contentPolicyBlock.ts` | what may run in the app page and where it may connect, for every profile |
| `electron/src/lego_blocks/widevineBlock.ts` | the one library loaded from outside the app, out of the installed Chrome |
| `electron/src/lego_blocks/vaultPathGuardBlock.ts` | the vault boundary — full-disk access if weakened |
| `electron/src/lego_blocks/appPageOnlyIpcBlock.ts`, `windowGuardBlock.ts` | which page the bridge answers, what the app's windows may load and open, what a webview is given |
| `electron/src/lego_blocks/vaultGitBlock.ts`, `openVaultPathBlock.ts` | what a page can make git and the system run |
| `electron/src/lego_blocks/scheduleConsentBlock.ts`, `scheduleSaveIpcBlock.ts` | which commands run on a schedule |
| `electron/src/lego_blocks/publicFetchUrlBlock.ts`, `netFetchBytesBlock.ts` | which addresses main fetches for a page |
| `electron/src/lego_blocks/vaultHtmlPageBlock.ts` | what an untrusted vault HTML page can read — its own folder, nothing above |
| `src/services/lego_blocks/units/frameSiblingFilesBlock.ts`, `src/services/lego_blocks/integrations/frameSiblingReaderBlock.ts`, `src/components/lego_blocks/hooks/integrations/useFrameSiblingFilesBlock.ts` | the same on the web, iPhone and iPad: which files a page in a frame may ask for, what it is given, and who is answered |
| `electron/src/lego_blocks/cspWhitelistBlock.ts` | outbound origins = exfiltration targets |
| `electron/src/lego_blocks/aiKeysCoreBlock.ts`, `aiKeysStoreBlock.ts`, `aiKeysIpcBlock.ts` | the AI keys: where they are kept, the only addresses they go to, and what the renderer may ask |
| `electron/src/lego_blocks/encryptedStoreBlock.ts` | the file every secret is kept in: encrypted, for this user only, never over one that cannot be read or unlocked |
| `electron/src/lego_blocks/aiCredentialBlock.ts`, `aiMachineSignInBlock.ts` | sign-ins read from Claude Code, Codex and `az`; main only |
| `src/services/lego_blocks/integrations/githubThreadsPageBlock.ts` | the threads requests on the iPhone and iPad, made by the page |
| `ios/App/App/SecretStorePlugin.swift` | the iPhone's and iPad's Keychain, two fixed names |
| `electron/src/lego_blocks/settingsQueueIpcBlock.ts` | how a setting changed by an agent reaches the page; a page can only take one, never make one |
| `electron/src/lego_blocks/claudeSessionTabsBlock.ts`, `claudeSessionStartBlock.ts`, `claudeSessionEndBlock.ts`, `leftTerminalTabsBlock.ts`, `claudeSessionItermBlock.ts` | what the app may do in the person's terminal: which tab is shown, opened or closed, what a new session is told, which one is ended |
| `scripts/agent/sessionsTools.ts` | what `thinkspc sessions` may do there with the rights of the shell that called it, typing included; the app must never load it |
| `scripts/agent/sessionsWatch.ts` | what "Bring stopped sessions back" does with nobody there: opens sessions after a restart, tells one to go on; it types, answers and approves nothing |
| `electron/src/lego_blocks/enginesBlock.ts`, `enginesIpcBlock.ts`, `engineToolsBlock.ts`, `engineVaultFileBlock.ts` | what outside code runs in the main process, who may call it, and what it is handed: a file in the vault and its tab's passwords too |
| `electron/src/lego_blocks/tabMailBlock.ts`, `tabMailLoginStoreBlock.ts` | a tab's mail login, and what may be done in the mailbox |
| `/.claude/settings.json` (no header: it is JSON), `scripts/shared-news.mjs` | what runs by itself as a Claude Code session starts in anybody's copy, and what it puts before their AI: no word of a stranger's |
| `scripts/ship/` | what goes into the installed app by itself, after which reviews and whose yes; it brings its own copy up to date |
| `electron/src/lego_blocks/shipReadyBlock.ts` | the page's Restart: one request without an argument, for a version that already lies ready |
| `electron/src/lego_blocks/lidAwakeBlock.ts` | the one helper that runs as administrator: it keeps the Mac awake with its lid closed, and listens to nobody |
| `electron/src/lego_blocks/thisMacBlock.ts` | the programs that run by themselves on this Mac, switched by one of six names; what can be started is written there |
| `electron/src/lego_blocks/thisMacIpcBlock.ts` | the page's door to it, and the Mac's own window that picks the local model's folder |
| `electron/resources/this-mac/memory_guard.py` | what may be stopped when the memory is full |
| `/.github/workflows/` | what runs on GitHub, and with which rights |
| `docs/contracts/SECURITY.md`, `docs/contracts/security/*.md` | the rules themselves (these carry no header) |
