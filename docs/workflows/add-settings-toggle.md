# Add a settings toggle

**Use when:** a behaviour needs an on/off switch or a saved preference.

1. Persistence: renderer-local prefs → `storageKeyBlock.ts` (localStorage). Prefs the main
   process needs at startup (CSP, harvest gates) → a main-side persistence block under
   `electron/src/lego_blocks/*PersistenceBlock.ts` + get/set IPC + preload mirror
   (follow `vaultWritePrefsPersistenceBlock` as the model). A choice every device should
   share goes in `.thinking-space/preferences/ui.json` through `VaultUiPreferencesBlock`
   (never a new settings file: [IOS-NATIVE-CHROME.md](../contracts/IOS-NATIVE-CHROME.md),
   "Cross-Device Settings Roaming").
2. Page: find the page it belongs on in `components/lego_blocks/units/settingsPagesBlock.ts`,
   the one list of Settings' pages and groups (Look and feel, Your work, AI, Your tabs, This
   device). Each page's title and line come from there; a section block never draws its own.
   A new page is a new entry there and a branch in `SettingsOrch`. An old page id that moves
   stays in that file's aliases, so links made before still open it. AI settings live in
   `AiSettingsOrch` (`part="models"`, or `"connections"` for the Connections page).
3. Row: add it to the page's section block with `SettingsGroupBlock` + `SettingsRowBlock`.
   - Give the group its `scope`: `"device"` for something kept on this device,
     `"everywhere"` for something kept in the vault. Never put the two in one group; split it.
   - Two to four choices are `WorkspaceSegmentedBlock`, more are a select, on/off is a
     `Switch` with `as="label"` on the row. A row with a `description` stacks on a phone by
     itself.
   - It saves the moment it changes. A list saves through `useSettingsAutoSaveBlock`, which
     offers Undo and waits while an entry is half filled in (`ready`). Typed text saves when
     the field is left. Keep a Save button only where a half-typed value would be wrong
     (a model name, a client ID, a folder path).
4. Search: add a line to `SETTINGS_SEARCH_ENTRIES_BLOCK` (same file) with the row's own
   `label` (that is how a result finds and lights its row) and the other words someone
   might type for it.
5. Anything reading other apps' data or leaving the vault must default **off**.
6. A key, a token or a sign-in is not a row: it is a connection on the Connections page
   (`AiConnectionsBlock` for an AI, `AccountConnectionsBlock` for an account). It gets one
   `ConnectionRowBlock` (its `ConnectionMarkBlock`, one line, a status word, an arrow) that
   opens its own `ConnectionKeySheetBlock`: the key goes in `PasswordInputBlock`, Save sends
   one small request before keeping it, only its last characters come back, and removing
   it is asked once in the sheet. Pass `testedId` to show when it last answered. A secret
   stays on the device in its existing store and is never written to the vault
   ([SECURITY.md](../contracts/SECURITY.md)); the sheet says where it is kept. Connections is the one place to type it: anywhere
   else that needs it shows `SettingsSetInConnectionsRowBlock`, which says so and opens Connections.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
