# Personal tabs

The Thinking Space platform makes it easy to think and act on things that you care about. Personal tabs are what people build on it. A tab can use any service, read and write your files, and be a rich application of its own.

A personal tab is a workspace built for one person and one thing they do: a reading list, a weight log, a plant-watering schedule. It has its own icon in the side rail and its own sidebar, and it is in ⌘K. Its code lives in the person's own git repository; its data lives in their vault as plain files.

This folder is everything an agent needs to build one.

| Read | For |
|---|---|
| this file | what a tab is, where it lives, setting it up, when to offer one |
| [KIT.md](KIT.md) | which building block to pick: the map, with a page for each kit in [kit/](kit/) |
| [DESIGN.md](DESIGN.md) | how to decide what goes on the page, and the checks before calling it done |
| [DATA.md](DATA.md) | how a tab keeps what the person gives it, and which structure to pick |
| [STARTERS.md](STARTERS.md) | the working tabs to copy from |
| [EXAMPLES.md](EXAMPLES.md) | three whole tabs that show what one can do, which anyone can try from Settings |
| [COMMANDS.md](COMMANDS.md) | the rare tab whose work sessions also do from a terminal: its own `thinkspc` commands |
| [ENGINES.md](ENGINES.md) | the rare tab that needs more than a page can do: its own code in the app's main process, with the person's yes |
| [TESTS.md](TESTS.md) | how a tab tests its own code, against real documents kept out of every repository |

To build one, follow the skill: `.claude/skills/build-personal-tab/SKILL.md`. It is the step-by-step version of these files. An agent that cannot load skills reads that file directly.

## When to offer one

Offer a personal tab when the person:

- asks for a tracker, log, list, dashboard, planner or calculator "for me" or "for my …";
- says they keep something in a spreadsheet, a notes app or another small app and wish it were here;
- asks to add something to a shared page (Home, Reading) that only they would want;
- shows a screenshot, an artifact or another app and says "I want this".

Say it in one or two plain sentences, once:

> Thinking Space can have its own tab for this, built just for you. All I need is a git repository where the tab's code will live — I can create a private one for you. Want me to?

Do not offer one, and say why, when:

- the thing reads or writes nothing the person would want with their notes (a unit converter, a game). A separate small app is fine for that; a tab adds nothing.
- the change is to the app itself, for everyone. That is ordinary development ([workflows/](../workflows/README.md)).
- they have already said no in this conversation.

## Where a tab lives

```
frontend/src/personal_extension/
  my-tabs/                  ← the person's own git repository (ignored by the app's repository)
    reading-list/           ← one folder per tab; the folder's name is the tab's id
      tab.tsx               ← says what the tab is: id, label, icon, where its code starts
      ReadingListTabOrch.tsx  ← the frame: sidebar, what is selected, which page shows
      booksBlock.ts         ← how its data is stored
      LibraryPageBlock.tsx  ← a view
      BookPageBlock.tsx     ← one thing's own page
    CLAUDE.md               ← the rules for an agent working on these tabs, and the person's own rules
    README.md               ← one line per tab (the skill keeps it)
    docs/                   ← workflows/, reference/, history/: the same layout as the app's docs
  reference-tabs/           ← small working tabs to copy from; the app never lists them
  example-tabs/             ← whole tabs anyone can try: Settings → Your tabs → Example tabs
```

The app finds every `my-tabs/<id>/tab.tsx` by itself (`frontend/src/components/lego_blocks/units/personalTabsBlock.ts`) and gives it a rail icon, an address (`/tab/<id>`) and an entry in ⌘K. **Adding a tab never edits a file outside `my-tabs/`.** That is why app updates cannot conflict with a tab.

The app's owner has no `my-tabs/`: their private repository, `thinkingspace-personal/`, is already there, so their tabs are in its `tabs/<id>/`, found and checked the same way. If that folder exists in the checkout, put a tab there, commit it there, and do not create another repository.

A tab's data is not in this folder. It is in the vault: under `personal-tabs/<id>/`, or in a folder the person already keeps for that part of their life ([DATA.md](DATA.md)).

## Setting up, once per computer

A tab is compiled into the app, so the computer needs the app's source.

1. **The app's source.** If Settings → Advanced already names a source folder, use it. Otherwise follow [set-up-a-persons-copy.md](../workflows/set-up-a-persons-copy.md), steps 0 to 3. For tabs alone a fork is not needed: a plain clone of the official repository works, and updating is `git pull`.
2. **The tabs repository.** Follow [set-up-personal-tabs-repo.md](../workflows/set-up-personal-tabs-repo.md): it gets or creates the repository and gives it its structure (`npm run tabs:init`). In short: does `frontend/src/personal_extension/my-tabs/.git` exist? If so, it is there; run `npm run tabs:init` if it has no `CLAUDE.md`, then skip to building.
   - The person gave a repository address:
     ```bash
     git clone <address> frontend/src/personal_extension/my-tabs
     ```
   - They have none. Ask before creating one (it is a new repository on their account), then:
     ```bash
     gh repo create thinking-space-tabs --private --clone
     mv thinking-space-tabs frontend/src/personal_extension/my-tabs
     ```
     If `gh` is not signed in, do step 1 of that guide first.
3. Confirm the app's repository does not see it: `git status` in the app's folder must not list `my-tabs`.

## Building, checking, saving

```bash
cd frontend
npm run tabs:check        # the tab follows the rules (seconds; run after every edit)
npm run typecheck:src     # it compiles
cd .. && ./build.sh dev   # see it: http://localhost:5173 → the tab's icon in the side rail
```

Save the tab in **its own** repository, never the app's:

```bash
cd frontend/src/personal_extension/my-tabs
git add -A && git commit -m "Reading list: add a board view" && git push
```

To put it in the installed app, rebuild from the app's folder once the person has seen it working: `./scripts/checkpoint-ship.sh` ([CHECKPOINT-RITUAL.md](../reference/CHECKPOINT-RITUAL.md)).

On another computer: clone the same tabs repository into the same place. The data is already there, because it is in the vault.

If a tab does not appear in the rail, its `tab.tsx` could not be used: Settings → Advanced names it and says why (`npm run tabs:check` says the same, with what to do).

## When the kit is missing something

1. Look again. Read the "Find a piece by what you need" table in [KIT.md](KIT.md) once more; most "missing" pieces are there under another name.
2. Compose it from kit pieces if you can.
3. If F9 or another tab has it under its own name, that piece should become general. In the app's own repository, move it ([add-a-kit-piece.md](../workflows/add-a-kit-piece.md)); in a person's checkout, say so in the hand-over.
4. If it truly does not exist, build it **inside the tab's folder** as its own `…Block.tsx`, small and prop-driven, and put this on its first line:
   ```tsx
   // kit-candidate: a five-star rating input
   ```
   `npm run tabs:check` lists every candidate at the end of its run. Once the tab works, follow
   [request-a-kit-piece.md](../workflows/request-a-kit-piece.md): it decides whether other people's
   tabs could use the piece, and how to ask for it in the app's public issues.
5. If a rule must be broken on one line (the piece needs a raw `<canvas>`, say), put `// kit-exception: <why>` on that line or the one above. An exception without a reason fails the check.

Working in the app's own repository (not a person's tabs)? Move a candidate into the kit when it is general ([add-a-kit-piece.md](../workflows/add-a-kit-piece.md)); do not wait for a second tab to carry it, because other people's tabs cannot be seen from here. That is how the kit grows from what tabs actually needed.

## Starting from an artifact or another app

An artifact, a screenshot or another app is a **reference for what the person wants**, not code to paste. Read it for: the things it shows, what can be done to each, and which view the person uses most. Then build the tab from the kit like any other ([DESIGN.md](DESIGN.md)). Its look is replaced by the app's look on purpose: the tab should feel like part of Thinking Space.

Two things an artifact has that a tab does differently:

- Its data lived in the artifact. In a tab it lives in the vault ([DATA.md](DATA.md)); offer to bring the existing data across if the person can export it.
- If it called outside services, see [ServiceKit](kit/servicekit.md).

## What a tab cannot do

- Read files outside the vault, start programs, or run anything else in the main process, **unless it has an engine and the person said yes to it** ([ENGINES.md](ENGINES.md)). Look in the kit first; most tabs never need one.
- Keep a secret on the phone or in a browser (desktop app only), or send one anywhere but the one site it was saved for ([SECURITY.md](../contracts/SECURITY.md)).
- Run a timer in the background, or keep memory and graphics busy for what nobody looks at ([ENERGY.md](../contracts/ENERGY.md), "Memory"; `npm run tabs:check` finds the known faults).
- Appear in the iPhone app's own rail yet: that list is fixed in the native code. On the iPhone a tab is reached from search until the rail is made to take them.

If the person needs one of these, say so plainly; it is a change to the app, not a tab. If other people would need it too, [ask for it](../workflows/request-a-kit-piece.md).
