// A session's own answer to "what was this for?": resolved, shown on a dry run,
// written and filed. Contract: docs/contracts/ASSIGNMENT.md.

import { similarUndertakingsBlock, type UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { sessionRootBlock } from '@/services/lego_blocks/units/assignmentSweepBlock'
import type { AssignmentProposalBlock, ProposalTargetBlock } from '@/services/lego_blocks/units/assignmentProposalBlock'
import type { ProjectSessionDigest } from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import { appendProposalsBlock, proposalLogPathBlock } from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import { listSectionsBlock, listUndertakingsBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { getProjectSessionDigestBlock, listProjectSessionDigestsBlock, listSessionProjectsBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { createUndertakingOrch } from '@/services/orchestrators/assignmentQueueOrch'
import { fileClaimsOrch } from '@/services/orchestrators/sessionFilingOrch'

/**
 * What an existing target is joining.
 *
 * The answer to "which other sessions contributed to this undertaking" — asked
 * at the one moment it can still change the answer. An agent mid-session knows
 * its own transcript and nothing else, so "is this the same strand as the six
 * sittings already filed here?" is a question it cannot ask without being told.
 *
 * Note what this deliberately is *not*: a search for sessions that resemble
 * this one. That is the sweep's job — `assignment.queue` plus `propose` see
 * every session at once and are far better placed to spot "these six were one
 * piece of work" than an agent holding a single transcript. This only has to
 * answer "am I adding to the right strand", which the head and a few recent
 * titles settle.
 */
export interface UndertakingContextBlock {
  key: string
  title: string
  /** The strand's one-line "what came out" so far. Empty when never written. */
  head: string
  /** How many sessions already carry this key. */
  sessionCount: number
  /** The most recent few, newest first — enough to recognise the strand. */
  recentSessions: Array<{ sessionId: string; title: string; date: string }>
}

export interface RecordAssignmentResult {
  path: string
  /** Claims actually written. Plural: a session commonly feeds more than one
   *  strand, and each strand is its own claim. */
  written: number
  /** Keys that named no undertaking and had no `newTitle` to justify a mint.
   *  Refused, not written — see below. */
  rejected: Array<{ key: string; reason: string }>
  /** Existing undertakings a `newTitle` resembles. Advisory. */
  similar: Array<{ key: string; title: string }>
  /** What each `existing` target is joining. */
  context: UndertakingContextBlock[]
  projectId: string
  /** The line this answer added, marked new until the person has seen it. */
  newLine: { key: string; title: string } | null
  /** Sittings filed by it now. None is usual: a sitting's record is written after
   *  the sitting, and it is filed when that is there. */
  filed: string[]
  /** True when nothing was written — see `previewAssignmentOrch`. */
  dryRun: boolean
}

const RECENT_SESSION_LIMIT = 4

/**
 * Resolve an assignment answer without writing it.
 *
 * Split out from the write so the preview and the real thing cannot disagree:
 * a dry run that computed its answer separately would eventually reassure an
 * agent about a write that then behaved differently, which is worse than having
 * no preview at all.
 */
export async function previewAssignmentOrch(params: {
  sessionId: string
  undertakings: string[]
  newTitle?: string
  head?: string
  section?: string
  /** Why no line there is fits; asked for with a new one. */
  why?: string
  projectId?: string
}): Promise<{
  projectId: string
  proposals: AssignmentProposalBlock[]
  rejected: Array<{ key: string; reason: string }>
  similar: Array<{ key: string; title: string }>
  context: UndertakingContextBlock[]
}> {
  const sessionId = params.sessionId.trim()
  if (!sessionId) throw new Error('Missing required field: sessionId')

  const projectId = params.projectId?.trim() || (await findSessionProjectBlock(sessionId))
  if (!projectId) {
    throw new Error(
      `Could not determine the project for session ${sessionId} — pass --projectId. ` +
        'A proposal without a project cannot be filed: undertakings are per-project.',
    )
  }

  const records = await listUndertakingsBlock(projectId)
  const byKey = new Map(records.map(record => [record.key, record]))
  const newTitle = params.newTitle?.trim() ?? ''
  const head = params.head?.trim() ?? ''
  const section = params.section?.trim() ?? ''

  const similar = newTitle
    ? similarUndertakingsBlock(newTitle, records.map(r => ({ key: r.key, title: r.title })))
    : []

  const rejected: Array<{ key: string; reason: string }> = []
  const proposals: AssignmentProposalBlock[] = []
  const proposedAt = new Date().toISOString()
  let mintUsed = false
  const why = params.why?.trim() ?? ''

  for (const raw of params.undertakings) {
    const key = raw.trim()
    if (!key) continue
    let target: ProposalTargetBlock
    if (byKey.has(key)) {
      target = { kind: 'existing', key }
    } else if (newTitle && !mintUsed) {
      // Said before anything is written, with what is needed to choose again.
      if (!why) throw new Error(`A new line needs --why: what makes none of the ${records.length} there are fit.${similar.length ? ` Closest: ${similar.map(entry => `${entry.key} (${entry.title})`).join('; ')}.` : ''}`)
      // A near-double is the mistake a person would have to clean up, so it takes more than a reason in general.
      const twin = records.find(record => record.title.trim().toLowerCase() === newTitle.toLowerCase())
      if (!twin && similar.length > 0 && !why.includes(similar[0].key)) throw new Error(`"${newTitle}" is close to ${similar.map(entry => `${entry.key} (${entry.title})`).join('; ')}. File it there, or say in --why what sets it apart, naming ${similar[0].key}.`)
      const sections = await listSectionsBlock(projectId)
      if (sections.length > 0 && !sections.some(entry => entry.key === section)) throw new Error(`A new line needs --section, one of: ${sections.map(entry => `${entry.key} (${entry.title})`).join('; ')}.`)
      mintUsed = true
      target = {
        kind: 'new',
        title: newTitle,
        ...(section ? { section } : {}),
        ...(head ? { head } : {}),
      }
    } else {
      rejected.push({
        key,
        reason: newTitle
          ? 'newTitle describes only one new undertaking, and it is already spoken for'
          : `no undertaking with this key in ${projectId} — pass --newTitle to mint one, or fix the key`,
      })
      continue
    }

    proposals.push({
      sessionId,
      projectId,
      target,
      ...(proposals.length === 0 && head ? { head } : {}),
      ...(target.kind === 'new' && similar.length ? { similar } : {}),
      confidence: 1,
      rationale: target.kind === 'new' ? why : 'Answered in-session by the agent that did the work.',
      proposedBy: 'in-session',
      proposedAt,
    })
  }

  const existingKeys = proposals
    .map(proposal => (proposal.target.kind === 'existing' ? proposal.target.key : ''))
    .filter(Boolean)
  const context = existingKeys.length
    ? await undertakingContextBlock(projectId, existingKeys, byKey, sessionId)
    : []

  return { projectId, proposals, rejected, similar, context }
}

/** One digest scan for every key at once — the project's digests are read once
 *  and bucketed, rather than re-read per key. */
async function undertakingContextBlock(
  projectId: string,
  keys: string[],
  byKey: Map<string, UndertakingRecord>,
  excludeSessionId: string,
): Promise<UndertakingContextBlock[]> {
  const digests = await listProjectSessionDigestsBlock(projectId)
  const wanted = new Set(keys)
  const bucket = new Map<string, ProjectSessionDigest[]>()
  for (const digest of digests) {
    // The session doing the asking is not context for itself.
    if (digest.sessionId === excludeSessionId) continue
    for (const key of digest.undertaking) {
      if (!wanted.has(key)) continue
      const list = bucket.get(key)
      if (list) list.push(digest)
      else bucket.set(key, [digest])
    }
  }
  return keys.map(key => {
    const record = byKey.get(key)
    const fed = (bucket.get(key) ?? []).slice().sort((a, b) => b.date.localeCompare(a.date))
    return {
      key,
      title: record?.title ?? key,
      head: record?.head ?? '',
      sessionCount: fed.length,
      recentSessions: fed.slice(0, RECENT_SESSION_LIMIT).map(d => ({
        sessionId: d.sessionId,
        title: d.title,
        date: d.date,
      })),
    }
  })
}

/**
 * Answer the end-of-session ask: which line(s) did this session feed?
 *
 * The answer is written to the claim log first, and then filed: the log is what
 * survives, because the sitting's own record mostly does not exist yet
 * (sessionFilingOrch.ts files it when it does).
 *
 * A session may add a line, one per answer, and has to say why none fits. The
 * line is made here and now, so that the next session to look sees it, and the
 * claim names it by its key: a title can be changed, and a claim that names a
 * title would then add the line a second time.
 *
 * A key that names nothing, without a `newTitle`, is refused rather than
 * guessed at: a typo and a new line look the same from here.
 */
export async function recordAssignmentOrch(params: {
  sessionId: string
  undertakings: string[]
  newTitle?: string
  head?: string
  section?: string
  /** Why no line there is fits; asked for with a new one. */
  why?: string
  projectId?: string
}): Promise<RecordAssignmentResult> {
  const plan = await previewAssignmentOrch(params)

  if (!plan.proposals.length) {
    throw new Error(
      `Nothing recorded for ${params.sessionId.trim()}: ${plan.rejected
        .map(r => `${r.key} — ${r.reason}`)
        .join('; ')}`,
    )
  }

  let newLine: { key: string; title: string } | null = null
  const proposals: AssignmentProposalBlock[] = []
  for (const proposal of plan.proposals) {
    if (proposal.target.kind !== 'new') { proposals.push(proposal); continue }
    const { title, section, head } = proposal.target
    // The same answer given twice is one line.
    const twin = (await listUndertakingsBlock(plan.projectId)).find(record => !record.bucket && record.title.trim().toLowerCase() === title.toLowerCase())
    const record = twin ?? (await createUndertakingOrch(plan.projectId, { title, section, head, origin: 'in-session', isNew: true })).record
    if (!twin) newLine = { key: record.key, title: record.title }
    proposals.push({ ...proposal, target: { kind: 'existing', key: record.key } })
  }

  const { path, verified } = await appendProposalsBlock(plan.projectId, proposals)
  if (!verified) {
    // An in-session answer is first-hand and cannot be re-derived once this
    // agent ends. Returning a path for a write that did not land would be the
    // same silent loss this whole change exists to remove.
    throw new Error(`Recorded nothing: ${path} could not be written durably after retries.`)
  }

  return {
    path,
    written: plan.proposals.length,
    rejected: plan.rejected,
    similar: plan.similar,
    context: plan.context,
    projectId: plan.projectId,
    newLine,
    filed: (await fileClaimsOrch(plan.projectId)).filter(({ sessionId }) => sessionRootBlock(sessionId) === sessionRootBlock(params.sessionId.trim())).map(({ sessionId }) => sessionId),
    dryRun: false,
  }
}

/**
 * The same answer, computed and shown but not written.
 *
 * This is what makes "read before you record" a single command rather than a
 * discipline. An agent gets back which keys resolved, which were refused, what
 * a new title resembles, and what each existing strand already contains —
 * before anything is on disk and while it can still choose differently.
 *
 * Reachable as `thinkspc ai_activity.assignment.record --dryRun`, which
 * previously failed outright: the capability is a write, and the router refuses
 * a dry run on a write with no preview (`CAPABILITY_DRY_RUN_UNSUPPORTED`).
 */
export async function previewAssignmentRecordOrch(params: {
  sessionId: string
  undertakings: string[]
  newTitle?: string
  head?: string
  section?: string
  /** Why no line there is fits; asked for with a new one. */
  why?: string
  projectId?: string
}): Promise<RecordAssignmentResult> {
  const plan = await previewAssignmentOrch(params)
  return {
    path: proposalLogPathBlock(plan.projectId),
    written: plan.proposals.length,
    rejected: plan.rejected,
    similar: plan.similar,
    context: plan.context,
    projectId: plan.projectId,
    newLine: null,
    filed: [],
    dryRun: true,
  }
}

/** Which project holds this session's digest. Scans, because the ask is a
 *  once-per-session call and the alternative is making every caller know a
 *  project id it has no reason to have. */
async function findSessionProjectBlock(sessionId: string): Promise<string> {
  for (const project of await listSessionProjectsBlock()) {
    if (await getProjectSessionDigestBlock(project, sessionId)) return project
  }
  return ''
}
