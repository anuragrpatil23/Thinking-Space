---
name: sessions
description: Hand a piece of work to another Claude Code session in an iTerm tab, talk to it, and close it when the work is accepted (`thinkspc sessions`). Use when asked to start a worker or another session, to compact or close one, or to bring back sessions that were cut off.
---

# Sessions

Another session does a long piece of work in a tab the person can open, read and talk to. It keeps what it learnt, and your own context stays free. Start one only when the person asked for it, or said yes to it: every session uses the same plan.

```bash
SPAWNED_BY=<your session name> thinkspc sessions new w-<project>-<job> <folder> <brief file> [--worktree]
thinkspc sessions compact <name>
thinkspc sessions done
thinkspc sessions close <name> ...
thinkspc sessions restore
```

`--help` after any of them says the rest.

## Starting one

- **The name** is what messages to it are addressed to. A worker's begins with `w-`, then its project, then its job.
- **The folder** decides which CLAUDE.md it reads and where its files are.
- **The folder itself, or a copy.** One worker works in the project's folder itself, and nothing has to be merged after. In a project that is code, two or more at the same time each get `--worktree`: a copy of its own, on a branch of its name, from what `<folder>` has checked out. In a folder of notes, as a vault, several work in the folder itself. What the person says goes before this.
- **Several in one folder** go well when each brief says which files are its own, and that it commits those by name: never `git add -A`, no stash, no other branch, nothing undone that it did not write.
- **The brief** is a file, because the new session knows nothing of your conversation. Say who it is from and whom to report to, what to read first, the work in full with the person's own words, what it must not touch, and what done means. Ask it to commit as it goes.
- **The model** is the one the person named, with `--model`.
- It opens in a window of its project's workers, which waits in the Dock, and runs in auto mode.

## Talking to it

- Send it a message (SendMessage, by its name). Its report comes back the same way; do not poll.
- A slash command sent as a message is only text. `sessions type <name> "/model ..."` types it, as if at the keyboard. Type nothing but commands that way: a message says who it is from, typed words look like the person's.
- Do not type into a session that waits for an answer: what you type would give it, and it is the person's to give. Tell them which session waits.

## Closing it

- Read what its report points at. When the work is accepted, close it; when it falls short, send it back.
- Close only sessions you started, or that the person named. One that works, waits, or has files not committed is refused with the reason: look at that first. `--anyway` is for when you know what is lost.
- Its conversation stays on disk. `sessions restore` brings back what was cut off together last, as when a window was closed by mistake; what was closed on purpose stays closed. A command that ran in the background is not brought back.
