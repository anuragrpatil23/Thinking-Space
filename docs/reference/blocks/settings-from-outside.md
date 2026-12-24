# Settings changed from outside the app

Part of the [key blocks reference](README.md). **Open when:** touching `thinkspc settings`, the queue of waiting changes, or how the app reads `ui.json` again.

Who may change what is a rule: [who-may-change-a-setting.md](../../contracts/security/who-may-change-a-setting.md). How to use the command: [THINKSPC-CLI.md](../THINKSPC-CLI.md).

- `frontend/electron/src/lego_blocks/settingValueBlock.ts`: what a value may be (choice, switch, number, text, JSON), its check, and how it is read from words. One check, used by the command, by main and by the page.
- `frontend/electron/src/lego_blocks/pageSettingsCatalogBlock.ts`: the settings the page keeps in localStorage. It lives on main's side because main checks every change before a page sees it, and it imports nothing of the page.
- `frontend/electron/src/lego_blocks/settingsQueueCoreBlock.ts`: the folder the changes wait in. A file is removed only after the page set the value, read it back and main flushed the page's storage, so a crash at any step leaves the change waiting. Setting it twice does no harm. The `@reread` entry is not a setting: it says that a file changed.
- `frontend/electron/src/lego_blocks/settingsQueueIpcBlock.ts`: main watches the folder (`fs.watch`, no timer) and offers changes to the windows of their profile.
- `frontend/src/services/orchestrators/pageSettingsOrch.ts`: how each page setting is read and set, through the same functions Settings uses.
- `frontend/src/services/orchestrators/pageSettingsStartOrch.ts`: imported first in `main.tsx`. Modules such as `UIThemeBlock` read their setting while loading and would save the old one back over a waiting change.
- `frontend/src/services/lego_blocks/integrations/settingsFilesBlock.ts`: the settings kept in files. Each reads the file as it is now, refuses one it cannot read, changes its own part and keeps names it does not know. It only finds them; they are in `vaultSettingsBlock.ts`, `macSettingsBlock.ts`, and one file each for tabs, projects and profiles (`tabSettingsBlock.ts`, …), and what they share (reading, writing, checks) in `settingFileBlock.ts`.
- `frontend/src/services/lego_blocks/integrations/settingsToolsBlock.ts`: list, get and set. A file written while the app is open is looked at again after the app has reread it, and written again up to three times: the app may have been in the middle of a save.
- `frontend/src/services/orchestrators/vaultUiPreferencesOrch.ts`: until 2026-12-22 the app saved its whole copy of the activity settings whenever one changed, so it put old values back over a change made by an agent or another device. Now it saves only what was changed here, one save at a time, on top of the file as it is; it never writes over a file it cannot read; and it reads the file again when the app comes to the front. Held by `tests/vaultUiPreferencesOutsideEdits.test.ts`.
- `SettingsOrch` draws its page afresh when something outside changed a setting (`SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK`), so an open page does not save what it had.
