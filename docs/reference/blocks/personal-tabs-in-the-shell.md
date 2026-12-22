# Personal tabs in the shell

How the app finds a person's tabs and gives them a place. How to build one: [docs/personal-tabs](../../personal-tabs/README.md).

- **A personal tab is wired by its `tab.tsx` alone** (2026-12-22, when F9 stopped being wired by hand). Nothing in the shell names a tab. `PRIMARY_NAV_ITEMS` (`appShellPartsBlock.ts`) puts one whose `order` is below 0 after New Note and the rest after the app's pages; `useWorkspaceTabsOrch` remembers the opened ones that ask to stay loaded (`keepMounted`) and `AppRoutesBlock` draws those outside `<Routes>`; `movedAddressesBlock.ts` holds `formerAddresses`, asked by the redirect in `App.tsx`, by saved app tabs and by the saved rail order. All kept tabs share one top bar button (`workspaceTabSidebarChromeBlock`): `useWorkspaceShellBlock` holds it only while its page is in front and lets go when it is not, so a hidden page never answers another's button.
