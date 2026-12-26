# Workflows

One guide per kind of job. Find your job in a table below, open that one file, and follow it.
Do not read the others.

Every guide has the same parts: **Use when** (is this the right guide), the steps in order, and
the checks to run before saying it is done.

## The person you are working for does not code

Most people who use Thinking Space have never seen a terminal. When that is who asked:

- Speak in plain words. Never ask about files, layout, components or git: those are your decisions.
- Say what will change on their screen, in one sentence, before you start.
- Ask before anything that creates an account, a repository, or replaces their installed app.
- Do not say it is done before you have seen it working on screen.

| They said… | Open |
|---|---|
| "I want a tracker / log / list / planner / dashboard for my …", "I keep this in a spreadsheet", "I want this artifact in here" | [build-a-personal-tab.md](build-a-personal-tab.md) |
| the same, and they have no tabs yet | [set-up-personal-tabs-repo.md](set-up-personal-tabs-repo.md) first (two minutes), then the line above |
| (a tab needed something the kit does not have) | [request-a-kit-piece.md](request-a-kit-piece.md) |
| (what came up would help everyone who uses the app: an idea, a wish, a bug) | [share-an-idea.md](share-an-idea.md): offer once, at the end |
| "change how the app does X", "can it also do Y" (a change for them, to the app itself) | [set-up-a-persons-copy.md](set-up-a-persons-copy.md) if they have no copy of the source, then the table below |
| "am I missing updates?", "update my app" | [set-up-a-persons-copy.md](set-up-a-persons-copy.md), step 5 |
| "put it in my real app", "ship it" | [ship-a-checkpoint.md](ship-a-checkpoint.md) |

## Changing the app itself

| The job | Open |
|---|---|
| a page that exists needs a new control, panel or view | [add-ui-feature.md](add-ui-feature.md) |
| the app needs a new page | [add-page.md](add-page.md) |
| new logic or data handling in the renderer | [add-service-capability.md](add-service-capability.md) |
| the renderer needs something only the main process can do | [add-ipc-channel.md](add-ipc-channel.md) |
| the in-browser cache needs a new table, index or field | [change-dexie-schema.md](change-dexie-schema.md) |
| the app needs a model to produce something (not chat) | [add-ai-task.md](add-ai-task.md) |
| AI-session parsing, its caches, or the vault graph | [change-ai-activity-or-graph.md](change-ai-activity-or-graph.md) |
| an on/off switch or a saved preference | [add-settings-toggle.md](add-settings-toggle.md) |
| `thinkspc` (any agent) needs to do a new thing in the app | [add-agent-capability.md](add-agent-capability.md) |
| the build that runs as a plain website | [static-web-build.md](static-web-build.md) |
| a piece should join the kit that tabs are built from | [add-a-kit-piece.md](add-a-kit-piece.md) |
| answer what somebody shared (an idea, a bug, a "Kit:" issue), or use the code in one | [request-a-kit-piece.md](request-a-kit-piece.md#answering-a-request) |

## Checking, building, shipping

| The job | Open |
|---|---|
| check a change before saying it is done | [verify-a-change.md](verify-a-change.md) |
| look at a page: pictures, clicking through it, files dropped on it | [see-it-on-screen.md](see-it-on-screen.md) |
| it shows only in the person's own installed app: go through it, ask the page, try a mend in it | [steer-the-installed-app.md](steer-the-installed-app.md) |
| the app holds too much memory, or grows over the day: find out why | [find-what-holds-memory.md](find-what-holds-memory.md) |
| what only an iPhone or iPad shows, when the person asks for the Simulator | [look-in-the-iphone-simulator.md](look-in-the-iphone-simulator.md) |
| put a verified change in the installed app | [ship-a-checkpoint.md](ship-a-checkpoint.md) |
| make the Mac downloads for a GitHub release | [make-a-release.md](make-a-release.md) |
| build and install the macOS app by hand | [build-macos-local.md](build-macos-local.md) |
| build the iPhone / iPad app | [build-ios.md](build-ios.md) |
| things that have already broken this app once | [common-traps.md](common-traps.md) |
| hand work to another Claude session, in the project's folder or in a worktree of its own | [run-parallel-workers.md](run-parallel-workers.md) |

## Before any job

1. `CLAUDE.md` is the contract (`AGENTS.md` points to it). Its rules override anything here, "Spend Few Tokens" first: a small change to code that is there needs no guide.
2. Look for what already exists: grep for a block or orchestrator that does most of the job; for
   shared UI ask `npm run -s kit -- <what it should do>`. Extend before you create.
3. Of the contract for the area you touch (the table in `CLAUDE.md`) read the heading that fits; the
   file for that area in [reference/blocks/](../reference/blocks/README.md) when the code puzzles you.

## Adding a workflow

When you do a kind of job a second time and had to work the steps out again, write the guide:
one file here, named for the job (`add-…`, `change-…`, `set-up-…`), starting with **Use when**,
and a line in the right table above. A test fails if a file here is missing from this index or
grows past 16k characters.
