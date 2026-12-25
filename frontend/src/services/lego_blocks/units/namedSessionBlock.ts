import { isLiveBlock } from '@/services/lego_blocks/units/aiActivityLivenessBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

// An AI session as someone speaks of it: by the name it was given (`claude -n`,
// /rename). One name can cover several transcripts and many sittings: a session
// that was resumed, cleared or started again under the same name is still that
// session to the person. Pure: what it says is worked out from the sessions the
// AI-activity layer already parsed.

export interface NamedSessionSittingBlock {
  /** The sitting's path in the AI-activity layer; opens its transcript. */
  id: string
  /** From its stored summary. Null without one: a transcript has a single title, often from weeks ago, for all its sittings. */
  title: string | null
  startedAt: string
  endedAt: string
  promptCount: number
  /** Time at work in it, pauses cut short; 0 when not measured. */
  activeMs: number
}

export interface NamedSessionBlock {
  name: string
  /** The project key; show it with the project's label. */
  project: string
  model: string | null
  /** Something was written to its transcript in the last ten minutes. */
  isLive: boolean
  lastActiveAt: string
  /** Time at work over every sitting, pauses cut short; 0 when not measured. */
  activeMs: number
  /** What it last worked on, newest first. */
  sittings: NamedSessionSittingBlock[]
  /** Files it wrote, as the transcript has them, the latest sitting's first. */
  files: string[]
}

const endOf = (session: ParsedSession): string => session.endedIso || session.startedIso
/** A transcript's own path: its sittings add `#…` to it. */
const transcriptOf = (path: string): string => path.split('#')[0]

/** As a session signs what it posts, where a name is one word. */
const inOneWord = (name: string): string => name.trim().replace(/\s+/g, '-')

/**
 * The named sessions among `sessions`, by name. `writtenAt` gives when each
 * transcript file last changed (ms), which is newer than what was parsed.
 * One whose name has spaces is found by it in one word too, and is given under its own.
 */
export function namedSessionsBlock(
  names: readonly string[],
  sessions: readonly ParsedSession[],
  writtenAt: ReadonlyMap<string, number> = new Map(),
  now: number = Date.now(),
): Record<string, NamedSessionBlock> {
  const wanted = new Set(names)
  const byName = new Map<string, ParsedSession[]>()
  for (const session of sessions) {
    if (!session.sessionName || !(wanted.has(session.sessionName) || wanted.has(inOneWord(session.sessionName)))) continue
    byName.set(session.sessionName, [...(byName.get(session.sessionName) ?? []), session])
  }
  const found: Record<string, NamedSessionBlock> = {}
  for (const [name, own] of byName) {
    own.sort((a, b) => endOf(b).localeCompare(endOf(a)))
    const latest = own[0]
    const written = Math.max(0, ...own.map(session => writtenAt.get(transcriptOf(session.path)) ?? 0))
    const lastActiveAt = written > Date.parse(endOf(latest)) ? new Date(written).toISOString() : endOf(latest)
    found[name] = {
      name,
      project: latest.project,
      model: latest.model ?? null,
      isLive: isLiveBlock(lastActiveAt, now),
      lastActiveAt,
      activeMs: own.reduce((sum, session) => sum + (session.activeDurationMs ?? 0), 0),
      sittings: own.map(session => ({ id: session.path, title: null, startedAt: session.startedIso, endedAt: endOf(session), promptCount: session.userMsgCount, activeMs: session.activeDurationMs ?? 0 })),
      files: [...new Set(own.flatMap(session => session.touchedPaths ?? []))],
    }
  }
  return found
}

/** The sitting under way at a moment, or the last one begun before it. Sittings come newest first. */
export function sittingAtBlock(session: NamedSessionBlock, at: string): NamedSessionSittingBlock | null {
  return session.sittings.find(sitting => sitting.startedAt <= at) ?? session.sittings[session.sittings.length - 1] ?? null
}
