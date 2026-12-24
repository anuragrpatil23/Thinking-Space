# Derivation Contract (Enforced)

The AI-activity / Thinking-Organizer stack is strata: raw sessions → **session digests** → chain views → ranges → undertakings. Each layer is a pure function of the one below it, plus a tiny set of durable human inputs (a session's `undertaking`; an undertaking's `head`, `tags`, `section`, `grew_out_of`). Everything else is derived and must be reconstructible from stratum 1.

Each line is a rule. How each was learned: [DERIVATION-WHY.md](../history/DERIVATION-WHY.md).

## Names and addresses

- **Derived data is never identity or an address.** File a record under something that is not derived (a session id). Hardening an address? The record is at the wrong altitude.
- **An address is whatever is already on disk.** Refuse only what makes it ambiguous; one that fails is emptied, never rewritten. Path evidence outranks name evidence.
- **A name is a label; the key is the address.** Read `projectLabelBlock(key)` only where text is drawn.
- **A position is not an identity.** A window is named for the first event it contains, never for its rank.
- **Assign at the altitude the transcript distinguishes:** to the session, never to a chain.

## Stored copies and freshness

- **Only the bottom layer reads raw material**, one model call per sitting; everything above composes.
- **A hash over inputs cannot see a change in the code.** Changed code that produces a stored value? Name the lever before you commit: `CACHE_VERSION`, `promptVersion` or `inputHash` (table below).
- **Prefer the narrowest lever that provably moves for every affected record.**
- **Keep model-derived and mechanical fields apart.** Mechanical ones are never gated behind the model hash.
- **Don't guard a copy, stop trusting it.** A reader that can recompute a value must, and ignores what is stored.
- **Persist a derived value only to move it where it cannot be derived**, and read it last, as a fallback.
- **Every read path reaches the repair;** better, there is nothing to repair.
- **A record has two stores**, vault mirror and cache sidecar. Before calling a schema change free, open one record from each.
- **An automatic run may create a derived record; only a human may replace one.** A stale record is served and flagged; `refresh: true` is a person's click. A range's summary is written once its sessions were quiet for half an hour.
- **Never write derived data back** into raw files, nor an undertaking's tail into its record.

## Honesty

- **Absence is not evidence.** Absent means "nothing better to offer", never zero, and never overwrites a stored value. Do not explain a missing value you did not measure.
- **A derived layer fails loudly**, never with a plausible, lesser result left unmarked.
- **Verify that the input is present**, not only that the code for it exists: walk the whole edge, both ends.
- **Green tests are not evidence that a pipeline ran.** Drive the surface and read the output, or say that you have not.

## Where it is done

- **Canonical derivation belongs in services** (`deriveCanonicalChainsOrch`, every session, unfiltered), never in a component memo.
- **`buildChains` is the seam.** Change it only against its characterization suite, the failing test first. "Idle" is one constant, the grouping one generic.
- **Hooks capture; the app derives.**
- **The AI write boundary is hard.** AI writes titles, summaries, bodies, `proposedTags` and what a session was for. A human writes `head` (AI only into an empty one), `tags`, an existing line's `section`, `grew_out_of` and every correction, which is never filed over. A human field is never written through the path that regenerates derived ones.

## Whose time, and how much

- **Authorship is read, never assumed, and changes only when someone speaks;** everything else inherits. Only a non-empty, non-system user body sets it.
- **Automation-only windows are not drawn, but their wakes are kept** on the surviving session. One block classifies authorship.
- **Whose time it is follows who asked**, and no window, chain or duration mixes the person's and an agent's.
- **An approval is a touch, a wait is a wait:** neither is counted as time.
- **A message counts once, in the session where it was said.** A fork's copied events count nowhere; a subagent's spend goes to the sitting that started it, its hours nowhere.
- **Hours come from sittings, never from a chain's span.**
- **A session's project is the folder it started in.**
- **A day runs from waking up to the next waking up** (`wakingDayBlock`, details below). No surface cuts days of its own.

## Why, and the details

The rules that need more than a line at work.

- **A freshness check over inputs cannot catch a change in the deriving code, and each layer has its own lever.** (Learned repeatedly; three times on 2026-08-14 alone, which is why it is stated this way now.) The original form of this rule was narrower — `computeChainInputHashBlock` hashed the title/summary inputs but not the file pointers the digest also stored, so 460 records matched their own hash forever and the fast path kept returning them empty. True, and not the general case.

  The general case is that a derived record goes stale either because its *input* changed or because the *code that derived it* changed, and a hash over inputs only ever sees the first. This stack has three levers and each covers exactly one layer:

  | lever | in | bump when |
  |---|---|---|
  | `CACHE_VERSION` | `aiActivityCacheBlock` | the parser's output shape changes |
  | `promptVersion` | a contract | the prompt, or what is fed to it, changes |
  | `inputHash` | a record | a persisted field is added |

  All three were missed in one afternoon. Clipping a transcript to its window changed what the model saw without touching message count, window bounds or mtime — `promptVersion` was the only thing that could say so. Anchoring window ids to their first event changed what the *parser emitted*, and shipped completely inert because transcripts hadn't changed and nothing re-parsed; the user found it, not the tests. Then the same parser change needed the same bump again a commit later. Every entry in `CACHE_VERSION`'s own history (v12, v13, v15, v16, v18, v19, v20) is this lesson learned once more. **If you changed code that produces a stored value, name the lever before you commit.**

- **`buildChains` is the seam; change it only against its characterization suite.** What counts as one logical session decides chain keys, digest addresses, undertaking membership and every duration in the UI — and it had no tests at all, which is how it was quietly changed three times, each time breaking something downstream that nobody connected back to it. `tests/aiActivityBuildChains.test.ts` pins the rules that are *correct*: group by project and time and never by topic, split on a `/clear` or an overlap, measure the gap from the chain's latest end (start-to-start for zero-length vault rows), sum aggregates, keep absence distinguishable from zero. Add the desired behaviour as a failing test first, then change the algorithm, then prove the rest still passes. Related: the idle threshold is one exported constant (`IDLE_GAP_MS`), used both to window a JSONL file and to chain sessions — two copies of "what counts as idle" can disagree, and a file that splits into windows which immediately re-merge into one chain is invisible in the UI. The grouping itself is likewise one generic (`groupChainableBlock` over `{project, startedIso, endedIso, hadClear, chainSortKey}`) with two adapters, live transcripts and stored digests, pinned equal by `tests/aiActivitySessionDigestGrouping.test.ts`. That equality is load-bearing: it is what lets a device with no access to `~/.claude` re-derive the same sittings from records alone, and therefore what makes a chain-shaped transport file — whose address would have to be derived from the grouping — unnecessary.

- **The AI write boundary is hard.** AI may write session titles/summaries, composed chain and range bodies, `proposedTags`, and what a session was for: its claim, the `undertaking` that is filed from it, and a new line, marked until the person has seen it ([ASSIGNMENT.md](ASSIGNMENT.md), changed 2026-12-22). A human writes `head` (AI only into an empty one), `tags`, `section` of a line that is there, `grew_out_of`, and every correction; a correction is never filed over. Corollary learned when assignment moved to the session: a human field must not be written through the path that regenerates derived ones — `patchSessionUndertakingBlock` bypasses the vault-mirror preference deliberately, because that setting governs copies that can be rebuilt and an assignment cannot. AI never writes `tags` — `proposedTags` exists precisely so a machine guess cannot become the real vocabulary by sitting in the field the app reads. Same shape as the renderer/main trust boundary in [SECURITY.md](SECURITY.md): a line, not a preference.

- **A message counts once, in the session where it was said.** (Learned 2026-12-23, by reckoning 30 days again from the raw transcripts.) A forked session's file opens with a copy of the session it left, under its own id, and both files were counted: one day read $678 for $521. Claude Code marks each copied response with the session that made it (`requestSessionId`), so the parser can tell from the file alone: events up to the last marked one are read for authorship and counted nowhere. A fork's own first sitting is named by its own first event, never by the bare session id, because a record stored under the bare id describes the copy. Not covered: forks made before Claude Code wrote the mark (two on the author's Mac).

  A subagent's file carries the session's id, so it is not a session: what it spent goes on the sitting that started it (`foldSubagentRowsBlock`), and whose time it is follows that sitting. Its hours are not added; what a subagent does after its session's last event is not counted as time.

- **Hours come from sittings, never from a chain's span.** (Same day. The themes of a range summary still had spans, added up, until 2026-12-25: one was longer than its project. Whatever reckons time takes `workedSpansBlock`, and a model is never asked for a sum: it names the sessions, the app adds.) A chain reaches over breaks of up to an hour and over the time an agent worked between two of the person's turns, so its start-to-end called both the person's time: over 29 days, 254 hours for 209. `mergedDurationMsBlock` merges the sittings.

- **A session's project is the folder it started in.** Every sitting of a session keeps it, also when the session later works in another folder (`cd`, a worktree).

- **A day runs from waking up to the next waking up.** (Anurag, 2026-12-23: "if the session was started on the night before its still the prev day. new days starts when i wake up".) One function says which day a moment belongs to, `wakingDayBlock`, and everything counted by day asks it: heatmap, totals, project rows, the opened day, Trend, cost, plan points, So Far. No surface cuts days of its own, and there is no midnight and no fixed hour in them.
  - *Waking up* is the end of a break of five hours or more between the person's own messages (never an agent's or a timer's). Where there are several, it is the one that ends nearest to 24 hours after the last waking. Length alone is wrong (an afternoon away was longer than the night before it) and so is the hour of the clock (a transcript does not say its time zone, and the person had moved by 11.5 hours). Right on all of the 29 days it was made from.
  - The day has the date of its waking up, in the time zone the device is in now. After a journey two wakings can fall on one date, which is then one longer day, or a date can have none.
  - A sitting is on the day it started in, with all of its time and cost, and so is what agents go on doing until the person wakes. Speaking again after five hours of silence starts a new sitting, so work picked up in the morning is the new day's, also in the same session. No chain holds two days.
  - A night without sleep starts no day. A nap under five hours starts none. After a day without a word the next message starts one. More than 36 hours after the last waking, or with no messages at all, a day starts at 06:00.
  - The latest day can still change: five hours away in the afternoon read as a night until the real night has been slept.
