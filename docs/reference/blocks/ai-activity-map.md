# AI activity: from transcript to screen

Part of the [key blocks reference](README.md). **Open when:** you need to know which file owns a step between a raw AI session and what AI Activity, the organizer or its list of unfiled sessions shows.

This is the map. Why each piece is shaped as it is: [ai-activity.md](ai-activity.md). The rules: [DERIVATION.md](../../contracts/DERIVATION.md) and [ASSIGNMENT.md](../../contracts/ASSIGNMENT.md).

Paths are under `frontend/src/` unless they start with `electron/`.

## The road

```
~/.claude, ~/.codex transcripts          vault: ai-activity/raw-sessions/*.md     in-app reading,
        │  electron (desktop only)                │                                memorizing, manual log
        ▼                                         ▼                                      │
nativeAiSessionParserBlock               aiActivityParserBlock                           │
        └──────────────► ParsedSession[] ◄────────┴──────────────────────────────────────┘
                              │  aiActivityCacheBlock: loadAiActivity()
                 ┌────────────┴─────────────┐
                 ▼                          ▼
   useAiActivityBlock (what is on     deriveCanonicalChainsOrch
   screen, filtered)                  (everything, unfiltered)
                 │                          │
   panel: heatmap, trend,             session transcripts beside it
   totals, day table
                 │ a row asks for its title
                 ▼
   session digest ─► chain digest ─► range summary        (model calls, kept on disk)
        │
        ▼ the stored digests, never the transcripts
   a session's own claim ─► filed by itself ─► undertaking on the digest ─► organizer
```

The type everything shares is `ParsedSession`, in `services/lego_blocks/units/aiActivityParserBlock.ts`. One transcript can give several: a gap of more than an hour, or a change in who is asking, starts a new one. Each is a **sitting**, and "session" in the code mostly means that.

## Step by step

| Step | File | What to know |
|---|---|---|
| List and read transcripts | `electron/src/lego_blocks/nativeAiSessionsBlock.ts` | Read only, inside the two configured roots. The renderer gets paths relative to a root, never absolute ones |
| The renderer's side of that | `services/lego_blocks/integrations/nativeAiSessionsBlock.ts` | Same file name, other side of the bridge. Returns an empty list on iPhone and web |
| Transcript → sittings | `services/lego_blocks/units/nativeAiSessionParserBlock.ts` | The way in, line by line, and the row each sitting becomes |
| … what a line says | `units/claudeTranscriptLineBlock.ts`, `units/codexTranscriptLineBlock.ts` | One for each program; both write into the record of `units/transcriptRecordBlock.ts` |
| … where a sitting ends | `units/transcriptSittingsBlock.ts` | Over the whole stream. Who asked for each turn is decided in `sessionAuthorshipBlock` |
| … what a sitting spent | `units/transcriptSpendBlock.ts` | In all and by model |
| Subagents' spend → their session's sitting | `services/lego_blocks/units/aiActivitySubagentRowsBlock.ts` | Run on load, after the parse cache, so the cache keeps every file's own rows |
| Saved markdown → sittings | `services/lego_blocks/units/aiActivityParserBlock.ts` | Saved sessions and ChatGPT or Grok exports. Which folders: `aiActivitySourcesBlock` |
| Put all sources together | `services/lego_blocks/integrations/aiActivityCacheBlock.ts` | `loadAiActivity` is the only way in. Also adds sessions rebuilt from Claude's prompt log, when the transcript is gone, and drops duplicates. Reading the files is `aiActivityGatherBlock`, one record a session `units/aiActivityOneRecordBlock` |
| Project names | `units/aiActivityMappingBlock.ts`, the project registry | Applied when read, never stored. A rename or a merge needs no new parse |
| Sittings → chains | `buildChains` in `aiActivityParserBlock.ts` | Groups by project and time, never by topic. Change it only against `tests/aiActivityBuildChains.test.ts` |
| Filters and totals for the screen | `components/lego_blocks/hooks/shared/useAiActivityBlock.ts` | Source, whose time, range (`useAiActivityFiltersBlock`), over the sessions `useAiActivitySessionsBlock` keeps current; then per day and per project (`aiActivityFiguresBlock`, pure) |
| A title and summary per sitting | `services/orchestrators/aiActivitySessionDigestOrch.ts` | The only layer that gives a transcript to a model |
| A title per chain | `services/orchestrators/aiActivityChainDigestOrch.ts` | Made from the digests. One sitting passes straight through. Not filed as a chain |
| A summary per project and range | `services/orchestrators/aiActivityRangeSummaryOrch.ts` | Made from the chains. Behind "What you worked on" |
| Reading any of these records | `services/lego_blocks/integrations/readOnceBlock.ts` | Digests, lines, sections and the two filing logs. Each file is read again only when its time or size changed; a store that writes one says `forget`. A file that is there and cannot be read is said (`unread`, or an error for one file) and never taken for missing. The records are shared, so never change one in place. `tests/recordReadsWork.test.ts` counts the reads |
| What files a claim, and what a person undoes, takes back or merges | `services/orchestrators/sessionFilingOrch.ts`; which claim speaks for which sitting is `units/sessionFilingBlock.ts`, and a session's answer comes in by `assignmentRecordOrch.ts` | A claim is filed when the sitting's digest is there, however late |
| What still needs a home | `services/orchestrators/assignmentQueueOrch.ts` | Lists stored digests with no undertaking, with the proposals for them |
| Undertakings and sections | `services/orchestrators/aiActivityUndertakingOrch.ts` | One undertaking with its sessions, and every change to one: the `thinkspc` command, and the owner's private tab |

## Where each layer is kept

| What | Where | Can it be rebuilt? |
|---|---|---|
| Parsed sittings | memory; IndexedDB on the device; `.thinking-space/ai-activity-cache/`, one file a month | Yes, on the Mac that has the transcripts |
| Session digests | the intelligence cache, and `ai-activity/sessions/<project>/<session>.md` | Yes, for money: a model call each. **Not** the `undertaking` line in it, which a person set |
| Range summaries | the same cache, and `ai-activity/ranges/` | Yes, for money |
| Proposals and verdicts | `ai-activity/proposals/`, `ai-activity/assignment-log/` | No. Added to, never rewritten |
| Undertakings and sections | `ai-activity/thinking-organizer/<project>/` | No |
| Tasks | `<project root>/thinking-organizer/` | No. Written by hand |

## What catches people out

- **Only the Mac can read transcripts, so only it writes the parse cache.** Other devices show what it wrote. They carry rows they cannot check through unchanged, because dropping them would delete them for everyone.
- **There are two chain lists and they are for different things.** The hook's chains change with the filters on screen. Anything that stores or joins uses `deriveCanonicalChainsOrch`.
- **Filing sees digests, not sessions.** A sitting with no stored digest is not filed yet, nor counted as unfiled. Digests are made when a row or a range summary asks for one, and only if AI titles are on, the sitting has ended, and the machine is on wall power. The plain title shown meanwhile is not stored.
- **Filing and the organizer read digests from the vault only**, so that they see what another device wrote. Copying digests into the vault is a setting. With it off, AI Activity still shows titles from the cache while nothing is filed.
- **An automatic run never replaces a digest.** A stale one is shown and marked. Only a person pressing regenerate pays for a new one.
- **If you change code that makes a stored value, old values stay** until you move the right lever: `CACHE_VERSION` for the parser, `promptVersion` for a prompt. The table is in DERIVATION.md. When only a few rows lack a new field, test for that field in `performLoad`, as `limitReadings` and `aiTitle` do, instead of parsing every transcript again.
- **A very large transcript can exhaust memory.** Read through `runNativeSessionReads`, which takes big ones one at a time, or ask for a time range with `readNativeAiSessionBetween`. Digests are also made one at a time.
- **The dots in the explorer are a separate, shorter road.** `sessionTelemetryOrch` reads the last 12 hours of transcripts itself, and does not wait for `loadAiActivity`.

## On screen

All in `components/lego_blocks/`.

| What you see | File |
|---|---|
| The AI Activity card or page: its filters and its four views | `integrations/AiActivityPanelBlock.tsx`; the calendar's own menu `hooks/shared/useAiActivityHeatmapMenuBlock.ts` |
| The days picked and the sittings in them; what docks below a view for them; Plan usage in the panel | `hooks/shared/useAiActivityDrillBlock.ts`; `integrations/AiActivityDrillDetailBlock.tsx`; `integrations/AiActivityPlanUsageBlock.tsx` |
| Its three filters: whose time, which source, which days | `integrations/AiActivityFilterMenusBlock.tsx` |
| The calendar and day strip | `units/AiActivityHeatmapBlock.tsx`; one day `AiActivityHeatmapDayBlock.tsx`, its rings `WorkMixRingsBlock.tsx`, the line below `AiActivityHeatmapReadoutBlock.tsx`; which days, how strong and how large: `services/lego_blocks/units/aiActivityHeatmapBlock.ts` |
| One day on a clock, and time per project under it | `units/AiActivityDayTimelineBlock.tsx` (its pills and rows: `services/lego_blocks/units/aiActivityDayTimelineBlock.ts`), `units/AiActivityDrillProjectTotalsBlock.tsx` |
| The table of sittings. Each row asks for its own title, through `useChainDigestBlock` | `integrations/AiActivityDayTableBlock.tsx`; one row `AiActivitySittingRowBlock.tsx`, what a press opens below it `AiActivitySittingDetailBlock.tsx` |
| Trend, Totals | `integrations/AiActivityTrendSectionBlock.tsx`, `units/AiActivityAggregateBlock.tsx` (its table `AiActivityPeriodTableBlock.tsx`, its graph `AiActivityPeriodGraphBlock.tsx`). Their bars and the plan's are the kit's `ScienceChartBlock`; the calendar and Time of day are not amounts on an axis and stay their own |
| Plan limits | `integrations/AiPlanUsageSectionBlock.tsx`, explained in [ai-plan-usage.md](ai-plan-usage.md) |
| The transcript of a row | `integrations/ChainTranscriptSlideOverBlock.tsx` (loading: `useChainTranscriptBlock`; finding words: `useTranscriptSearchBlock`; one session: `units/TranscriptSessionBlock.tsx`) |
| The phone Home tile | `integrations/AiActivityHomeTileBlock.tsx` |
| "What you worked on" | `integrations/ThisWeekDigestBlock.tsx`, its weeks and sets in `weekDigestWindowsBlock`, its figures in `weekDigestSectionBlock`, rows in `ProjectWorkRowBlock.tsx`. The total, a project, its lines, its themes and its day squares count time by one rule (`workedSpansBlock`: the sittings, overlaps once) and days by `wakingDayBlock`, so none is longer than what it is part of; lines at the same time can add up to more, and the card says so |
| What is unfiled, and what was suggested for it | `services/orchestrators/assignmentQueueOrch.ts`; `thinkspc ai_activity.assignment.queue` shows it. The owner's private tab (So Far) only counts it |
| Undertakings | `services/orchestrators/aiActivityUndertakingOrch.ts`; screens in the same private tab |
