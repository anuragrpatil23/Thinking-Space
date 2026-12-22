# Run parallel workers

**Use when:** one session (the main session) hands pieces of work to other Claude Code sessions (workers) that run at the same time, each on its own branch. How to start, message and close a session in general is in the workspace's `kai-workspace/universal/other-sessions/claude-sessions.md`; this file is what Thinking Space adds on top.

## 1. Make each worker's worktree with the script

```
scripts/new-worker-worktree.sh w-thinkingspace-<job>
```

It makes `.claude/worktrees/w-thinkingspace-<job>` on a branch of the same name from `origin/main`, links its `node_modules` (app and electron) to the main checkout's, and adds **the private repository** (`frontend/src/personal_extension/thinkingspace-personal`, the person's private tabs) as a worktree of its own inside it, on a branch with the same name from the private main. Do not make a worktree by hand: a plain `git worktree add` leaves out the private tabs, which are gitignored in the app, and a worker without them cannot see or fix screens that matter as much as the public ones. The private repository's work is committed there, on that branch, by the same rules as the app's.

Never base a worker on the main checkout's current branch: another session may be working there. Start from `origin/main` (the default) or a branch the main session has reviewed.

## 2. Write the briefs in the briefs folder

The briefs folder is `_briefs`, beside the worktrees in the main checkout's `.claude` folder: gitignored, so it outlives the sessions and their branches. For a job with several workers:

- **One rules file for all of them** (`rules-parallel.md` is the latest; copy and date it): who they report to, their own worktree only, no pushes, merges or ships, no package installs (ask), never a development Electron (the web app on the worker's own port, driven headless), never write to the live vault, the private tabs are part of the job, keep moves and changes in separate commits, never weaken a check or raise a baseline, no subagents, a notes file reread after compaction, a short report at the end.
- **One brief per worker** (`<job>.md`): the person's words as they said them, what is known and how, what to read first, the steps in order, the worker's area and what is left to the others, and what done means. Work that needs the person's taste (a new design, a new format) has a step that sends a mockup or a proposal and waits.
- **One notes file per worker** (`<job>-notes.md`) and a screenshot folder (`shots/<job>/`).

Give each worker its own dev server port (5181, 5182 and so on), so none stops another's. Give each its own Vite cache too: the worktrees' `node_modules` are links to one folder, so their dev servers share `node_modules/.vite`, and when one re-optimizes the others serve two copies of React and every page fails ("reading 'useContext'"). A config in the worker's scratchpad that spreads the real `vite.config` and sets `cacheDir` to a folder of its own avoids it, with no change to the repository. A worker whose job is the iPhone or iPad tests in the iOS Simulator too, from a real build of its own worktree ([build-ios.md](build-ios.md), "Building for Simulator", from the command line), each worker on its own simulated device, with a made-up vault inside the simulated app. That is not a ship: nothing is signed for or installed on the person's devices.

**Keep the areas apart** so the branches merge cleanly: say in each brief which screens and files are whose, and that a change to a shared piece (the kit, `index.css`, `tailwind.config`, the app shell) is small, in its own commit, and named in the report.

## 3. Start them, all at once

```
S="kai-workspace/scripts/sessions.sh"      # from the vault root
SPAWNED_BY=<main session's name> $S new w-thinkingspace-<job> <worktree> <briefs folder>/<job>.md --model <id>
```

The model is the one the person names (for example `claude-opus-5-6`); ask when they have not said. Without `--model` the script uses `WORKER_MODEL`, else its own default.

Then send each one an empty message with `notify_when_idle: true`. Parallel workers share the person's daily usage, so start them in parallel only when the person asks for it; otherwise one at a time.

## 4. Review, merge, ship: only the main session

When a report comes, read the work it points to, not just the report. Merge a worker's branch into the main session's branch (or main), run `cd frontend && npm run -s check`, and ship only when the person says ([ship-a-checkpoint.md](ship-a-checkpoint.md)). Merge the private branch into the private main the same way. **Never merge in the main checkout while other sessions are about:** another session may have switched it to its own branch, and a fast-forward there moves that session's branch, not main (seen 2026-12-22). Update main by pushing a fast-forward of your own branch (`git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main`, then `git -C <main checkout> branch -f main origin/main` if main is not checked out there), and ship from a clean worktree that sits exactly at main, with its upstream set to `origin/main`. A ship refreshes `aiModelPrices.json`; commit that refresh to main so the next ship's tree is clean. Close a worker (`sessions.sh close <name>`) once its work is accepted.

## Checks before saying it is done

- Each worktree has `frontend/src/personal_extension/thinkingspace-personal/tabs/` (the private tabs are there).
- Each worker's `npm run -s check` passed on its branch, and again after the merge.
