# Notes without a uuid

Part of the [key blocks reference](README.md). **Open when:** touching what decides which notes get a row in the index, or anything that asks "which notes are there".

The app gives a note a `uuid`. A note a person writes elsewhere, or an agent, mostly has none, and many have no properties at all. In a lived-in vault they are the larger part, so nothing may work only for notes with a `uuid`.

- **Which notes there are comes from the list of files** (`getVaultFileIndexPaths`, the `files` table), never from the rows (`getAllFilePaths`, the `nodes` table): a note without properties has no row. What a link may point at, what a rename corrects, and what a sync finds deleted all ask that list. Until 2026-12-24 they asked the rows: renaming such a note in the app broke the `[[links]]` to it in the person's other notes, and saving a note dropped its links to them from the index. A cache with no list of files (the command line tool's saved one holds rows and links) answers with the paths of its rows; the sync that tool runs first writes the list.
- After a rename or a move in the app, the list in memory (`setCachedFilePaths`) gets the new paths before the linking notes are indexed again, or their links would resolve to where the note was.
- **Without a `uuid` the path is what a note is known by** (`identityOf` in `dbBlock.ts`): one row for each file, however it came in. A row at that path from before, with no `uuid` or another one, is written over. Until 2026-12-24 all notes without a `uuid` in one batch were taken for one note, so the last one got a row, and each change made outside added another. The app never writes a `uuid` into a note for this.
- The files the app writes for itself (`isAppGeneratedVaultPathBlock`: AI activity) get no row unless they have a `uuid` (`hasRowBlock`). They can be several times more than the notes; with rows for all, the database tripled and search took twice the memory. They stay in the list of files, so search finds them by name.
- `updated_at` says "nothing changed" only for a note with a `uuid`: the app keeps that time, and nobody else does.
- An epic without a `uuid` is not given a status by the app when its tasks change: it has no name to write it under.

Rules: `tests/notesWithoutUuid.test.ts`.
