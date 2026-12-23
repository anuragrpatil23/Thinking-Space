// Filing happens by itself, and fixing it is the person's: this files what
// sessions said of their own work, and holds what the person does about it in
// the index (take a session out, take back a new line, merge two).
//
// Everything filed is in the verdict log, `auto` for what was filed by itself
// and `queue` for what the person decided, and what the person decided is never
// changed again from here. Contract: docs/contracts/ASSIGNMENT.md.

import type { AssignmentProposalBlock } from '@/services/lego_blocks/units/assignmentProposalBlock'
import type { AssignmentVerdictBlock } from '@/services/lego_blocks/units/assignmentVerdictBlock'
import type { UndertakingComment, UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { SELF_FILERS_BLOCK, claimsOfMadeLinesBlock, planFilingBlock } from '@/services/lego_blocks/units/sessionFilingBlock'
import { appendProposalsBlock, appendVerdictsBlock, readAllVerdictsBlock, readProposalsBlock } from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import {
  deleteUndertakingBlock, getUndertakingBlock, lineResolverBlock, listUndertakingFilesBlock, writeUndertakingBlock,
} from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { listProjectSessionDigestsBlock, patchSessionUndertakingBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

const todayOf = (): string => new Date().toISOString().slice(0, 10)
const union = (...lists: Array<string[] | undefined>): string[] => [...new Set(lists.flatMap(list => list ?? []))]

const running = new Map<string, Promise<Array<{ sessionId: string; keys: string[] }>>>()

/**
 * File every sitting a session has spoken for and that has a record by now.
 * Safe to run at any time and again: with nothing to change it writes nothing.
 */
export function fileClaimsOrch(projectId: string): Promise<Array<{ sessionId: string; keys: string[] }>> {
  const before = running.get(projectId) ?? Promise.resolve([])
  // One after the other: a claim written while the last look ran is seen by the next.
  const mine = before.catch(() => []).then(() => fileNow(projectId))
  running.set(projectId, mine)
  return mine
}

async function fileNow(projectId: string): Promise<Array<{ sessionId: string; keys: string[] }>> {
  const { proposals } = await readProposalsBlock(projectId)
  const said = proposals.filter(claim => SELF_FILERS_BLOCK.has(claim.proposedBy))
  const verdicts = (await readAllVerdictsBlock()).verdicts.filter(verdict => verdict.projectId === projectId)
  if (said.length === 0 && verdicts.length === 0) return []
  const files = await listUndertakingFilesBlock(projectId)
  const plan = planFilingBlock({
    sittings: await listProjectSessionDigestsBlock(projectId),
    claims: claimsOfMadeLinesBlock(said, files),
    verdicts,
    resolve: lineResolverBlock(files),
  })
  if (plan.length === 0) return []
  const at = new Date().toISOString()
  // The log first: a record that was filed and is in no log would look like the person's own doing.
  await appendVerdictsBlock(plan.flatMap(({ sessionId, added }) => added.map(({ key, claim }): AssignmentVerdictBlock => ({
    sessionId, projectId, proposed: claim.target, confidence: claim.confidence, verdict: 'accept',
    correctedTo: { kind: 'existing', key }, decidedBy: 'auto', proposedBy: claim.proposedBy, at,
  }))))
  for (const { sessionId, undertaking } of plan) await patchSessionUndertakingBlock(projectId, sessionId, undertaking)
  // The one line of what came out, only where nothing is written yet: the person's words are never changed or added to.
  for (const claim of plan.flatMap(({ added }) => added.map(entry => ({ ...entry, head: entry.claim.head })))) {
    const record = claim.head ? files.find(entry => entry.key === claim.key) : undefined
    if (record && !record.head.trim()) { record.head = claim.head!; await writeUndertakingBlock(projectId, record) }
  }
  return plan.map(({ sessionId, undertaking }) => ({ sessionId, keys: undertaking }))
}

/** The project a line is in, from its key alone. */
async function projectOfLine(key: string): Promise<string | null> {
  const root = 'ai-activity/thinking-organizer'
  const projects = await getVaultFS().list(root).then(found => found.folders, () => [])
  for (const project of projects) if (lineResolverBlock(await listUndertakingFilesBlock(project))(key)) return project
  return null
}

/** Put a topic of Threads, and the sessions that worked on it, under a line. `sessions`: from when to when each was on it. */
export async function fileTopicOrch({ line, topic, sessions }: {
  line: string
  topic: { number: number; title: string }
  sessions: Array<{ id: string; since: string; until: string }>
}): Promise<{ key: string; title: string }> {
  const projectId = await projectOfLine(line)
  const record = projectId ? await getUndertakingBlock(projectId, line) : null
  if (!projectId || !record || record.bucket) throw new Error(`There is no line ${line} in So Far. \`thinkspc ai_activity.undertakings.list --projectId <project>\` shows them.`)
  const proposedAt = new Date().toISOString()
  const { verified, path } = await appendProposalsBlock(projectId, sessions.map(({ id, since, until }): AssignmentProposalBlock => ({
    sessionId: id, projectId, target: { kind: 'existing', key: record.key }, confidence: 1,
    rationale: `Worked on topic ${topic.number}, ${topic.title}.`, proposedBy: 'threads', proposedAt, since, until,
  })))
  if (!verified) throw new Error(`${path} could not be written.`)
  const others = (record.topics ?? []).filter(entry => !entry.startsWith(`#${topic.number} `))
  await writeUndertakingBlock(projectId, { ...record, topics: [...others, `#${topic.number} ${topic.title}`], updatedAt: todayOf() })
  await fileClaimsOrch(projectId)
  return { key: record.key, title: record.title }
}

// ── What the person does in the index ──

/** Sittings and the lines on their records, as they were. */
type Before = Array<{ sessionId: string; undertaking: string[] }>

const byPerson = (projectId: string, sessionId: string, from: string | null, to: string | null): AssignmentVerdictBlock => ({
  sessionId, projectId, proposed: from ? { kind: 'existing', key: from } : null, confidence: 0,
  verdict: to ? 'modify' : 'reject', correctedTo: to ? { kind: 'existing', key: to } : null, decidedBy: 'queue', proposedBy: '', at: new Date().toISOString(),
})

/** Change the line on every sitting that has it, for good: `null` takes it off. Answers with how they were. */
async function relabel(projectId: string, from: string, to: string | null, only?: ReadonlySet<string>): Promise<Before> {
  const own = (await listProjectSessionDigestsBlock(projectId)).filter(digest => digest.undertaking.includes(from) && (!only || only.has(digest.sessionId)))
  await appendVerdictsBlock(own.map(digest => byPerson(projectId, digest.sessionId, from, to)))
  for (const { sessionId, undertaking } of own) {
    const rest = undertaking.filter(key => key !== from)
    await patchSessionUndertakingBlock(projectId, sessionId, to ? union(rest, [to]) : rest)
  }
  return own.map(({ sessionId, undertaking }) => ({ sessionId, undertaking }))
}

async function putBack(projectId: string, before: Before): Promise<void> {
  await appendVerdictsBlock(before.map(({ sessionId, undertaking }) => byPerson(projectId, sessionId, null, undertaking[0] ?? null)))
  for (const { sessionId, undertaking } of before) await patchSessionUndertakingBlock(projectId, sessionId, undertaking)
}

/** The person has looked at a line that was added by itself. */
export async function markLineSeenOrch(projectId: string, key: string): Promise<void> {
  const record = await getUndertakingBlock(projectId, key)
  if (record?.isNew) await writeUndertakingBlock(projectId, { ...record, isNew: false })
}

/**
 * Put a sitting under a line, in place of `from` when it is given. The line can
 * be another project's: a study done from one folder can belong to the index of
 * another. The answer undoes it.
 */
export async function fileSessionOrch({ projectId, sessionId, from = null, to }: { projectId: string; sessionId: string; from?: string | null; to: string }): Promise<() => Promise<void>> {
  const digest = (await listProjectSessionDigestsBlock(projectId)).find(entry => entry.sessionId === sessionId)
  if (!digest) throw new Error('The record of this session is not there any more.')
  await appendVerdictsBlock([byPerson(projectId, sessionId, from, to)])
  await patchSessionUndertakingBlock(projectId, sessionId, union(digest.undertaking.filter(key => key !== from), [to]))
  return () => putBack(projectId, [{ sessionId, undertaking: digest.undertaking }])
}

/** Take sittings out of a line; they are not filed there again. The answer undoes it. */
export async function unfileSessionsOrch(projectId: string, key: string, sessionIds: string[]): Promise<() => Promise<void>> {
  const before = await relabel(projectId, key, null, new Set(sessionIds))
  return () => putBack(projectId, before)
}

/**
 * Take a line away: one that was added by itself, whose sessions are unfiled
 * again, or one with nothing under it. The answer undoes it.
 */
export async function takeLineAwayOrch(projectId: string, key: string): Promise<() => Promise<void>> {
  const record = await getUndertakingBlock(projectId, key)
  if (!record) throw new Error('This line is not there any more.')
  if (!record.isNew && (await listProjectSessionDigestsBlock(projectId)).some(({ undertaking }) => undertaking.includes(record.key))) throw new Error('There are sessions under this line, so it is not taken away. Merge it into another instead.')
  const before = await relabel(projectId, record.key, null)
  await deleteUndertakingBlock(projectId, record.key)
  return async () => {
    await writeUndertakingBlock(projectId, record)
    await putBack(projectId, before)
  }
}

/**
 * Put one line into another: its sessions, topics, pages and notes. Its own file
 * stays and says where it went, so whatever names its key still leads somewhere.
 * The answer undoes it.
 */
export async function mergeLinesOrch(projectId: string, fromKey: string, intoKey: string): Promise<() => Promise<void>> {
  const [from, into] = await Promise.all([getUndertakingBlock(projectId, fromKey), getUndertakingBlock(projectId, intoKey)])
  if (!from || !into) throw new Error('One of the two is not there any more.')
  if (from.key === into.key) throw new Error('That is the same line.')
  if (from.bucket || into.bucket) throw new Error('The pile of what is no undertaking cannot be merged.')
  const today = todayOf()
  const isBare = !into.head.trim()
  const kept: UndertakingComment[] = !isBare && from.head.trim() ? [{ date: today, author: '', text: `From "${from.title}", merged into this: ${from.head.trim()}` }] : []
  const next: UndertakingRecord = {
    ...into,
    head: isBare ? from.head : into.head,
    comments: [...kept, ...into.comments, ...from.comments],
    tags: union(into.tags, from.tags),
    proposedTags: union(into.proposedTags, from.proposedTags),
    grewOutOf: union(into.grewOutOf, from.grewOutOf).filter(key => key !== into.key && key !== from.key),
    fedBy: union(into.fedBy, from.fedBy),
    produced: union(into.produced, from.produced),
    chains: union(into.chains, from.chains),
    files: union(into.files, from.files),
    topics: union(into.topics, from.topics),
    isNew: false,
    updatedAt: today,
  }
  // What takes it in first: stopped halfway, something is there twice and nothing is lost.
  await writeUndertakingBlock(projectId, next)
  const before = await relabel(projectId, from.key, into.key)
  await writeUndertakingBlock(projectId, { ...from, isNew: false, mergedInto: into.key, updatedAt: today })
  return async () => {
    await writeUndertakingBlock(projectId, from)
    await putBack(projectId, before)
    await writeUndertakingBlock(projectId, into)
  }
}
