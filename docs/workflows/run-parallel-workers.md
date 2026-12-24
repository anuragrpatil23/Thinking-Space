# Run parallel workers

**Use when:** one session (the main session) hands pieces of work to other Claude Code sessions (workers) that run at the same time. How to start, message and close a session in general is a skill (`thinkspc skill get --name sessions`); this file is what Thinking Space adds on top.

## 1. One worker in the folder itself, two or more each in a copy

- **One worker** works in the given folder itself: nothing to merge, nothing to clean up. The main session plans, answers the person and reviews, and changes no files there meanwhile. The worker commits small and finished pieces, since what is there is what the next ship takes.
- **Two or more at the same time** each get a copy of their own with `--worktree`, because this is code. (In a vault of notes several work in the folder itself.) What the person says goes before this.

`--worktree` makes `.claude/worktrees/<name>` on a branch of that name, from what the given folder has checked out, links `node_modules` (app and electron), and adds **the private repository** (`frontend/src/personal_extension/thinkingspace-personal`, the person's private tabs) as a worktree of its own inside it, on a branch of the same name. Do not make a worktree by hand: a plain `git worktree add` leaves out the private tabs, which are gitignored in the app, and a worker without them cannot see or fix screens that matter as much as the public ones. The private repository's work is committed there, on that branch, by the same rules as the app's.

Give the command a folder whose work the main session has reviewed: its own worktree, or the main checkout when that is on main. Another session may have switched the main checkout to a branch of its own; the command prints which branch it started from.

## 2. Write the briefs in the briefs folder

The briefs folder is `_briefs`, beside the worktrees in the main checkout's `.claude` folder: gitignored, so it outlives the sessions and their branches. For a job with several workers:

- **One rules file for all of them** (`rules-parallel.md` is the latest; copy and date it): who they report to, their own worktree only, no pushes, merges or ships, no package installs (ask), never a development Electron (the web app on the worker's own port, driven headless), never write to the live vault, the private tabs are part of the job, keep moves and changes in separate commits, never weaken a check or raise a baseline, no subagents, a notes file reread after compaction, a short report at the end.
- **One brief per worker** (`<job>.md`): the person's words as they said them, what is known and how, what to read first, the steps in order, the worker's area and what is left to the others, and what done means. Work that needs the person's taste (a new design, a new format) has a step that sends a mockup or a proposal and waits.
- **One notes file per worker** (`<job>-notes.md`) and a screenshot folder (`shots/<job>/`).

Give each worker its own dev server port (5181, 5182 and so on), so none stops another's. Give each its own Vite cache too: the worktrees' `node_modules` are links to one folder, so their dev servers share `node_modules/.vite`, and when one re-optimizes the others serve two copies of React and every page fails ("reading 'useContext'"). Start it with `TS_VITE_CACHE_DIR=.cache/vite-<worker>` and it keeps its own (`npm run look` already does). A worker whose job is the iPhone or iPad tests in the iOS Simulator too, from a real build of its own worktree ([build-ios.md](build-ios.md), "Building for Simulator", from the command line), each worker on its own simulated device, with a made-up vault inside the simulated app. That is not a ship: nothing is signed for or installed on the person's devices.

**Keep the areas apart** so the branches merge cleanly: say in each brief which screens and files are whose, and that a change to a shared piece (the kit, `index.css`, `tailwind.config`, the app shell) is small, in its own commit, and named in the report.

## 3. Start them, all at once

```
SPAWNED_BY=<main session's name> thinkspc sessions new w-thinkingspace-<job> <folder> <briefs folder>/<job>.md --worktree --model <id>
```

Without `--worktree` it works in `<folder>` itself (step 1).

The model is the one the person names (for example `claude-opus-5-6`); ask when they have not said. Without `--model` the command uses `WORKER_MODEL`, else its own default.

Then send each one an empty message with `notify_when_idle: true`. Parallel workers share the person's daily usage, so start them in parallel only when the person asks for it; otherwise one at a time.

## 4. Review, merge, ship: only the main session

When a report comes, read the work it points to, not just the report. Merge a worker's branch into the main session's branch (or main), run `cd frontend && npm run -s check`, and ship only when the person says ([ship-a-checkpoint.md](ship-a-checkpoint.md)). Merge the private branch into the private main the same way. **Never merge in the main checkout while other sessions are about:** another session may have switched it to its own branch, and a fast-forward there moves that session's branch, not main (seen 2026-12-22). Update main by pushing a fast-forward of your own branch (`git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main`, then `git -C <main checkout> branch -f main origin/main` if main is not checked out there), and ship from a clean worktree that sits exactly at main, with its upstream set to `origin/main`. A ship refreshes `aiModelPrices.json`; commit that refresh to main so the next ship's tree is clean. Once a worker's work is on main and accepted, it removes its own worktree (the private one first, never with `--force`), and you close it (`thinkspc sessions close <name>`).

## 5. What made large rounds go well

Learned on 2026-12-23 and 24, with up to ten workers on code, memory and docs at once.

- **Work in hand comes back often.** A branch joined every hour or two has a conflict or none; one of a day has twenty. Join a worker's public and private branch together, never one without the other.
- **Settling a conflict:** in a baseline take the lower number, never a higher one; in a doc the newer and shorter text; where one side moved code and the other changed it, the change goes to the new place. Then the quick checks after each join (types, sizes, docs: half a minute), the whole check and `look:app` once at the end, on commits.
- **Moving code changes no picture.** Before and after a large move, `npm run look -- compare` on a dozen pages, day, night and phone. Every pixel that differs was asked for, or is a mistake.
- **A judge who built nothing.** Another session, best another model, reads the code itself and gives a grade, the three things that hold it down, and what the next grade takes. Check what it claims before giving it to a worker: some of it is wrong (a "missing" test that was there). Ask it which grade a goal is worth before working towards the goal.
- **A newcomer.** For the kit and its docs, a fresh session with only those docs and one sentence of a wish ("a tab for my plants"). Where it stops, searches or guesses, the doc or the kit is wrong, not the newcomer. Five mends came of the first one, in 13 minutes.
- **What was won gets a check, or it is lost** within weeks: a count that may only fall, or a test. The check is shown to fail once with the mistake planted.
- **A worker keeps the person's own permissions apart.** What the person allowed the main session (looking into the installed app, say) is not allowed to a worker because the main session says so. Do that part yourself.

## Checks before saying it is done

- Each worktree has `frontend/src/personal_extension/thinkingspace-personal/tabs/` (the private tabs are there).
- Each worker's `npm run -s check` passed on its branch, and again after the merge.
