---
name: build-personal-tab
description: Build or change a personal tab in Thinking Space (a workspace made for one person, with its own icon in the side rail, such as a tracker, log, list, planner or dashboard), from a sentence, a screenshot, an artifact or another app. Use when the user says "build me a tab", "make me a tracker / dashboard / log for …", "I want this in Thinking Space", "turn this artifact into a tab", "add … to my … tab", or asks for something personal that would otherwise be a spreadsheet or a separate small app.
---

# Build a personal tab

A personal tab is a workspace for one person, with its own icon in the side rail and its own sidebar. Its code lives in the person's own git repository at `frontend/src/personal_extension/my-tabs/`. Its data lives in their vault as plain files.

Follow the steps in order. Each step says what to read. **Read only what the step names.**

The person may know nothing about code or design. Talk in plain words. Never ask them about layout, components, file names or git. Those are your decisions.

## The four rules

1. **Everything on screen comes from the kit**: `import { … } from '@/kit/UIKit'`, and `DataKit`, `DocumentKit`, `ServiceKit` or `AIKit` for the rest ([the map](../../../docs/personal-tabs/KIT.md) says which). Never build a button, table, input, dialog, panel, sidebar or empty state by hand. No backgrounds, borders or colours of your own.
2. **Copy a starter, then change it.** Never start from an empty file.
3. **Only touch files inside `frontend/src/personal_extension/my-tabs/`.** Adding a tab changes no other file.
4. **Data goes in the vault through the data hooks.** Never browser storage.

`npm run tabs:check` (from `frontend/`) checks rules 1, 3 and 4. Run it after every edit. Each problem it prints has a `found:` line and a `do:` line. Do what `do:` says.

## Step 1: Is a tab the right thing?

Read `docs/personal-tabs/README.md`, section "When to offer one".

- The thing would read or write nothing the person wants with their notes (a unit converter, a game): say a separate small app is fine, and stop.
- The change is to the app for everyone: this skill does not apply.
- Otherwise continue.

## Step 2: Set up (skip what already exists)

If `personal_extension/thinkingspace-personal/` exists, this is the app owner's checkout. Their tabs go in `thinkingspace-personal/tabs/<id>/`, in that repository, with its notes in its own `docs/`; read `thinkingspace-personal/tabs/README.md`, use that folder wherever this skill says `my-tabs/`, and create no repository. Skip to step 3.

Otherwise check, in this order:

```bash
ls frontend/src/personal_extension/my-tabs/.git        # exists → the tabs repository is there
ls frontend/src/personal_extension/my-tabs/CLAUDE.md   # exists → it has its rules and docs
ls frontend/src/personal_extension/my-tabs             # which tabs exist already
```

- Both exist: read `my-tabs/CLAUDE.md` (the person's own rules are in it) and `my-tabs/README.md` (their tabs). If the request is about an existing tab, read `my-tabs/docs/reference/<tab-id>.md` too, then go to step 3 and change that tab.
- Either is missing: follow `docs/workflows/set-up-personal-tabs-repo.md`. It gets or creates the repository (asking the person first) and gives it its structure with `npm run tabs:init`.

## Step 3: Understand what they want

Read `docs/personal-tabs/DESIGN.md`, "The test for every decision" and steps 1 to 6. Look at a starter tab first (`docs/personal-tabs/STARTERS.md`): that is what a finished tab looks like.

If there is a reference (screenshot, artifact, link, another app), study it first. For an artifact link, read it with the artifact tools if you have them; otherwise ask for a screenshot. A reference tells you **the things, their fields and the everyday action**. Its colours and layout are not copied.

Write down, for yourself:

```
Things:          (for example: books)
Each has:        (title, author, status, pages; nothing gathers around a book over time)
Verbs:           (add, move between to-read/reading/done, look one up, remove)
Everyday verb:   (move a book to the next stage)
Questions:       (how many have I read this year; what am I reading now)
Sidebar:         (views: Library, Stages · books grouped by status)   ← DESIGN.md step 2
Pages:           (Library: month strip + grouped table + summary · Stages: board · a book: facts + notes)   ← step 3
Add / edit in:   (one side panel)                                     ← step 4
Data shape:      (records)                                            ← next step
```

Ask at most three plain questions, and only for what you cannot fill in. If the request is clear, ask none.

Then tell the person the plan in two or three sentences, in their words ("A Books tab with its own icon. A library with everything you've read and when, a board to move books between To read, Reading and Done, and a page for each book with your notes."), and start. Do not wait for approval unless they asked to approve.

## Step 4: Choose the data shape

Read `docs/personal-tabs/DATA.md`, sections "Two ways that work, and when each helps" and "Pick the shape". The structure is the real decision; get it right before writing code, because files on disk are hard to rename later.

| One of them is… | Shape |
|---|---|
| a thing with a name, maybe notes, and nothing else gathers around it | records → `useTabRecordsBlock` |
| a thing that gathers its own history (a log, a journal, more notes) | things, a folder each → `useTabThingsBlock` |
| a dated line of numbers, hundreds a year | log → `useTabLogBlock` (`key: 'day'` for one a day) |
| what was planned or judged at the time | journal → `useTabJournalBlock` |
| a choice about the tab | settings → `useTabSettingsBlock` |

If the person already keeps this part of their life in a folder in their vault, ask which, and keep the data there (`folder:`). Otherwise use the default.

## Step 5: Copy the nearest starter

Read `docs/personal-tabs/STARTERS.md`, sections "Which one to copy" and "How to copy one". Then read the starter's files in full before changing anything: they are short and the comments explain each choice.

The tab's id is the folder's name: lowercase words joined by dashes, the person's word for the thing (`plants`, `reading-list`).

## Step 6: Build

Keep `docs/personal-tabs/KIT.md` open. Its first table, "Find a piece by what you need", answers "what do I use for X", under the heading of the one page in `docs/personal-tabs/kit/` that describes the piece. Open that page, not all of them.

Order of work:

1. `tab.tsx`: id, label, icon, description, `load`.
2. The data file (`…Block.ts`): the collection, things or log, its type, the label maps, the groups.
3. If the data comes from the web by itself: `…SyncOrch.ts` with `defineTabSyncOrch`, and `sync` in `tab.tsx` (`docs/personal-tabs/kit/servicekit.md`; the starter is `starter-weather`). Never write a fetch-on-open, a timer or a "last fetched" note of your own.
4. The frame (`…TabOrch.tsx`): one `TabWorkspaceBlock`; the data hook; what is selected; the sidebar's `sections`.
5. Each page (`…PageBlock.tsx`): one `TabPageBlock` each, with `DataStateBlock` around what it shows. The first view first, then a thing's own page.
6. The add/edit panel or dialog, if there is one.

After each file: `cd frontend && npm run tabs:check && npm run typecheck:src`. Fix what they report before writing the next file.

A tab stays as light as the app: it lets go of what it no longer needs, does nothing while another page is in front, and does not work out again what has not changed. The kit's data hooks do this for you; what you write yourself follows `docs/contracts/ENERGY.md`, sections "Timers and frames" and "Memory" (a page, read it before writing a cache, a canvas, an animation or anything that runs over every row). The check refuses the known faults.

If the kit has no piece for something, read `docs/personal-tabs/README.md`, section "When the kit is missing something". Do not work around the check any other way.

## Step 7: Look at it and fix it

Take pictures of it yourself, from `frontend/` (it needs Google Chrome and opens no window):

```bash
npm run look -- tab/<id> tab/<id>@Songs --out /tmp/look                      # empty, then the view called Songs
npm run look -- tab/<id> --add-files /tmp/things.json --out /tmp/look        # with things in it; add --dark or --phone
```

It runs on a made-up vault, never the person's. `things.json` holds files by path, in the shapes of `DATA.md`: `{ "personal-tabs/<id>/songs/dreams.md": "---\ntitle: Dreams\nstate: ready\n---\n" }`. Its clock always says 18 December 2026, so date things around that day. To use a dev server that runs already: `--url http://localhost:5173`.

A step after `@` clicks what reads exactly that; `type:words` types, `see:words` waits for them, `drop:/path` gives the page a file or a folder of files. A tab that reads the PDFs, spreadsheets or zips given to it, or keeps a key, does that only in the desktop app. See it there, hidden:

```bash
npm run look:app -- "tab/<id>@Add files@drop:/tmp/bills@see:4 bills" tab/<id> --out /tmp/look     # the second page finds what the first brought in
```

That is all most tabs need. More (every step, `--audit`, pictures compared): `docs/workflows/see-it-on-screen.md`.

Then start the app for the person (`./build.sh dev`, http://localhost:5173 → the tab's icon in the side rail). The first time, the page asks for a folder: they choose the one their notes are in, in Chrome or Edge. Without Chrome on the computer, ask them for a screenshot instead of taking one.

Go through the checklist in `docs/personal-tabs/DESIGN.md`, step 8, line by line, against what is actually on screen. Put five or more realistic items in the made-up vault to see it with data, with real names and varied dates; never add made-up things to the person's own. Fix what fails and look again. Three rounds at most.

Do not say the tab is done before you have seen it on screen.

## Step 8: Hand it over

Tell the person, in plain words:

- that the dev server is up and where to click;
- what the tab does, in two or three sentences;
- where their data is kept (which folder in their vault, as ordinary files they can open);
- anything from the checklist you could not make pass.

When they say it is right, write down what the next agent will need, then save it in the tabs repository (not the app's):

- `my-tabs/README.md`: one line for the tab, `- **Books** (books/): what it is for`.
- `my-tabs/docs/reference/<tab-id>.md`: the things it keeps, the data shape and why, the vault folder, and anything a later change must not break. Add its row to that folder's `README.md`.
- `my-tabs/docs/history/README.md`: one dated line for each choice you made with the person.
- `my-tabs/CLAUDE.md`, "This person's own rules": anything they said that holds for all their tabs.

```bash
cd frontend/src/personal_extension/my-tabs
git add -A && git commit -m "<Tab name>: <what changed>" && git push
```

To put it in their installed app, run `./scripts/checkpoint-ship.sh` from the app's folder once they ask for it.

## Step 9: Leave it better

Before finishing, if any of these happened, fix the cause now, in the same session:

| What happened | What to change |
|---|---|
| You looked for a piece in KIT.md under a word that was not there, and it existed under another | Add your word to the "Find a piece by what you need" table |
| You built something marked `kit-candidate`, or left something out because the kit cannot do it | Follow `docs/workflows/request-a-kit-piece.md`: is it general, has someone asked, and does the person want it suggested for the main app, with its code |
| `tabs:check` listed an older `kit-candidate` with an issue number | Step 7 of the same guide: if the kit has it now, use the kit's and delete the copy |
| You needed a piece that F9 or another tab already has under its own name | In the app's repository: move it into the kit under a general name. Elsewhere: say so in the hand-over |
| A step here was wrong, unclear, or sent you to the wrong file | Correct the step |
| `tabs:check` allowed something that broke the tab, or refused something correct | Fix the rule in `frontend/scripts/personal-tabs-check.mjs` and add a case to `frontend/tests/personalTabsCheck.test.ts` |

These files belong to the app's repository. If you are working in a person's own checkout rather than the app's, tell them what you would change instead of changing it, so it can be sent upstream.
