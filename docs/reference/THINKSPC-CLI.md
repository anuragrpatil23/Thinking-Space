# Capability Runner (`thinkspc`)

Two equivalent invocations — both run the same bundled CLI via Electron-as-Node, single source of truth:
- **`thinkspc`** (no `./`) from any directory once the Thinking Space app has been launched at least once (it provisions a shim at `~/.local/bin/thinkspc` + config at `~/.thinking-space/config.json`). Recommended.
- **`./thinkspc`** from the repo root — same runtime, but also picks up a fresh repo bundle (after `node frontend/scripts/bundle-cli.mjs`) so source edits are testable without re-installing the app. Sources repo `.env` if no env var/config is set.

Both default to `actor: {kind: "agent", id: "claude-code"}`. Cold start ~0.1s (no vite-node, no `node_modules` required, single bundled .mjs invoked via ELECTRON_RUN_AS_NODE=1 against `/Applications/Thinking Space.app/Contents/MacOS/Thinking Space`).

Legacy alias: `./ltm` forwards to `./thinkspc`.

**How it is built and installed (one path).** `frontend/scripts/bundle-cli.mjs` bundles `capabilityRunner.ts` into `frontend/electron/resources/cli/thinkspc-runner.mjs` (git-ignored; built by every packaging run) and the package ships it in `Resources/cli`. On each launch `cliProvisionBlock.ts` copies it to `~/.thinking-space/bin/`, writes the shim and writes `config.json` with the app's vault; **Tools → Install CLI Tool** runs the same step on demand. macOS does not put `~/.local/bin` on the PATH by default: if a terminal says "command not found", add it.

An older installer wrote a second copy to `/usr/local/bin/thinkspc` (with its own bundle and a 105 MB Node inside the app). It was retired on 2026-12-11 and the app no longer touches that file. One left on a machine stops working after the next app update; remove it with `sudo rm /usr/local/bin/thinkspc`.

Wrapper defaults are token-efficient (`text` + `brief` output). Use `--full` for detailed text or `--json` for machine parsing.
`thinkspc` without the wrapper prints JSON where no terminal reads it, except for what is read and not parsed, which comes as words alone: a tab's own commands, `list`, `skill get`, `skill file`, `settings list`, and `ai_activity.undertakings.list` (So Far's sections with each line's key and title: 3,400 characters for Thinking Space, against 380,000). Another command whose answer is read goes in `scripts/agent/plainAnswer.ts`.
**JSON nobody asked for by name leaves out what says nothing** (`scripts/agent/leanAnswer.ts`): empty fields, the ids of the call, a note's text a second time (`raw`), what the caller has just written. `--json` before the command gives everything. `organizer.nodes.search` and `tools.*.list` say how many there are (`found`) beside the first `--limit`.
A path may be given as the disk has it (`/Users/…/vault/notes/a.md`); one outside the vault is refused. So is a vault, a parent or a section that is not there.
**The notes index** of `organizer.*`, `task.*`, `run.log`, `handoff.create` and `comment.add` is kept in `~/.thinking-space/cli-cache.json` with each note's time and size, so a command reads only what changed (`scripts/agent/notesIndexSnapshot.ts`). The other commands read their files and need none.
Global output flags (`--json`, `--text`, `--brief`, `--full`) must appear before the command. `--json` may also be the last word.
Shortcuts are supported: `search`, `claim`, `comment`, `done`, `wip`, `ready`, `blocked`, `context`.
CLI parsing supports both `--flag value` and `--flag=value`.
A flag the command does not have, a value it does not know and one given twice are refused before anything is done. **What was refused ends with exit code 1**, its words in the answer (`error.message`); only `invoke` ends with 0 all the same, for whoever sends it a payload reads the answer.
Long values can be loaded from files with `--<flag>-file` (for example `--text-file ./note.md`).

## Required fields for node creation (easy to forget, causes bugs)

- `--projectRoot lifeblood_systems/thinkingspace.ai` — without it, nodes land at vault root and won't appear under their project
- `--description "..."` — mandatory for every created node
- `--parentKey "..."` — required to place nodes in the correct hierarchy (e.g., `handoffs-agent-operations`, `task-backlog`)
- `--extra-record_kind <kind>` — for typed records: `task`, `run`, `handoff`, `decision`, `principle`, `note`
- `--extra-*` is only for custom metadata (`extraFields`). For first-class fields use first-class flags (`--comments`, `--description`, etc). For append-only notes, use `comment.add`.

```bash
# Read operations
./thinkspc list
./thinkspc organizer.nodes.list_roots --typeFilter program
./thinkspc organizer.nodes.list_children --parentKey "epic-auth"
./thinkspc organizer.nodes.search --query "auth bug" --limit 10
./thinkspc search --query "auth bug" --limit 10
./thinkspc organizer.node.get --uuid "abc-123"

# Create node (all required fields shown)
./thinkspc organizer.node.create --type task --title "Fix login" \
  --parentKey "task-backlog" \
  --projectRoot lifeblood_systems/thinkingspace.ai \
  --description "Login form crashes on submit due to missing validation" \
  --extra-record_kind task

# Other write operations
./thinkspc organizer.node.update --uuid "abc-123" --status active --priority high
./thinkspc task.claim --uuid "abc-123" --owner claude-code
./thinkspc task.update_status --uuid "abc-123" --taskStatus done
./thinkspc done --uuid "abc-123"
./thinkspc run.log --title "Session log" --projectRoot lifeblood_systems/thinkingspace.ai --agentName claude-code --result success
./thinkspc handoff.create --title "Handoff" --projectRoot lifeblood_systems/thinkingspace.ai \
  --summary "Notes" --fromAgent claude-code --toAgent human \
  --parentKey handoffs-agent-operations
./thinkspc comment.add --uuid "abc-123" --text "Done" --addedBy claude-code
./thinkspc comment --uuid "abc-123" --text-file ./status-update.md

# Raw JSON escape hatch (reads stdin, for complex payloads)
./thinkspc invoke < payload.json
```

Setup: ensure `.env` at repo root has `THINKSPC_VAULT_ROOT=/path/to/your/vault` (or legacy `LTM_VAULT_ROOT`).

## Skills: jobs handed to the user's own coding agent

Some jobs (parsing broker statements, say) are too brittle for the app to own. The app ships a **skill** instead: instructions, reference scripts the agent reads and adapts, and a contract describing the finished folder. The app never runs the scripts; it only checks the result.

```bash
./thinkspc skill.list                                   # what skills exist
./thinkspc skill.get --name statements                  # instructions + contract
./thinkspc skill.file --name statements --path reference/webull_statements_to_csv.py
./thinkspc skill.validate --name statements             # done when this passes
```

- Skills live in `frontend/src/skills/<name>/` (public) and `frontend/src/personal_extension/thinkingspace-personal/skills/<name>/` (private), each with `SKILL.md` (standard Agent Skills frontmatter: `name`, `description`), `contract.json` and optional `reference/`. The folder is a valid skill on its own, so a user can copy it into their agent; we never install it. `scripts/bundle-cli.mjs` embeds them in the CLI bundle; rebuild the CLI after editing one. `./build.sh` packaging runs it (the "CLI bundle" step, added 2026-11-06: before that, `electron:pack` and so every checkpoint ship carried whatever runner was last bundled by hand, and the installed `thinkspc` validated skills against weeks-old contracts).
- Contract rules (`skillContractBlock.ts`): `onlyFiles`, `files`, `csv` (exact columns, typed values), `monthsContiguous`.
- **Thinking Space never edits a user's agent configuration** (CLAUDE.md, AGENTS.md, `.claude/`). Agents find skills through `skill.list` or a README in the folder the skill is about.
- A failed validation comes back as `ok: false` listing each failing check, and ends with exit code 1.

## Drawings: 3D pages

```bash
thinkspc skill get --name drawings                      # the author's guide; read it first
thinkspc drawing new jet-engine --to "<subject folder>" # a nearly blank page
thinkspc drawing check jet-engine                       # pictures of every step, light and dark, and what went wrong
thinkspc drawing build jet-engine                       # one offline HTML file
thinkspc drawing adopt transistor-3d                    # a finished page with no source gets one
```

These are the capabilities `drawing.new`, `drawing.check`, `drawing.build` and `drawing.adopt`. The spaced form works for every capability (`skill list` is `skill.list`). `drawing.*` and `skill.*` do not read the vault's index, so they start at once. How they work: [blocks/drawings.md](blocks/drawings.md).
- A page that uses `kit.transformer` gets the runner; `build --standalone` also puts in the model's weights, read from the linked code folder, and writes the page outside the vault (weights never go in it).
- A page that uses `kit.answers` gets its `record` list answered once, from the live source, into `<name>.answers.gz` beside it, at build; `--again` records all of it afresh.
- A page that calls `kit.model('<model>', { THREE, input: '<input>' })` gets that model packed in at build and check. Its files are found as the app finds them, including a linked code folder, read from the app's own list of linked folders and never written.

## Commands a personal tab brings

A tab can bring a group of commands of its own, from a `command.ts` in its folder; `thinkspc list` shows them with the app's. What they do is described where the tab is. How to write them: [COMMANDS.md](../personal-tabs/COMMANDS.md).

## Settings: every one except a secret

```bash
thinkspc settings list                              # every name with its value
thinkspc settings list projects                     # those that start with this: also what each may be, where it is kept, when a change shows
thinkspc settings get appearance.theme
thinkspc settings set appearance.theme kraft        # on or off, a number, words, or JSON for a list
thinkspc settings set home.sites --value-file sites.json
thinkspc settings set writing.textSize 18 --profile Work
```

- **Kept in a file** (the vault or this Mac): written at once, and an open app is told to read it again. The command then looks at the file once more, and writes again if the app had just saved over it.
- **Kept by the page** (theme, text size, which AI does what): an open app takes it before the command ends. A closed one takes it when it next opens, before it draws; until then `get` shows it as waiting.
- `list <first word>` says which changes need a restart. A value that is not allowed changes nothing, and any refusal ends with exit code 1.
- A list is replaced whole: `get` it, change it, `set` it. `projects.new`, `projects.remove`, `profiles.new` and `tabs.<id>.choices` change only what they name.
- Keys, sign-ins, a tab's own code and deleting a profile are the person's alone ([who-may-change-a-setting.md](../contracts/security/who-may-change-a-setting.md)). Ask them; never look for a way around it.
- An iPhone or iPad follows what is kept in the vault. What such a device keeps itself is changed on it.
- To try it without touching anything real, set `THINKSPC_HOME` and `THINKSPC_VAULT_ROOT` to empty folders.

## Sessions: other Claude Code sessions in iTerm

```bash
SPAWNED_BY=my-session thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md   # --worktree, --model <id>
thinkspc sessions compact w-my-project-sidebar         # types /compact; a message cannot run a slash command
thinkspc sessions type w-my-project-sidebar "/model claude-sonnet-5-6"
thinkspc sessions done                                 # the finished workers, and why the idle others are not
thinkspc sessions close w-my-project-sidebar           # several names at once; --anyway against a refusal
thinkspc sessions restore                              # brings back what was cut off together last
```

- How to hand work over well is a skill: `thinkspc skill get --name sessions`. It needs a Mac, iTerm and Claude Code.
- **It prints what it did and nothing around it**: what went wrong on stderr, and exit code 1 when anything did. Sessions read both, so its words are an interface: do not reword them.
- **Where it works.** In `<folder>` itself, or with `--worktree` in a copy of its own: a git worktree at `.claude/worktrees/<name>` of the main checkout, on a branch of the session's name, from what `<folder>` has checked out. A repository inside the project that git ignores (somebody's private part) gets one too, and `node_modules` is a link to the one that is there. It says how many files not committed are not in it. Give your own worktree as `<folder>` to have the worker start from your work. Code: `frontend/scripts/agent/sessionWorktree.ts`.
- **A session it starts** runs on `--model`, else `WORKER_MODEL`, else claude-opus-5-6, in auto mode, and compacts at 50% of its context. That holds only for what the command starts.
- **Its first line** is `[spawned-by: <SPAWNED_BY, or unknown> via sessions.sh]`. The name is of the shell script the command took the place of; the app and older records know the line that way.
- **Window.** It opens in the window "<project> workers", which starts in the Dock. The project is the one the name says (`w-<project>-...`), else the one that holds the folder, both from the person's projects in Settings. `WORKER_WINDOW=<name>` picks another, `WORKER_WINDOW=here` the one it is asked from. The window in front stays in front.
- **iTerm profiles.** A tab closes with its session and a window has its title through a small profile, one file for each title, `thinking-space-*.json` in iTerm's `DynamicProfiles` folder. They can be deleted when no such window is open.
- **`restore` needs a hook of the person's own.** Claude Code writes the same when a session is closed on purpose and when it is cut off, so only a SessionEnd hook knows which it was. The command reads what such a hook notes in `~/.cache/kai-sessions/ended.jsonl`, one JSON line for each end: `at` (seconds), `session`, `cwd`, `why`, `in_iterm`, `name`, `model`, `mode`. Without that file it says so. What `close` ended is noted beside it, and not brought back.
- What it may do, and why the app's window may not: [sessions-from-the-command-line.md](../contracts/security/sessions-from-the-command-line.md).

## Browser URLs are not agent targets

Organizer links like `http://localhost:5173/.../thinking-organizer?tab=backlog&projectRoot=...` are human navigation links. Translate them first, then run capability commands:

```bash
./thinkspc organizer.context --url "<link>"
```

## Multi-Agent Discipline

The organizer commands above are for a person's own notes and hierarchy, not for tracking an agent's work. Where active work is recorded is the person's choice; their own instructions say so, and where they say nothing, the commit message and the answer to them are the record.

**Before coding:** read `CLAUDE.md` (architecture, contracts, locked decisions), then further docs only as the task requires.

**Every task completion should answer:** what it makes easier to think about or act on, which guardrails were preserved, what tests/validations were run, and what docs were updated for the next agent.

Rules:

- One piece of work, one session at a time.
- All agent capability calls must use `actor.kind: "agent"`; never switch to `human` to bypass flag/policy checks.
- If `agent_capabilities_enabled` is off and a call fails with that error, pause and ask the user before continuing.
- For external vault writes (such as iCloud paths outside repo sandbox), request escalated filesystem permission first; never bypass by changing actor kind.
- Keep docs synchronized when strategy or architecture shifts.
- Use detailed commit messages that capture scope + intent + key changes; never `fix`, `update`, or `wip`.
- Commit body must be the final task output copied verbatim from the agent response (headings, bullets, wording, and order intact — no paraphrase, truncation, reordering, or restyling).
- Follow `agents/TEMPLATES/COMMIT_MESSAGE_TEMPLATE.md`.
- Unfinished work is handed on in its topic, in the shape of `agents/TEMPLATES/HANDOFF_TEMPLATE.md`, with the commands and tests that were run.
