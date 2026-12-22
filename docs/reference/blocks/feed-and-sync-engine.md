# The Feed's records, and the sync engine

Part of the [key blocks reference](README.md). **Open when:** touching the Feed's reading notes and day log, where they are kept, or the engine that fetches things on a schedule.

Both came out of the owner's F9 tab when its code moved to a private repository (2026-12-22). They know nothing about markets.

## The Feed's records

- **Notes and the day log go in a folder someone names.** `feedNotesOrch` (questions and comments on articles) and `feedReadLogOrch` (what was read each day) ask `feedFolderOrch` for it, which finds a `*.feedFolder.ts` module under `personal_extension/` by the end of its name. With none there is no folder, nothing is written, and the app's own Feed page (`/feed`) does not offer notes. To give everyone notes, make the folder a setting there; do not add a default folder nobody chose.
- `useFeedAiReadBlock`, `FeedThemeDigestViewBlock`, `FeedNotesByDayBlock` and `FeedReadingNotesPanelBlock` draw them, for any page.

## The sync engine

- `syncPlanBlock.ts` decides, `syncEngineOrch.ts` runs. A **thing** is what is fetched for (a company, an account), a **dataset** is one kind of data about it, a **ledger** remembers when each was last asked and what came back. The plan is pure: things, ledgers, what was asked for and the time go in; a list comes out.
- **The caller says when a day begins** (`dayStart`). For markets it is the last settled close, for most things local midnight (`localDayStartBlock`). A daily dataset is due once per such day, not every 24 hours.
- **Lanes** run beside each other, and datasets in one lane one after another: one lane per site, so a slow or refusing site holds up only its own.
- What came back is not only success. "Not covered" is remembered, so it is not asked again soon. A failure is tried once more at the end of the run, then written down for later checks. "Needs you" (a sign-in) stops the lane and says why.
- It never starts itself. The page or the app coming to the front asks (`useAppFrontTriggerBlock`), as [ENERGY.md](../../contracts/ENERGY.md) requires.
- Storage is passed in, so an owner keeps its records where its data is. It is not in the kit yet: a personal tab would first need a general store for the ledger.
