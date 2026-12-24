# The Feed's records, and the sync engine

Part of the [key blocks reference](README.md). **Open when:** touching the Feed's reading notes and day log, where they are kept, or the engine that fetches things on a schedule.

Both came out of the owner's F9 tab when its code moved to a private repository (2026-12-22). They know nothing about markets.

## The Feed's records

- **Notes and the day log go in a folder someone names.** `feedNotesOrch` (questions and comments on articles) and `feedReadLogOrch` (what was read each day) ask `feedFolderOrch` for it, which finds a `*.feedFolder.ts` module under `personal_extension/` by the end of its name. With none there is no folder, nothing is written, and the app's own Feed page (`/feed`) does not offer notes. To give everyone notes, make the folder a setting there; do not add a default folder nobody chose.
- `useFeedAiReadBlock`, `FeedThemeDigestViewBlock`, `FeedNotesByDayBlock` and `FeedReadingNotesPanelBlock` draw them, for any page.

## The sync engine

- `syncPlanBlock.ts` decides, `syncEngineOrch.ts` runs. A **thing** is what is fetched for (a company, an account), a **dataset** is one kind of data about it, a **ledger** remembers when each was last asked and what came back. The plan is pure: things, ledgers, what was asked for and the time go in; a list comes out.
- The engine has four parts, each with its own state: `syncRecordsBlock` holds what is known (the things, the ledgers, what was learned) and saves it; `syncRunBlock` turns the lanes on until nothing is left (what waits is in `syncQueueBlock`, working one item in `syncItemWorkBlock`); `syncSnapshotBlock` works out what the panel reads from those two; `syncEngineOrch` decides what to ask for and when. The types and errors are in `syncEngineTypesBlock`, and callers import them from the engine.
- A dataset that batches (it has a `flush`) gets its items into the saved ledger only once the flush is through (`syncBatchBlock` holds them back), so a quit never leaves a record of something that was not written. When a flush fails, its items are due again, and the dataset's lane is parked and says why. It runs after the dataset's last item, about every 20 seconds in a long run, and at the end for a batch whose last items were put off.
- **The caller says when a day begins** (`dayStart`). For markets it is the last settled close, for most things local midnight (`localDayStartBlock`). A daily dataset is due once per such day, not every 24 hours.
- **Lanes** are sites. The turns at a site belong to the whole app (`syncSiteGateBlock`), not to one engine: two tabs that ask the same site go one after another, at most three sites are asked at once, a site resting between answers takes nobody's place, and what a person asked for goes first.
- What came back is not only success or failure. "Not covered" is remembered, so it is not asked again soon. "Needs you" (a sign-in) stops the lane and says why. "Away" (a source out of reach from here), Stop and no network record nothing at all: they say nothing about the thing. A failure is tried once more at the end of the run, then written down for later checks. A fetch that never ends is ended (`limitMs`), or it would hold its site for good.
- **Records** (`syncStoreBlock`): one JSON file per dataset. A file that is there and cannot be read is never taken for an empty one: that would fetch everything again and then write over the record. It is reported, and only a person asking for that dataset starts it again, with the old text kept beside it. Saving reads the file again and adds to it, entry by entry, the later word winning, since another device may have synced meanwhile.
- **"Changed" fetches only what is new.** A tab's data hooks say "changed" for every file written, the sync's own writes included. If that asked for everything due, a source out of reach or a Stop would start again at once, for ever.
- It never starts itself. The app coming to the front asks (`BackgroundSyncBlock`, through `useAppFrontTriggerBlock`), as [ENERGY.md](../../contracts/ENERGY.md) requires, or a page that opens.

## Who uses it, and how

- **A tab** declares a sync with `defineTabSyncOrch` (`tabSyncOrch.ts`, in the kit) and gets the records, the line, the sheet and the switch. How: [ServiceKit](../../personal-tabs/kit/servicekit.md#data-the-tab-fetches-by-itself).
- **Something larger** makes its own engine with `createSyncEngineOrch`, when its things or its day are its own, and draws it with `SyncEngineLineBlock`. The owner's F9 does.
- `syncEngineViewBlock` turns an engine's state into sentences and rows, for both. A sentence that is wrong is fixed there, once.
- **Syncing while a tab is closed** (`BackgroundSyncBlock`): each tab with `sync` in its `tab.tsx`, loaded only when the app comes to the front. The switch (`backgroundSyncBlock`) is kept per device. Off, a tab still syncs while it is open.
