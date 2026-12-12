/**
 * Proposals: what an AI pass thinks a session was for, before a human agrees.
 *
 * The session is the unit that owes a disposition, so one session carries at
 * most one live proposal. The *queue* groups those proposals by target, because
 * one keystroke should dispose of the six sittings that were obviously the same
 * piece of work — but that grouping is derived on read and never stored. Storing
 * the group would make re-proposing one session silently rewrite the membership
 * of a group nobody looked at (DERIVATION.md: derived data must never be
 * identity).
 *
 * The unit was the *chain* until it became clear that a chain groups by time and
 * can therefore hold two unrelated topics, while an undertaking is a topic —
 * so a chain-level proposal had no way to be right about a mixed sitting. A
 * session id is also stratum-1, which matters more here than anywhere: this log
 * is append-only and replayed years later, so its key must name something that
 * cannot be renamed by a change to how sessions are grouped.
 *
 * Stored as JSONL, newest line wins per `sessionId`. Append-only for two reasons:
 * a re-proposal must not have to read-modify-write a whole project's proposals
 * (lost updates when a pass proposes several in a row), and the superseded lines
 * are the only record of what the model used to think, which is half of what
 * makes the verdict log worth reading later.
 *
 * Nothing here writes to the vault or decides anything irreversible — this is
 * shape and arithmetic, so the decisions the queue makes are testable without a
 * vault.
 */

/** What a proposal points at. Three kinds, and the split is a policy, not a
 *  taxonomy: only `existing` is safe to auto-apply. */
export type ProposalTargetBlock =
  /** Attach to an undertaking that already exists. Reversible — worst case is
   *  one wrong pointer, visible in the index, removed with one edit. */
  | { kind: 'existing'; key: string }
  /** Mint a new undertaking. Never automatic at any confidence: a key is an
   *  address, and a wrong one cannot be taken back once things file under it. */
  | { kind: 'new'; title: string; section?: string; head?: string }
  /** Judged not to be an undertaking. Lands in the project's bucket record,
   *  which is an ordinary undertaking — so this is an attach too, and the only
   *  reason it is a separate kind is that the bucket's key is per-project and
   *  the proposer should not have to know it. */
  | { kind: 'bucket' }

export interface AssignmentProposalBlock {
  sessionId: string
  projectId: string
  target: ProposalTargetBlock
  /**
   * The one-line "what came out", on *any* target kind.
   *
   * `target.kind === 'new'` has carried a head since the beginning, because a
   * mint has to describe what it is minting. An `existing` target could not,
   * which made the in-session answer unrepresentable as a proposal: the ask
   * collects a head at the moment the work finishes precisely because a head
   * written later is a summary of a summary, and heads must not be batched. So
   * the field moves up here where both kinds can carry it, and the `new`
   * target's own `head` stays as the mint's description of itself.
   */
  head?: string
  /**
   * Undertakings whose titles resemble a `new` target's, found when the
   * proposal was written. Advisory and never a block — a genuinely new strand
   * may legitimately resemble its neighbours — but it rides onto the row so the
   * human deciding a mint can see what it might be duplicating. Empty or absent
   * means the check ran and found nothing; it is not a claim that none exist.
   */
  similar?: Array<{ key: string; title: string }>
  /** 0–1. Calibration is the verdict log's job; this is the raw claim. */
  confidence: number
  /** One line: why. Shown in the queue, because a proposal a human cannot check
   *  at a glance costs more to review than to redo. */
  rationale: string
  /**
   * Who proposed. An agent name (`kai`), `manual` for a human, or
   * `in-session` for the agent that did the work answering for itself.
   *
   * That last one is the whole reason there is one log and not two. A
   * first-hand answer and an after-the-fact inference are different *claims* —
   * one was there, the other is reading a transcript — but the difference is
   * provenance, which is data, not a reason for a second storage layout. It
   * rides here, at confidence 1.0, and the queue sorts it to the top.
   */
  proposedBy: string
  proposedAt: string
}

/** Confidence bands. Named rather than compared inline so the escalation policy
 *  (which band may auto-apply) has exactly one definition to change once the
 *  verdict log says a band has earned it. */
export type ConfidenceBandBlock = 'high' | 'medium' | 'low'

export function confidenceBandBlock(confidence: number): ConfidenceBandBlock {
  if (confidence >= 0.85) return 'high'
  if (confidence >= 0.6) return 'medium'
  return 'low'
}

/**
 * May this proposal be applied without asking?
 *
 * Deliberately not a function of confidence alone. A `new` target at 0.99 is
 * still a mint, and a mint is a human's call — so the kind gates first and the
 * band only gates within the kinds that are reversible. `autoApplyBands` comes
 * from settings so the policy can be loosened as the log earns it; the default
 * is empty, meaning nothing auto-applies until it has been shown to work.
 */
export function isAutoApplicableBlock(
  proposal: AssignmentProposalBlock,
  autoApplyBands: ReadonlySet<ConfidenceBandBlock>,
): boolean {
  if (proposal.target.kind === 'new') return false
  return autoApplyBands.has(confidenceBandBlock(proposal.confidence))
}

/** Stable identity for a target, used to group and to compare a verdict against
 *  what was proposed. `new` groups by title because that is all it has — two
 *  passes proposing the same new title mean the same undertaking. */
export function targetIdBlock(target: ProposalTargetBlock): string {
  switch (target.kind) {
    case 'existing':
      return `existing:${target.key}`
    case 'new':
      return `new:${target.title.trim().toLowerCase()}`
    case 'bucket':
      return 'bucket'
  }
}

export function targetLabelBlock(target: ProposalTargetBlock): string {
  switch (target.kind) {
    case 'existing':
      return target.key
    case 'new':
      return target.title.trim()
    case 'bucket':
      return 'Not an undertaking'
  }
}

/**
 * Collapse a proposal log to what is currently believed.
 *
 * Superseding is per **(session, author)**, and the unit superseded is the
 * author's whole batch — every line they wrote at the same `proposedAt`.
 *
 * It used to be last-line-wins per session, on the stated assumption that "one
 * session carries at most one live proposal". That assumption broke the moment
 * an in-session answer could be written, because a session commonly feeds more
 * than one strand and each strand is its own target: a session naming two
 * undertakings wrote two lines, and this function kept the second and dropped
 * the first — silently, which is the same failure mode as the parser that
 * dropped every `chainId` line. `ProjectSessionDigest.undertaking` has always
 * been a `string[]`, and `patchSessionUndertakingBlock` unions keys, so the
 * plural was real everywhere except here.
 *
 * Batching is what keeps "supersede" meaningful. Without it, a pass correcting
 * its own earlier claim would leave both live and the queue would show two rows
 * for one decision. With it, the newest thing an author said replaces
 * everything they said before, and two different authors claiming the same
 * session both stay visible — which is honest: a human should see that the
 * sweep and the agent disagreed, not have one silently overwrite the other.
 *
 * Order of the input is the order it was written; output preserves it.
 */
export function latestProposalsBlock(
  lines: AssignmentProposalBlock[],
): AssignmentProposalBlock[] {
  const newestBatch = new Map<string, string>()
  for (const line of lines) {
    const author = `${line.sessionId}\u0000${line.proposedBy}`
    const seen = newestBatch.get(author)
    // `>=` not `>`: a log with no timestamps at all must still resolve to the
    // last thing written rather than the first.
    if (seen === undefined || line.proposedAt >= seen) newestBatch.set(author, line.proposedAt)
  }
  return lines.filter(
    line => newestBatch.get(`${line.sessionId}\u0000${line.proposedBy}`) === line.proposedAt,
  )
}

/** One row of the queue: a target, and every session proposed for it. */
export interface QueueGroupBlock {
  targetId: string
  target: ProposalTargetBlock
  projectId: string
  proposals: AssignmentProposalBlock[]
  /** The group's confidence is its weakest member, not its average. A group is
   *  accepted or not as a whole, so the chain the model was least sure about is
   *  what the human is actually being asked to vouch for; averaging would let
   *  five easy chains carry one wrong one past review. */
  confidence: number
}

/**
 * Group proposals into the queue, most-confident first.
 *
 * Grouped by target *and* project: the same undertaking title under two
 * projects is two undertakings, and one keystroke must never stamp across a
 * project boundary the user cannot see from the row.
 */
export function buildQueueGroupsBlock(
  proposals: AssignmentProposalBlock[],
): QueueGroupBlock[] {
  const groups = new Map<string, QueueGroupBlock>()
  for (const proposal of proposals) {
    const targetId = targetIdBlock(proposal.target)
    const groupId = `${proposal.projectId}\u0000${targetId}`
    const existing = groups.get(groupId)
    if (existing) {
      existing.proposals.push(proposal)
      existing.confidence = Math.min(existing.confidence, proposal.confidence)
    } else {
      groups.set(groupId, {
        targetId,
        target: proposal.target,
        projectId: proposal.projectId,
        proposals: [proposal],
        confidence: proposal.confidence,
      })
    }
  }

  const out = [...groups.values()]
  for (const group of out) {
    group.proposals.sort((a, b) => a.sessionId.localeCompare(b.sessionId))
  }
  // Confidence descending, so clearing the queue front-to-back means the
  // cheapest judgements come first and the session can be abandoned at any
  // point having done the most good. Ties break on a stable key rather than
  // insertion order, or the list reshuffles under the cursor on every refresh.
  out.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      a.projectId.localeCompare(b.projectId) ||
      a.targetId.localeCompare(b.targetId),
  )
  return out
}

// ── JSONL transport ────────────────────────────────────────────────────────

function asStringBlock(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function parseTargetBlock(raw: unknown): ProposalTargetBlock | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  switch (obj.kind) {
    case 'existing': {
      const key = asStringBlock(obj.key).trim()
      return key ? { kind: 'existing', key } : null
    }
    case 'new': {
      const title = asStringBlock(obj.title).trim()
      if (!title) return null
      const section = asStringBlock(obj.section).trim()
      const head = asStringBlock(obj.head).trim()
      return { kind: 'new', title, ...(section ? { section } : {}), ...(head ? { head } : {}) }
    }
    case 'bucket':
      return { kind: 'bucket' }
    default:
      return null
  }
}

/**
 * What a log read produced, including what it could not read.
 *
 * Skipping is still the right behaviour for a malformed line — the file is
 * append-only and one truncated write must not cost a project its proposals —
 * but skipping *silently* is what turned a schema change into an empty queue
 * with no explanation. Every line of both logs was keyed `chainId` before the
 * session refactor; the parser required `sessionId`, dropped all 220 of them
 * without a word, and the UI rendered "Nothing suggested right now."
 *
 * `orphanedProposals` already existed to stop exactly that reading as "nothing
 * to do", but it only sees proposals that *parse* and then name an unknown
 * session — a line that fails to parse never reaches it. So the count comes out
 * here instead, and DERIVATION.md's rule that a derived layer fails loudly is
 * enforced at the one boundary that was bypassing it.
 */
export interface ProposalLogReadBlock {
  proposals: AssignmentProposalBlock[]
  /** Non-empty lines that could not be read as a proposal. */
  skipped: number
  /** A few of them, truncated, so the fault is diagnosable from the UI without
   *  opening the vault. Samples, not the whole set: this is a breadcrumb. */
  samples: string[]
}

const SAMPLE_LIMIT = 3
const SAMPLE_CHARS = 160

function pushSampleBlock(samples: string[], line: string): void {
  if (samples.length >= SAMPLE_LIMIT) return
  samples.push(line.length > SAMPLE_CHARS ? `${line.slice(0, SAMPLE_CHARS)}…` : line)
}

export function parseProposalLogBlock(content: string): ProposalLogReadBlock {
  const proposals: AssignmentProposalBlock[] = []
  const samples: string[] = []
  let skipped = 0
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let raw: Record<string, unknown>
    try {
      raw = JSON.parse(trimmed) as Record<string, unknown>
    } catch {
      skipped += 1
      pushSampleBlock(samples, trimmed)
      continue
    }
    const sessionId = asStringBlock(raw.sessionId).trim()
    const projectId = asStringBlock(raw.projectId).trim()
    const target = parseTargetBlock(raw.target)
    if (!sessionId || !projectId || !target) {
      skipped += 1
      pushSampleBlock(samples, trimmed)
      continue
    }
    const confidence = typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
      ? Math.min(1, Math.max(0, raw.confidence))
      : 0
    const head = asStringBlock(raw.head).trim()
    const similar = parseSimilarBlock(raw.similar)
    proposals.push({
      sessionId,
      projectId,
      target,
      ...(head ? { head } : {}),
      ...(similar.length ? { similar } : {}),
      confidence,
      rationale: asStringBlock(raw.rationale),
      proposedBy: asStringBlock(raw.proposedBy) || 'unknown',
      proposedAt: asStringBlock(raw.proposedAt),
    })
  }
  return { proposals, skipped, samples }
}

function parseSimilarBlock(raw: unknown): Array<{ key: string; title: string }> {
  if (!Array.isArray(raw)) return []
  const out: Array<{ key: string; title: string }> = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const key = asStringBlock(obj.key).trim()
    if (!key) continue
    out.push({ key, title: asStringBlock(obj.title).trim() })
  }
  return out
}

export function serializeProposalBlock(proposal: AssignmentProposalBlock): string {
  return JSON.stringify(proposal)
}
