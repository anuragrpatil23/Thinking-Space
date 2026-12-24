import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import {
  listProjectSessionDigestsBlock,
  listSessionProjectsBlock,
} from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import {
  listUndertakingFilesBlock,
  listUndertakingsBlock,
  writeUndertakingBlock,
} from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import {
  undertakingKeyFromTitleBlock,
  type UndertakingRecord,
} from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { listSectionsBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import {
  groupSessionDigestsBlock,
  sessionActiveDurationMsBlock,
  type ProjectSessionDigest,
} from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import { undisposedChainsBlock } from '@/services/lego_blocks/units/assignmentSweepBlock'
import {
  buildQueueGroupsBlock,
  latestProposalsBlock,
  targetLabelBlock,
  type AssignmentProposalBlock,
  type QueueGroupBlock,
} from '@/services/lego_blocks/units/assignmentProposalBlock'
import {
  appendProposalsBlock,
  readAllVerdictsBlock,
  readProposalsBlock,
} from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import { newUuidBlock } from '@/services/lego_blocks/units/uuidBlock'
import { deriveCanonicalChainsOrch } from '@/services/orchestrators/aiActivityChainsOrch'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

export interface QueueSessionBlock {
  /** The unit of disposition. Stratum-1 and immovable, which is what lets a
   *  logged verdict still name the right thing after any regrouping. */
  sessionId: string
  /** Which sitting this session belongs to, for display grouping only. Derived
   *  on read and never logged — a verdict keyed by this would rot the moment
   *  the grouping changed, which is the whole defect this refactor removed. */
  chainKey: string
  projectId: string
  title: string
  date: string
  /** Minutes of active work, for the "is this worth an undertaking" judgement
   *  the human is being asked to make at a glance. */
  activeMinutes: number
}

export interface QueueItem {
  group: QueueGroupBlock
  /** The sessions in the group, joined to what they actually are — the queue
   *  has to show enough to check a proposal without opening anything. */
  sessions: QueueSessionBlock[]
  /** Present when the proposal points at an undertaking that exists, so the row
   *  can show what it would be joining rather than a bare key. */
  targetTitle: string
  /** Where it lands in the index, as a section *title* — resolved here because
   *  the proposal carries a section key, and a key is not something a human
   *  should have to translate mid-decision. Null for the bucket, which has no
   *  section, and for a mint whose section key names nothing. */
  targetSection: string | null
}

export interface AssignmentQueue {
  items: QueueItem[]
  /** Undisposed sessions nothing has proposed for. Not an error and not hidden:
   *  this is the backlog the next proposing pass should look at, and it is the
   *  number that says whether the AI half is keeping up. */
  unproposed: QueueSessionBlock[]
  /** Total sessions still owing a disposition — the metric the whole feature is
   *  judged by, and the one that should trend to zero. */
  undisposedCount: number
  /**
   * Proposals naming a session that does not exist in the project at all.
   *
   * Surfaced rather than dropped, because the two ways a proposal can vanish
   * from the queue are not the same thing. One is history — the session was
   * disposed of since, and the proposal has simply been answered. The other is
   * a mistake: a truncated or mistyped id, which produces an empty queue and no
   * explanation for it. That happened on the very first real run of this pass,
   * and "0 groups" was indistinguishable from "nothing to do", which is exactly
   * the silent degradation DERIVATION.md forbids.
   */
  orphanedProposals: Array<{ sessionId: string; projectId: string; proposedBy: string }>
  /**
   * Lines in the logs that could not be parsed at all.
   *
   * A sibling of `orphanedProposals` and for the same reason, one level lower.
   * That field catches a proposal that parses and then names nothing; this one
   * catches a line that never became a proposal — which is the failure that
   * actually happened. The session refactor rekeyed the log from `chainId` to
   * `sessionId`, the parser dropped every pre-refactor line without a word, and
   * "Nothing suggested right now" was rendered over 220 readable proposals and
   * a full month of verdicts. Absence is not evidence; an empty queue has to be
   * able to say whether it is empty or broken.
   */
  unreadableLines: { proposals: number; verdicts: number; samples: string[] }
}

/** `chainKey` for display grouping. Computed from the sitting each session
 *  falls into, so consecutive rows that were one sitting can be shown together
 *  without any of them being *addressed* by it. */
function toQueueSessionBlock(
  digest: ProjectSessionDigest,
  chainKeyBySession: Map<string, string>,
): QueueSessionBlock {
  return {
    sessionId: digest.sessionId,
    chainKey: chainKeyBySession.get(digest.sessionId) ?? digest.sessionId,
    projectId: digest.projectId,
    title: digest.title,
    date: digest.date,
    activeMinutes: Math.round(sessionActiveDurationMsBlock(digest) / 60000),
  }
}

/** Map every session to the sitting it belongs to, by running the one grouping
 *  algorithm over the records. Display-only — see `QueueSessionBlock.chainKey`. */
function chainKeysForBlock(digests: ProjectSessionDigest[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const group of groupSessionDigestsBlock(digests)) {
    const key = `${group[0].projectId}::${group[0].sessionId}`
    for (const d of group) out.set(d.sessionId, key)
  }
  return out
}

/**
 * A session's transcript by its id alone, in any project: the full id, or at
 * least its first 8 characters. Null when no transcript with that id has been
 * read (not on this machine, or not copied here yet).
 */
export async function getSessionTranscriptSourceByIdOrch(sessionId: string): Promise<ActivityChain | null> {
  const want = sessionId.trim().toLowerCase()
  if (want.length < 8) return null
  let chains: ActivityChain[]
  try {
    chains = await deriveCanonicalChainsOrch()
  } catch {
    return null
  }
  // The transcript itself (.jsonl) before any rendered backup of it.
  let backup: ActivityChain | null = null
  for (const chain of chains) {
    for (const session of chain.sessions) {
      const id = sessionIdOf(session).toLowerCase()
      if (!(id.startsWith(want) || (id.length === 8 && want.startsWith(id)))) continue
      if (session.path.endsWith('.jsonl')) return oneSessionChainBlock(chain.project, session)
      backup = backup ?? oneSessionChainBlock(chain.project, session)
    }
  }
  return backup
}

/** Wrap a single session as a chain of one, for readers that render chains. */
function oneSessionChainBlock(project: string, session: ParsedSession): ActivityChain {
  return {
    key: `${project}::${session.path}`,
    project,
    source: session.source,
    startedIso: session.startedIso,
    endedIso: session.endedIso ?? session.startedIso,
    msgCount: session.userMsgCount,
    topic: session.topic,
    sessions: [session],
    touchedPaths: session.touchedPaths,
    activeDurationMs: session.activeDurationMs,
  }
}

export async function getAssignmentQueueOrch(projectId?: string): Promise<AssignmentQueue> {
  const projects = projectId ? [projectId] : await listSessionProjectsBlock()

  const live: AssignmentProposalBlock[] = []
  const undisposed: ProjectSessionDigest[] = []
  const digestsById = new Map<string, ProjectSessionDigest>()
  const titlesByKey = new Map<string, string>()
  // Both keyed by `${projectId}:${key}` — the queue spans projects, and section
  // keys are only unique inside one.
  const sectionKeyByUndertaking = new Map<string, string>()
  const sectionTitles = new Map<string, string>()
  const proposedSessionIds = new Set<string>()
  const orphanedProposals: AssignmentQueue['orphanedProposals'] = []
  const chainKeys = new Map<string, string>()
  const unreadableSamples: string[] = []
  let unreadableProposals = 0

  for (const project of projects) {
    // Every session, not just the undisposed ones: telling an answered proposal
    // apart from a mistyped one needs to know whether the session exists at all.
    const all = await listProjectSessionDigestsBlock(project)
    const known = new Set(all.map(d => d.sessionId))
    // Display grouping is computed over ALL of the project's sessions, not just
    // the undisposed ones — a sitting keeps its shape even when half of it has
    // already been filed, so rows don't regroup as you work through the queue.
    for (const [id, key] of chainKeysForBlock(all)) chainKeys.set(id, key)
    const mine = undisposedChainsBlock(all)
    undisposed.push(...mine)
    for (const digest of mine) digestsById.set(digest.sessionId, digest)

    const undisposedIds = new Set(mine.map(d => d.sessionId))
    const read = await readProposalsBlock(project)
    unreadableProposals += read.skipped
    for (const sample of read.samples) if (unreadableSamples.length < 3) unreadableSamples.push(sample)
    for (const proposal of latestProposalsBlock(read.proposals)) {
      const { sessionId } = proposal
      if (!known.has(sessionId)) {
        orphanedProposals.push({ sessionId, projectId: project, proposedBy: proposal.proposedBy })
        continue
      }
      // A proposal whose session has since been stamped is history, not queue —
      // dropping it here is what keeps an accepted row from reappearing after a
      // regeneration rewrites the digest.
      if (!undisposedIds.has(sessionId)) continue
      live.push(proposal)
      proposedSessionIds.add(sessionId)
    }

    for (const record of await listUndertakingsBlock(project)) {
      titlesByKey.set(record.key, record.title)
      sectionKeyByUndertaking.set(`${project}:${record.key}`, record.section)
    }
    for (const section of await listSectionsBlock(project)) {
      sectionTitles.set(`${project}:${section.key}`, section.title)
    }
  }

  const sectionTitleOf = (projectId: string, group: QueueGroupBlock): string | null => {
    const key =
      group.target.kind === 'new'
        ? group.target.section
        : group.target.kind === 'existing'
          ? sectionKeyByUndertaking.get(`${projectId}:${group.target.key}`)
          : undefined
    return key ? sectionTitles.get(`${projectId}:${key}`) ?? key : null
  }

  const items: QueueItem[] = buildQueueGroupsBlock(live).map(group => ({
    group,
    sessions: group.proposals
      .map(proposal => digestsById.get(proposal.sessionId))
      .filter((digest): digest is ProjectSessionDigest => Boolean(digest))
      .map(digest => toQueueSessionBlock(digest, chainKeys)),
    targetTitle:
      group.target.kind === 'existing'
        ? titlesByKey.get(group.target.key) ?? group.target.key
        : targetLabelBlock(group.target),
    targetSection: sectionTitleOf(group.projectId, group),
  }))

  // Verdicts are read here purely to surface their unreadable count alongside
  // the proposals'. The queue does not otherwise need them — but a broken
  // verdict log is invisible everywhere else, and it is the one that costs
  // calibration rather than rows.
  const verdictRead = await readAllVerdictsBlock()
  for (const sample of verdictRead.samples) {
    if (unreadableSamples.length < 3) unreadableSamples.push(sample)
  }

  return {
    items,
    unproposed: undisposed
      .filter(digest => !proposedSessionIds.has(digest.sessionId))
      .map(digest => toQueueSessionBlock(digest, chainKeys)),
    undisposedCount: undisposed.length,
    orphanedProposals,
    unreadableLines: {
      proposals: unreadableProposals,
      verdicts: verdictRead.skipped,
      samples: unreadableSamples,
    },
  }
}

/** Record what an AI pass believes. Writing a proposal changes nothing a reader
 *  depends on — it is a claim awaiting a verdict — which is why this is the one
 *  assignment write an automated pass may make unattended. */
export async function proposeAssignmentsOrch(
  proposals: Array<Omit<AssignmentProposalBlock, 'proposedAt'> & { proposedAt?: string }>,
): Promise<{ written: number; paths: string[] }> {
  const now = new Date().toISOString()
  const byProject = new Map<string, AssignmentProposalBlock[]>()
  for (const proposal of proposals) {
    const full: AssignmentProposalBlock = { ...proposal, proposedAt: proposal.proposedAt ?? now }
    const bucket = byProject.get(full.projectId)
    if (bucket) bucket.push(full)
    else byProject.set(full.projectId, [full])
  }
  const paths: string[] = []
  const unverified: string[] = []
  for (const [project, batch] of byProject) {
    const { path, verified } = await appendProposalsBlock(project, batch)
    paths.push(path)
    if (!verified) unverified.push(path)
  }
  if (unverified.length) {
    // Loud, not logged-and-shrugged. The caller asked for a claim to be
    // durable; if it is not, saying so is the only honest return.
    throw new Error(
      `Proposals could not be written durably after retries: ${unverified.join(', ')}`,
    )
  }
  return { written: proposals.length, paths }
}

// ── A new line ──

/**
 * Make a line. The only path that makes a key, and a key is an address: sections
 * file under it and sessions point at it, so it is never changed. A person makes
 * one here, or a session that said why none there is fits
 * (assignmentRecordOrch.ts), whose line is marked new.
 */
export async function createUndertakingOrch(
  projectId: string,
  params: {
    title: string
    section?: string
    head?: string
    bucket?: boolean
    origin?: string
    /** Task tickets this undertaking fed on, written at birth. Only ever set by
     *  a human path — the seam derives the reverse edge, it never invents one. */
    fedBy?: string[]
    /** Added by a session: marked until the person has seen it. */
    isNew?: boolean
  },
): Promise<{ path: string; record: UndertakingRecord }> {
  const title = params.title.trim()
  if (!title) throw new Error('Undertaking title cannot be empty')

  const existing = await listUndertakingsBlock(projectId)
  // A merged line's key is still an address, so it is not given out again.
  const key = undertakingKeyFromTitleBlock(projectId, title, (await listUndertakingFilesBlock(projectId)).map(r => r.key))
  const sections = await listSectionsBlock(projectId)
  const section = params.section?.trim() || sections[0]?.key || ''
  const today = isoDayLocalBlock(new Date())

  const record: UndertakingRecord = {
    uuid: newUuidBlock(),
    key,
    title,
    // The stable project uuid is copied from a sibling rather than invented:
    // nothing resolves by it, but a record carrying a *different* uuid to its
    // neighbours reads as a different project to anything that ever starts to.
    projectId: existing[0]?.projectId ?? '',
    section,
    createdAt: today,
    updatedAt: today,
    sortOrder: existing.reduce((max, r) => Math.max(max, r.sortOrder), 0) + 1,
    tags: [],
    proposedTags: [],
    grewOutOf: [],
    fedBy: params.fedBy ?? [],
    produced: [],
    chains: [],
    files: [],
    origin: params.origin ?? 'assignment-queue',
    bucket: params.bucket === true,
    ...(params.isNew ? { isNew: true } : {}),
    head: params.head?.trim() ?? '',
    comments: [],
  }
  return { path: await writeUndertakingBlock(projectId, record), record }
}
