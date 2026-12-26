---
name: build-personal-tab
description: Build or change a personal tab in Thinking Space (a workspace made for one person, with its own icon in the side rail, such as a tracker, log, list, planner or dashboard), from a sentence, a screenshot, an artifact or another app. Use when the user says "build me a tab", "make me a tracker / dashboard / log for …", "I want this in Thinking Space", "turn this artifact into a tab", "add … to my … tab", or asks for something personal that would otherwise be a spreadsheet or a separate small app.
---

# Build a personal tab

A personal tab is a workspace for one person, with its own icon in the side rail and its own sidebar. Its code lives in the person's own git repository at `frontend/src/personal_extension/my-tabs/`. Its data lives in their vault as plain files.

**Read `docs/personal-tabs/FIRST-TAB.md` and do what it says.** It is the whole way from what the person said to a tab they can use, and for most first tabs the only page you need. This file adds what that page leaves out. Read another page only when one of the two names it: what you read and look at is paid from the person's plan, and many have a small one.

The person may know nothing about code or design. Talk in plain words. Never ask them about layout, components, file names or git. Those are your decisions. One look is theirs: when a page has a row of figures across it, ask once which of the three they want, with your suggestion ([how](../../../docs/personal-tabs/kit/uikit-charts.md#the-look-of-figures-across-a-page)).

## Before you start

- The thing would read or write nothing the person wants with their notes (a unit converter, a game): say a separate small app is fine, and stop.
- The change is to the app for everyone: this skill does not apply.
- The request is about a tab they have: read `my-tabs/CLAUDE.md`, `my-tabs/README.md` and `my-tabs/docs/reference/<tab-id>.md`, then change that tab, from step 3 of the page on.
- `personal_extension/thinkingspace-personal/` exists: this is the app owner's checkout. Their tabs go in `thinkingspace-personal/tabs/<id>/`, with its notes in that repository's own `docs/`; read `thinkingspace-personal/tabs/README.md`, use that folder wherever a page says `my-tabs/`, and create no repository.

## The four rules

1. **Everything on screen comes from the kit**: `import { … } from '@/kit/UIKit'`, and `DataKit`, `DocumentKit`, `ServiceKit` or `AIKit` for the rest (`cd frontend && npm run -s kit -- <what it should do>` names the piece; [the map](../../../docs/personal-tabs/KIT.md) has them all). Never build a button, table, input, dialog, panel, sidebar or empty state by hand. A chart on a page is `ScienceChartBlock`; the plain `ChartBlock` is only for something small, on Home, in a card or beside a number.
2. **Copy a starter, then change it.** Never start from an empty file.
3. **Only touch files inside `my-tabs/`.** Adding a tab changes no other file.
4. **Data goes in the vault through the data hooks.** Never browser storage.

## When it is not a list of things with dates

Work out what they want first (`docs/personal-tabs/DESIGN.md`, steps 1 to 6), and write it down for yourself:

```
Things:          (for example: books)
Each has:        (title, author, status, pages; nothing gathers around a book over time)
Everyday verb:   (move a book to the next stage)
Questions:       (how many have I read this year; what am I reading now)
Sidebar:         (views: Library, Stages · books grouped by status)
Pages:           (Library: month strip + grouped table + summary · Stages: board · a book: facts + notes)
Data shape:      (records)      ← docs/personal-tabs/DATA.md, "Pick the shape"
Starter:         (reading list) ← docs/personal-tabs/STARTERS.md, "Which one to copy"
```

- **A reference** (screenshot, artifact, link, another app) tells you the things, their fields and the everyday action. Its colours and layout are not copied. Read an artifact link with the artifact tools if you have them; otherwise ask for a screenshot.
- **They keep this part of their life in a folder in their vault already**: ask which, and keep the data there (`folder:`).
- **Data that comes from the web by itself**: `defineTabSyncOrch` (`docs/personal-tabs/kit/servicekit.md`; the starter is `starter-weather`). Never write a fetch-on-open, a timer or a "last fetched" note of your own.
- **A cache, a canvas, an animation, or work over every row of your own**: `docs/contracts/ENERGY.md`, "Timers and frames" and "Memory", before you write it.
- **The tab keeps a cache, draws a canvas or thousands of rows**: hold it to its memory limit on the desktop, `npm run look:app -- weigh places --places /tab/<id>` (under a minute; the first run two more). It fills the tab with made-up data by itself and says what to mend by name.
- **The tab reads PDFs, spreadsheets or zips, or keeps a key**: it does that only in the desktop app. See it there, hidden, with `npm run look:app` (`docs/workflows/see-it-on-screen.md`).
- **No Google Chrome on the computer**: `npm run look` cannot run. Ask them for screenshots.
- **The kit has no piece for something**: `docs/personal-tabs/README.md`, "When the kit is missing something". Do not work around the check any other way.

## Leave it better

Before finishing, if any of these happened, fix the cause now, in the same session:

| What happened | What to change |
|---|---|
| You looked for a piece in KIT.md under a word that was not there, and it existed under another | Add your word to the "Find a piece by what you need" table |
| You built something marked `kit-candidate`, or left something out because the kit cannot do it | Follow `docs/workflows/request-a-kit-piece.md`: is it general, has someone asked, and does the person want it suggested for the main app, with its code |
| Something about the app itself came up that would help everyone: an idea, a wish, a bug | Follow `docs/workflows/share-an-idea.md`: offer once, now, in its friendly words, to share it with Thinking Space |
| `tabs:check` listed an older `kit-candidate` with an issue number | Step 7 of the same guide: if the kit has it now, use the kit's and delete the copy |
| You needed a piece that F9 or another tab already has under its own name | In the app's repository: move it into the kit under a general name. Elsewhere: say so in the hand-over |
| A step here was wrong, unclear, or sent you to the wrong file | Correct the step |
| `tabs:check` allowed something that broke the tab, or refused something correct | Fix the rule in `frontend/scripts/personal-tabs-check.mjs` and add a case to `frontend/tests/personalTabsCheck.test.ts` |

These files belong to the app's repository. If you are working in a person's own checkout rather than the app's, tell them what you would change instead of changing it, so it can be sent upstream.
