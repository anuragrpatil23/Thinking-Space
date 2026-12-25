// Filing happens by itself, and fixing it is the person's: this files what
// sessions said of their own work, and holds what the person does about it in
// the index (take a session out, take back a new line, merge two).
//
// Everything filed is in the verdict log, `auto` for what was filed by itself
// and `queue` for what the person decided, and what the person decided is never
// changed again from here. Contract: docs/contracts/ASSIGNMENT.md.

import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import type { AssignmentProposalBlock } from '@/services/lego_blocks/units/assignmentProposalBlock'
import type { AssignmentVerdictBlock } from '@/services/lego_blocks/units/assignmentVerdictBlock'
import type { SectionRecord } from '@/services/lego_blocks/units/aiActivitySectionBlock'
import type { UndertakingComment, UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { SELF_FILERS_BLOCK, claimsOfMadeLinesBlock, planFilingBlock } from '@/services/lego_blocks/units/sessionFilingBlock'
import { appendProposalsBlock, appendVerdictsBlock, readAllVerdictsBlock, readProposalsBlock } from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import {
  changeSectionBlock, changeUndertakingBlock, deleteUndertakingBlock, getUndertakingBlock, lineResolverBlock, listSectionRecordsBlock, listUndertakingFilesBlock, readUndertakingFilesBlock, writeUndertakingBlock,
} from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { listProjectSessionDigestsBlock, readProjectSessionDigestsBlock, listSessionProjectsBlock, patchSessionUndertakingBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'

const todayOf = (): string => isoDayLocalBlock(new Date())
const union = (...lists: Array<string[] | undefined>): string[] => [...new Set(lists.flatMap(list => list ?? []))]

/**
 * One change after the other: filing takes a moment, and what the person decides
 * in that moment has to come after it, not be written over by it, also when it was
 * decided in another window. Never call it from inside work that is already in turn.
 */
const inTurn = <T>(work: () => Promise<T>): Promise<T> => inTurnBlock('filing under lines', work)

/**
 * File every sitting a session has spoken for and that has a record by now.
 * Safe to run at any time and again: with nothing to change it writes nothing.
 */
export const fileClaimsOrch = (projectId: string): Promise<Array<{ sessionId: string; keys: string[] }>> => inTurn(() => fileNow(projectId))

async function fileNow(projectId: string): Promise<Array<{ sessionId: string; keys: string[] }>> {
  const { proposals } = await readProposalsBlock(projectId)
  const said = proposals.filter(claim => SELF_FILERS_BLOCK.has(claim.proposedBy))
  const verdicts = (await readAllVerdictsBlock()).verdicts.filter(verdict => verdict.projectId === projectId)
  if (said.length === 0 && verdicts.length === 0) return []
  const [{ values: files, unread }, sittings] = await Promise.all([readUndertakingFilesBlock(projectId), readProjectSessionDigestsBlock(projectId)])
  // Without one of its lines a session would lose it, and without one of its sittings an answer would go to
  // another. So nothing is filed until all of the project can be read; the next look does it.
  if (unread.length + sittings.unread.length > 0) return []
  const plan = planFilingBlock({
    sittings: sittings.values,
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
    if (!claim.head) continue
    await changeUndertakingBlock(projectId, claim.key, record => (record.head.trim() ? null : { ...record, head: claim.head! }))
  }
  return plan.map(({ sessionId, undertaking }) => ({ sessionId, keys: undertaking }))
}

/** The project a line is in, from its key alone, and every key that leads to that line: its own, and those of the lines merged into it. */
async function findLine(key: string): Promise<{ projectId: string; keys: ReadonlySet<string> } | null> {
  const projects = await getVaultFS().list('ai-activity/thinking-organizer').then(found => found.folders, () => [])
  for (const projectId of projects) {
    const files = await listUndertakingFilesBlock(projectId)
    const resolve = lineResolverBlock(files)
    const line = resolve(key)
    if (line) return { projectId, keys: new Set(files.map(file => file.key).filter(other => resolve(other) === line)) }
  }
  return null
}

interface TopicFiling {
  /** Left out, it is the line the topic is under already. */
  line?: string
  topic: { number: number; title: string }
  /** From when to when each was on it; none when the work only begins. */
  sessions: Array<{ id: string; since: string; until: string }>
}

/** A line work can be put under, by its key; throws when there is none. */
export async function lineNamedOrch(line: string): Promise<{ projectId: string; record: UndertakingRecord }> {
  const projectId = (await findLine(line))?.projectId
  const record = projectId ? await getUndertakingBlock(projectId, line) : null
  if (!projectId || !record || record.bucket) throw new Error(`There is no line ${line} in So Far. \`thinkspc ai_activity.undertakings.list --projectId <project>\` shows them.`)
  return { projectId, record }
}

/** The lines a topic is under: one, unless a hand put it under more. */
async function linesOfTopic(number: number): Promise<Array<{ projectId: string; record: UndertakingRecord }>> {
  const projects = await getVaultFS().list('ai-activity/thinking-organizer').then(found => found.folders, () => [])
  const found = await Promise.all(projects.map(async projectId => (await listUndertakingFilesBlock(projectId)).map(record => ({ projectId, record }))))
  return found.flat().filter(({ record }) => !record.mergedInto && record.topics?.some(entry => entry.startsWith(`#${number} `)))
}

/** Put a topic a tab keeps, and the sessions that worked on it, under a line, in place of the one it was under. Null when none is named and it is under none. */
export const fileTopicOrch = (filing: TopicFiling): Promise<{ key: string; title: string } | null> => inTurn(() => fileTopicNow(filing))

async function fileTopicNow({ line, topic, sessions }: TopicFiling): Promise<{ key: string; title: string } | null> {
  const before = await linesOfTopic(topic.number)
  const target = line ? await lineNamedOrch(line) : before[0]
  if (!target) return null
  const { projectId, record } = target
  const proposedAt = new Date().toISOString()
  const { verified, path } = await appendProposalsBlock(projectId, sessions.map(({ id, since, until }): AssignmentProposalBlock => ({
    sessionId: id, projectId, target: { kind: 'existing', key: record.key }, confidence: 1,
    rationale: `Worked on topic ${topic.number}, ${topic.title}.`, proposedBy: 'threads', proposedAt, since, until,
  })))
  if (!verified) throw new Error(`${path} could not be written.`)
  const others = ({ topics }: UndertakingRecord) => (topics ?? []).filter(entry => !entry.startsWith(`#${topic.number} `))
  await changeUndertakingBlock(projectId, record.key, now => ({ ...now, topics: [...others(now), `#${topic.number} ${topic.title}`], updatedAt: todayOf() }))
  // Another line was named: a guess made when the work began gives way.
  if (line) for (const { projectId: home, record: other } of before) {
    if (other.key !== record.key) await changeUndertakingBlock(home, other.key, now => ({ ...now, topics: others(now) }))
  }
  // The line has a section of its own, so the topic is in one place only.
  await sectionTopicNow(topic, null)
  await fileNow(projectId)
  return { key: record.key, title: record.title }
}

/** Puts a topic under a section while no line has it, and takes it from any other; null only takes it away. */
export const sectionTopicOrch = (topic: TopicFiling['topic'], to: { projectId: string; section: string } | null): Promise<void> => inTurn(() => sectionTopicNow(topic, to))

async function sectionTopicNow({ number, title }: TopicFiling['topic'], to: { projectId: string; section: string } | null): Promise<void> {
  const others = ({ topics }: SectionRecord) => (topics ?? []).filter(entry => !entry.startsWith(`#${number} `))
  // There first, so that a change that is cut off leaves it in two places and not in none.
  if (to && !await changeSectionBlock(to.projectId, to.section, now => ({ ...now, topics: [...others(now), `#${number} ${title}`] }))) throw new Error('That section is not in So Far any more.')
  const projects = await getVaultFS().list('ai-activity/thinking-organizer').then(found => found.folders, () => [])
  for (const projectId of projects) for (const record of await listSectionRecordsBlock(projectId)) {
    if (projectId === to?.projectId && record.key === to.section) continue
    if (others(record).length !== (record.topics ?? []).length) await changeSectionBlock(projectId, record.key, now => ({ ...now, topics: others(now) }))
  }
}

/** The section of So Far a topic stands in: its line's, else the one it was put under itself; null for neither. */
export async function sectionOfTopicOrch(number: number): Promise<{ key: string; title: string } | null> {
  const [line] = await linesOfTopic(number)
  const projects = line ? [line.projectId] : await getVaultFS().list('ai-activity/thinking-organizer').then(found => found.folders, () => [])
  for (const projectId of projects) {
    const found = (await listSectionRecordsBlock(projectId)).find(({ key, topics }) => (line ? key === line.record.section : topics?.some(entry => entry.startsWith(`#${number} `))))
    if (found) return { key: found.key, title: found.title }
  }
  return null
}

// ── What the person does in the index ──

/** A sitting whose lines were changed: what it was under, and what it is under now. */
interface Change { projectId: string; sessionId: string; before: string[]; after: string[] }

const byPerson = (projectId: string, sessionId: string, from: string | null, to: string | null): AssignmentVerdictBlock => ({
  sessionId, projectId, proposed: from ? { kind: 'existing', key: from } : null, confidence: 0,
  verdict: to ? 'modify' : 'reject', correctedTo: to ? { kind: 'existing', key: to } : null, decidedBy: 'queue', proposedBy: '', at: new Date().toISOString(),
})

const isSame = (one: string[], other: string[]): boolean => one.join('\n') === other.join('\n')
const turnedBack = (changes: Change[]): Change[] => changes.map(change => ({ ...change, before: change.after, after: change.before }))
const firstLine = ({ after }: Change): string | null => after[0] ?? null

/**
 * Put sittings under other lines, for good: all of them or, when one cannot be
 * written, none. `from` and `to` are what the log says of it.
 */
async function apply(changes: Change[], from: string | null, to: (change: Change) => string | null): Promise<void> {
  const log = (entries: Change[], left: string | null, line: typeof to) => appendVerdictsBlock(entries.map(change => byPerson(change.projectId, change.sessionId, left, line(change))))
  await log(changes, from, to)
  const written: Change[] = []
  for (const change of changes) {
    // The log is enough for a record that stays as it is.
    if (isSame(change.before, change.after)) continue
    try {
      await patchSessionUndertakingBlock(change.projectId, change.sessionId, change.after)
      written.push(change)
    } catch (cause) {
      // The one that failed is most likely as it was, and then cannot be written now either.
      await patchSessionUndertakingBlock(change.projectId, change.sessionId, change.before).catch(() => undefined)
      try {
        for (const { projectId, sessionId, before } of written) await patchSessionUndertakingBlock(projectId, sessionId, before)
        // Left out, the next filing would take the choice from the log and make it after all.
        await log(turnedBack(changes), null, firstLine)
      } catch {
        throw new Error(`${cause instanceof Error ? cause.message : String(cause)} A part of the change could not be put back, so look at this session again.`)
      }
      throw cause
    }
  }
}

/** Change the line on a project's sittings that are under it: `null` takes it off. */
async function relabel(projectId: string, from: string, to: string | null, isMeant: (digest: { sessionId: string; undertaking: string[] }) => boolean): Promise<Change[]> {
  const changes = (await listProjectSessionDigestsBlock(projectId)).filter(isMeant).map(({ sessionId, undertaking }): Change => {
    const rest = undertaking.filter(key => key !== from)
    return { projectId, sessionId, before: undertaking, after: to ? union(rest, [to]) : rest }
  })
  await apply(changes, from, () => to)
  return changes
}

/** The changes whose sitting was not changed again since. */
async function asLeft(changes: Change[]): Promise<Change[]> {
  const now = new Map<string, string>()
  for (const projectId of new Set(changes.map(change => change.projectId))) {
    for (const { sessionId, undertaking } of await listProjectSessionDigestsBlock(projectId)) now.set(`${projectId} ${sessionId}`, undertaking.join('\n'))
  }
  return changes.filter(({ projectId, sessionId, after }) => now.get(`${projectId} ${sessionId}`) === after.join('\n'))
}

const undo = (changes: Change[]): Promise<void> => apply(turnedBack(changes), null, firstLine)

/** Undo changes, but for a sitting that was changed again since. */
const putBack = async (changes: Change[]): Promise<void> => undo(await asLeft(changes))

export interface SittingRecordId { projectId: string; sessionId: string }

/** The record as its file has it, or null for none. One that cannot be read throws: it may be under the very line that is taken off. */
async function recordOf({ projectId, sessionId }: SittingRecordId) {
  const { values, unread } = await readProjectSessionDigestsBlock(projectId)
  const record = values.find(entry => entry.sessionId === sessionId)
  if (!record && unread.length > 0) throw new Error('A record of this session cannot be read now, so nothing was changed.')
  return record ?? null
}

/** The person has looked at a line that was added by itself. */
export const markLineSeenOrch = (projectId: string, key: string): Promise<void> => inTurn(async () => {
  await changeUndertakingBlock(projectId, key, record => (record.isNew ? { ...record, isNew: false } : null))
})

/**
 * Put a sitting under a line, in place of `from` when it is given; without `to`
 * it is only taken out of `from`, and not filed there again. A line can be
 * another project's: a study done from one folder can belong to the index of
 * another. The answer undoes it.
 *
 * `copies`: other records of the same sitting, which a forked session or a move
 * to another project leaves. `from` is taken off them too, and what the person
 * decided is logged for each, so that none is filed by itself afterwards.
 */
export const fileSessionOrch = ({ projectId, sessionId, copies = [], from = null, to = null }: SittingRecordId & { copies?: SittingRecordId[]; from?: string | null; to?: string | null }): Promise<() => Promise<void>> => inTurn(async () => {
  const digest = await recordOf({ projectId, sessionId })
  if (!digest) throw new Error('The record of this session is not there any more.')
  // It can be under the line by the key of one that was merged into it.
  const leaves = from ? (await findLine(from))?.keys ?? new Set([from]) : new Set<string>()
  const without = (lines: string[]) => lines.filter(key => !leaves.has(key))
  const change: Change = { projectId, sessionId, before: digest.undertaking, after: union(without(digest.undertaking), to ? [to] : []) }
  const changes = [change]
  for (const copy of copies) {
    const record = await recordOf(copy)
    if (record) changes.push({ ...copy, before: record.undertaking, after: without(record.undertaking) })
  }
  await apply(changes, from, entry => (entry === change ? to : firstLine(entry)))
  return () => inTurn(async () => {
    if ((await asLeft(changes)).length < changes.length) throw new Error('This session was changed again since, so it stays where it is.')
    await undo(changes)
  })
})

/** A line by its own key. One that was merged meanwhile is not the line that was meant. */
async function lineAt(projectId: string, key: string): Promise<UndertakingRecord> {
  const record = await getUndertakingBlock(projectId, key)
  if (record?.key !== key) throw new Error('This line is not there any more.')
  return record
}

/**
 * Take a line away: one that was added by itself, whose sessions are unfiled
 * again, or one with nothing under it. The answer undoes it.
 */
export const takeLineAwayOrch = (projectId: string, key: string): Promise<() => Promise<void>> => inTurn(async () => {
  const record = await lineAt(projectId, key)
  // Another project's session can be under it by the key of a line merged into this one.
  const keys = (await findLine(key))?.keys ?? new Set([key])
  const isUnder = ({ undertaking }: { undertaking: string[] }) => undertaking.some(entry => keys.has(entry))
  const projects = await listSessionProjectsBlock()
  if (!record.isNew) for (const project of projects) {
    if ((await listProjectSessionDigestsBlock(project)).some(isUnder)) throw new Error('There are sessions under this line, so it is not taken away. Merge it into another instead.')
  }
  const changes: Change[] = []
  for (const project of projects) changes.push(...await relabel(project, key, null, isUnder))
  await deleteUndertakingBlock(projectId, key)
  return () => inTurn(async () => {
    await writeUndertakingBlock(projectId, record)
    await putBack(changes)
  })
})

/** What a line holds in lists, which a merge puts together. */
const LISTS = ['tags', 'proposedTags', 'grewOutOf', 'fedBy', 'produced', 'chains', 'files', 'topics'] as const

/** Notes without the ones given, each taken out once. */
function notesWithout(notes: UndertakingComment[], gone: UndertakingComment[]): UndertakingComment[] {
  const left = [...notes]
  for (const { date, author, text } of gone) {
    const at = left.findIndex(note => note.date === date && note.author === author && note.text === text)
    if (at >= 0) left.splice(at, 1)
  }
  return left
}

/** A line without what a merge put into it, and with all that was written in it since. */
function unmerged(now: UndertakingRecord, merged: UndertakingRecord, before: UndertakingRecord): UndertakingRecord {
  const lists = Object.fromEntries(LISTS.map((list) => {
    const [had, got] = [new Set(before[list]), new Set(merged[list])]
    return [list, union([...had].filter(entry => !got.has(entry)), now[list]?.filter(entry => had.has(entry) || !got.has(entry)))]
  }))
  const comments = notesWithout(now.comments, notesWithout(merged.comments, before.comments))
  return { ...now, ...lists, comments, head: now.head === merged.head ? before.head : now.head, isNew: before.isNew }
}

/**
 * Put one line into another: its sessions, topics, pages and notes. Its own file
 * stays and says where it went, so whatever names its key still leads somewhere:
 * a session of another project too. The answer undoes it.
 */
export const mergeLinesOrch = (projectId: string, fromKey: string, intoKey: string): Promise<() => Promise<void>> => inTurn(async () => {
  const [from, into] = [await lineAt(projectId, fromKey), await lineAt(projectId, intoKey)]
  if (from.key === into.key) throw new Error('That is the same line.')
  if (from.bucket || into.bucket) throw new Error('The pile of what is no undertaking cannot be merged.')
  const today = todayOf()
  // What takes it in first: stopped halfway, something is there twice and nothing is lost.
  await changeUndertakingBlock(projectId, into.key, (now) => {
    const isBare = !now.head.trim()
    const kept: UndertakingComment[] = !isBare && from.head.trim() ? [{ date: today, author: '', text: `From "${from.title}", merged into this: ${from.head.trim()}` }] : []
    return {
      ...now,
      ...Object.fromEntries(LISTS.map(list => [list, union(now[list], from[list])])),
      grewOutOf: union(now.grewOutOf, from.grewOutOf).filter(key => key !== into.key && key !== from.key),
      head: isBare ? from.head : now.head,
      comments: [...kept, ...now.comments, ...from.comments],
      isNew: false,
      updatedAt: today,
    }
  })
  const merged = await lineAt(projectId, into.key)
  const changes = await relabel(projectId, from.key, into.key, ({ undertaking }) => undertaking.includes(from.key))
  await changeUndertakingBlock(projectId, from.key, now => ({ ...now, isNew: false, mergedInto: into.key, updatedAt: today }))
  return () => inTurn(async () => {
    await lineAt(projectId, into.key)
    await writeUndertakingBlock(projectId, from)
    await putBack(changes)
    await changeUndertakingBlock(projectId, into.key, now => unmerged(now, merged, into))
  })
})
