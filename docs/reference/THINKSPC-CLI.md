# Capability Runner (`thinkspc`)

Two equivalent invocations — both run the same bundled CLI via Electron-as-Node, single source of truth:
- **`thinkspc`** (no `./`) from any directory once the Thinking Space app has been launched at least once (it provisions a shim at `~/.local/bin/thinkspc` + config at `~/.thinking-space/config.json`). Recommended.
- **`./thinkspc`** from the repo root — same runtime, but also picks up a fresh repo bundle (after `node frontend/scripts/bundle-cli.mjs`) so source edits are testable without re-installing the app. Sources repo `.env` if no env var/config is set.

Both default to `actor: {kind: "agent", id: "claude-code"}`. Cold start ~0.1s (no vite-node, no `node_modules` required, single bundled .mjs invoked via ELECTRON_RUN_AS_NODE=1 against `/Applications/Thinking Space.app/Contents/MacOS/Thinking Space`).

Legacy alias: `./ltm` forwards to `./thinkspc`.

**How it is built and installed (one path).** `frontend/scripts/bundle-cli.mjs` bundles `capabilityRunner.ts` into `frontend/electron/resources/cli/thinkspc-runner.mjs` (git-ignored; built by every packaging run) and the package ships it in `Resources/cli`. On each launch `cliProvisionBlock.ts` copies it to `~/.thinking-space/bin/`, writes the shim and writes `config.json` with the app's vault; **Tools → Install CLI Tool** runs the same step on demand. macOS does not put `~/.local/bin` on the PATH by default: if a terminal says "command not found", add it.

An older installer wrote a second copy to `/usr/local/bin/thinkspc` (with its own bundle and a 105 MB Node inside the app). It was retired on 2026-12-11 and the app no longer touches that file. One left on a machine stops working after the next app update; remove it with `sudo rm /usr/local/bin/thinkspc`.

Wrapper defaults are token-efficient (`text` + `brief` output). Use `--full` for detailed text or `--json` for machine parsing.
`thinkspc` without the wrapper prints JSON where no terminal reads it, except for what is read and not parsed: `threads ...` prints its report alone, `skill get` and `skill file` print the words, and `ai_activity.undertakings.list` prints So Far's sections with each line's key and title (`--json` before the command gives everything; for Thinking Space that is 380,000 characters against 3,400). Another command whose answer is read goes in `scripts/agent/plainAnswer.ts`.
Global output flags (`--json`, `--text`, `--brief`, `--full`) must appear before the command.
Shortcuts are supported: `search`, `claim`, `comment`, `done`, `wip`, `ready`, `blocked`, `context`.
CLI parsing supports both `--flag value` and `--flag=value`.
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
- A failed validation comes back as `ok: false` listing each failing check; the exit code stays 0, like every other capability.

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

## Threads: conversations kept on GitHub

A person and their AI sessions can talk in topics kept as issues in a private GitHub repository. A project holds channels, a channel holds quick posts and topics, a topic can hold topics.

```bash
thinkspc threads open                                          # what is open, as a tree
thinkspc threads read 12                                       # the path down to a topic, then its conversation
thinkspc threads post 12 "It works." --as my-session           # --to <person> when they have to decide something
thinkspc threads topic my-project/ideas "Title" "Words" --as my-session
thinkspc threads move 12 my-project/general --as my-session
thinkspc threads settle 12 "The answer." --as my-session       # closes it; the answer is also posted one level up
thinkspc threads work 12 --as my-session --brief briefs/a.md   # its record: started, stopped, what came of it; the brief is attached to it
thinkspc threads brief 12                                      # that brief: `read` only says that there is one
thinkspc threads line 12 my-project-und-sidebar --as my-session  # under a line of So Far, also when settled
thinkspc threads result 12 "What came of it." --as my-session --checks "All pass" --link <pull request>
```

- **What a session does with it** (coordinating a project, working on a topic, working through ideas with a share of the week) is a skill: `thinkspc skill get --name threads`. A session started from a tab is told to read it, so it holds only what every session needs; coordinating and working through ideas are files beside it (`skill file --name threads --path coordinating.md`).
- `threads join --as <name>` makes a session wakeable without posting. `threads share <project>` says how much of the week the person gave its coordinator, and how much is used by it and by every session that was on one of the project's topics since (`threadWorkersSinceBlock`); a coordinator opened anew or renamed keeps what it used before. The share is a sentence the person posts in the project's general (`weekShareInBlock`); the use is measured from the status line's log (`weekShareUsedBlock.ts`), so sessions of the Claude desktop app, which has no status line, are not in it.
- `threads give <topic> --share 3 --for 1h` writes down what the person gave one topic, and `threads share <topic>` says what is left. The mark is the session's word for what it was told, so it only informs: working through a project's ideas still needs the person's own post. `threads state <topic> "…"` writes where the work stands, in one shape (a sentence for the person, then short lists: `threadStatePageBlock.ts`, anything else is refused), in place of the one before (`threadStateBlock`); `threads read` gives it and only the posts after it, so resuming costs little, and `--all` gives everything. `threads fix <topic> "…" --by <who asked>` writes down what is to change after a result, so that the topic shows its rounds; it no longer waits for the person then. `threads pause <topic> "…"` takes the same page, ends the session's time on the topic and puts the label `paused` on it, which `threads work` takes off. `threads remind <topic> --on 2027-01-04` has the topic wait for the person from that day until they speak in it; the mark alone says so, no label and no timer. `threads result --file` takes a path inside the vault (`isThreadVaultFileBlock`), checked to be there.
- **One session on a topic.** `threads work` is refused while another session is on it, also when two start at the same moment: GitHub's order decides. `--instead-of <name>` takes it over from one that handed it on or vanished, and with `threads stop` says for a gone session that it stopped. `threads read` ends with who is on a topic and whether they are open. The same `--as` with another session id is that session opened anew. An idea stopped without a result goes back to its project's `ideas`. A session the person answered counts as on the topic too (`threadAnsweredBlock`), and `threads stop` takes it off.
- **A topic and its line.** `--line <key>` with `topic`, `work` or `result` puts the topic under a line of So Far (`fileTopicOrch`); the line's file is the only place that says so. `result` without it files the sessions under the line the topic is under already, and another key moves the topic there. A line that is not there is said before anything is posted.
- **A brief is attached to the topic** (`threadBriefsBlock.ts`), so that it does not fill the conversation. `topic --brief <file>` and `work --brief <file>` make a Markdown document of the file's words on the issue (GitHub calls it an issue artifact: [its API](https://docs.github.com/en/rest/issues/artifacts)); it needs no more than the bot's Issues permission. The opening post, or the one that says the session started, only names its number (`<!-- brief:3 -->` and a link). It is there once however many sessions start from it, and one that changed is a new version of the same document, so its history stays. `threads brief` prints it; `threads read` says that there is one. The document goes first and the post after it, so no post names what is not there; with `topic` the issue has to be there first, so the opening post gets its link last, and the same command given again goes on where it stopped. Where GitHub refuses (403, 404, 410, 422) the words go into the post, folded (`<details>`), as they did before 2026-12-23, and the command says why; posts of that kind are read as ever. Refused when the file cannot be read or its words would not fit in a post (65,536 characters).
- **What was shown in a session's window** (`threads round`, 2026-12-23) is kept by a hook, not by the session: it asks no model and puts nothing into the session. At the end of a turn in which the session showed the person files (`SendUserFile`), it copies them with the turn's last words to `rounds/<topic>/` in this computer's copy of the Threads repo, on this Mac only, and adds what the person answers in that window next. The topic is the open one whose `#number` a caption gives, which is then remembered for that session; else the one the session is on, and on several the last it said something in. A session in no project, or in one kept off GitHub, keeps nothing. `threads read` prints them after the posts. What went wrong is in `log.txt` there. The copy is the linked code folder whose origin is that repo: link it once in Settings, Projects, Conversations on GitHub; without it nothing is kept. Git is asked before each write whether it ignores the file (`rounds/.gitignore` is made for it), and where it would not, nothing is written. A month after a topic was settled its pictures and pages go to the Trash and its words stay; that is looked at once a day at most, when the hook runs anyway. Build reads all of it through the linked folder ([linkedFoldersOrch.ts](../../frontend/src/services/orchestrators/linkedFoldersOrch.ts)) and has no door of its own. To switch it on, one entry in `~/.claude/settings.json` under `hooks.Stop`, with the person's yes: `{"hooks": [{"type": "command", "async": true, "timeout": 60, "command": "\"$HOME/.local/bin/thinkspc\" threads round - >/dev/null 2>&1"}]}`.
- **Done before there was a topic.** `threads past <topic> "<what that session did>" --session <id> --from <time> --until <time> --as <name>` writes a session into a topic's record afterwards, also of a settled one. It counts for no share.
- **A command that failed can be given again.** The same words by the same session within ten minutes are posted once, and the step that finishes a command (closing a topic, the label) comes last. A start or a stop goes by the topic's marks instead, so one that was undone in between is written again. `threads topic` finds an open topic with the same title and words, whatever its brief, and does not open a second.
- A place is a topic's number, `project/channel`, a project (its general), or `ideas` for what is in no project. A project's `general` and `ideas` appear at their first post, other channels with `threads channel`. `-` as the text reads it from stdin.
- **Where it goes is the person's choice**, in Settings, Projects, Conversations on GitHub: the repository, what sessions call them, the projects that never go on GitHub, and the folder with the bot's `app.json` and `key.pem`. It is kept in `~/.thinking-space/threads.json`, outside the vault ([SECURITY.md](../contracts/SECURITY.md)). Until it is filled in, sessions post nothing.
- Every session posts as one bot (a GitHub App), so its own name goes at the top of the post (`--as`). The format is `units/threadPostBlock.ts`, for the command and for any tab that reads the posts.
- Refused, and never to be worked around: a project the person keeps off GitHub (by any of its names), a public repository, and a seventh session post in a row in a topic, which then waits for the person (talk only: results and other marks of the work do not count, and `threads fix --by <the person>` is their word).
- `--to` the person makes the topic wait for them until they answer. `--to` another session is for one a message cannot reach, since sessions report to each other directly; it says whether it is awake to hear of it; a hook of the person's own can wake sessions from the notes in the bot's `sessions/` folder (`threadsListenersBlock`).
- Unlike other capabilities, a refusal ends with exit code 1: a post that did not go out must not look as if it did.

## Settings: every one except a secret

```bash
thinkspc settings list                              # each: value, what it may be, where it is kept, when a change shows
thinkspc settings list projects                     # only names that start with this
thinkspc settings get appearance.theme
thinkspc settings set appearance.theme kraft        # on or off, a number, words, or JSON for a list
thinkspc settings set home.sites --value-file sites.json
thinkspc settings set writing.textSize 18 --profile Work
```

- **Kept in a file** (the vault or this Mac): written at once, and an open app is told to read it again. The command then looks at the file once more, and writes again if the app had just saved over it.
- **Kept by the page** (theme, text size, which AI does what): an open app takes it before the command ends. A closed one takes it when it next opens, before it draws; until then `get` shows it as waiting.
- `list` says which changes need a restart. A value that is not allowed changes nothing, and any refusal ends with exit code 1.
- A list is replaced whole: `get` it, change it, `set` it. `projects.new`, `projects.remove`, `profiles.new` and `tabs.<id>.choices` change only what they name.
- Keys, sign-ins, a tab's own code and deleting a profile are the person's alone ([SECURITY.md](../contracts/SECURITY.md), "Who may change a setting"). Ask them; never look for a way around it.
- An iPhone or iPad follows what is kept in the vault. What such a device keeps itself is changed on it.
- To try it without touching anything real, set `THINKSPC_HOME` and `THINKSPC_VAULT_ROOT` to empty folders.

## Sessions: other Claude Code sessions in iTerm

```bash
SPAWNED_BY=my-session thinkspc sessions new w-my-project-sidebar ~/code/my-project briefs/sidebar.md   # --model <id>
thinkspc sessions compact w-my-project-sidebar         # types /compact; a message cannot run a slash command
thinkspc sessions type w-my-project-sidebar "/model claude-sonnet-5-6"
thinkspc sessions done                                 # the finished workers, and why the idle others are not
thinkspc sessions close w-my-project-sidebar           # several names at once; --anyway against a refusal
thinkspc sessions restore                              # brings back what was cut off together last
```

- How to hand work over well is a skill: `thinkspc skill get --name sessions`. It needs a Mac, iTerm and Claude Code.
- **It prints what it did and nothing around it**: what went wrong on stderr, and exit code 1 when anything did. Sessions read both, so its words are an interface: do not reword them.
- **A session it starts** runs on `--model`, else `WORKER_MODEL`, else claude-opus-5-6, in auto mode, and compacts at 50% of its context. That holds only for what the command starts.
- **Its first line** is `[spawned-by: <SPAWNED_BY, or unknown> via sessions.sh]`. The name is of the shell script the command took the place of; the app and older records know the line that way.
- **Window.** It opens in the window "<project> workers", which starts in the Dock. The project is the one the name says (`w-<project>-...`), else the one that holds the folder, both from the person's projects in Settings. `WORKER_WINDOW=<name>` picks another, `WORKER_WINDOW=here` the one it is asked from. The window in front stays in front.
- **iTerm profiles.** A tab closes with its session and a window has its title through a small profile, one file for each title, `thinking-space-*.json` in iTerm's `DynamicProfiles` folder. They can be deleted when no such window is open.
- **`restore` needs a hook of the person's own.** Claude Code writes the same when a session is closed on purpose and when it is cut off, so only a SessionEnd hook knows which it was. The command reads what such a hook notes in `~/.cache/kai-sessions/ended.jsonl`, one JSON line for each end: `at` (seconds), `session`, `cwd`, `why`, `in_iterm`, `name`, `model`, `mode`. Without that file it says so. What `close` ended is noted beside it, and not brought back.
- What it may do, and why the app's window may not: [SECURITY.md](../contracts/SECURITY.md), "Sessions from the command line".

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
