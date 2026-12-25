import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getCachedSnapshot, loadAiActivity } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { listNativeAiSessions } from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sessionsUnderBlock, type StartedSessionBlock } from '@/services/lego_blocks/units/sessionsUnderBlock'

export interface SessionUnderBlock extends StartedSessionBlock {
  /** When something was last written to its transcript, ISO: its last sign of life, open or not. */
  lastActiveAt: string
}

/** A Claude Code session's own transcript, one folder down: what an agent inside it wrote lies deeper. */
const TRANSCRIPT = /^claude\/[^/]+\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/

/**
 * Transcripts a whole read left out, by when they were written then: one in which nobody said anything is no
 * session to the AI activity. Without this each look would read everything again for it, all night.
 */
const leftOut = new Map<string, number>()

/**
 * The sessions of this name, and everyone who was started under it since `since`, those that wrote
 * something since then. Null where this device cannot say. Transcripts are listed each time and read
 * again only when one is there that is not known yet, or was left out and has been written to since.
 */
export async function loadSessionsUnderOrch(lead: string, since: string): Promise<SessionUnderBlock[] | null> {
  const listed = await listNativeAiSessions()
  if (listed.length === 0) return null
  const from = Date.parse(since)
  const written = new Map<string, number>(listed.filter(({ mtime }) => mtime * 1000 >= from).flatMap((entry) => {
    const path = `${entry.source}/${entry.relPath}`
    return TRANSCRIPT.test(path) ? [[`native/${path}`, entry.mtime * 1000] as const] : []
  }))
  const transcriptOf = (session: ParsedSession) => session.path.split('#')[0]
  const known = getCachedSnapshot()?.sessions ?? []
  const unknownIn = (sessions: readonly ParsedSession[]) => {
    const paths = new Set(sessions.map(transcriptOf))
    return [...written].filter(([path]) => !paths.has(path))
  }
  const isNew = unknownIn(known).some(([path, at]) => leftOut.get(path) !== at)
  const sessions = isNew ? (await loadAiActivity(getVaultFS())).sessions : known
  // What it gave back unread, because it had read a moment ago, says nothing about them.
  if (sessions !== known) {
    // Not emptied: two looks from different moments must not make each other forget. Only what is a session now goes.
    for (const session of sessions) leftOut.delete(transcriptOf(session))
    for (const [path, at] of unknownIn(sessions)) leftOut.set(path, at)
  }

  const found = new Map<string, SessionUnderBlock>()
  for (const session of sessions) {
    const path = transcriptOf(session)
    const at = written.get(path)
    if (at === undefined) continue
    const before = found.get(path)
    found.set(path, {
      id: TRANSCRIPT.exec(path.replace(/^native\//, ''))![1],
      name: session.sessionName ?? before?.name ?? null,
      // Said once, at its beginning; a later sitting of it does not say it again.
      startedBy: session.spawnedBy ?? before?.startedBy ?? null,
      startedAt: before && before.startedAt < session.startedIso ? before.startedAt : session.startedIso,
      lastActiveAt: new Date(at).toISOString(),
    })
  }
  return sessionsUnderBlock(lead, since, [...found.values()])
}
