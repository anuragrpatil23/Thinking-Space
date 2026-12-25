// Parses a Claude Code or Codex transcript (JSONL, from ~/.claude/projects or ~/.codex/sessions) into one
// ParsedSession per sitting. The lines go into a record (claudeTranscriptLineBlock, codexTranscriptLineBlock), the
// record is cut into sittings (transcriptSittingsBlock), and here each sitting becomes a row.

import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { autoInferProjectFromPathBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { claudeLinesBlock } from '@/services/lego_blocks/units/claudeTranscriptLineBlock'
import { codexLinesBlock } from '@/services/lego_blocks/units/codexTranscriptLineBlock'
import { emptyScan, ingestUserBody, isAutoCommit, isTelegram } from '@/services/lego_blocks/units/nativeAiUserMessageScanBlock'
import {
  claudeSpendSeriesForWindowBlock,
  codexLimitReadingsForWindowBlock,
} from '@/services/lego_blocks/units/sessionSpendSeriesBlock'
import { emptyTranscriptRecordBlock, type TranscriptEventBlock, type TranscriptRecordBlock } from '@/services/lego_blocks/units/transcriptRecordBlock'
import { actorOfTurnBlock, personSpokeBlock, transcriptSittingsBlock, type TranscriptSittingsBlock } from '@/services/lego_blocks/units/transcriptSittingsBlock'
import { claudeSpentBlock, codexSpentBlock } from '@/services/lego_blocks/units/transcriptSpendBlock'
import { writingRunsBlock } from '@/services/lego_blocks/units/wakingDayBlock'

export type NativeSource = 'claude' | 'codex'

interface ParseEnvelope {
  source: NativeSource
  /** Relative path under the source root (e.g. `2026/04/25/rollout-...jsonl`). */
  relPath: string
  /** File mtime in unix seconds. */
  mtime: number
  /** File contents (full JSONL). */
  text: string
  /** The user's older launch phrasings that mark a session as spawned (see
   *  `isSpawnedKickoffBlock`). The `[spawned-by:` tag needs no entry here. */
  spawnKickoffPatterns?: readonly string[]
}
type FileBlock = Omit<ParseEnvelope, 'text'>

const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
const isoOf = (ms: number) => new Date(ms).toISOString()

/** The transcript's sittings, a row each: `path`, `path#w1`, `path#w2`… Empty when it has no recognisable events. */
export function parseNativeAiSession(env: ParseEnvelope): ParsedSession[] {
  const parse = startNativeAiSessionParseBlock(env)
  for (const raw of env.text.split('\n')) parse.line(raw)
  return parse.finish()
}

/**
 * The same parse, fed a line at a time, so a transcript never has to be held whole: `line` takes each
 * line of the file in order (as `text.split('\n')` gives them), `finish` returns what `parseNativeAiSession`
 * would for the text so far, and more lines may follow it. Fed the same lines, it gives the same answer.
 *
 * ⚠ The rows are cached against the file's time, which says nothing about this code. Changing anything they hold
 * needs a new CACHE_VERSION in `aiActivityCacheBlock`, or every cached row stays as it was.
 */
export function startNativeAiSessionParseBlock(env: FileBlock): { line: (raw: string) => void; finish: () => ParsedSession[] } {
  const record = emptyTranscriptRecordBlock()
  const take = env.source === 'claude' ? claudeLinesBlock(record) : codexLinesBlock(record)
  return {
    line(raw) {
      if (!raw) return
      let event: Record<string, unknown>
      try {
        event = JSON.parse(raw) as Record<string, unknown>
      } catch {
        return
      }
      take(event)
    },
    finish() {
      record.sessionId ||= UUID_RE.exec(env.relPath.split('/').pop() ?? '')?.[1] ?? ''
      if (!record.sessionId || record.events.length === 0) return []
      const cut = transcriptSittingsBlock(record, env.spawnKickoffPatterns)
      return cut.sittings.map((_, index) => rowOf(env, record, cut, index))
    },
  }
}

/** The longest a pause counts as work. A sitting has no silence of an hour, but one of 40 minutes in it is still
 *  mostly something else, and the density line asks how much was done, not how long the window was open. */
const ACTIVE_GAP_CAP_MS = 5 * 60_000

const activeDurationOf = (sitting: TranscriptEventBlock[]): number =>
  sitting.reduce((sum, turn, i) => (i === 0 ? 0 : sum + Math.min(turn.ts - sitting[i - 1].ts, ACTIVE_GAP_CAP_MS)), 0)

/** What the user messages say: how many there were, what it was about, and whose work it was. */
function whatWasSaid(sitting: TranscriptEventBlock[], cwd: string) {
  const scan = emptyScan()
  const bodies = sitting.filter(turn => turn.isUser)
  // A compaction summary counts as a message, but its first line is never what the sitting was about.
  for (const { body, flags } of bodies) ingestUserBody(scan, body, !flags?.isCompactSummary)
  const some = (test: (body: string) => boolean) => bodies.some(({ body }) => test(body))
  const project = some(isAutoCommit) ? '[auto-commit]'
    : some(isTelegram) ? '[telegram]'
      : (cwd && autoInferProjectFromPathBlock(cwd)) || '<unknown>'
  return { scan, project, hadClear: some(body => /<command-name>\/clear<\/command-name>/.test(body)) }
}

function rowOf(env: FileBlock, record: TranscriptRecordBlock, cut: TranscriptSittingsBlock, index: number): ParsedSession {
  const sitting = cut.sittings[index]
  const isFirst = index === 0
  const isClaude = env.source === 'claude'
  const start = sitting[0].ts
  const end = sitting[sitting.length - 1].ts
  // What comes after a sitting and before the next belongs to the one it follows: Codex counts its tokens after a turn
  // is over, and a heartbeat after your last message is that sitting's aftermath. What came before the first is its own.
  const until = cut.sittings[index + 1]?.[0].ts ?? Infinity
  const from = isFirst ? -Infinity : start
  const { scan, project, hadClear } = whatWasSaid(sitting, record.cwd)
  const isAgent = actorOfTurnBlock(sitting[0]) === 'agent'
  const { tokens, tokensByModel } = (isClaude ? claudeSpentBlock : codexSpentBlock)(record.usage, from, until)
  const touchedPaths = [...new Set(record.fileEdits.filter(edit => edit.ts >= start && edit.ts <= end).map(edit => edit.path))]
  // Carried, not drawn: an automation that spends all night has to stay findable.
  const wakes = cut.automation.filter(turn => turn.isUser && turn.ts >= start && turn.ts < until)
  const automationIds = [...new Set(wakes.map(turn => turn.automationId).filter((id): id is string => !!id))]
  const said = writingRunsBlock(sitting.filter(personSpokeBlock).map(turn => turn.ts))
  const touches = record.touchTimes.filter(at => at >= from && at > cut.copiedUntil && at < until)
  const waits = isAgent ? cut.waits.filter(wait => wait.start >= from && wait.start < until) : []
  const sessionName = record.agentName ?? record.customTitle

  // The fields below the first group are written only when they have something to say.
  return {
    // A way back to the file, never an address: `#w2` is a position.
    path: `native/${env.source}/${env.relPath}${isFirst ? '' : `#w${index}`}`,
    source: isClaude ? 'claude-code' : 'codex',
    startedIso: isoOf(start),
    endedIso: isoOf(end),
    project,
    cwd: record.cwd || undefined,
    userMsgCount: scan.count,
    topic: record.aiTitle || scan.substantiveTopic || scan.fallbackTopic || '(no user message)',
    ...(isClaude ? { aiTitle: record.aiTitle } : {}),
    hadClear,
    mtime: env.mtime,
    tokens,
    tokensByModel,
    model: record.model,
    sessionId: sittingIdOf(record, sitting[0], isFirst),
    touchedPaths: touchedPaths.length > 0 ? touchedPaths : undefined,
    activeDurationMs: activeDurationOf(sitting),
    automationTurns: wakes.length > 0 ? wakes.length : undefined,
    automationIds: automationIds.length > 0 ? automationIds : undefined,
    limitReadings: isClaude ? undefined : codexLimitReadingsForWindowBlock(record.limitReadings, start, until),
    ...(isClaude ? {} : { isCountedThrough: true as const }),
    // Claude's counterpart: with it a desktop sitting, which has no status line, takes its share of the meters.
    spendSeries: isClaude ? claudeSpendSeriesForWindowBlock(record.usage, start, until) : undefined,
    ...(isAgent ? { actor: 'agent' as const } : {}),
    ...(said.length > 0 ? { said } : {}),
    ...(cut.isSpawned ? { spawned: true } : {}),
    ...(sessionName ? { sessionName } : {}),
    ...(isAgent && cut.spawnedBy && cut.spawnedBy !== 'unknown' ? { spawnedBy: cut.spawnedBy } : {}),
    // Lets the cache tell, without the transcript, whether other launch patterns would decide otherwise about this file.
    // Claude only: Codex has no way of saying who launched it.
    ...(isFirst && isClaude ? { openingPrompt: cut.openingPrompt } : {}),
    ...(touches.length > 0 ? { touchIsos: touches.map(isoOf) } : {}),
    ...(waits.length > 0 ? { waits: waits.map(wait => ({ startIso: isoOf(wait.start), endIso: isoOf(wait.end), label: wait.label })) } : {}),
    ...(isAgent && wakes.length > 0 ? { wakeIsos: wakes.map(turn => isoOf(turn.ts)) } : {}),
  }
}

/**
 * A sitting is named by the message it starts with, never by its rank: digests and what a person filed are stored under
 * this name, and a rank would slide onto another sitting when the cutting changes or the file loses events. Codex gives
 * its events no id, so there it is the first one's time.
 *
 * The first sitting keeps the bare session id: a mirrored copy in the vault has only that, and is matched by it. Not in
 * a fork, where the bare id names the copy it opened with, and a record stored under it is about that.
 */
function sittingIdOf(record: TranscriptRecordBlock, first: TranscriptEventBlock, isFirst: boolean): string {
  const id = record.sessionId.toLowerCase()
  return isFirst && record.copiedEvents === 0 ? id : `${id}::${first.uid ?? String(first.ts)}`
}

/** Extract the session id from a ParsedSession. Prefers the explicit
 *  `sessionId` field (full UUID extracted at parse time); falls back to path-
 *  based heuristics for older cached entries. */
export function sessionIdOf(session: ParsedSession): string {
  if (session.sessionId) return session.sessionId
  const base = session.path.split('/').pop() ?? session.path
  // Native: <uuid>.jsonl or rollout-...-<uuid>.jsonl
  const uuid = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(base)
  if (uuid) return uuid[1].toLowerCase()
  // Vault: <date>_<8-hex>.md  → return the 8-hex (will be matched against the
  // first 8 chars of any native UUID during dedup).
  const short = /_(\b[0-9a-f]{8}\b)\.(md|txt)$/i.exec(base)
  if (short) return short[1].toLowerCase()
  return session.path
}

/** A sitting's own id is `<session>` or `<session>::<anchor>`: this is the session's. */
export function baseSessionIdBlock(session: ParsedSession): string {
  return sessionIdOf(session).split('::', 1)[0].toLowerCase()
}
