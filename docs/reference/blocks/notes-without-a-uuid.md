# Notes without a uuid

Part of the [key blocks reference](README.md). **Open when:** touching what decides which notes get a row in the index, or anything that asks "which notes are there".

The app gives a note a `uuid`. A note a person writes elsewhere, or an agent, mostly has none, and many have no properties at all. In a lived-in vault they are the larger part, so nothing may work only for notes with a `uuid`.

- **Which notes there are comes from the list of files** (`getVaultFileIndexPaths`, the `files` table), never from the rows (`getAllFilePaths`, the `nodes` table): a note without properties has no row. What a link may point at, what a rename corrects, and what a sync finds deleted all ask that list. Until 2026-12-24 they asked the rows: renaming such a note in the app broke the `[[links]]` to it in the person's other notes, and saving a note dropped its links to them from the index. A cache with no list of files (the command line tool's saved one holds rows and links) answers with the paths of its rows; the sync that tool runs first writes the list.
- After a rename or a move in the app, the list in memory (`setCachedFilePaths`) gets the new paths before the linking notes are indexed again, or their links would resolve to where the note was.

Rules: `tests/notesWithoutUuid.test.ts`.
