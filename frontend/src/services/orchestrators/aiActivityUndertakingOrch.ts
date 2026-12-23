import {
  applyTagsBlock,
  extendVocabularyBlock,
  type UndertakingComment,
  type UndertakingRecord,
} from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { sessionRootBlock } from '@/services/lego_blocks/units/assignmentSweepBlock'
import {
  deleteSectionBlock,
  getSectionBlock,
  getUndertakingBlock,
  listSectionRecordsBlock,
  listUndertakingsBlock,
  readTagVocabularyBlock,
  writeSectionBlock,
  writeTagVocabularyBlock,
  writeUndertakingBlock,
} from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import {
  sectionKeyFromTitleBlock,
  type SectionRecord,
} from '@/services/lego_blocks/units/aiActivitySectionBlock'
import {
  getProjectSessionDigestBlock,
  putProjectSessionDigestBlock,
} from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { sessionActiveDurationMsBlock } from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import {
  listProjectChainsOrch,
  type ProjectChainRollup,
} from '@/services/orchestrators/aiActivityChainsOrch'
import {
  DEFAULT_TASK_DIR_BLOCK,
  listTasksBlock,
} from '@/services/lego_blocks/integrations/aiActivityTaskStoreBlock'
import { type Task } from '@/services/lego_blocks/units/aiActivityTaskBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import {
  readCachedProjectRegistryBlock,
  readCachedProjectTaskSourcesBlock,
  relativizeRegistryEntriesBlock,
} from '@/services/lego_blocks/units/projectRegistryBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  bucketDensityBlock,
  type DensityBucket,
  type DensityDay,
} from '@/services/lego_blocks/units/aiActivityDensityBlock'

/**
 * The index view: a head Anurag wrote, plus a tail derived on read.
 *
 * The split is the design. The head is judgment and is stored. The tail is
 * evidence and is computed from `ai-activity/chains/` every time, so it cannot
 * drift from the chains it claims to summarize.
 */

export interface UndertakingTail {
  chainCount: number
  /** Wall-clock across the assigned chains. */
  durationMs: number
  /** Active duration across the assigned chains — inter-message time with long
   *  pauses clamped. The honest "how much work" number; the sparkline uses this,
   *  not wall-clock. Falls back to wall-clock per chain for digests written
   *  before the field existed and not yet healed on read. */
  activeDurationMs: number
  /** Distinct calendar days worked — a truer measure of span than duration. */
  dayCount: number
  firstDate: string
  lastDate: string
  /** Union of the chains' file pointers. The index's page numbers. */
  files: string[]
  /** Per-day counts, oldest first — pre-bucketed for the sparkline. */
  density: Array<{ date: string; chains: number; durationMs: number; activeDurationMs: number }>
}

export interface UndertakingView {
  record: UndertakingRecord
  tail: UndertakingTail
  /** The chains this undertaking is built from, collapsed by sitting — the same
   *  set the tail is derived from. Present on `getUndertakingOrch` (the detail
   *  page needs the per-chain trail); omitted from list views for weight. */
  chains?: ProjectChainRollup[]
}

/**
 * Duration is summed over *distinct sittings*, which is not the same thing as
 * distinct chain keys — and, importantly, not the same thing as distinct
 * session ids either.
 *
 * `PreCompact` and `SessionEnd` both fire on a single session, so one sitting
 * can get recorded twice; summing both inflates duration. But the `#w1` / `#w2`
 * suffix does *not* mark those duplicates. It comes from the parser splitting a
 * transcript at idle gaps, and those windows are genuine separate sittings —
 * across the vault, 106 window pairs sharing a session id are disjoint in time
 * (often days apart, with different titles and message counts) against 2 that
 * actually overlap. Collapsing on the pre-suffix key therefore threw away most
 * of a long-running session's history and kept only its longest sitting.
 *
 * So the test is temporal, not lexical: within one session id, merge windows
 * whose intervals overlap and keep the longest of each cluster; let disjoint
 * windows through. The density sparkline's entire job is to be honest about how
 * much work happened, in both directions.
 */
export function collapseChainWindowsBlock(chains: ProjectChainRollup[]): ProjectChainRollup[] {
  const bySession = new Map<string, ProjectChainRollup[]>()
  for (const chain of chains) {
    // Keyed off the first MEMBER's session id, not the chain key. A window
    // suffix (`::w2`) lives on a session id; the chain key is a display handle
    // built from it, so reading the suffix off the key was reading it off a
    // derived string one level too high.
    //
    // Note also what this no longer has to handle: PreCompact and SessionEnd
    // both firing on one sitting used to produce two chain records that had to
    // be de-duplicated here. They now produce two writes to the *same* session
    // digest address, so the duplicate cannot exist to be collapsed.
    const head = chain.sessions[0]?.sessionId ?? chain.chainKey
    const base = head.replace(/(::|#)w\d+$/, '')
    const bucket = bySession.get(base)
    if (bucket) bucket.push(chain)
    else bySession.set(base, [chain])
  }

  const kept: ProjectChainRollup[] = []
  for (const bucket of bySession.values()) {
    bucket.sort((a, b) => a.startedIso.localeCompare(b.startedIso))
    // Interval sweep. `best` is the longest window in the cluster being built;
    // `clusterEnd` is the cluster's running high-water end, so A–B–C chains
    // into one sitting even when A and C don't touch.
    let best: ProjectChainRollup | null = null
    let clusterEnd = ''
    for (const chain of bucket) {
      if (best && chain.startedIso < clusterEnd) {
        if (chain.durationMs > best.durationMs) best = chain
        if (chain.endedIso > clusterEnd) clusterEnd = chain.endedIso
        continue
      }
      if (best) kept.push(best)
      best = chain
      clusterEnd = chain.endedIso
    }
    if (best) kept.push(best)
  }

  return kept.sort((a, b) => a.startedIso.localeCompare(b.startedIso))
}

/** Active duration for one chain. The rule lives in the digest block so every
 *  reader of chain effort applies the same fallback. */
function activeOf(chain: ProjectChainRollup): number {
  return sessionActiveDurationMsBlock(chain)
}

function buildTail(chains: ProjectChainRollup[]): UndertakingTail {
  const collapsed = collapseChainWindowsBlock(chains)
  const byDate = new Map<string, { chains: number; durationMs: number; activeDurationMs: number }>()
  const files = new Set<string>()
  let durationMs = 0
  let activeDurationMs = 0

  for (const chain of collapsed) {
    const active = activeOf(chain)
    durationMs += chain.durationMs
    activeDurationMs += active
    const bucket = byDate.get(chain.date) ?? { chains: 0, durationMs: 0, activeDurationMs: 0 }
    bucket.chains += 1
    bucket.durationMs += chain.durationMs
    bucket.activeDurationMs += active
    byDate.set(chain.date, bucket)
    for (const file of chain.filesWritten) files.add(file)
  }

  const dates = Array.from(byDate.keys()).sort()
  return {
    chainCount: collapsed.length,
    durationMs,
    activeDurationMs,
    dayCount: dates.length,
    firstDate: dates[0] ?? '',
    lastDate: dates[dates.length - 1] ?? '',
    files: Array.from(files).sort(),
    density: dates.map(date => ({ date, ...byDate.get(date)! })),
  }
}

/**
 * Does this sitting belong to that undertaking?
 *
 * Two directions, and they are not equal. The authoritative one is the
 * assignment carried on each member session — a session says which undertaking
 * it served, and a session is the finest unit that can say so truthfully.
 * `record.chains`/`record.fedBy` are pointers the other way, carried in from the
 * old organizer, and they hold whatever a chain was *called* at import time.
 *
 * Those inbound pointers are matched against **session ids**, not against any
 * chain-level name. A name is a derived value: re-grouping moved a chain's key
 * and every pointer written against the old one silently stopped resolving,
 * which is why this used to need a frozen `chainId` to match as well. There is
 * no such id now and none is needed — a pointer that names a session names
 * something that cannot be renamed.
 */
function chainBelongsToBlock(
  chain: ProjectChainRollup,
  record: UndertakingRecord,
  wanted: Set<string>,
): boolean {
  return (
    chain.undertaking.includes(record.key) ||
    // Compared at the session *root*, so a pointer naming a session also finds
    // the later windows of that same session. A window id is
    // `<uuid>::<first-event-uuid>`, and the window split is a property of how
    // the transcript was cut up, not of what the work was — an undertaking that
    // names a sitting means the whole sitting. Matching the full id instead let
    // a pointer resolve to the bare first window and silently miss the rest,
    // which on F9 meant an undertaking finding the wrong half of its own day.
    chain.sessions.some(s => wanted.has(sessionRootBlock(s.sessionId)))
  )
}

// `projectId` is the chain-directory id (e.g. `F9`), not `record.projectId` —
// that field carries the project's stable UUID, and chains live under
// `chains/<dir-id>/`. Passing the UUID here reads a directory that doesn't
// exist and silently yields zero chains (every detail page shows "0 sessions"),
// which is exactly the bug this replaced. The id the index path already uses is
// the one threaded in from the caller.
async function chainsFor(
  projectId: string,
  record: UndertakingRecord,
): Promise<ProjectChainRollup[]> {
  const all = await listProjectChainsOrch(projectId)
  const wanted = new Set([...record.chains, ...record.fedBy])
  return all.filter(chain => chainBelongsToBlock(chain, record, wanted))
}

export async function listUndertakingsOrch(
  projectId: string,
  section?: string,
): Promise<UndertakingView[]> {
  const records = await listUndertakingsBlock(projectId)
  const filtered = section ? records.filter(record => record.section === section) : records
  // One chain read, reused across every record — the alternative is a full
  // vault walk per undertaking, which on F9 alone is 32 walks of the same tree.
  const all = await listProjectChainsOrch(projectId)
  return filtered.map(record => {
    const wanted = new Set([...record.chains, ...record.fedBy])
    const mine = all.filter(chain => chainBelongsToBlock(chain, record, wanted))
    return { record, tail: buildTail(mine) }
  })
}

export async function getUndertakingOrch(
  projectId: string,
  key: string,
): Promise<UndertakingView | null> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) return null
  const chains = collapseChainWindowsBlock(await chainsFor(projectId, record))
  return { record, tail: buildTail(chains), chains }
}

// ── The wake list (open tasks from the old organizer) ──────────────────────

export interface OpenTasksResult {
  /** Tasks no undertaking has fed on — the wake list, oldest first. */
  open: Task[]
  /** Tasks the seam edges account for (fed), for a "N of M answered" read. */
  answeredCount: number
  totalTasks: number
}

export interface TaskProject {
  /** Registry display name. */
  name: string
  /** ai-activity project id (undertakings dir) — the project-root basename. */
  projectId: string
  /** Vault-relative root holding the old organizer (`<root>/thinking-organizer`). */
  projectRoot: string
  /** Total tasks in the old organizer — cheap signal for chip ordering. */
  taskCount: number
}

/**
 * Projects that have an old organizer with tasks — the chips for the wake list.
 * Discovered off the project registry: for each registered project, the first
 * vault-relative path whose `thinking-organizer/epics` holds tasks. Code-repo
 * roots (absolute, outside the vault) can't hold an organizer, so they're
 * skipped. Empty when no project has been given a registry path yet.
 */
export async function listTaskProjectsOrch(): Promise<TaskProject[]> {
  await loadProjectRegistryBlock()
  const entries = readCachedProjectRegistryBlock()
  const vaultRoot = (getStoredVaultRoot() ?? '').replace(/\/+$/, '')
  const out: TaskProject[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    for (const abs of entry.paths) {
      let rel: string | null = null
      if (vaultRoot && abs === vaultRoot) rel = ''
      else if (vaultRoot && abs.startsWith(`${vaultRoot}/`)) rel = abs.slice(vaultRoot.length + 1)
      else if (!abs.startsWith('/')) rel = abs
      if (rel === null) continue
      const tasks = await listTasksBlock(rel, await taskDirForRootBlock(rel))
      if (tasks.length === 0) continue
      const projectId = rel.split('/').pop() || entry.project
      if (seen.has(projectId)) continue
      seen.add(projectId)
      out.push({ name: entry.project, projectId, projectRoot: rel, taskCount: tasks.length })
      break
    }
  }
  out.sort((a, b) => b.taskCount - a.taskCount || a.name.localeCompare(b.name))
  return out
}

/**
 * The wake list: old-organizer tasks that no undertaking has fed on. Open is
 * derived, never stored — add a `fed_by` edge and the task drops off the
 * list on the next read. Keys are compared case-insensitively because the old
 * store lowercases them (`f9-qt-e-318`) while the seam edges carry the display
 * form (`F9-QT-E-318`).
 */
export async function getOpenTasksOrch(params: {
  projectId: string
  projectRoot: string
}): Promise<OpenTasksResult> {
  const [tasks, undertakings] = await Promise.all([
    taskDirForRootBlock(params.projectRoot).then(dir => listTasksBlock(params.projectRoot, dir)),
    listUndertakingsBlock(params.projectId),
  ])
  const fed = new Set<string>()
  for (const u of undertakings) {
    for (const key of u.fedBy) {
      if (!key.includes('::')) fed.add(key.toUpperCase()) // task tickets only, not chains
    }
  }
  const open = tasks.filter(a => !fed.has(a.ticket))
  open.sort((a, b) => (a.openedDate || '').localeCompare(b.openedDate || ''))
  return { open, answeredCount: tasks.length - open.length, totalTasks: tasks.length }
}

/**
 * Every registered project, with its root vault-relative. Roots outside the
 * vault (a code repo, absolute) can't hold an organizer and are dropped.
 */
async function projectRootsBlock(): Promise<Array<{ project: string; root: string }>> {
  await loadProjectRegistryBlock()
  return relativizeRegistryEntriesBlock(readCachedProjectRegistryBlock(), getStoredVaultRoot() ?? '')
}

/** The records directory for a project identified by root rather than key —
 *  what the two root-keyed callers below have in hand. */
async function taskDirForRootBlock(root: string): Promise<string> {
  const sources = readCachedProjectTaskSourcesBlock()
  for (const entry of await projectRootsBlock()) {
    if (entry.root === root) return sources[entry.project]?.dir || DEFAULT_TASK_DIR_BLOCK
  }
  return DEFAULT_TASK_DIR_BLOCK
}

/**
 * Sparkline data for one undertaking, pre-bucketed so the UI doesn't recompute.
 *
 * Optional `from`/`to` set a shared window so strips in a column are comparable
 * (see the density block); absent, the undertaking's own span is used. Throws
 * on a missing undertaking rather than returning empty buckets, which would be
 * indistinguishable from a real never-worked-on entry.
 */
export async function getUndertakingDensityOrch(
  projectId: string,
  key: string,
  options: { buckets: number; from?: string; to?: string },
): Promise<{ buckets: DensityBucket[]; firstDate: string; lastDate: string }> {
  const view = await getUndertakingOrch(projectId, key)
  if (!view) throw new Error(`Undertaking not found: ${key}`)
  const days: DensityDay[] = view.tail.density.map(d => ({
    date: d.date,
    chains: d.chains,
    activeDurationMs: d.activeDurationMs,
  }))
  return {
    buckets: bucketDensityBlock(days, options),
    firstDate: view.tail.firstDate,
    lastDate: view.tail.lastDate,
  }
}

/**
 * Sharpen the head.
 *
 * The head is explicitly mutable — it is the one line stating what came out,
 * and it gets better as the undertaking is understood. `updated_at` moves;
 * `created_at` never does.
 */
export async function updateUndertakingHeadOrch(
  projectId: string,
  key: string,
  head: string,
): Promise<{ path: string; record: UndertakingRecord }> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error(`Undertaking not found: ${key}`)
  const next: UndertakingRecord = {
    ...record,
    head: head.trim(),
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  return { path: await writeUndertakingBlock(projectId, next), record: next }
}

/**
 * Add a margin comment to an undertaking.
 *
 * Comments are the annotation surface — Anurag's voice on an entry, the "edits are
 * signal" half of the design. They live in the body under `## Comments`, dated,
 * newest first, so they read and edit as prose in Obsidian. Unlike the head
 * (one line, replaced destructively) comments accumulate: append-only by intent,
 * though any of them stays hand-editable in the vault file.
 */
export async function addUndertakingCommentOrch(
  projectId: string,
  key: string,
  text: string,
  author = '',
): Promise<{ path: string; record: UndertakingRecord }> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Empty comment')
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error(`Undertaking not found: ${key}`)
  const today = new Date().toISOString().slice(0, 10)
  const comment: UndertakingComment = { date: today, author: author.trim(), text: trimmed }
  const next: UndertakingRecord = {
    ...record,
    comments: [comment, ...record.comments],
    updatedAt: today,
  }
  return { path: await writeUndertakingBlock(projectId, next), record: next }
}

/**
 * Remove a comment by its position in the newest-first list the UI shows. Index-
 * based rather than content-based because comments carry no id — position is the
 * only handle, and the drawer's list is the same order this reads.
 */
export async function removeUndertakingCommentOrch(
  projectId: string,
  key: string,
  index: number,
): Promise<{ path: string; record: UndertakingRecord }> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error(`Undertaking not found: ${key}`)
  if (index < 0 || index >= record.comments.length) throw new Error(`No comment at ${index}`)
  const next: UndertakingRecord = {
    ...record,
    comments: record.comments.filter((_, i) => i !== index),
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  return { path: await writeUndertakingBlock(projectId, next), record: next }
}

/** Editable non-tag fields on an undertaking. Everything here is Anurag's
 *  judgment — title, where it files, and its relationship edges — so all of it
 *  stays hand-editable (the design's "nothing may depend on upkeep, but
 *  everything may be edited"). Tags go through `tagUndertakingOrch` for
 *  vocabulary validation; the head and comments have their own orchs. */
export interface UndertakingFieldPatch {
  title?: string
  /** Section key (the record's `parent`). Re-files the undertaking. */
  section?: string
  /** Undertaking keys this one grew out of — its causes. */
  grewOutOf?: string[]
  /** Task keys this undertaking produced. */
  produced?: string[]
}

export async function updateUndertakingFieldsOrch(
  projectId: string,
  key: string,
  patch: UndertakingFieldPatch,
): Promise<{ path: string; record: UndertakingRecord }> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error(`Undertaking not found: ${key}`)
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('Title cannot be empty')
  const next: UndertakingRecord = {
    ...record,
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.section !== undefined ? { section: patch.section } : {}),
    ...(patch.grewOutOf !== undefined ? { grewOutOf: patch.grewOutOf } : {}),
    ...(patch.produced !== undefined ? { produced: patch.produced } : {}),
    // Changed by the person, so they have seen it.
    isNew: false,
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  return { path: await writeUndertakingBlock(projectId, next), record: next }
}

// ── Section management (CRUD) ─────────────────────────────────────────────
//
// Sections are the one level of grouping — "one home per entry by kind." They
// were seeded by the migration and, until now, could only be read. These make
// the set editable from the app: create, rename, reorder, delete. Nothing here
// touches an undertaking; re-filing is a field edit on the undertaking side.

function newUuidBlock(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `sec-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function createSectionOrch(
  projectId: string,
  title: string,
): Promise<{ path: string; record: SectionRecord }> {
  const t = title.trim()
  if (!t) throw new Error('Section title cannot be empty')
  const existing = await listSectionRecordsBlock(projectId)
  const key = sectionKeyFromTitleBlock(projectId, t, existing.map(s => s.key))
  const maxSort = existing.reduce((m, s) => Math.max(m, s.sortOrder), 0)
  // The stable project id is cosmetic on a section (nothing resolves by it), but
  // keep it consistent with the project's other records when one is available.
  let stableProjectId = existing[0]?.projectId ?? ''
  if (!stableProjectId) {
    const unds = await listUndertakingsBlock(projectId)
    stableProjectId = unds[0]?.projectId ?? ''
  }
  const record: SectionRecord = {
    uuid: newUuidBlock(),
    key,
    title: t,
    projectId: stableProjectId,
    sortOrder: maxSort + 1,
    origin: 'organizer-ui',
    body: 'Section of the index. Holds undertakings.',
  }
  return { path: await writeSectionBlock(projectId, record), record }
}

export async function renameSectionOrch(
  projectId: string,
  key: string,
  title: string,
): Promise<{ path: string; record: SectionRecord }> {
  const t = title.trim()
  if (!t) throw new Error('Section title cannot be empty')
  const record = await getSectionBlock(projectId, key)
  if (!record) throw new Error(`Section not found: ${key}`)
  const next: SectionRecord = { ...record, title: t }
  return { path: await writeSectionBlock(projectId, next), record: next }
}

/** Move a section one place up or down. Renumbers sort_order to 1..n so the
 *  order is exact regardless of the prior values, writing only the rows that
 *  actually moved. A no-op at the ends. */
export async function reorderSectionOrch(
  projectId: string,
  key: string,
  direction: 'up' | 'down',
): Promise<void> {
  const list = await listSectionRecordsBlock(projectId)
  const i = list.findIndex(s => s.key === key)
  if (i < 0) throw new Error(`Section not found: ${key}`)
  const j = direction === 'up' ? i - 1 : i + 1
  if (j < 0 || j >= list.length) return
  const reordered = [...list]
  ;[reordered[i], reordered[j]] = [reordered[j], reordered[i]]
  await Promise.all(
    reordered.map((s, idx) =>
      s.sortOrder === idx + 1
        ? Promise.resolve('')
        : writeSectionBlock(projectId, { ...s, sortOrder: idx + 1 }),
    ),
  )
}

/** Delete a section — refused while it still has undertakings, so nothing is
 *  silently orphaned into "Unfiled". Move them first. */
export async function deleteSectionOrch(projectId: string, key: string): Promise<void> {
  const undertakings = await listUndertakingsBlock(projectId)
  const count = undertakings.filter(u => u.section === key).length
  if (count > 0) throw new Error(`Section still holds ${count} undertaking${count === 1 ? '' : 's'} — move them first`)
  await deleteSectionBlock(projectId, key)
}

export interface TagUndertakingOptions {
  add?: string[]
  remove?: string[]
  accept?: string[]
  reject?: string[]
  allowNew?: boolean
}

/**
 * Tag an undertaking.
 *
 * Anurag drives this whenever he wants — the mechanism exists so that tagging
 * is one call, not a chore. Unknown tags are refused unless explicitly forced,
 * which is what keeps the vocabulary from fragmenting the way the old
 * organizer's did (six tagged records, and it still managed to hold both
 * `bucket 2` and `bucket 2 - momentum phase`).
 */
export async function tagUndertakingOrch(
  projectId: string,
  key: string,
  options: TagUndertakingOptions,
): Promise<{ path: string; record: UndertakingRecord; rejected: string[]; added: string[] }> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error(`Undertaking not found: ${key}`)

  const vocabulary = await readTagVocabularyBlock(projectId)
  const result = applyTagsBlock(record, options, vocabulary)

  const next: UndertakingRecord = {
    ...record,
    tags: result.tags,
    proposedTags: result.proposedTags,
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  const path = await writeUndertakingBlock(projectId, next)

  if (result.added.length) {
    await writeTagVocabularyBlock(projectId, extendVocabularyBlock(vocabulary, result.added))
  }

  return { path, record: next, rejected: result.rejected, added: result.added }
}

/**
 * Misattribution repair — move a session to the project it actually belonged to.
 *
 * Operates on the session, because that is what carries an attribution now, and
 * because the record moves with it: a digest's address includes its project, so
 * "changing the project" is genuinely a move and has to be written as one.
 *
 * The companion `chain.set_files` capability is gone rather than ported. It
 * existed to backfill file pointers onto chains that predated extraction, and
 * pointers are now recomputed from the transcript on every read — there is no
 * stale copy left to repair. Fixing attribution at the source (a mapping rule in
 * Settings ▸ AI Activity) remains the better move where the misattribution is
 * systematic rather than one-off; this is the escape hatch for the one-off.
 */
export async function setSessionProjectOrch(
  fromProjectId: string,
  sessionId: string,
  toProjectId: string,
): Promise<{ sessionId: string }> {
  const digest = await getProjectSessionDigestBlock(fromProjectId, sessionId)
  if (!digest) throw new Error(`Session not found: ${sessionId}`)
  await putProjectSessionDigestBlock({ ...digest, projectId: toProjectId })
  return { sessionId }
}

export async function listChainsOrch(params: {
  projectId: string
  from?: string
  to?: string
  undertaking?: string
}): Promise<ProjectChainRollup[]> {
  const all = await listProjectChainsOrch(params.projectId)
  return all.filter(chain => {
    if (params.from && chain.date < params.from) return false
    if (params.to && chain.date > params.to) return false
    if (params.undertaking && !chain.undertaking.includes(params.undertaking)) return false
    return true
  })
}
