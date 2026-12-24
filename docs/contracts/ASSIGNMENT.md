# Assignment Contract (Enforced)

Sessions say *what happened*. Undertakings (lines in the index) say *what it was for*. The layer between them is assignment: sessions file their own work under a line, and the person fixes what is wrong.

Each line is a rule. How each was learned, and what held before 2026-12-22: [ASSIGNMENT-WHY.md](../history/ASSIGNMENT-WHY.md).

## Filing

- Filing happens by itself; fixing is the person's. A session files work under a line, or adds one when none fits, after reading the project's lines and saying why.
- Everything filed is logged and undone in one step. A new line is marked until the person has seen it. Auto-applied is never invisible.
- Nothing automatic renames, merges or deletes a line, or changes words the person wrote. `head` is written only into an empty one.
- Unfiled is allowed, and counted for each project. "Not an undertaking" is just another undertaking, never a flag on the record.
- Only a session about itself, or a tab's own command about a topic's sessions, files by itself (`SELF_FILERS_BLOCK`). A sweep's guess stays a suggestion, over every undisposed session.
- What the person decided about a sitting stands, a removal too: nothing files it again.
- There is no queue: nothing waits for the person. Having to fix something is the exception, so refuse at the door what they would have to clean up.

## Lines

- A key is an address, so a line is added with care; a key that names nothing is refused.
- A title close to one that is there needs `--why` naming that line; the same title twice is one line.
- A new line is made when it is claimed, and the claim names its key.
- A merged line leaves a pointer. A sitting may be under a merged line's key, so taking it out goes by every key that leads there (`findLine`).
- A line is taken away only when no session leads to it, by any key, in any project.
- The correction surface is two operations: rename, and add or remove sessions.
- Granularity is calibrated against the head: about 2 to 4 lines an active week. Err granular; merging is lossless.

## The log

- The claim is written first, and filed whenever the record is there: worked out again on every look, writing nothing when nothing changed.
- The log is where a person's choice is kept; the record only shows it.
- One claim, one log, provenance in a field (`proposedBy`). No second format, directory or code path.
- Never clear the ledger. Log every verdict from day one, append-only.
- An answer is about the sitting it was given in. The unit is the session, not the chain.
- A parser that cannot read a line says so (`skipped`), and the screen tells empty from broken.
- A position is never migrated into an identity: park what cannot be resolved.

## Writing

- One change after the other (`inTurn`), and an undo takes back only itself.
- A sitting can have more than one record: a person's change goes to all of them, or to none.
- The file is what counts, not this device's copy; a write that fails is an error the person sees.
- A file that is there and cannot be read is not an empty one: nothing in that project is filed until it can be read.
- A dry run never writes. One list says which capabilities write, and one with no preview refuses.
- The in-session ask reads before it writes, and refuses an unknown key without a `newTitle`.

## Before adding to it

- Measure before building what helps the AI guess better (`accuracyByAuthorBlock`).
- The ritual anchors to shipping, not to a session's end.

## Why, and the details

### The rule (agreed with the owner 2026-12-22)

- **Filing happens by itself; fixing is the person's.** A session or a coordinator may file work under a line, and may add a line when none fits, after reading the project's lines and saying why. A new line is marked until the person has seen it. Everything filed this way is logged and can be undone in one step. Nothing automatic renames, merges or deletes a line, or changes words the person wrote.
- **Unfiled is allowed, and counted.** Work that fits no line stays unfiled. Each project shows how many.
- **A merged line leaves a pointer.** Its old address leads to the line it went into, so nothing that points at it breaks.

Why it changed: the queue waited for a person who did not come. Of 297 verdicts none was a reject and 287 were a plain yes; in November and December 2 of 1,645 sessions were filed. And 34 of the 42 claims sessions made in that time asked for a new line, so filing them all unread would have made a mess of the index: hence reading and `--why` first, the mark, and the merge.

How it holds together (`sessionFilingBlock.ts`, `sessionFilingOrch.ts`, `assignmentRecordOrch.ts`):

- **The claim is written first, and filed whenever the record is there.** A sitting's record is mostly written after the session has answered, often on another device. So filing is worked out again from the claim log on every look, and writes nothing when nothing changed.
- **Only a session about itself, or a tab's own command about the sessions that worked on a topic (written as `threads`), files by itself** (`SELF_FILERS_BLOCK`). A sweep's guess from a transcript stays a suggestion. The one other author is `backfill`: old sessions and their lines, as a list the person read and agreed to. It gives way to what a session said in that very sitting, and goes before an answer that only looks back. A line a session asked for counts as named as soon as a line with that title is there.
- **The log is where a person's choice is kept; the record only shows it.** (Learned 2026-12-23.) Forty sessions had lost the line the person gave them when sessions got new ids in August. Filing puts such a choice back when the record has none.
- **An answer is about the sitting it was given in.** A session can go on for weeks under one id; a sitting without an answer goes with the next one. A topic's claim has the span each session was on it.
- **What the person decided about a sitting stands**, a removal too: once there is a `queue` verdict on it, nothing files it again. A sitting that carries a line no log explains was filed by hand and is left alone.
- **One change after the other, and an undo takes back only itself.** (2026-12-23.) Everything in `sessionFilingOrch.ts` runs in turn (`inTurn`), so what the person decides while filing runs is not written over by it. An undo compares first: a sitting that was changed again since stays where it is, and what was written in a line after a merge stays when the merge is undone.
- **A sitting can have more than one record, and a person's change is one change to all of them.** (2026-12-23.) A forked session and a move to another project leave a second one. `fileSessionOrch` takes them as `copies`: the line is taken off each, and the decision is logged for each, else filing would put the line back on a copy. When one cannot be written, those already written and the log are turned back and the person sees the error; when one cannot be read, nothing is changed.
- **A sitting can be under a line by the key of one merged into it**, mostly another project's sitting. Taking it out goes by every key that leads to the line (`findLine`).
- **The file is what counts, not this device's copy.** A change of line reads the record from the vault first, and a write that fails is an error the person sees. Storing a new title or summary keeps the lines that are on the file.
- **A file that is there and cannot be read is not an empty one.** (2026-12-23.) iCloud may not have downloaded it. Taken for empty, the next append would write over a whole month of the log, and filing would file again what the person took out. "Not there" counts only when it is certain (`readIfThereBlock`). So reading a log or a record before a write throws, nothing is filed or written until it can be read, and a change whose verdict does not land in the log is not made. The same goes for the lines and the sittings: while one of a project's cannot be read, nothing in that project is filed (without a line a sitting would lose it; without a sitting its answer would go to the one beside it).
- **A line is only taken away when no session leads to it**, by its own key or by the key of a line merged into it, in any project.
- **Having to fix something is the exception** (the owner, 2026-12-23: "the need for fixes should be very minimal"). So what a person would have to clean up is refused at the door: a title close to a line that is there is not added unless `--why` names that line and says what sets the new one apart, and the same title given twice is one line.
- **A new line is made when it is claimed, and the claim names its key.** A claim that named a title would add the line again after a rename.
