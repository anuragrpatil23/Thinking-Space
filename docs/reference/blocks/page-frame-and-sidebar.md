# Every page with a sidebar uses one frame

Settings, Schedules, Tools and every personal tab are drawn by `WorkspaceShellBlock` with a `WorkspaceSidebarBlock` in it, and behave through `useWorkspaceShellBlock` (fold, top-bar button, iPad swipe, iPhone list-then-page). Reading uses the same sidebar and hook with its own column. A page passes sections; it does not write its own `<aside>`.

- A tab that stays mounted behind others (`keepMounted`) is told so by the shell: while it is behind, the hook leaves the button and the swipe alone.
- Schedules lights the Tools rail item and shares the Tools top-bar channel; `App.tsx` shows that button on every `/ai/schedules/…` address.
- Tools has no tools today, so it passes `hasSidebar: false` and shows only its landing page.
- A sidebar section with nothing in it is not drawn, heading included, unless it has `empty` words to say (`workspaceSidebarBlock.test.tsx`): a new tab's "Dates" over a blank space read as broken.
- Left outside on purpose: the Explorer (a file tree, with its own resize and phone slide).

## Settings code

`SettingsOrch.tsx` holds the frame, the tab list and the state the tabs share (busy, message, error). Each tab's screen is `integrations/Settings*SectionBlock.tsx` and its state and actions a hook in `hooks/shared/` (`useSchedulerSettingsBlock`, `useCacheSettingsBlock`, …). The hooks are called by `SettingsOrch` itself, so switching tabs loses no draft and reloads nothing. A new tab gets both, not more lines in `SettingsOrch`. A personal tab's page is its own (`settings` in its `tab.tsx`), under "Your tabs".
