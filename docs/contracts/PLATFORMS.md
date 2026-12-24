# Platforms

The app runs on a Mac, on Windows, on the iPhone and iPad, and in a browser. Most of us write it on a Mac, where a mistake for another computer does not show. Until 2026-12-24 every note in a folder had the wrong path on Windows, and the vault's watcher held the app up for 46 of its first 60 seconds there. Neither could be seen here.

## Rules

- **Inside the app a vault path has `/`, on every computer.** Main names files as its computer does (`journal\day.md`). The path is turned once, where it comes into the page: `ElectronVaultFS` for a walk, `toVaultRelative` for the watcher, with `withAppSlashesBlock`. A new channel that hands the page a path does the same. A `\` in a name is an ordinary letter on a Mac, so only a vault in a Windows folder is turned.
- **In main, `path` does the work**: `path.join`, `path.relative`, `path.sep`; never a `/` put together by hand for a place on disk.
- **What macOS does in one step may be thousands of steps elsewhere.** Watching a folder tree is one stream of the system's on a Mac and one handle on Windows, if asked for in the way of each (`wholeFolderWatchBlock`); a library that hides the difference does not make it cheap. Before main goes through the whole vault: how many calls is that with 11,000 folders and 90,000 files?
- **Nothing on main goes through the vault before the window answers**, and nothing opens or holds every folder: on Windows a held folder cannot be renamed.
- **A program of macOS's** (`footprint`, `osascript`, `/usr/bin/…`, launchd) has an answer for where it is missing: the feature is not shown, or says why. It never fails in the log at every start.
- **A name works everywhere**: no `:` `?` `*` `"` `<` `>` `|`, no trailing dot or space, in a file the app names; two names that differ only in capitals are one file on a Mac and on Windows.

## Trying it without that computer

- Say which computer it is as a value (`isWatchedWhole`, `process.platform` as a default), so a test on a Mac takes the other way. The watcher's tests run the same story through both kinds of watch (`tests/vaultWatcherBlock.test.ts`).
- Node has the rules of both: `path.win32` in a test shows what Windows makes of a path. `tests/windowsPaths.test.ts`.
- What only the real computer can tell is written in the issue: what to do, what to measure, what number is right.
