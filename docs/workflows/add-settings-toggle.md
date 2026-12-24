# Add a settings toggle

**Use when:** a behaviour needs an on/off switch or a saved preference.

1. Persistence: renderer-local prefs → `storageKeyBlock.ts` (localStorage). Prefs the main
   process needs at startup (CSP, harvest gates) → a main-side persistence block under
   `electron/src/lego_blocks/*PersistenceBlock.ts` + get/set IPC + preload mirror
   (follow `vaultWritePrefsPersistenceBlock` as the model). A choice every device should
   share goes in `.thinking-space/preferences/ui.json` through `VaultUiPreferencesBlock`
   (never a new settings file: [IOS-NATIVE-CHROME.md](../contracts/IOS-NATIVE-CHROME.md),
   "Cross-Device Settings Roaming").
2. Does it belong in Settings at all? Settings holds choices a person makes once. A log, a live
   status, something running now, or a number only a developer understands goes where the work
   is: AI engine and runs, the sync status, the Debug console, or Advanced for a repair tool. If the app can
   work the answer out itself, there is no row.
3. Page: find the page it belongs on in `components/lego_blocks/units/settingsPagesBlock.ts`,
   the one list of Settings' pages and groups (General, Your work, Your tabs, This device). Each
   page's title comes from there; a section block never draws its own, and it keeps its own state
   (`SettingsOrch` only picks the page). A new page is a new entry there and a branch in
   `SettingsOrch`. An old page id that moves stays in that file's aliases, so links made before
   still open it. AI that runs by itself is on the AI page, whoever it works for
   (`AiOnItsOwnSettingsBlock`), so it can be seen and stopped in one place.
4. Row: add it to the page's section block with `SettingsGroupBlock` + `SettingsRowBlock`.
   - Mark only the exception: `scope="device"` on a group (or `device: true` on the page, when
     all of it is) for something kept on this device. No mark means every device has it. Never
     put the two in one group; split it, or say in the footnote which row differs.
   - Two to four choices are `WorkspaceSegmentedBlock`, more are a select, on/off is a
     `Switch` with `as="label"` on the row. A row with a `description` stacks on a phone by
     itself; `inline` keeps a small control beside the words.
   - A thing with more to it is one row that opens a `DialogBlock` (`SettingsOpenRowBlock`); a
     list ends in `SettingsAddRowBlock`; rare choices fold under `SettingsFoldRowBlock`; a number
     is a `SettingsStepperBlock`; a folder is picked with `FolderPickDialogBlock`, never typed
     (all but the last in `units/SettingsRowPartsBlock.tsx`).
   - It saves the moment it changes. A list saves through `useSettingsAutoSaveBlock`, which
     offers Undo, waits while an entry is half filled in (`ready`), and saves what is waiting
     when the page is left. The save it is given must throw when it fails, or the page says
     "saved" for something that was not. Typed text saves when the field is left.
5. Search: add a line to `SETTINGS_SEARCH_ENTRIES_BLOCK` (same file) with the row's own
   `label` (that is how a result finds and lights its row) and the other words someone
   might type for it, the old name included. `tests/settingsPages.test.ts` fails when a label has no row.
6. An agent must be able to change it too ([who-may-change-a-setting.md](../contracts/security/who-may-change-a-setting.md)). Kept by the page: an entry in `pageSettingsCatalogBlock.ts` and its read and
   write in `pageSettingsOrch.ts`. Kept in a file: an entry in `vaultSettingsBlock.ts` or `macSettingsBlock.ts`. A secret:
   a line in `settingsNotForAgentsBlock.ts`. Use the row's own `page` and `label`;
   `tests/settingsCommand.test.ts` fails when a row has none of these.
7. Anything reading other apps' data or leaving the vault must default **off**.
8. A key, a token or a sign-in is not a row on the page that uses it: it is on the Accounts page
   (`AiConnectionsBlock` for an AI, `AccountConnectionsBlock` for a service, a personal tab's `accounts` for a tab's own). It gets one
   `ConnectionRowBlock` (its `ConnectionMarkBlock`, one line, a status word, an arrow) that
   opens its own `ConnectionKeySheetBlock`: the key goes in `PasswordInputBlock`, Save sends
   one small request before keeping it, only its last characters come back, and removing
   it is asked once in the sheet. Pass `testedId` to show when it last answered. A secret
   stays on the device in its existing store and is never written to the vault
   ([SECURITY.md](../contracts/SECURITY.md)); the sheet says where it is kept. Accounts is the one place to type it: anywhere
   else that needs it shows `SettingsSetInConnectionsRowBlock`, which says so and opens Accounts.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
