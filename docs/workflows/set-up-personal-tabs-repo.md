# Set up a person's tabs repository

**Use when:** a person wants their first personal tab, and `frontend/src/personal_extension/my-tabs/`
does not exist yet (or exists without its docs). Once per person; on a second computer it is one
`git clone`.

**Not when** `personal_extension/thinkingspace-personal/` exists: that is the app
owner's private repository, and their tabs go in its `tabs/` folder. There is nothing to set up.

A person's tabs live in their own git repository, cloned into the app's source at
`frontend/src/personal_extension/my-tabs/`. The app's repository ignores that folder, so the
app can update without touching their tabs. The repository is laid out the same way as this
one: rules, workflows, reference and history each have one place, and an index says when to
open what.

## 1. Check what exists

```bash
ls frontend/src/personal_extension/my-tabs/.git      # exists → the repository is there
ls frontend/src/personal_extension/my-tabs/CLAUDE.md # exists → it has its docs; nothing to do
```

No copy of the app's source on this computer at all? Do
[set-up-a-persons-copy.md](set-up-a-persons-copy.md) steps 0 to 3 first. For tabs alone a fork
is not needed: a plain clone of the official repository works.

## 2. Get the repository

- **They gave an address:**
  ```bash
  git clone <address> frontend/src/personal_extension/my-tabs
  ```
- **They have none.** Ask once, in plain words: "I need a private repository on your GitHub to
  keep your tabs in. Shall I create one called thinking-space-tabs?" Only after a yes:
  ```bash
  gh repo create thinking-space-tabs --private --clone
  mv thinking-space-tabs frontend/src/personal_extension/my-tabs
  ```
  If `gh` is not signed in, do step 1 of [set-up-a-persons-copy.md](set-up-a-persons-copy.md).

## 3. Give it its structure

```bash
cd frontend && npm run tabs:init
```

This writes the files below and never overwrites one that is already there, so it is safe to
run again.

```
my-tabs/
  CLAUDE.md               the rules for any agent working on these tabs (AGENTS.md points to it)
  README.md               the index: one line per tab, and where everything else is
  docs/
    workflows/README.md   jobs this person does again and again in their tabs, one file each
    reference/README.md   why each tab is shaped the way it is, one file per tab
    history/README.md     what was decided and when, newest first
  <tab-id>/               one folder per tab (added when a tab is built)
```

What goes where:

| You learned… | Write it in |
|---|---|
| a rule for all of this person's tabs ("amounts are always in rupees") | `CLAUDE.md` |
| how to do a job they will ask for again ("bring in this month's bank file") | `docs/workflows/<job>.md` and a line in its `README.md` |
| why a tab stores or shows something the way it does | `docs/reference/<tab-id>.md` |
| a choice made with the person, and the date | `docs/history/README.md`, one dated line |
| that a tab exists and what it is for | `README.md`, one line |

Status ("in progress", "next") goes nowhere in these files. They say what is true, not what is
happening.

## 4. Check

```bash
git -C frontend/src/personal_extension/my-tabs status --short   # the new files, nothing else
git status --short | grep my-tabs                                # prints nothing: the app does not see it
cd frontend && npm run tabs:check                                # passes
```

## 5. Save it

```bash
cd frontend/src/personal_extension/my-tabs
git add -A && git commit -m "Set up the tabs repository" && git push
```

Then build the first tab: [build-a-personal-tab.md](build-a-personal-tab.md).

## On another computer

Clone the same repository into the same place (step 2, first option). The data is already
there, because it lives in the vault, not in this folder.
