# personal_extension

Code that is for one person, kept apart from the shared product folders. Four things live here.

| Folder | What it is | Who owns it |
|---|---|---|
| `thinkingspace-personal/` | the app owner's own part: their F9 tab (a market workspace), si-research, Textbooks, and their personal tabs in its `tabs/` | its own private repository, cloned here; ignored by this one |
| `reference-tabs/` | small **personal tabs** to copy from; no build lists them | this repository |
| `example-tabs/` | whole **personal tabs** anyone can try from Settings → Your tabs → Example tabs, on made-up files | this repository |
| `my-tabs/` | a person's own **personal tabs** | their own repository, cloned here; ignored by this one |

## Personal tabs

To build or change one, follow `docs/personal-tabs/FIRST-TAB.md`. Everything about
them is in `docs/personal-tabs/`. In short: a tab is one folder with a `tab.tsx`; the app finds
it on disk, gives it a rail icon and a route, and nothing outside the folder is edited.

The owner's tabs are in `thinkingspace-personal/tabs/<id>/`, not in `my-tabs/`: they already have a
private repository, and one is enough. The rules are the same, and `npm run tabs:check` reads both.

## The private folder

Public code reaches `thinkingspace-personal/` only through
`frontend/src/components/lego_blocks/units/privateFolderBlock.ts`, which looks each entry file up on
disk (`import.meta.glob`), through `personalTabsBlock.ts` (its tabs: `tabs/<id>/tab.tsx`, and `<id>.tab.tsx` for
a tab older than the kit), and a few lookups by the end of a file's name (`*.feedFolder.ts`,
`*.rssItemAnnotations.ts`, `*.readingView.tsx`, …). When the folder is absent the lookups find nothing and those
views are simply left out, so the app starts without it.
`frontend/tests/privateFolderSeam.test.ts` checks this. **Never import from `thinkingspace-personal/`
directly**: that breaks the app for everyone who does not have the folder.

## Rules

- Same layering and naming as the rest of the app (`docs/contracts/CODE-ARCHITECTURE.md`).
- A piece more than one tab could use does not belong here under a feature's name: it goes in
  the shared folders under a general name, and into the kit.
