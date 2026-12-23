# My tabs

Rules for any agent working in this folder. This is one person's own repository of personal
tabs for Thinking Space. It sits inside the app's source at
`frontend/src/personal_extension/my-tabs/`, and the app's repository ignores it.

## Start here

| You are asked to… | Do |
|---|---|
| build a new tab, or change one | follow the app's guide, step by step: `.claude/skills/build-personal-tab/SKILL.md` (from the app's folder) |
| do a job this person asks for again and again | look in [docs/workflows/README.md](docs/workflows/README.md) first |
| understand why a tab is shaped the way it is | [docs/reference/README.md](docs/reference/README.md) |
| know what was decided before | [docs/history/README.md](docs/history/README.md) |
| see which tabs exist | [README.md](README.md) |

## Rules

1. Everything on screen comes from the kit: `import { … } from '@/components/kit/UIKit'`, and `DataKit`, `DocumentKit`, `ServiceKit` or `AIKit` for the rest.
2. Copy a starter tab, then change it. Never start from an empty file.
3. Only touch files in this folder. A tab never edits the app.
4. Data goes in the person's vault through the data hooks. Never browser storage.
5. After every edit, from the app's `frontend/` folder: `npm run tabs:check`. Do what each `do:` line says.
6. Do not say a tab is done before you have seen it on screen.
7. Commit here, in this repository, never in the app's.

## This person's own rules

Add a line here when the person tells you something that holds for all of their tabs (a
currency, a date format, a word they use for a thing). One line each, in their words.

## Keep these files true

| You learned… | Write it in |
|---|---|
| a rule for all of this person's tabs | "This person's own rules", above |
| how to do a job they will ask for again | `docs/workflows/<job>.md`, and a line in its `README.md` |
| why a tab stores or shows something the way it does | `docs/reference/<tab-id>.md`, and a line in its `README.md` |
| a choice made with the person | `docs/history/README.md`, one dated line |
| that a tab exists and what it is for | `README.md`, one line |

These files say what is true, not what is happening. No "in progress", no "next".
