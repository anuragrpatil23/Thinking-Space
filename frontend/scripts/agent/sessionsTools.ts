// ⚠ SECURITY-CRITICAL: what `thinkspc sessions` does with the person's terminal.
//
// It opens tabs, types into one and ends sessions, which the app's window must
// never do (typing) or only after a dialog (the rest). It may, because it runs
// with the rights of the shell that called it, which could do the same with
// osascript and kill. So this file stays here, where nothing the app loads can
// reach it, and the scripts below never move to electron/src
// (docs/contracts/SECURITY.md, "Sessions from the command line";
// tests/sessionsCommand.test.ts).
//
// It took the place of a shell script that sessions call all day and read the
// answers of: what it does, its words and its exit codes are that script's.
// What is known of sessions, transcripts and iTerm is the app's own code.

import { createHash } from 'node:crypto'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { closeEmptyTabBlock, type EndClaudeSessionDepsBlock } from '../../electron/src/lego_blocks/claudeSessionEndBlock'
import { CLOSE_TAB_SCRIPT_BLOCK, createItermBlock, quotedBlock } from '../../electron/src/lego_blocks/claudeSessionItermBlock'
import { claudeSessionFilesLeftBlock, claudeSessionUnsavedFilesBlock, memoryOfTreeBlock, type RunGitBlock } from '../../electron/src/lego_blocks/claudeSessionLeftoversBlock'
import { SESSION_ID_BLOCK, openClaudeRecordsBlock, terminalProcessesBlock, type OpenClaudeRecordBlock, type RunProgramBlock } from '../../electron/src/lego_blocks/claudeSessionRecordsBlock'
import { createClaudeSessionTranscriptsBlock } from '../../electron/src/lego_blocks/claudeSessionTranscriptsBlock'
import type { SessionsToolResult, SessionsToolsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'

export interface SessionsToolsDeps {
  /** Claude Code's own folder, with `sessions` and `projects` in it. */
  claudeDir: string
  launchDir: string
  /** Where iTerm reads profiles that a program made. */
  profilesDir: string
  /**
   * `closed.jsonl` is written here at every close. `ended.jsonl` is only read:
   * a hook of the person's own can note there how each session ended.
   */
  recordsDir: string
  /** The folder the command was given in. */
  callerDir: string
  /** SPAWNED_BY, WORKER_MODEL, WORKER_WINDOW, ITERM_SESSION_ID, CLOSE_WAIT and CLOSE_TAB_WAIT are read. */
  env: Record<string, string | undefined>
  /** The person's projects: key, everyday name, folders. */
  projects: () => { key: string; name: string; folders: string[] }[]
  run: RunProgramBlock
  /** The same, given up after so many milliseconds: a tab that stays does no harm, so iTerm is not waited for. */
  runWithin: (ms: number) => RunProgramBlock
  git: RunGitBlock
  isAlive: (pid: number) => boolean
  askToEnd: EndClaudeSessionDepsBlock['askToEnd']
  ownPid?: number
  /** Between two steps; none in a test. */
  pause?: (ms: number) => Promise<void>
}

const DEFAULT_MODEL = 'claude-opus-5-6'
/** Workers compact at half their context. */
const COMPACT_AT = 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 '
/** A worker is quiet for a moment between two steps too. */
const IDLE_MS = 10 * 60_000
const DAY_MINUTES = 24 * 60
/** Closing a window ends its sessions one after another. */
const TOGETHER_S = 45
/** Ends that were meant. */
const MEANT = new Set(['prompt_input_exit', 'clear', 'logout', 'resume'])
const PLAIN_PROFILE = 'Claude Code session'

/**
 * Open a tab without getting in the person's way: the window in front stays in
 * front, a window shows the tab it showed, and one in the Dock goes back there.
 * Found by its title, by the session `here`, or by its id. As in the app, a
 * window is named by its id (claudeSessionTabsBlock.ts says why).
 */
const OPEN_ASIDE = `on run argv
  set cmd to item 1 of argv
  set prof to item 2 of argv
  set how to item 3 of argv
  set wanted to item 4 of argv
  set toDock to (item 5 of argv is "dock")
  set target to missing value
  set frontId to missing value
  tell application "iTerm"
    set wasFront to frontmost
    set ids to id of windows
    if (count of ids) > 0 then
      try
        set frontId to id of current window
      end try
    end if
    repeat with i from 1 to count of ids
      set w to item i of ids
      if target is missing value then
        try
          if how is "window" then
            if (w as string) is wanted then set target to w
          else if how is "title" then
            if (name of window id w) is wanted then set target to w
            set found to profile name of sessions of tabs of window id w
            repeat with t from 1 to count of found
              if (item t of found) contains prof then set target to w
            end repeat
          else
            set found to id of sessions of tabs of window id w
            repeat with t from 1 to count of found
              if (item t of found) contains wanted then set target to w
            end repeat
          end if
        end try
      end if
    end repeat
    -- asked from outside iTerm: the window in front
    if target is missing value and how is "here" then set target to frontId
    set made to missing value
    if target is missing value then
      repeat 6 times
        if made is missing value then
          try
            set made to (create window with profile prof command cmd)
          on error -- iTerm has not read the profile yet
            delay 0.5
          end try
        end if
      end repeat
      if made is missing value then set made to (create window with default profile command cmd)
      set target to id of made
      if toDock then set miniaturized of window id target to true
    else
      set wasInDock to miniaturized of window id target
      tell window id target
        set shown to current tab
        repeat 6 times
          if made is missing value then
            try
              set made to (create tab with profile prof command cmd)
            on error
              delay 0.5
            end try
          end if
        end repeat
        if made is missing value then create tab with default profile command cmd
        select shown
      end tell
      if wasInDock then set miniaturized of window id target to true
    end if
    if wasFront and frontId is not missing value then select window id frontId
  end tell
  return target as string
end run`

/** Type a line, and Enter, into the first tab whose title holds this name. */
const TYPE = `on run argv
  set want to item 1 of argv
  set txt to item 2 of argv
  if application "iTerm" is not running then return "no tab named " & want
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to name of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          set shownAs to item s of item t of found
          if shownAs starts with (want & " ") or shownAs is want or shownAs contains (" " & want & " ") then
            tell session s of tab t of window id w to write text txt
            return "typed into " & shownAs
          end if
        end repeat
      end repeat
    end repeat
  end tell
  return "no tab named " & want
end run`

const count = (number: number, one: string): string => `${number} ${one}${number === 1 ? '' : 's'}`
const isWorker = (name: string | null): boolean => name?.startsWith('w-') ?? false
const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, '')
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const secondsOf = (value: string | undefined, otherwise: number): number => (value && Number.isFinite(Number(value)) ? Number(value) : otherwise)

const STATES: Record<string, string | null> = { idle: null, busy: 'it is at work', waiting: 'it waits for an answer', shell: 'a command still runs' }
const atWork = ({ status }: OpenClaudeRecordBlock): string | null =>
  (status !== null && Object.prototype.hasOwnProperty.call(STATES, status) ? STATES[status] : `its state is not known (${status ?? 'None'})`)

const filesLeft = (unsaved: number | null): string | null =>
  (unsaved === null ? 'its files could not be checked' : unsaved > 0 ? `${count(unsaved, 'file')} not saved` : null)

/** What is said while a command works, and whether it ends well. */
class Answer {
  readonly lines: SessionsToolResult['lines'] = []
  isBad = false
  say(text: string) { this.lines.push({ text, isError: false }) }
  complain(text: string) { this.lines.push({ text, isError: true }); this.isBad = true }
}

interface Ended { at: number; session: string; cwd: string | null; why: string | null; in_iterm: boolean; name: string | null; model: string | null; mode: string | null }

export function createSessionsTools(deps: SessionsToolsDeps): SessionsToolsBlock {
  const { run, git, isAlive, env } = deps
  const pause = deps.pause ?? ((ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) }))
  const sessionsDir = path.join(deps.claudeDir, 'sessions')
  const itermWith = (runs: RunProgramBlock) => createItermBlock({ run: runs, launchDir: deps.launchDir, asker: () => 'the app this was asked from' })
  const iterm = itermWith(run)
  const transcripts = createClaudeSessionTranscriptsBlock(() => path.join(deps.claudeDir, 'projects'))
  const closeWait = secondsOf(env.CLOSE_WAIT, 30)
  const tabWait = secondsOf(env.CLOSE_TAB_WAIT, 25)

  const answering = <Input>(work: (input: Input, answer: Answer) => Promise<void>) => async (input: Input): Promise<SessionsToolResult> => {
    const answer = new Answer()
    try {
      if (!await fs.stat(deps.claudeDir).catch(() => null)) throw new Error('Claude Code has not run on this Mac yet.')
      await work(input, answer)
    } catch (error) { answer.complain(messageOf(error)) }
    return { report: answer.lines.map(({ text }) => text).join('\n'), lines: answer.lines, exitCode: answer.isBad ? 1 : 0 }
  }

  // ── Who is open ──

  /** Those still run by the process that wrote the record: after a restart the number can be anyone's. */
  async function alive(records: OpenClaudeRecordBlock[]): Promise<OpenClaudeRecordBlock[]> {
    const there = records.filter(({ pid }) => isAlive(pid))
    if (there.length === 0) return []
    const asked = (args: string[]) => run('/usr/bin/env', ['TZ=UTC', 'LC_ALL=C', '/bin/ps', ...args])
    // It fails when one of them ended meanwhile; the whole list does not.
    const listed = await asked(['-o', 'pid=,lstart=', '-p', there.map(({ pid }) => pid).join(',')]).catch(() => asked(['-axo', 'pid=,lstart=']))
      .catch(() => { throw new Error('the Mac is too busy to say which sessions are open; nothing was done') })
    const began = new Map(listed.split('\n').map((line) => { const [pid, ...rest] = line.trim().split(/\s+/); return [Number(pid), rest.join(' ')] }))
    return there.filter(record => record.began !== null && began.get(record.pid) === record.began.trim().split(/\s+/).join(' '))
  }

  const openRecords = async () => alive((await openClaudeRecordsBlock({ sessionsDir, isAlive })).filter(({ hasName }) => hasName))

  /** This process and those it was started from: a session does not close itself. */
  async function ownLine(): Promise<Set<number>> {
    const listed = await run('/bin/ps', ['-axo', 'pid=,ppid=']).catch(() => { throw new Error('the Mac is too busy to look at its processes; nothing was done') })
    const parents = new Map(listed.split('\n').map(line => line.trim().split(/\s+/).map(Number) as [number, number]))
    const line = new Set<number>()
    for (let at = deps.ownPid ?? process.pid; at > 1 && !line.has(at); at = parents.get(at) ?? 0) line.add(at)
    return line
  }

  // ── Where one opens ──

  /** The project a session belongs to: the one its name says (`w-<project>-...`), else the one that holds its folder, else that folder. */
  async function projectOf(givenFolder: string, name: string): Promise<string> {
    const folder = await fs.realpath(givenFolder)
    let said = { length: 0, shown: '' }
    let best = { length: 0, shown: '' }
    for (const { key, name: everyday, folders } of deps.projects()) {
      const shown = everyday || key
      for (const word of [key, everyday]) if (plain(word) && plain(name.replace(/^w-/, '')).startsWith(plain(word)) && word.length > said.length) said = { length: word.length, shown }
      for (const each of folders) {
        const real = (await fs.realpath(each).catch(() => each)).replace(/\/+$/, '')
        if (`${folder}/`.startsWith(`${real}/`) && real.length > best.length) best = { length: real.length, shown }
      }
    }
    const found = said.shown || best.shown || path.basename(folder)
    // Written the way the person wants it.
    if (found !== found.toLowerCase()) return found
    const words = found.replace(/-/g, ' ').split(/\s+/).filter(Boolean).map(word => (word === 'ai' ? 'AI' : word))
    return words.map((word, index) => (index === 0 ? word.slice(0, 1).toUpperCase() + word.slice(1) : word)).join(' ')
  }

  /**
   * iTerm can keep a tab after what ran in it ended. These get a profile that
   * closes it, and that gives a window made with it its title; the rest is the
   * person's default profile. iTerm reads the file as soon as it is there.
   */
  async function profileFor(title: string | null): Promise<string> {
    const name = title ?? PLAIN_PROFILE
    const id = createHash('sha256').update(`thinking-space ${name}`).digest('hex').toUpperCase()
    const profile = {
      Name: name,
      Guid: [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20, 32)].join('-'),
      'Close Sessions On End': true,
      // The title is a template in iTerm, where a backslash begins a formula.
      ...(title ? { 'Use Custom Window Title': true, 'Custom Window Title': title.replace(/\\/g, '') } : {}),
    }
    const file = path.join(deps.profilesDir, `thinking-space-${id.slice(0, 8).toLowerCase()}.json`)
    const text = `${JSON.stringify({ Profiles: [profile] }, null, 2)}\n`
    if (await fs.readFile(file, 'utf-8').catch(() => '') !== text) {
      await fs.mkdir(deps.profilesDir, { recursive: true })
      // Whole or not at all, and hidden until then: iTerm must not read half a file.
      const draft = path.join(deps.profilesDir, `.thinking-space-${process.pid}`)
      await fs.writeFile(draft, text)
      await fs.rename(draft, file)
    }
    return name
  }

  /** In the window of this title, beside the tab this was asked from, or in the window of this id (null: a new one, on screen). Gives the window's id. */
  async function openAside(line: string, where: { title: string } | 'here' | { window: string | null }): Promise<string> {
    if (where === 'here') return iterm.openTab(OPEN_ASIDE, line, [await profileFor(null), 'here', (env.ITERM_SESSION_ID ?? '').replace(/^[^:]*:/, ''), 'dock'])
    if ('title' in where) return iterm.openTab(OPEN_ASIDE, line, [await profileFor(where.title), 'title', where.title, 'dock'])
    return iterm.openTab(OPEN_ASIDE, line, [await profileFor(null), 'window', where.window ?? '', 'shown'])
  }

  // ── What was written down of closing ──

  async function readLines<Row>(file: string): Promise<Row[]> {
    const text = await fs.readFile(path.join(deps.recordsDir, file), 'utf-8').catch(() => '')
    return text.split('\n').flatMap((line) => { try { return line.trim() ? [JSON.parse(line) as Row] : [] } catch { return [] } })
  }
  const lastOf = (rows: { at: number; session: string }[], session: string): number => Math.max(0, ...rows.filter(row => row.session === session).map(({ at }) => at))

  const typeInto = (name: string, text: string, answer: Answer) => iterm.ask(TYPE, [name, text]).then(said => answer.say(said))

  return {
    'sessions.new': answering(async ({ name, folder: givenFolder, brief: givenBrief, model: givenModel }, answer) => {
      const model = givenModel || env.WORKER_MODEL || DEFAULT_MODEL
      const folder = path.resolve(deps.callerDir, givenFolder ?? '')
      if (!(await fs.stat(folder).catch(() => null))?.isDirectory() || !givenFolder) throw new Error(`no folder ${givenFolder ?? ''}`)
      const brief = givenBrief ? path.resolve(deps.callerDir, givenBrief) : null
      if (brief && !(await fs.stat(brief).catch(() => null))?.isFile()) throw new Error(`no brief ${givenBrief}`)
      // auto, whatever mode the session that asks is in: between sessions in different modes, messages wait for the person.
      const words = ['claude', '-n', quotedBlock(name), '--model', quotedBlock(model), '--permission-mode', 'auto']
      // The first line says that a session was started by another. Its words are read by the app (sessionAuthorshipBlock.ts) and by records of the person's.
      if (brief) words.push(quotedBlock(`[spawned-by: ${env.SPAWNED_BY || 'unknown'} via sessions.sh]\nRead the brief at ${brief} and carry it out.`))
      const window = env.WORKER_WINDOW || `${await projectOf(folder, name)} workers`
      await openAside(`cd ${quotedBlock(folder)} && ${COMPACT_AT}${words.join(' ')}`, window === 'here' ? 'here' : { title: window })
      answer.say(`started ${name} in ${folder} on ${model}`)
    }),

    'sessions.compact': answering(({ name }, answer) => typeInto(name, '/compact', answer)),
    'sessions.type': answering(({ name, text }, answer) => typeInto(name, text ?? '', answer)),

    'sessions.close': answering(async ({ names: given, anyway }, answer) => {
      const isAnyway = anyway === 'true'
      const names = [...new Set(given.split('\n').filter(Boolean))]
      const open = await openRecords()
      const own = await ownLine()
      const ending: { name: string; pid: number; tty: string | null }[] = []
      for (const name of names) {
        const found = open.filter(record => record.name === name)
        const [record] = found
        let why: string | null = null
        if (found.length !== 1) why = found.length === 0 ? 'no open session of that name' : `${found.length} sessions of that name; close them by hand`
        else if (own.has(record.pid)) why = 'this is the session you are asking from'
        else if (record.isBackground) why = 'it runs in the background, not in a tab'
        else if (!isAnyway) {
          why = [atWork(record), filesLeft(await claudeSessionUnsavedFilesBlock(record.folder, git))].filter(Boolean).join(', ')
          if (why) why += '; --anyway closes it all the same'
        }
        if (why) { answer.complain(`left open ${name}: ${why}`); continue }
        const tty = (await terminalProcessesBlock(run, [record.pid]).catch(() => [])).find(({ pid }) => pid === record.pid)?.tty ?? null
        // Looked at once more, right before: the checks took a moment, and it may have been given work.
        const now = (await openRecords()).find(({ pid }) => pid === record.pid)
        if (now?.name !== name || (!isAnyway && now.status !== record.status)) { answer.complain(`left open ${name}: it changed while it was looked at`); continue }
        // A session ended by a signal looks cut off, and `restore` would bring it back. This says it was meant.
        await fs.mkdir(deps.recordsDir, { recursive: true })
        await fs.appendFile(path.join(deps.recordsDir, 'closed.jsonl'), `${JSON.stringify({ at: Date.now() / 1000, session: record.id, name })}\n`)
        deps.askToEnd(record.pid, 'SIGTERM')
        ending.push({ name, pid: record.pid, tty })
      }
      const closed: typeof ending = []
      for (const until = Date.now() + closeWait * 1000; ending.length > 0 && Date.now() < until;) {
        for (const each of ending.filter(({ pid }) => !isAlive(pid))) {
          ending.splice(ending.indexOf(each), 1)
          closed.push(each)
          answer.say(`closed ${each.name}`)
        }
        if (ending.length > 0) await pause(300)
      }
      for (const { name, pid } of ending) answer.complain(`${name} was asked to end and has not yet after ${closeWait} seconds (process ${pid}); nothing more was done to it`)
      const until = Date.now() + tabWait * 1000
      // iTerm is asked for one after another: it counts its tabs anew when one closes.
      let asked: Promise<unknown> = Promise.resolve()
      const inTurn = (tty: string): Promise<string> => {
        const answered = asked.then(() => itermWith(deps.runWithin(Math.max(1, until - Date.now()))).ask(CLOSE_TAB_SCRIPT_BLOCK, [tty], true))
        asked = answered.catch(() => undefined)
        return answered
      }
      const isGone = await Promise.all(closed.map(({ tty }) => tty !== null && closeEmptyTabBlock(tty, { run, askToEnd: deps.askToEnd, closeTab: inTurn, helpersEndWithinMs: Math.min(10_000, tabWait * 1000) }).catch(() => false)))
      const stayed = closed.filter((_, index) => !isGone[index]).map(({ name }) => name)
      if (stayed.length > 0) answer.say(`the empty tab stays, iTerm did not close it: ${stayed.join(', ')}`)
    }),

    'sessions.done': answering(async (_input, answer) => {
      const idleFor = ({ since }: OpenClaudeRecordBlock) => Date.now() - (since ? Date.parse(since) : 0)
      const quiet = (await openRecords()).filter(record => isWorker(record.name) && record.state === 'quiet' && idleFor(record) >= IDLE_MS).sort((a, b) => idleFor(b) - idleFor(a))
      // Without it only the memory is not known.
      const listed = await run('/bin/ps', ['-axo', 'pid=,ppid=,rss=']).catch(() => '')
      const finished: string[] = []
      const others: string[] = []
      let total = 0
      for (const record of quiet) {
        let isCommitsProblem = false
        const left = await claudeSessionFilesLeftBlock(record.folder, await transcripts.startedBy(record.id).catch(() => null), git, () => { isCommitsProblem = true })
        const commits = left.unmergedCommits === null
          ? (isCommitsProblem ? 'its commits could not be checked' : left.unsavedFiles === null ? null : 'no main branch to compare with')
          : left.unmergedCommits > 0 ? `${count(left.unmergedCommits, 'commit')} not on main` : null
        const reasons = [atWork(record), filesLeft(left.unsavedFiles), commits].filter(Boolean)
        if (reasons.length > 0) { others.push(`  ${record.name}: ${reasons.join(', ')}`); continue }
        const memory = memoryOfTreeBlock(listed, record.pid) ?? 0
        total += memory
        const idle = idleFor(record)
        finished.push(`  ${record.name}  idle ${idle >= 3_600_000 ? `${Math.round(idle / 3_600_000)} h` : `${Math.round(idle / 60_000)} min`}${memory ? `, ${memory} MB` : ''}`)
      }
      answer.say([`finished: ${finished.length}${total ? `, ${total} MB` : ''}`, ...finished, ...(others.length > 0 ? ['idle, not finished:', ...others] : [])].join('\n'))
    }),

    'sessions.restore': answering(async ({ minutes: given }, answer) => {
      const minutes = given ? Number(given) : DAY_MINUTES
      if (!Number.isFinite(minutes)) throw new Error(`${given} is no number of minutes`)
      const log = path.join(deps.recordsDir, 'ended.jsonl')
      const stat = await fs.stat(log).catch(() => null)
      // Claude Code writes the same when a session is closed on purpose and when it is cut off.
      if (!stat) throw new Error(`which sessions were cut off cannot be known: no hook of yours writes down how they end, in ${log}`)
      // The sessions of a window just closed are still writing themselves down.
      if (Date.now() - stat.mtimeMs < 5000) await pause(6000)
      const [rows, closings] = await Promise.all([readLines<Ended>('ended.jsonl'), readLines<{ at: number; session: string }>('closed.jsonl')])
      /** Left out before they are put together: one closed after a crash would stand for the last cut, and the crash would not be found. */
      const isOnPurpose = ({ session }: Ended) => { const asked = lastOf(closings, session); return asked > 0 && lastOf(rows, session) - asked < closeWait + 60 }
      const cutOff = rows.filter(row => row.in_iterm && !isOnPurpose(row) && !MEANT.has(row.why ?? '') && row.at > Date.now() / 1000 - minutes * 60).sort((a, b) => b.at - a.at)
      const apart = cutOff.findIndex((row, index) => index > 0 && cutOff[index - 1].at - row.at > TOGETHER_S)
      const group = cutOff.slice(0, apart < 0 ? undefined : apart).reverse()
      const seen = new Set((await openClaudeRecordsBlock({ sessionsDir, isAlive })).map(({ id }) => id))
      const listed: (Ended & { cwd: string })[] = []
      for (const row of group) {
        if (seen.has(row.session) || !SESSION_ID_BLOCK.test(row.session) || !row.cwd || !await transcripts.transcriptOf(row.session) || !(await fs.stat(row.cwd).catch(() => null))?.isDirectory()) continue
        seen.add(row.session)
        listed.push({ ...row, cwd: row.cwd })
      }
      if (listed.length === 0) throw new Error(`nothing was cut off ${given ? `in the last ${given} minutes` : ''}`)
      let together: string | null = null
      for (const { session, name, model, mode, cwd } of listed) {
        const words = ['claude', '--resume', session, ...[['-n', name], ['--model', model], ['--permission-mode', mode]].flatMap(([flag, value]) => (value ? [flag!, quotedBlock(value)] : []))]
        const line = `cd ${quotedBlock(cwd)} && ${isWorker(name) ? COMPACT_AT : ''}${words.join(' ')}`
        if (isWorker(name)) await openAside(line, { title: `${await projectOf(cwd, name!)} workers` })
        else together = await openAside(line, { window: together })
        answer.say(`back: ${name || session.slice(0, 8)}`)
        await pause(1000)
      }
    }),
  }
}
