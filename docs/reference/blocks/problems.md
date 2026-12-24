# The error log and crash reports

For a session: after a ship, look at the newest files in `~/Library/Logs/Thinking Space/` (a renamed
copy has a folder of its own name). `errors-<day>.txt` holds each different error of that day once,
`crash-<time>-<kind>.txt` one thing that stopped. The person sees the same in Settings, About,
Problems, and by Tools, Show Error Log in Finder.

What may stand in them is a contract: [vault-and-files.md](../../contracts/security/vault-and-files.md), "The error log".
Desktop only. The web app, iPhone and iPad keep no log.

| Part | File |
|---|---|
| what is blanked, and how a text is cut | `electron/src/lego_blocks/problemTextBlock.ts` |
| the files: counting, crash reports, clearing | `electron/src/lego_blocks/problemStoreBlock.ts` |
| how the last run ended | `electron/src/lego_blocks/lastRunBlock.ts` |
| listening, in main | `electron/src/lego_blocks/problemsBlock.ts` |
| the page's own telling | `src/services/lego_blocks/units/tellMainOfErrorBlock.ts` |
| Settings, and the quiet line | `ProblemsSettingsBlock.tsx`, `ClosedUnexpectedlyBlock.tsx` |

## Why it is shaped this way

- **One error comes twice.** The console says "Uncaught TypeError: …" without where it was; the page
  then tells the same error with its stack, as a debug line of its console. Said within a second by the
  two, it counts once. The debug line goes round the app's own console filter (`rawConsoleDebugBlock`).
- **How the last run ended is written, not counted**, when nothing was wrong (the app was replaced, the
  Mac restarted). A day that holds nothing else is left out of Settings.
- **Excalidraw's spare fonts are taken out of the build** (`drawingFontsPlugin.ts`). It names a foreign
  site for each of its 230 font files; the app refuses it, and one drawing wrote 230 errors.
- **A repeated error is a count.** The day's file is written whole from memory, a second after
  something new, then less and less often (up to a minute) while only counts go up. There is no
  repeating timer. After 500 different errors in a day the rest are counted, not written.
- **A failure to write is said to nobody.** Saying it would be an error about the error log.
- **A web card or site that stops** is one line without its address.

## What is called a crash

The app marks its start in `last-run.json` and takes the mark away when it quits. A mark that is still
there at the next start is judged by what macOS saw:

| At the next start | Said to be | Report | Quiet line |
|---|---|---|---|
| macOS has a crash report for that very process (number and time) | closed unexpectedly | yes | yes, once |
| it was already quitting | a normal end | no | no |
| the Mac was started again since | ended with the Mac | a line in the log | no |
| another build stands in its place (a ship ends the app with `kill -9`) | replaced | a line in the log | no |
| none of these | stopped without closing | yes | no |

The last row is what cannot be told apart: Force Quit, `kill -9`, and macOS ending the app for
memory all leave the same trace, none. The report says so. A real crash looks like that too when macOS
wrote no report of it; it is looked for twice, at the start and 15 seconds later, because macOS takes a
moment. A crash followed by a ship is still found, because macOS's report is asked first.

The time of a stop without a trace is the last touch of the heartbeat file, so up to five minutes early.
Memory of a run that is gone is what it had when a window was last left or at the last heartbeat, or not known.

## When the app is heavy

With the heartbeat, every five minutes, main takes macOS's own count of its processes (`heavyWatchBlock.ts`). Over 800 MB in
all, or one page over 400, for ten minutes, is one line with the parts and the page in front, at most one an hour. It ends
with "Not an error.", so Settings does not list it. A moment's peak is no such line: drawing a new page takes up to 1 GB for
some seconds. What to do with one: [find-what-holds-memory.md](../../workflows/find-what-holds-memory.md).

Checked with `npm run look:app -- problems`, in a copy with a home of its own.
