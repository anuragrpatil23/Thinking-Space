# Example tabs

Three whole tabs that show what a personal tab can do. They ship with the app, and nobody sees one until they ask: Settings → Your tabs → **Example tabs** has a card for each, with **Try it**.

They are in `frontend/src/personal_extension/example-tabs/`. To build a tab, copy a small one from [STARTERS.md](STARTERS.md) and read these for how a hard part was done.

| Example | For | Read it for |
|---|---|---|
| `example-interviews/` | anyone who learns by asking people | marking passages in a text (`InterviewPageBlock.tsx`); keeping a mark by its words; a grid that answers "who said what"; asking only an AI on this Mac, and refusing otherwise (`suggestPassagesOrch.ts`), with every quotation it gives checked against the text; one wrong answer among many: the good ones are kept, and only the others tried again |
| `example-asked-for/` | a founder with customers | a list with what is read beside it (`ShippedPageBlock.tsx`); a sync that reads mail and GitHub and changes records (`askedSyncOrch.ts`), with the reading of an answer apart from the asking (`arrivingBlock.ts`); a tab's own Settings page and its sign-ins; a reply that is kept as it is typed |
| `example-past-papers/` | a student with exams coming | handwriting kept in a note, one note per try (`answerBlock.ts`, `QuestionPageBlock.tsx`); a plan worked out from the data and never stored (`planBlock.ts`); a PDF cut into rows for the person to look over (`splitPaperBlock.ts`); a PDF opened at a page |

## What trying one does

- **Try it** writes the example's made-up files into its own vault folder, such as `Example-tabs/Interviews/`, then puts the tab on this device's side rail. A file already there is left as it is. The folder is kept out of search.
- **Remove** takes the tab off the rail and asks about the files. It deletes only files that are still exactly as they were written (it keeps a fingerprint of each in the folder's `example-files.json`). A file the person changed or added stays, and the question says so before anything goes.
- On an iPhone or iPad the emptied folders are left, because there a folder that looks empty may hold files iCloud has not brought down.
- Which examples are shown is this device's own choice. The app loads again after either button: its list of tabs is put together once, at the start.
- Someone who sets the app up for the first time is told about the examples once, on Home.

The code: `frontend/src/services/orchestrators/exampleTabsOrch.ts`, `frontend/src/services/lego_blocks/units/exampleTabsShownBlock.ts`, `frontend/src/components/lego_blocks/integrations/SettingsExampleTabsSectionBlock.tsx`.

## Rules for an example

1. **Made up, all of it.** No real person, company or place, and nothing from anyone's own tabs. Its files are written by code, with dates worked out from today, so it never looks old.
2. **It shows something a list and a table cannot.** A small tab to copy belongs in `reference-tabs/`.
3. **It works on the person's own data too.** Empty, it says what to do first. Nothing in it depends on the made-up files.
4. **Kit pieces only**, like any tab: `npm run tabs:check`.
5. **A test holds what the made-up files are there to show** (`tests/` in each folder), so an edit cannot quietly empty the first page.

## Adding one

A folder in `example-tabs/` whose id begins with `example-`, with this in `tab.tsx`:

```ts
example: {
  who: 'For a founder with customers. It remembers who asked for what…', // the card's one line
  uses: [{ what: 'Your mail', how: 'It reads the mail you choose…' }],       // what it uses, each explained in a sentence, on its card
  folder: 'Example-tabs/Asked for',                                          // always inside Example-tabs/
  files: () => import('./exampleFilesBlock'),                            // default export: (today) => ExampleFileBlock[]
},
dataFolders: [{ path: 'Example-tabs/Asked for', indexed: false }],
```

Then its two pictures, `picture.webp` and `picture-dark.webp` (1060 × 639, the tab itself without the app's rail and top bar). To see it while building, `npm run look -- tab/example-… --samples` ([see-it-on-screen.md](../workflows/see-it-on-screen.md)).
