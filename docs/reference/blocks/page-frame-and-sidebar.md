# Every page with a sidebar uses one frame

Settings, Schedules, Tools, the Organizer, F9, si-research and every personal tab are drawn by `WorkspaceShellBlock` with a `WorkspaceSidebarBlock` in it, and behave through `useWorkspaceShellBlock` (fold, top-bar button, iPad swipe, iPhone list-then-page). Reading uses the same sidebar and hook with its own column. A page passes sections; it does not write its own `<aside>`.

- The Organizer stays mounted behind other tabs, so it passes `active`: while it is false the hook leaves the button and the swipe alone.
- Schedules lights the Tools rail item and shares the Tools top-bar channel; `App.tsx` shows that button on every `/ai/schedules/…` address.
- Tools has no tools today, so it passes `hasSidebar: false` and shows only its landing page.
- Left outside on purpose: the Explorer (a file tree, with its own resize and phone slide) and the list inside the Organizer's sorting window (a filter in a dialog).

## Settings code

`SettingsOrch.tsx` holds the frame, the tab list and the state the tabs share (busy, message, error). Each tab's screen is `integrations/Settings*SectionBlock.tsx` and its state and actions a hook in `hooks/shared/` (`useSchedulerSettingsBlock`, `useCacheSettingsBlock`, …). The hooks are called by `SettingsOrch` itself, so switching tabs loses no draft and reloads nothing. A new tab gets both, not more lines in `SettingsOrch`. The owner's Webull and si-research pages come from their private folder whole, state included, through `privateFolderBlock.ts`; without the folder they are not listed.
