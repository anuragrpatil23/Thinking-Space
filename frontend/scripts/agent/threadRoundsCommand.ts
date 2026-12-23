// `thinkspc threads round -`: what a Stop hook runs when a session's turn ends.
// It keeps what the session showed the person, and what they answered in its
// window, under the topic it belongs to, on this computer only
// (threadRoundsStore.ts). No model is asked and
// nothing is printed. What goes wrong is one line in `log.txt` beside the rounds, or,
// when that may not be written either, what the command says.
//
// Set up by the person, in ~/.claude/settings.json (docs/reference/THINKSPC-CLI.md).

import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { createThreadRoundsStore } from './threadRoundsStore'
import { moveToTrash, roundsPlace, type RoundsPlace } from './threadRoundsPlace'
import type { RoundTopicBlock } from '../../src/services/lego_blocks/integrations/threadsToolsBlock'
import { matchProjectRootBlock } from '../../src/services/lego_blocks/units/projectRegistryBlock'
import { readRoundsBlock, startsTurnBlock, topicNumbersInBlock } from '../../src/services/lego_blocks/units/sessionRoundsBlock'

export interface ProjectFolders { key: string; names: string[]; folders: string[] }
interface Deps {
  /** This computer's copy of the threads repository; null when the person linked none, and then nothing is kept. */
  copy: string | null
  projects: ProjectFolders[]
  /** The projects that stay off GitHub, by any of their names: nothing of them is kept here either. */
  keepOff: string[]
  /** The name a session goes by in Threads. */
  nameOf: (sessionId: string) => string | null
  topicOf: RoundTopicBlock
  /** When each settled topic was settled. */
  settledAt: () => Promise<Map<number, string>>
  trash?: (files: string[]) => Promise<void>
}
/** What is known of a session from one turn to the next. */
interface Memory { offset: number; topic: number | null; open: { key: string; topic: number } | null }

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
/** The first time, only the turn that just ended counts, and it is looked for in this much of the end. */
const TAIL = 8 * 1024 * 1024
const HEAD = 256 * 1024
/** So much of a transcript in which nothing was shown is read again rather than written down: Build watches this folder. */
const READ_AGAIN = 1024 * 1024
const LOCK_IS_OLD_MS = 2 * 60_000
const LOG_AT_MOST = 200_000
const DAY_MS = 24 * 60 * 60_000
/** So long after a topic was settled its pictures and pages go to the Trash. */
const FILES_STAY_MS = 30 * DAY_MS
const slug = (name: string): string => name.trim().toLowerCase().replace(/[\s_]+/g, '-')

async function bytesOf(file: string, from: number, length: number): Promise<Buffer> {
  const handle = await fs.open(file, 'r')
  try {
    const buffer = Buffer.alloc(length)
    const { bytesRead } = await handle.read(buffer, 0, length, from)
    return buffer.subarray(0, bytesRead)
  } finally { await handle.close() }
}

/** The whole lines from here on, and where they end: one still being written is read the next time. */
async function linesFrom(file: string, from: number, size: number): Promise<{ lines: string[]; end: number }> {
  const bytes = await bytesOf(file, from, size - from)
  const whole = bytes.lastIndexOf(0x0a) + 1
  return { lines: bytes.toString('utf-8', 0, whole).split('\n'), end: from + whole }
}

/** Where the turn that just ended began. */
async function startOfLastTurn(file: string, size: number): Promise<number> {
  const from = Math.max(0, size - TAIL)
  const bytes = await bytesOf(file, from, size - from)
  for (let end = bytes.lastIndexOf(0x0a); end > 0;) {
    const start = bytes.lastIndexOf(0x0a, end - 1) + 1
    if (startsTurnBlock(bytes.toString('utf-8', start, end))) return from + start
    end = start - 1
  }
  return size
}

/** The folder a session was started in: it can go elsewhere later. */
async function startFolder(file: string): Promise<string | null> {
  for (const line of (await bytesOf(file, 0, HEAD)).toString('utf-8').split('\n')) {
    try {
      const { cwd } = JSON.parse(line) as { cwd?: unknown }
      if (typeof cwd === 'string' && path.isAbsolute(cwd)) return cwd
    } catch { /* a line cut off, or not ours */ }
  }
  return null
}

const real = (place: string): Promise<string> => fs.realpath(place).catch(() => path.resolve(place))

/** Null, or why nothing could be kept. */
export async function keepRounds(given: string, deps: Deps): Promise<string | null> {
  if (deps.copy === null) return null
  let place: RoundsPlace
  try { place = await roundsPlace(deps.copy) } catch (error) { return messageOf(error) }
  const homes = path.join(place.root, '.sessions')
  await fs.mkdir(homes, { recursive: true, mode: 0o700 })
  try {
    const { session_id: id, transcript_path: file, cwd, last_assistant_message: last } = JSON.parse(given) as Record<string, unknown>
    if (typeof id !== 'string' || !UUID.test(id) || typeof file !== 'string' || path.basename(file) !== `${id}.jsonl`) throw new Error('The hook did not say which session it is.')
    const memory = path.join(homes, `${id}.json`)
    await place.mustBeIgnored([memory])
    const lock = path.join(tmpdir(), `thinkspc-round-${id}.lock`)
    if (!await take(lock)) return null
    try {
      await keepOf({ id, file, cwd: typeof cwd === 'string' ? cwd : null, last: typeof last === 'string' ? last : '' }, memory, place, deps)
    } finally { await fs.rm(lock, { recursive: true, force: true }) }
    await clearOld(place, deps)
  } catch (error) {
    // Never a session's words: only what went wrong.
    const log = path.join(place.root, 'log.txt')
    if (((await fs.stat(log).catch(() => null))?.size ?? 0) > LOG_AT_MOST) await fs.rm(log, { force: true })
    await fs.appendFile(log, `${new Date().toISOString()} ${messageOf(error)}\n`, { mode: 0o600 })
  }
  return null
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message.split('\n')[0] : 'It did not work.')

/** Once a day at most, when a turn ends anyway: the files of topics long settled go to the Trash. Their words stay. */
async function clearOld(place: RoundsPlace, deps: Deps): Promise<void> {
  const mark = path.join(place.root, '.cleared')
  const last = await fs.stat(mark).catch(() => null)
  if (last && Date.now() - last.mtimeMs < DAY_MS) return
  await place.mustBeIgnored([mark])
  // First, so that a day without GitHub does not ask it at every turn.
  await fs.writeFile(mark, '', { mode: 0o600 })
  const now = new Date()
  await fs.utimes(mark, now, now)
  const store = createThreadRoundsStore(place.root, place.mustBeIgnored)
  const topics = await store.topicsWithFiles()
  if (topics.length === 0) return
  const settledAt = await deps.settledAt()
  for (const topic of topics) {
    const at = Date.parse(settledAt.get(topic) ?? '')
    if (Date.now() - at > FILES_STAY_MS) await store.clearFiles(topic, deps.trash ?? moveToTrash)
  }
}

/** One at a time for a session. The one that finds it taken leaves: what it missed is read when the next turn ends. */
async function take(lock: string): Promise<boolean> {
  try { await fs.mkdir(lock); return true } catch { /* taken */ }
  const stat = await fs.stat(lock).catch(() => null)
  if (!stat || Date.now() - stat.mtimeMs < LOCK_IS_OLD_MS) return false
  await fs.rm(lock, { recursive: true, force: true })
  return fs.mkdir(lock).then(() => true, () => false)
}

async function keepOf(session: { id: string; file: string; cwd: string | null; last: string }, memoryFile: string, place: RoundsPlace, deps: Deps): Promise<void> {
  const { size } = await fs.stat(session.file)
  const known = await fs.readFile(memoryFile, 'utf-8').then(text => JSON.parse(text) as Memory, () => null)
  const memory: Memory = known && known.offset <= size ? known : { offset: await startOfLastTurn(session.file, size), topic: known?.topic ?? null, open: null }
  const remember = async (next: Memory) => {
    await fs.writeFile(`${memoryFile}.tmp`, JSON.stringify(next), { mode: 0o600 })
    await fs.rename(`${memoryFile}.tmp`, memoryFile)
  }
  const { lines, end } = await linesFrom(session.file, memory.offset, size)
  const { events } = readRoundsBlock(lines, memory.open?.key ?? null, session.last)
  if (events.length === 0) {
    if (end - memory.offset > READ_AGAIN) await remember({ ...memory, offset: end })
    return
  }
  // Where this turn began, in case it goes wrong below: it is looked at again when the next one ends.
  if (!known || known.offset > size) await remember(memory)
  const store = createThreadRoundsStore(place.root, place.mustBeIgnored)
  let { topic, open } = memory
  const project = events.some(({ kind }) => kind === 'round') ? await projectOf(session, deps) : null
  for (const event of events) {
    if (event.kind === 'answer') {
      if (open?.key === event.key && event.text !== null) await store.answer(open.topic, event.key, { at: event.at, text: event.text })
      open = null
      continue
    }
    open = null
    const { key, at, says, captions, paths } = event.round
    if (!project || await isKeptOff(paths, deps)) continue
    // A session that was split off from another has the same calls in its transcript.
    if (await store.topicWith(key) !== null) continue
    const name = deps.nameOf(session.id)
    const found = await deps.topicOf({ project, sessionId: session.id, name, named: topicNumbersInBlock(captions), remembered: topic })
    if (!found) continue
    await store.add(found.number, { key, at, by: name ?? 'A session', says, paths })
    if (found.isNamed) topic = found.number
    open = { key, topic: found.number }
  }
  await remember({ offset: end, topic, open })
}

async function folders(deps: Deps): Promise<Array<{ project: string; paths: string[] }>> {
  return Promise.all(deps.projects.map(async ({ key, folders: own }) => ({ project: key, paths: [...new Set([...own, ...await Promise.all(own.map(real))])] })))
}
const isOff = (key: string, deps: Deps): boolean => {
  const off = deps.keepOff.map(slug)
  return deps.projects.find(project => project.key === key)?.names.some(name => off.includes(slug(name))) ?? true
}

/** Whether any of these places is in a project that stays off GitHub. */
async function isKeptOff(places: string[], deps: Deps): Promise<boolean> {
  const all = await folders(deps)
  for (const place of places) {
    for (const at of [place, await real(place)]) {
      const found = matchProjectRootBlock(at, all)
      if (found && isOff(found.project, deps)) return true
    }
  }
  return false
}

/** The project of the folder the session was started in; null when that is not known, or it or the folder it is in now stays off GitHub. */
async function projectOf(session: { file: string; cwd: string | null }, deps: Deps): Promise<string | null> {
  const start = await startFolder(session.file)
  if (!start || await isKeptOff([start, ...(session.cwd ? [session.cwd] : [])], deps)) return null
  const all = await folders(deps)
  return (matchProjectRootBlock(start, all) ?? matchProjectRootBlock(await real(start), all))?.project ?? null
}
