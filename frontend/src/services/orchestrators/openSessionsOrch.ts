import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getCachedSnapshot, loadAiActivity } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { getProjectSessionDigestBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import type { ClaudeSessionStartInputBlock } from '@/services/lego_blocks/units/claudeSessionStartTypesBlock'
import type { ClaudeSessionLeftoversBlock, ClaudeSessionShownBlock, ClaudeSessionStartedBlock, ClaudeSessionStoredBlock, ClaudeSessionTabsAnswerBlock, LeftTabChoiceBlock, LeftTerminalTabBlock, OpenClaudeSessionBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
import { explainCanonicalProjectBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { projectLabelBlock, repositoryOfWorktreeBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

// The Claude Code sessions open on this Mac, each with its project and what it
// is about, as far as the AI-activity layer knows. The app's main process finds
// them and shows one by its id (docs/contracts/SECURITY.md); this only adds
// words to them, and never asks a model for any.

export interface OpenSessionBlock extends OpenClaudeSessionBlock {
  projectLabel: string
  /** What it worked on last, or what it was first asked; null when nothing is known yet. */
  about: string | null
}

/** An iTerm tab a session has left: it ended, and only an idle shell is there. */
export interface LeftSessionTabBlock extends LeftTerminalTabBlock {
  projectLabel: string
}

/** A session that is not open, found by searching. */
export interface ClosedSessionBlock {
  id: string
  /** The name it was given, or what it was asked first. */
  title: string
  projectLabel: string
  lastActiveAt: string
}

/** A session's own transcript: one folder down. What an agent inside it wrote lies deeper and cannot be resumed. */
const TRANSCRIPT = /^native\/claude\/[^/]+\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl(?:#.*)?$/
const FOUND_AT_MOST = 20

const endOf = (session: ParsedSession): string => session.endedIso || session.startedIso

/** By the load it was made from: a replaced load, some 15 MB, is not held by it. */
const indexed = new WeakMap<readonly ParsedSession[], Map<string, ParsedSession>>()

/** Each session's newest sitting, by session id. Worked out once for each load of the AI activity. */
function newestSittings(sessions: readonly ParsedSession[]): Map<string, ParsedSession> {
  const known = indexed.get(sessions)
  if (known) return known
  const byId = new Map<string, ParsedSession>()
  for (const session of sessions) {
    const id = TRANSCRIPT.exec(session.path)?.[1]
    if (!id) continue
    const newest = byId.get(id)
    if (!newest || endOf(newest) < endOf(session)) byId.set(id, session)
  }
  indexed.set(sessions, byId)
  return byId
}

/** Titles of stored summaries, by sitting: one is read once and does not change. */
const titles = new Map<string, string>()

async function aboutOf(sitting: ParsedSession | undefined): Promise<string | null> {
  if (!sitting) return null
  const known = titles.get(sitting.path)
  if (known) return known
  const digest = await getProjectSessionDigestBlock(sitting.project, sessionIdOf(sitting)).catch(() => null)
  const title = digest?.title && !/^\(empty session\)$/i.test(digest.title) ? digest.title : null
  if (title) titles.set(sitting.path, title)
  return title ?? (sitting.topic || null)
}

const nameOf = (folder: string): string => folder.split('/').filter(Boolean).pop() ?? folder

/** By the same rules as the rest of the AI activity. What is parsed of a
 *  session has only the name of its folder, and in a worktree that is the
 *  worktree's: one no rule claims counts as its repository. */
function projectOf(folder: string, sitting: ParsedSession | undefined, worktreeOf: string | null = null): string {
  const found = explainCanonicalProjectBlock(sitting?.project ?? nameOf(folder), sitting?.path ?? null, folder)
  const repository = worktreeOf ?? repositoryOfWorktreeBlock(folder)
  if (found.source !== 'detected' || !repository) return projectLabelBlock(found.canonical)
  return projectLabelBlock(explainCanonicalProjectBlock(nameOf(repository), null, repository).canonical)
}

async function ask<T>(question: ((api: NonNullable<typeof window.electronAPI>) => Promise<ClaudeSessionTabsAnswerBlock<T>> | undefined)): Promise<T> {
  const answer = window.electronAPI ? await question(window.electronAPI) : undefined
  if (!answer) throw new Error('Open sessions can be seen from the desktop app only.')
  if (!answer.ok) throw new Error(answer.message)
  return answer.value
}

export async function loadOpenSessionsOrch(): Promise<OpenSessionBlock[]> {
  const open = await ask(api => api.claudeSessionsList?.())
  // Whatever was parsed already: who is open is worth knowing before the whole activity has loaded.
  const sittings = newestSittings(getCachedSnapshot()?.sessions ?? [])
  return Promise.all(open.map(async session => ({
    ...session,
    projectLabel: projectOf(session.folder, sittings.get(session.id), session.worktreeOf),
    about: await aboutOf(sittings.get(session.id)),
  })))
}

/** Sessions on this Mac that are not open and have all these words in their name, first words or project; the latest first. */
export async function searchClosedSessionsOrch(query: string, open: ReadonlySet<string>): Promise<ClosedSessionBlock[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const { sessions } = await loadAiActivity(getVaultFS())
  return [...newestSittings(sessions)]
    .filter(([id, sitting]) => !open.has(id) && !sitting.reconstructed)
    .map(([id, sitting]) => ({ id, title: sitting.sessionName ?? sitting.topic, topic: sitting.topic, projectLabel: projectOf(sitting.cwd ?? '', sitting), lastActiveAt: endOf(sitting) }))
    .filter(({ title, topic, projectLabel }) => { const text = `${title} ${topic} ${projectLabel}`.toLowerCase(); return title !== '' && words.every(word => text.includes(word)) })
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
    .slice(0, FOUND_AT_MOST)
    .map(({ topic: _topic, ...found }) => found)
}

/** Start a session for a project. The person is asked first, by the app itself. */
export const startSessionOrch = (input: ClaudeSessionStartInputBlock): Promise<ClaudeSessionStartedBlock> => ask(api => api.claudeSessionsStart?.(input))

/** Of each idle session, by its id: what closing it now would leave behind, and the memory it holds. */
export const loadSessionLeftoversOrch = (): Promise<Record<string, ClaudeSessionLeftoversBlock>> => ask(api => api.claudeSessionsLeftovers?.())

/** The iTerm tabs whose session has ended, each with its folder's project. */
export const loadLeftSessionTabsOrch = async (): Promise<LeftSessionTabBlock[]> =>
  (await ask(api => api.claudeSessionsLeftTabs?.())).map(tab => ({ ...tab, projectLabel: projectOf(tab.folder, undefined) }))

export const showLeftSessionTabOrch = (id: string): Promise<ClaudeSessionShownBlock> => ask(api => api.claudeSessionsShowLeftTab?.(id))

/** The conversations of its folder, the latest first: which one was in the tab is for the person to say. */
export const loadLeftTabChoicesOrch = (id: string): Promise<LeftTabChoiceBlock[]> => ask(api => api.claudeSessionsLeftTabChoices?.(id))

/** Close such a tab, once the person says yes to the app's own question. */
export const closeLeftSessionTabOrch = (id: string): Promise<'closed' | 'cancelled'> => ask(api => api.claudeSessionsCloseLeftTab?.(id))

/** Bring a session on screen in iTerm: its tab when it is open, a new tab that resumes it when it is not. */
export const showSessionOrch = (id: string): Promise<ClaudeSessionShownBlock> => ask(api => api.claudeSessionsShow?.(id))

/** End an idle session and close its tab, once the person says yes to the app's own question; `showSessionOrch` opens it again. `how` is what the question calls it. */
export const storeSessionOrch = (id: string, how: 'store' | 'close' = 'store'): Promise<ClaudeSessionStoredBlock> => ask(api => api.claudeSessionsStore?.(id, how))
