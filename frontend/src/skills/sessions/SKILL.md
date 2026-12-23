---
name: sessions
description: Hand a piece of work to another Claude Code session in an iTerm tab, talk to it, and close it when the work is accepted (`thinkspc sessions`). Use when asked to start a worker or another session, to compact or close one, or to bring back sessions that were cut off.
---

# Sessions

Another session does a long piece of work in a tab the person can open, read and talk to. It keeps what it learnt, and your own context stays free. Start one only when the person asked for it, or said yes to it: every session uses the same plan.

```bash
thinkspc sessions new w-<project>-<job> <folder> <brief file>
thinkspc sessions type <name> /compact
thinkspc sessions done
thinkspc sessions close <name> ...
thinkspc sessions restore
```

`--help` after any of them says the rest.

## Starting one

- **The name** is what messages to it are addressed to. A worker's begins with `w-`, then its project, then its job.
- **The folder** decides which CLAUDE.md it reads and where its files are. Two sessions that change the same repository each need a worktree of their own.
- **The brief** is a file, because the new session knows nothing of your conversation. Say who it is from and whom to report to, what to read first, the work in full with the person's own words, what it must not touch, and what done means. Ask it to commit as it goes.
- **The model** is the one the person named, with `--model`. Without it, the session starts on the default they set (`thinkspc settings list sessions`), else on Claude Code's own.
- It opens in a window of its project's workers, which waits in the Dock. It gets the permission mode of your own session, so that messages between you are delivered at once.

## Talking to it

- Send it a message (SendMessage, by its name). Its report comes back the same way; do not poll.
- A slash command sent as a message is only text. `sessions type` types it, as if at the keyboard. Type nothing else that way: a message says who it is from, typed words look like the person's.
- Nothing is typed into a session that waits for an answer. That answer is the person's: tell them which session waits.

## Closing it

- Read what its report points at. When the work is accepted, close it; when it falls short, send it back.
- Close only sessions you started, or that the person named. One that works, waits, or has files not committed is refused with the reason: look at that first. `--anyway` is for when you know what is lost.
- Its conversation stays on disk. `sessions restore` lists what ended in the last day, and brings back the ones you name. A command that ran in the background is not brought back.
