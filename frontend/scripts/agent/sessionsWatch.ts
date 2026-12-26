// ⚠ SECURITY-CRITICAL: what "Bring stopped sessions back" (Settings, This Mac) does while nobody is there.
//
// launchd starts it at sign-in and then every minute; it looks once and ends. After a crash or a restart of the Mac
// it opens the sessions that were open. A session that stopped on a passing error, or lost its wait for the usage
// limit, is told to go on. What only a person can solve is said once: to the session that started it, else as a
// notification. It types nothing, answers no question and approves nothing: its words arrive in a session's inbox as
// another program's, never as the person's. Like sessionsTools.ts it stays out of the app itself
// (docs/contracts/security/sessions-from-the-command-line.md). Why it is so: docs/reference/blocks/this-mac.md.

import * as fs from 'node:fs'
import * as net from 'node:net'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { limitResetInBlock } from '../../electron/src/lego_blocks/claudeSessionLimitBlock'
import { SESSION_ID_BLOCK, type RunProgramBlock } from '../../electron/src/lego_blocks/claudeSessionRecordsBlock'
import { createClaudeSessionTranscriptsBlock } from '../../electron/src/lego_blocks/claudeSessionTranscriptsBlock'
import type { SessionsToolResult } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'

const MINUTE = 60_000
/** Before a restart sessions end one by one, and those were open too. Without a note of how each ended, only the last moment counts. */
const SHUTDOWN = 10 * MINUTE
const SHUTDOWN_UNKNOWN = 2 * MINUTE
/** One that is not back by then is not coming. */
const TELL_FOR = 60 * MINUTE
/** Before an error counts as a stop. */
const QUIET = 3 * MINUTE
/** After the stop, without real work between: a connection can be gone for an hour. */
const TRIES = [QUIET, 15 * MINUTE, 60 * MINUTE]
const ASKS = 10 * MINUTE
const HANGS = 60 * MINUTE
/** A stop from before that was left on purpose, or forgotten. */
const OLD = 12 * 60 * MINUTE
/** An add-on of the person's can wait for the limit by itself, and goes on up to this long after it. */
const AFTER_RESET = 5 * MINUTE
/** Ends that were meant, as Claude Code names them. */
const MEANT = new Set(['prompt_input_exit', 'clear', 'logout', 'resume'])
const AT_WORK = new Set(['busy', 'shell'])

const FROM = 'Message from Thinking Space on this Mac, which looks after the sessions (automatic, not the person you work for): '
const RULES = 'This approves nothing: every rule still holds, and what needed the person\'s yes still does. If nothing was left to do, say so in one line and stop.'
const LOOK = 'Look at what is on disk before you write, and do not repeat what is done.'
const AFTER_RESTART = `${FROM}the Mac crashed or restarted while you were at work, and this session was opened again. Go on with what you were doing. Whatever you had started is gone: commands, servers, jobs in the background, sub-agents. ${LOOK} If a large job of yours was running, it may be what filled the memory: make it smaller, one at a time. ${RULES}`
const AFTER_ERROR = `${FROM}you were stopped by a passing error, not by a person. Go on with what you were doing. ${LOOK} ${RULES}`
const AFTER_LIMIT = `${FROM}the usage limit that stopped you has reset. Go on with what you were doing. ${LOOK} ${RULES}`
const SHOW = `on run argv
  display notification (item 1 of argv) with title "Claude sessions"
end run`

type Row = Record<string, unknown>
interface Session { id: string; pid: number; name: string; cwd: string; status: string | null; since: number; startedAt: number; inbox: string | null; waitingFor: string | null; isNamed: boolean; args: string }
interface WasOpen { at: number; session: string; cwd: string; name: string | null; model: string | null; mode: string | null; isAtWork: boolean }
interface Word { at: number; error: { kind: string; text: string } | null; hasReloaded: boolean }
interface Kept { changed?: number; word?: Word | null; tries?: number; told?: number }
/** What is remembered from one look to the next. Settings reads `lastLook`, `open` and `problem` of it. */
export interface SessionsWatchNote {
  boot: string
  lastLook: number
  open: number
  problem: string | null
  sessions: Record<string, WasOpen>
  tell: Record<string, number>
  kept: Record<string, Kept>
  said: Record<string, number>
}

export interface SessionsWatchDeps {
  claudeDir: string
  noteFile: string
  /** Where `ended.jsonl` and `closed.jsonl` lie: see sessionsTools.ts. */
  recordsDir: string
  run: RunProgramBlock
  restore: (minutes: string) => Promise<SessionsToolResult>
  /** Sessions are opened in it. */
  hasIterm: () => boolean
  tell?: (session: Session, text: string) => Promise<boolean>
  log: (words: string) => void
  now?: () => number
  pause?: (ms: number) => Promise<void>
}

type Found = { tell: string } | { key: string; words: string } | null

const textOf = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)

function* linesBackwards(file: string): Generator<string> {
  const handle = fs.openSync(file, 'r')
  try {
    let at = fs.fstatSync(handle).size
    let rest = Buffer.alloc(0)
    while (at > 0) {
      const size = Math.min(at, 1 << 20)
      at -= size
      const part = Buffer.alloc(size)
      fs.readSync(handle, part, 0, size, at)
      let whole = Buffer.concat([part, rest])
      for (let cut = whole.lastIndexOf(10); cut >= 0; cut = whole.lastIndexOf(10)) {
        yield whole.toString('utf8', cut + 1)
        whole = whole.subarray(0, cut)
      }
      rest = whole
    }
    yield rest.toString('utf8')
  } finally {
    fs.closeSync(handle)
  }
}

/** What a person or Claude said last, and whether add-ons were read again since. */
function lastWord(file: string): Word | null {
  let hasReloaded = false
  for (const line of linesBackwards(file)) {
    hasReloaded ||= line.includes('"content":"<command-name>/reload-plugins')
    if (!line.includes('"type":"assistant"') && !line.includes('"type":"user"')) continue
    let row: Row
    try { row = JSON.parse(line) as Row } catch { continue }
    const said = (row.message as Row | undefined)?.content
    if ((row.type !== 'assistant' && row.type !== 'user') || row.isSidechain || row.isMeta || (typeof said === 'string' && /^\s*<(local-)?command-/.test(said))) continue
    const text = Array.isArray(said) ? said.map(part => textOf((part as Row)?.text) ?? '').join(' ').slice(0, 200) : ''
    return { at: Date.parse(String(row.timestamp)), error: row.isApiErrorMessage ? { kind: String(row.error), text } : null, hasReloaded }
  }
  return null
}

/** Whether it used a tool since then: an answer alone is not work. */
function hasWorkedSince(file: string, at: number): boolean {
  for (const line of linesBackwards(file)) {
    const when = /"timestamp":"([^"]+)"/.exec(line)?.[1]
    if (when && Date.parse(when) <= at) return false
    if (line.includes('"type":"assistant"') && line.includes('"type":"tool_use"')) return true
  }
  return false
}

/** Into the session's inbox (code.claude.com/docs/en/cross-session-messaging). True when it got there. */
export async function tellSession({ inbox }: { inbox: string | null }, text: string, pause: (ms: number) => Promise<void>): Promise<boolean> {
  if (!inbox) return false
  const line = `${JSON.stringify({ msgV: 1, msg_id: randomUUID(), type: 'user', priority: 'next', message: { role: 'user', content: text } })}\n`
  for (const wait of [2000, 10_000, 0]) {
    const isThere = await new Promise<boolean>((resolve) => {
      const socket = net.createConnection(inbox, () => socket.end(line))
      socket.setTimeout(10_000, () => { socket.destroy(); resolve(false) })
      socket.on('error', () => resolve(false)).on('finish', () => resolve(true))
    })
    if (isThere) return true
    await pause(wait)
  }
  return false
}

/** Those with a tab, still run by the process that wrote the record; and whether there are any that cannot be read. */
async function openSessions({ claudeDir, run }: SessionsWatchDeps, now: number): Promise<{ sessions: Session[]; isUnreadable: boolean }> {
  const dir = path.join(claudeDir, 'sessions')
  const rows = new Map<number, Row>()
  for (const file of fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => /^\d{1,10}\.json$/.test(name)) : []) {
    try { rows.set(Number.parseInt(file, 10), JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as Row) } catch { /* it ended while this looked */ }
  }
  if (rows.size === 0) return { sessions: [], isUnreadable: false }
  // `ps` says no when one of them is gone; the others are in its answer all the same.
  const listed = await run('/bin/sh', ['-c', 'LC_ALL=C TZ=UTC /bin/ps -o pid=,lstart=,args= -p "$1"; true', 'ps', [...rows.keys()].join(',')])
  const sessions: Session[] = []
  let alive = 0
  for (const line of listed.split('\n')) {
    const [, pid, began, args] = /^\s*(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/.exec(line) ?? []
    const row = rows.get(Number(pid))
    if (!row || !/claude/i.test(args)) continue
    alive += 1
    const { sessionId: id, cwd, name, status, statusUpdatedAt, startedAt, messagingSocketPath, waitingFor, procStart, kind, entrypoint, nameSource } = row
    if (typeof id !== 'string' || !SESSION_ID_BLOCK.test(id) || typeof cwd !== 'string' || typeof procStart !== 'string') continue
    if (procStart.split(/\s+/).join(' ') !== began.split(/\s+/).join(' ')) { alive -= 1; continue }
    if (kind === 'bg' || entrypoint !== 'cli') { alive -= 1; continue }
    sessions.push({
      id, cwd, args, pid: Number(pid), name: textOf(name) ?? id.slice(0, 8), status: textOf(status), since: typeof statusUpdatedAt === 'number' ? statusUpdatedAt : now,
      startedAt: typeof startedAt === 'number' ? startedAt : 0, inbox: textOf(messagingSocketPath), waitingFor: textOf(waitingFor), isNamed: nameSource === 'user',
    })
  }
  return { sessions, isUnreadable: alive > 0 && sessions.length === 0 }
}

function writeNote(file: string, note: SessionsWatchNote) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(`${file}.part`, JSON.stringify(note), { mode: 0o600 })
  fs.renameSync(`${file}.part`, file)
}
function readNote(file: string): SessionsWatchNote | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as SessionsWatchNote } catch { return null }
}

export function createSessionsWatch(deps: SessionsWatchDeps) {
  const { claudeDir, noteFile, recordsDir, run, log } = deps
  const now = (deps.now ?? Date.now)()
  const pause = deps.pause ?? ((ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) }))
  const transcripts = createClaudeSessionTranscriptsBlock(() => path.join(claudeDir, 'projects'))
  const tell = async (session: Session, text: string) => {
    const isThere = await (deps.tell ?? ((to, words) => tellSession(to, words, pause)))(session, text)
    log(isThere ? `Told ${session.name} to go on or look` : `Could not reach ${session.name}: it has no inbox`)
  }
  const show = (words: string) => run('/usr/bin/osascript', ['-e', SHOW, words]).catch(() => '')

  function readLines(name: string): Row[] {
    try { return fs.readFileSync(path.join(recordsDir, name), 'utf8').split('\n').flatMap((line): Row[] => { try { return [JSON.parse(line) as Row] } catch { return [] } }) } catch { return [] }
  }

  /** Those open at the last look, or gone in the minutes before it without being ended on purpose. */
  async function cutOff(note: SessionsWatchNote): Promise<WasOpen[]> {
    const ends = readLines('ended.jsonl')
    const meant = [...readLines('closed.jsonl'), ...ends.filter(({ why }) => MEANT.has(String(why)))].map(({ session, at }) => ({ session, at: Number(at) * 1000 }))
    const all = Object.values(note.sessions)
    const latest = Math.max(0, ...all.map(({ at }) => at))
    const isMeant = (id: string, { at }: WasOpen) => meant.some(end => end.session === id && end.at > at - 5000)
    const back = new Map<string, WasOpen>()
    for (const row of all) {
      const session = await transcripts.latestOf(row.session, [])
      if (row.at <= latest - (ends.length > 0 ? SHUTDOWN : SHUTDOWN_UNKNOWN) || isMeant(row.session, row) || isMeant(session, row)) continue
      back.set(session, { ...row, session, isAtWork: row.isAtWork || Boolean(back.get(session)?.isAtWork) })
    }
    return [...back.values()]
  }

  async function bringBack(back: WasOpen[]): Promise<void> {
    const names = back.map(({ name, session }) => name ?? session.slice(0, 8)).join(', ')
    if (!deps.hasIterm()) {
      const words = `Not opened again after the restart, because that needs iTerm: ${names}`
      log(words)
      await show(words)
      return
    }
    // The disk with their folders can come a moment after the sign-in.
    for (let turn = 0; turn < 60 && back.some(({ cwd }) => !fs.existsSync(cwd)); turn++) await pause(2000)
    fs.mkdirSync(recordsDir, { recursive: true })
    fs.appendFileSync(path.join(recordsDir, 'ended.jsonl'), back.map(({ isAtWork: _, ...row }) => `${JSON.stringify({ ...row, at: Math.floor(now / 1000), why: 'restart', in_iterm: true })}\n`).join(''))
    // Long enough for the wait above. iTerm can be slow to answer just after the sign-in.
    let answer = await deps.restore('5')
    for (let turn = 0; turn < 2 && answer.exitCode !== 0; turn++) { await pause(10_000); answer = await deps.restore('5') }
    log(answer.exitCode === 0 ? `Brought back after a restart: ${names}` : `Could not bring back ${names}: ${answer.report}. By hand: thinkspc sessions restore`)
    if (answer.exitCode !== 0) await show(`Not opened again after the restart: ${names}`)
  }

  async function lookAt(session: Session, kept: Kept): Promise<Found> {
    const file = await transcripts.transcriptOf(session.id)
    if (!file) return null
    const { status, since, name } = session
    const changed = fs.statSync(file).mtimeMs
    if (status === 'waiting') {
      return now - since > ASKS ? { key: `asks ${since}`, words: `${name} has waited ${Math.round((now - since) / MINUTE)} minutes for an answer only a person can give (${session.waitingFor ?? 'a question'}).` } : null
    }
    if (AT_WORK.has(status ?? '') && now - Math.max(changed, since) > HANGS) return { key: `hangs ${changed}`, words: `${name} has a command running and has written nothing for over an hour. It may hang.` }
    if (status !== 'idle' && status !== 'shell') return null
    // Read only when it has something new
    if (kept.changed !== changed) Object.assign(kept, { changed, word: lastWord(file) })
    const word = kept.word
    if (!word?.error || now - word.at > OLD) return null
    const { kind, text } = word.error
    const reset = kind === 'rate_limit' ? limitResetInBlock(text, word.at) : null
    if (reset !== null) {
      if (now < reset + AFTER_RESET || !(word.hasReloaded || session.startedAt > word.at || now > reset + 3 * AFTER_RESET)) return null
    } else if (kind === 'authentication_failed') {
      return { key: 'login', words: 'The Claude login has ended: type /login in one session. Until then they stand still.' }
    } else if (kind !== 'server_error') {
      return { key: `stopped ${word.at}`, words: `${name} has stopped and cannot go on by itself: ${text}` }
    }
    const tries = kept.told && hasWorkedSince(file, kept.told) ? 0 : kept.tries ?? 0
    if (now - Math.max(word.at, reset ?? 0, kept.told ?? 0) < (TRIES[tries] ?? QUIET)) return null
    if (tries >= TRIES.length) return { key: `given up ${kept.told}`, words: `${name} was told to go on ${TRIES.length} times and stopped each time without doing any work: ${text}` }
    Object.assign(kept, { tries: tries + 1, told: now })
    return { tell: reset !== null ? AFTER_LIMIT : AFTER_ERROR }
  }

  /** One look at every open session. */
  async function lookAtAll(note: SessionsWatchNote, sessions: Session[]): Promise<Pick<SessionsWatchNote, 'kept' | 'said'>> {
    const { kept } = note
    // What was said stays so while its session is busy for a moment; the login, which is one for all, for an hour.
    const said = Object.fromEntries(Object.entries(note.said).filter(([key, at]) => now - at < (key === 'login' ? HANGS : OLD)))
    const forThePerson: string[] = []
    for (const each of sessions) {
      let found: Found
      try { found = await lookAt(each, kept[each.id] ??= {}) } catch (error) { found = { key: `unread ${String(error)}`, words: `${each.name} could not be looked at: ${String(error)}` } }
      if (!found) continue
      if ('tell' in found) { await tell(each, found.tell); continue }
      const isLogin = found.key === 'login' // no session can do anything without one
      const key = isLogin ? 'login' : `${each.id} ${found.key}`
      const isNew = !(key in said)
      said[key] = now
      if (!isNew) continue
      log(found.words)
      const by = isLogin ? null : await transcripts.startedBy(each.id)
      const starter = by ? sessions.find(other => other !== each && other.name === by) : undefined
      if (starter) await tell(starter, `${FROM}${found.words} You started it, so see to it, or leave it for the person. This approves nothing.`)
      else forThePerson.push(found.words)
    }
    if (forThePerson.length > 0) await show(forThePerson.join('\n'))
    const open = new Set(sessions.map(({ id }) => id))
    return { said, kept: Object.fromEntries(Object.entries(kept).filter(([id]) => open.has(id))) }
  }

  /** One message to each that was at work when the Mac went down and is back. Whoever wrote to it first has taken over. */
  async function goOn(note: SessionsWatchNote, sessions: Session[]): Promise<Record<string, number>> {
    const wait = { ...note.tell }
    for (const each of sessions) {
      if (!(each.id in wait) || !each.inbox || !each.status) continue
      const since = wait[each.id]
      delete wait[each.id]
      const file = await transcripts.transcriptOf(each.id)
      const word = file ? lastWord(file) : null
      if (each.status !== 'idle' || (word && word.at > since)) continue
      await tell(each, AFTER_RESTART)
      note.kept[each.id] = { ...note.kept[each.id], told: now, tries: 1 }
    }
    return Object.fromEntries(Object.entries(wait).filter(([, since]) => now - since < TELL_FOR))
  }

  return async function look(): Promise<void> {
    const boot = (await run('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid'])).trim()
    const empty: SessionsWatchNote = { boot, lastLook: now, open: 0, problem: null, sessions: {}, tell: {}, kept: {}, said: {} }
    const note = readNote(noteFile) ?? empty
    if (note.boot !== boot) {
      const back = await cutOff(note)
      // First, so that they never come back twice.
      writeNote(noteFile, { ...empty, tell: Object.fromEntries(back.filter(({ session, isAtWork }) => isAtWork || session in note.tell).map(({ session }) => [session, now])) })
      if (back.length > 0) await bringBack(back)
      return
    }
    const { sessions, isUnreadable } = await openSessions(deps, now)
    const problem = isUnreadable ? 'Claude Code changed how it writes down its sessions, so they cannot be looked after until the app is updated.' : null
    if (problem && !note.problem) { log(problem); await show(problem) }
    const recent = Object.entries(note.sessions).filter(([, { at }]) => at > now - SHUTDOWN)
    const flag = (args: string, name: string) => new RegExp(`(?:^|\\s)${name} (\\S+)`).exec(args)?.[1] ?? null
    const open = sessions.map((each): [string, WasOpen] => [each.id, {
      at: now, session: each.id, cwd: each.cwd, name: each.isNamed ? each.name : null, model: flag(each.args, '--model'), mode: flag(each.args, '--permission-mode'), isAtWork: AT_WORK.has(each.status ?? ''),
    }])
    const waiting = await goOn(note, sessions)
    writeNote(noteFile, { ...empty, open: sessions.length, problem, sessions: Object.fromEntries([...recent, ...open]), tell: waiting, ...await lookAtAll(note, sessions) })
  }
}
