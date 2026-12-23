// Which sittings go under which line, worked out from what sessions said of
// their own work. Pure: the logs and the records come in, and what to change
// comes out (sessionFilingOrch.ts applies it).
//
// It is worked out again on every look rather than done once when a session
// answers, because the answer mostly comes first: the record of a sitting is
// written after the sitting, and often on another device.
//
// Contract: docs/contracts/ASSIGNMENT.md.

import { sessionRootBlock } from '@/services/lego_blocks/units/assignmentSweepBlock'
import type { AssignmentProposalBlock } from '@/services/lego_blocks/units/assignmentProposalBlock'
import type { AssignmentVerdictBlock } from '@/services/lego_blocks/units/assignmentVerdictBlock'

/** A list of old sessions and their lines that the person read and agreed to, for the time before sessions filed themselves. */
export const BACKFILL_BLOCK = 'backfill'

/** Who may file without being asked: a session about itself, a tab's command about the sessions that worked on its topic (`threads`, as files have it), and an agreed backfill. A guess from outside is only a suggestion. */
export const SELF_FILERS_BLOCK: ReadonlySet<string> = new Set(['in-session', 'threads', BACKFILL_BLOCK])

export interface SittingBlock {
  sessionId: string
  startedIso: string
  endedIso: string
  undertaking: string[]
}

export interface FilingBlock {
  sessionId: string
  /** What the sitting's record should carry. */
  undertaking: string[]
  /** The keys that are new on it, each with the claim behind it. */
  added: Array<{ key: string; claim: AssignmentProposalBlock }>
}

const timeOf = (iso: string): number => Date.parse(iso)

/**
 * A line that was asked for and is there by now is an ordinary line: the claim
 * then names it. Told by its title, as when a session asks for one that exists.
 */
export function claimsOfMadeLinesBlock(claims: AssignmentProposalBlock[], lines: Array<{ key: string; title: string }>): AssignmentProposalBlock[] {
  const plain = (title: string): string => title.trim().toLowerCase()
  const byTitle = new Map(lines.map(({ key, title }) => [plain(title), key]))
  return claims.map(claim => {
    const key = claim.target.kind === 'new' ? byTitle.get(plain(claim.target.title)) : undefined
    if (!key || claim.target.kind !== 'new') return claim
    const head = claim.head ?? claim.target.head
    return { ...claim, target: { kind: 'existing', key }, ...(head ? { head } : {}) }
  })
}

/** What a session said of itself, by when: all it said within a minute is one answer, which may take it more than one command. */
function answersOf(claims: AssignmentProposalBlock[]): AssignmentProposalBlock[][] {
  const answers: AssignmentProposalBlock[][] = []
  for (const claim of [...claims].sort((a, b) => timeOf(a.proposedAt) - timeOf(b.proposedAt))) {
    const last = answers[answers.length - 1]
    if (last && timeOf(claim.proposedAt) - timeOf(last[last.length - 1].proposedAt) <= 60_000) last.push(claim)
    else answers.push([claim])
  }
  return answers
}

/**
 * The claims that speak for one sitting.
 *
 * A session can go on for weeks, in sittings about different things, and it
 * answers under one id. An answer is about the sitting it was given in, where
 * the last one given counts; a sitting without one goes with the next answer,
 * which looks back. A claim with a span is about the sittings inside that span.
 * A backfill gives way to what was said in the sitting itself, and goes before
 * an answer that only looks back: a long session's last answer is a poor guess
 * at what it did weeks earlier, and the backfill was read sitting by sitting.
 */
function claimsFor(sitting: SittingBlock, next: SittingBlock | undefined, claims: AssignmentProposalBlock[]): AssignmentProposalBlock[] {
  const [from, to] = [timeOf(sitting.startedIso), timeOf(sitting.endedIso)]
  const spans = claims.filter(({ since, until }) => since !== undefined && timeOf(since) <= to && (until === undefined || timeOf(until) >= from))
  const answers = answersOf(claims.filter(({ since }) => since === undefined)).filter(([first]) => timeOf(first.proposedAt) >= from)
  const within = answers.filter(([first]) => !next || timeOf(first.proposedAt) < timeOf(next.startedIso))
  const said = [...within[within.length - 1] ?? [], ...spans.filter(({ proposedBy }) => proposedBy !== BACKFILL_BLOCK)]
  if (within.length > 0) return said
  const backfill = spans.filter(({ proposedBy }) => proposedBy === BACKFILL_BLOCK)
  return backfill.length > 0 && said.length === 0 ? backfill : [...answers[0] ?? [], ...said]
}

/**
 * What to file, and what to file elsewhere than before.
 *
 * `resolve` gives the line a key leads to now (a merged one leads to another),
 * or null for none. Whatever the person decided about a sitting stands, a
 * removal too: nothing here touches it again. Only a record that lost what the
 * person put on it (40 did, when sessions got new ids) gets it back.
 */
export function planFilingBlock({ sittings, claims, verdicts, resolve }: {
  sittings: SittingBlock[]
  claims: AssignmentProposalBlock[]
  verdicts: AssignmentVerdictBlock[]
  resolve: (key: string) => string | null
}): FilingBlock[] {
  const said = new Map<string, AssignmentProposalBlock[]>()
  for (const claim of claims) {
    if (!SELF_FILERS_BLOCK.has(claim.proposedBy) || claim.target.kind === 'new') continue
    said.set(claim.sessionId, [...said.get(claim.sessionId) ?? [], claim])
  }

  /** The last thing the person decided about a sitting: when, and the line, if one. */
  const byPerson = new Map<string, { at: string; key: string | null }>()
  const byItself = new Map<string, Set<string>>()
  for (const { sessionId, decidedBy, correctedTo, at } of verdicts) {
    if (decidedBy === 'queue') {
      const last = byPerson.get(sessionId)
      if (!last || at >= last.at) byPerson.set(sessionId, { at, key: correctedTo?.kind === 'existing' ? resolve(correctedTo.key) : null })
    }
    else if (correctedTo?.kind === 'existing') byItself.set(sessionId, (byItself.get(sessionId) ?? new Set()).add(resolve(correctedTo.key) ?? correctedTo.key))
  }

  const sessions = new Map<string, SittingBlock[]>()
  for (const sitting of sittings) {
    const root = sessionRootBlock(sitting.sessionId)
    sessions.set(root, [...sessions.get(root) ?? [], sitting])
  }

  const plan: FilingBlock[] = []
  for (const [root, own] of sessions) {
    const about = said.get(root) ?? []
    own.sort((a, b) => timeOf(a.startedIso) - timeOf(b.startedIso))
    own.forEach((sitting, index) => {
      const now = sitting.undertaking.filter(key => key.trim())
      const decided = byPerson.get(sitting.sessionId)
      if (decided) {
        if (now.length === 0 && decided.key) plan.push({ sessionId: sitting.sessionId, undertaking: [decided.key], added: [] })
        return
      }
      // Filed before anything was logged, or by hand: not this one's to change.
      if (now.some(key => !byItself.get(sitting.sessionId)?.has(resolve(key) ?? key))) return
      const exact = sitting.sessionId === root ? [] : said.get(sitting.sessionId) ?? []
      const wanted = new Map<string, AssignmentProposalBlock>()
      for (const claim of claimsFor(sitting, own[index + 1], [...about, ...exact])) {
        const key = claim.target.kind === 'existing' ? resolve(claim.target.key) : null
        if (key && !wanted.has(key)) wanted.set(key, claim)
      }
      const added = [...wanted].filter(([key]) => !now.includes(key)).map(([key, claim]) => ({ key, claim }))
      const isSame = added.length === 0 && now.length === wanted.size
      if (wanted.size > 0 && !isSame) plan.push({ sessionId: sitting.sessionId, undertaking: [...wanted.keys()], added })
    })
  }
  return plan
}
