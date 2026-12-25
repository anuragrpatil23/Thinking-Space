import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getCachedSnapshot, loadAiActivity } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { getProjectSessionDigestBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { listNativeAiSessions } from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { sessionRootBlock } from '@/services/lego_blocks/units/assignmentSweepBlock'
import { namedSessionsBlock, type NamedSessionBlock } from '@/services/lego_blocks/units/namedSessionBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

// AI sessions looked up by the name they were given, with what the AI-activity
// layer knows of them. Reads only: a summary is shown when one is already
// stored and is never asked for here, so looking costs no model run
// (docs/contracts/DERIVATION.md).

export interface NamedSessionInfoBlock extends NamedSessionBlock {
  projectLabel: string
  /** The newest stored summary, in markdown, and the sitting it is of, which can be days old; null when none was made. */
  latestSummary: { title: string; text: string; at: string } | null
}

/** How many of the newest sittings have their stored summaries read. */
const READ_SITTINGS = 40
/** What a summary of a sitting with nothing in it is called; it says nothing about the session. */
const EMPTY_TITLE = /^\(empty session\)$/i

const fromVault = (path: string): string => {
  const root = (getStoredVaultRoot() ?? '').replace(/\/+$/, '')
  return root && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path
}

let _times = new Map<string, number>()

/** When each transcript last changed, by the path the parsed sessions carry. As last known while they cannot be listed. */
async function transcriptTimes(): Promise<Map<string, number>> {
  const listed = await listNativeAiSessions().catch(() => null)
  if (listed) _times = new Map(listed.map(entry => [`native/${entry.source}/${entry.relPath}`, entry.mtime * 1000]))
  return _times
}

async function withDigests(found: NamedSessionBlock, sessions: Map<string, ParsedSession>): Promise<NamedSessionInfoBlock> {
  const digests = await Promise.all(found.sittings.slice(0, READ_SITTINGS).map(async (sitting) => {
    const session = sessions.get(sitting.id)
    const digest = session ? await getProjectSessionDigestBlock(session.project, sessionIdOf(session)).catch(() => null) : null
    return digest?.title && !EMPTY_TITLE.test(digest.title) ? digest : null
  }))
  const newest = digests.find(digest => digest !== null) ?? null
  return {
    ...found,
    projectLabel: projectLabelBlock(found.project),
    latestSummary: newest && { title: newest.title, text: newest.summary.trim(), at: newest.startedIso },
    sittings: found.sittings.map((sitting, index) => ({ ...sitting, title: digests[index]?.title ?? null })),
    files: found.files.map(fromVault),
  }
}

/** Everything known of the sessions with these names. A name nobody here used is simply absent. */
export async function loadNamedSessionsOrch(names: readonly string[]): Promise<Record<string, NamedSessionInfoBlock>> {
  if (names.length === 0) return {}
  const [{ sessions }, times] = await Promise.all([loadAiActivity(getVaultFS()), transcriptTimes()])
  const byPath = new Map(sessions.map(session => [session.path, session]))
  const found = await Promise.all(Object.values(namedSessionsBlock(names, sessions, times)).map(session => withDigests(session, byPath)))
  return Object.fromEntries(found.map(session => [session.name, session]))
}

/** Only who is at work right now: file times, no transcript read. Cheap enough to ask each minute. */
export async function refreshNamedSessionsOrch(current: Record<string, NamedSessionInfoBlock>): Promise<Record<string, NamedSessionInfoBlock>> {
  const snapshot = getCachedSnapshot()
  if (!snapshot) return current
  const now = namedSessionsBlock(Object.keys(current), snapshot.sessions, await transcriptTimes())
  return Object.fromEntries(Object.entries(current).map(([name, session]) => [
    name, now[name] ? { ...session, isLive: now[name].isLive, lastActiveAt: now[name].lastActiveAt } : session,
  ]))
}

export interface SessionSummaryBlock {
  title: string
  summary: string
  startedIso: string
  activeMs: number
  /** Its Claude Code id, to resume it; null for one from elsewhere. */
  claudeId: string | null
}

/** The stored title and summary of one sitting, by the path it was read from or its id in the stored records; null when none was made. */
export async function sessionSummaryOrch(id: string): Promise<SessionSummaryBlock | null> {
  const { sessions } = await loadAiActivity(getVaultFS())
  const session = sessions.find(entry => entry.path === id || sessionIdOf(entry) === id)
  const digest = session ? await getProjectSessionDigestBlock(session.project, sessionIdOf(session)) : null
  if (!session || !digest?.title || EMPTY_TITLE.test(digest.title)) return null
  return { title: digest.title, summary: digest.summary.trim(), startedIso: digest.startedIso, activeMs: session.activeDurationMs ?? 0, claudeId: session.source === 'claude-code' ? sessionRootBlock(sessionIdOf(session)) : null }
}

/**
 * Sittings in the shape the transcript panel reads, as one, the earliest first. Each is named by
 * the path it was read from or by its id in the stored records. Null when none is known any more.
 */
export function sittingsChainOrch(ids: readonly string[], topic?: string): ActivityChain | null {
  const wanted = new Set(ids)
  const sessions = (getCachedSnapshot()?.sessions ?? [])
    .filter(session => wanted.has(session.path) || wanted.has(sessionIdOf(session)))
    .sort((a, b) => a.startedIso.localeCompare(b.startedIso))
  const [first] = sessions
  if (!first) return null
  // Two sessions work at once: the one that began last need not be the one that ended last
  const endedIso = sessions.reduce((latest, session) => { const end = session.endedIso || session.startedIso; return end > latest ? end : latest }, first.startedIso)
  return {
    key: `${first.project}::${sessions.map(({ path }) => path).join(' ')}`,
    project: first.project,
    source: first.source,
    startedIso: first.startedIso,
    endedIso,
    msgCount: sessions.reduce((sum, { userMsgCount }) => sum + userMsgCount, 0),
    topic: topic ?? first.topic,
    sessions,
    touchedPaths: [...new Set(sessions.flatMap(({ touchedPaths }) => touchedPaths ?? []))],
    activeDurationMs: sessions.reduce((sum, { activeDurationMs }) => sum + (activeDurationMs ?? 0), 0),
  }
}
