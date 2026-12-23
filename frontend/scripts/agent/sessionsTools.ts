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
// What is known of sessions, transcripts and iTerm, and how one is ended, is
// the app's own code.

import { createHash } from 'node:crypto'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { endClaudeSessionBlock, isStillClaudeSessionBlock, type EndClaudeSessionDepsBlock } from '../../electron/src/lego_blocks/claudeSessionEndBlock'
import { CLOSE_TAB_SCRIPT_BLOCK, createItermBlock, quotedBlock, resumeLineBlock } from '../../electron/src/lego_blocks/claudeSessionItermBlock'
import { claudeSessionFilesLeftBlock, claudeSessionUnsavedFilesBlock, memoryOfTreeBlock, type RunGitBlock } from '../../electron/src/lego_blocks/claudeSessionLeftoversBlock'
import { SESSION_ID_BLOCK, isLineBlock, openClaudeRecordsBlock, terminalProcessesBlock, worktreeOfBlock, type OpenClaudeRecordBlock, type RunProgramBlock } from '../../electron/src/lego_blocks/claudeSessionRecordsBlock'
import { createClaudeSessionTranscriptsBlock } from '../../electron/src/lego_blocks/claudeSessionTranscriptsBlock'
import { checkSettingValueBlock } from '../../electron/src/lego_blocks/settingValueBlock'
import { SESSION_DEFAULT_KINDS_BLOCK, type SessionDefaultsBlock } from '../../src/services/lego_blocks/integrations/sessionDefaultsBlock'
import type { SessionsToolsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'

export interface SessionsToolsDeps {
  /** Claude Code's own folder, with `sessions` and `projects` in it. */
  claudeDir: string
  launchDir: string
  /** Where iTerm reads profiles that a program made. */
  profilesDir: string
  /** The folder the command was given in. */
  callerDir: string
  /** iTerm's id of the tab it was given in; null outside iTerm. */
  callerTab: string | null
  /** Every name each project goes by, the one to show first, and its folders. */
  /** What the person set for sessions that say nothing themselves; empty is Claude Code's own. */
  defaults: () => SessionDefaultsBlock
  projects: () => { names: string[]; folders: string[] }[]
  run: RunProgramBlock
  git: RunGitBlock
  isAlive: (pid: number) => boolean
  askToEnd: EndClaudeSessionDepsBlock['askToEnd']
  ownPid?: number
  now?: () => number
  /** Less in a test. */
  opensWithinMs?: number
  helpersEndWithinMs?: number
}

/** A worker is quiet for a moment between two steps too. */
const IDLE_MS = 10 * 60_000
const DAY_MS = 24 * 60 * 60_000
/** Closing a window ends its sessions one after another. */
const TOGETHER_MS = 45_000
const MOST_LISTED = 30
const READ_TAIL = 64 * 1024
const NAME = /^[\p{L}\p{N}]/u
const TAB_IN_A_WINDOW_OF_ITS_OWN_KIND = 'Claude Code session'

/**
 * Open a tab without getting in the person's way: the window in front stays in
 * front, a window shows the tab it showed, and one in the Dock goes back there.
 * The window is the one with a tab of this profile, or with the session `here`.
 * As in the app, a window is named by its id (claudeSessionTabsBlock.ts says why).
 */
const OPEN_ASIDE = `on run argv
  set cmd to item 1 of argv
  set prof to item 2 of argv
  set here to item 3 of argv
  set toDock to (item 4 of argv is "dock")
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
        if here is "" then
          set found to profile name of sessions of tabs of window id w
          set wanted to prof
        else
          set found to id of sessions of tabs of window id w
          set wanted to here
        end if
        repeat with t from 1 to count of found
          if (item t of found) contains wanted then set target to w
        end repeat
      end if
    end repeat
    if target is missing value then
      if here is not "" then return "none"
      set made to missing value
      repeat 6 times
        if made is missing value then
          try
            set made to (create window with profile prof command cmd)
          on error
            delay 0.5
          end try
        end if
      end repeat
      if made is missing value then set made to (create window with default profile command cmd)
      if toDock then set miniaturized of made to true
    else
      set wasInDock to miniaturized of window id target
      tell window id target
        set shown to current tab
        set made to missing value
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
  return "opened"
end run`

/** Type a line, and Enter, into the session on one terminal. */
const TYPE = `on run argv
  set asked to item 1 of argv
  if application "iTerm" is not running then return "none"
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          if item s of item t of found is asked then
            tell session s of tab t of window id w to write text (item 2 of argv)
            return "typed"
          end if
        end repeat
      end repeat
    end repeat
  end tell
  return "none"
end run`

const count = (number: number, one: string): string => `${number} ${one}${number === 1 ? '' : 's'}`
const isWorker = (name: string): boolean => name.startsWith('w-')
const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

function atWork({ state, isRunning }: OpenClaudeRecordBlock): string | null {
  if (state === 'busy') return 'it is at work'
  if (state === 'waiting') return 'it waits for an answer'
  if (state === null) return 'whether it is at work is not known'
  return isRunning ? 'a command still runs' : null
}

const filesLeft = (unsaved: number | null): string | null =>
  (unsaved === null ? 'its files could not be checked' : unsaved > 0 ? `${count(unsaved, 'file')} not saved` : null)

const clock = (at: number, now: number): string =>
  new Date(at).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', ...(new Date(at).toDateString() === new Date(now).toDateString() ? {} : { weekday: 'short' }) })

export function createSessionsTools(deps: SessionsToolsDeps): SessionsToolsBlock {
  const { run, git, isAlive } = deps
  const now = deps.now ?? Date.now
  const sessionsDir = path.join(deps.claudeDir, 'sessions')
  const transcriptsDir = path.join(deps.claudeDir, 'projects')
  const iterm = createItermBlock({ run, launchDir: deps.launchDir, asker: () => 'the app this was asked from' })
  const transcripts = createClaudeSessionTranscriptsBlock(() => transcriptsDir)

  async function openRecords(): Promise<OpenClaudeRecordBlock[]> {
    if (!await fs.stat(sessionsDir).catch(() => null)) throw new Error('Claude Code has not run on this Mac yet.')
    return (await openClaudeRecordsBlock({ sessionsDir, isAlive })).filter(record => !record.isHost)
  }

  /** The session of this name that is open in a tab; a sentence when there is not exactly one. */
  function named(name: string, all: OpenClaudeRecordBlock[]): OpenClaudeRecordBlock {
    const found = all.filter(record => record.name === name)
    if (found.length === 0) throw new Error('no open session of that name')
    if (found.length > 1) throw new Error(`${found.length} sessions of that name; go to them by hand`)
    if (found[0].isBackground) throw new Error('it runs in the background, not in a tab')
    return found[0]
  }

  const terminalOf = async ({ pid }: OpenClaudeRecordBlock) => (await terminalProcessesBlock(run, [pid])).find(process => process.pid === pid)?.tty ?? null

  /** The session this was asked from: the one whose process this one descends from. */
  async function asking(all: OpenClaudeRecordBlock[]): Promise<OpenClaudeRecordBlock | null> {
    const parents = new Map((await run('/bin/ps', ['-axo', 'pid=,ppid='])).split('\n').map(line => line.trim().split(/\s+/).map(Number) as [number, number]))
    const seen = new Set<number>()
    for (let at = deps.ownPid ?? process.pid; at > 1 && !seen.has(at); at = parents.get(at) ?? 0) {
      seen.add(at)
      const found = all.find(record => record.pid === at)
      if (found) return found
    }
    return null
  }

  /** The project a session belongs to: the one its name says (`w-<project>-...`), else the one that holds its folder, else that folder. */
  async function projectOf(name: string, folder: string): Promise<string> {
    const projects = deps.projects().filter(({ names }) => names.length > 0)
    const words = name.replace(/^w-/, '').split(/[^\p{L}\p{N}]+/u)
    const starts = new Set(words.map((_, index) => plain(words.slice(0, index + 1).join(''))))
    const said = projects.flatMap(({ names }) => names.filter(each => plain(each) && starts.has(plain(each))).map(each => ({ shown: names[0], length: plain(each).length })))
    const at = await fs.realpath(folder)
    const holds = await Promise.all(projects.flatMap(({ names, folders }) => folders.map(async (each) => {
      const real = await fs.realpath(each).catch(() => each)
      return { shown: names[0], length: `${at}/`.startsWith(`${real.replace(/\/+$/, '')}/`) ? real.length : 0 }
    })))
    const best = (found: { shown: string; length: number }[]) => found.filter(({ length }) => length > 0).sort((a, b) => b.length - a.length)[0]?.shown
    return best(said) ?? best(holds) ?? path.basename(await worktreeOfBlock(at) ?? at)
  }

  /**
   * iTerm can keep a tab after what ran in it ended. These get a profile that
   * closes it, and that gives a window of their own its title; the rest is the
   * person's default profile. iTerm reads the file as soon as it is there.
   */
  async function profileFor(title: string | null): Promise<string> {
    const name = title ?? TAB_IN_A_WINDOW_OF_ITS_OWN_KIND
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
      // Elsewhere first: iTerm must not read half a file.
      const draft = path.join(deps.launchDir, `profile-${process.pid}`)
      await fs.mkdir(deps.launchDir, { recursive: true, mode: 0o700 })
      await fs.writeFile(draft, text)
      await fs.copyFile(draft, `${file}.new`)
      await fs.rename(`${file}.new`, file)
      await fs.rm(draft, { force: true })
    }
    return name
  }

  async function openAside(line: string, title: string | 'here', isShown = false): Promise<void> {
    const isHere = title === 'here'
    if (isHere && !deps.callerTab) throw new Error('--window here needs an iTerm tab, and this was not asked from one.')
    if (!isHere && !isLineBlock(title, 100)) throw new Error('That is no name for a window.')
    const said = await iterm.openTab(OPEN_ASIDE, line, [await profileFor(isHere ? null : title), isHere ? deps.callerTab! : '', isShown ? 'shown' : 'dock'])
    if (said === 'none') throw new Error('The window this was asked from was not found in iTerm, so nothing was opened.')
  }

  /** The option, else what the person set; empty is Claude Code's own. */
  function chosen(name: keyof SessionDefaultsBlock, option: string | undefined): string {
    return checkSettingValueBlock(SESSION_DEFAULT_KINDS_BLOCK[name], option ?? deps.defaults()[name]) as string
  }
  function compactingAt(option: string | undefined): string {
    const percent = chosen('compactAt', option)
    return percent && `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=${percent} `
  }

  async function isOpenWithin(name: string, ms: number): Promise<boolean> {
    for (const end = Date.now() + ms; ;) {
      if ((await openRecords()).some(record => record.name === name)) return true
      if (Date.now() >= end) return false
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  }

  /** Ended in the last day and not open: the latest first. */
  async function ended(open: OpenClaudeRecordBlock[]) {
    const found: { id: string; file: string; at: number; size: number }[] = []
    for (const home of await fs.readdir(transcriptsDir).catch(() => [])) {
      for (const entry of await fs.readdir(path.join(transcriptsDir, home)).catch(() => [])) {
        const id = entry.replace(/\.jsonl$/, '')
        if (id === entry || !SESSION_ID_BLOCK.test(id) || open.some(record => record.id === id)) continue
        const file = path.join(transcriptsDir, home, entry)
        const stat = await fs.lstat(file).catch(() => null)
        if (stat?.isFile() && now() - stat.mtimeMs < DAY_MS) found.push({ id, file, at: stat.mtimeMs, size: stat.size })
      }
    }
    const listed: { id: string; at: number; name: string; folder: string }[] = []
    for (const { id, file, at, size } of found.sort((a, b) => b.at - a.at)) {
      if (listed.length === MOST_LISTED) break
      const handle = await fs.open(file, 'r')
      let tail: string
      try {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(Math.min(READ_TAIL, size)), 0, Math.min(READ_TAIL, size), Math.max(0, size - READ_TAIL))
        tail = buffer.toString('utf8', 0, bytesRead)
      } finally { await handle.close() }
      // One that a program asked a single question ran in no tab.
      if ([...tail.matchAll(/"entrypoint":"([^"]*)"/g)].pop()?.[1] !== 'cli') continue
      if (await transcripts.latestOf(id, open) !== id) continue
      const closed = await transcripts.closedSession(id).catch(() => null)
      if (closed) listed.push({ id, at, name: closed.name ?? id.slice(0, 8), folder: closed.folder })
    }
    return listed
  }

  function endedText(listed: Awaited<ReturnType<typeof ended>>): string {
    const lines = listed.flatMap(({ id, at, name, folder }, index) => [
      ...(index > 0 && listed[index - 1].at - at > TOGETHER_MS ? [''] : []),
      `  ${clock(at, now())}  ${name}  ${id.slice(0, 8)}  ${folder}`,
    ])
    return ['Ended in the last day; those without a line between them ended together. One closed on purpose looks the same here as one that was cut off.', ...lines, '', 'Bring some back: thinkspc sessions restore <name or id> ...'].join('\n')
  }

  /** Ends one; the reason when it stays. */
  async function close(name: string, isAnyway: boolean, own: number | undefined): Promise<string> {
    const look = async () => named(name, await openRecords())
    let record = await look()
    if (record.pid === own) throw new Error('this is the session you are asking from')
    if (!isAnyway) {
      const why = [atWork(record), filesLeft(await claudeSessionUnsavedFilesBlock(record.folder, git))].filter(Boolean)
      if (why.length > 0) throw new Error(`${why.join(', ')}; --anyway closes it all the same`)
      // The check took a moment, and it may have been given work.
      const before = record
      record = await look()
      if (record.pid !== before.pid || atWork(record)) throw new Error('it changed while it was looked at')
    }
    const said = await endClaudeSessionBlock({ record, host: null, tty: await terminalOf(record) }, {
      run, isAlive, askToEnd: deps.askToEnd, helpersEndWithinMs: deps.helpersEndWithinMs,
      stopInBackground: () => Promise.reject(new Error('not in a tab')),
      closeTab: tty => iterm.ask(CLOSE_TAB_SCRIPT_BLOCK, [tty], true),
    })
    if (said === 'not-it') throw new Error('its process is not the one it was, so nothing was done')
    if (said === 'still-open') throw new Error('it was asked to end and has not yet; nothing more was done to it')
    return said === 'stored' ? `closed ${name}` : `closed ${name}; its tab stays, because something else runs there or iTerm did not close it`
  }

  /** Does it for each, whatever becomes of the others; throws all that was said when one did not go. */
  async function each(names: string[], act: (name: string) => Promise<string>, failed: string): Promise<{ report: string }> {
    const said: string[] = []
    let isBad = false
    for (const name of names) {
      try { said.push(await act(name)) } catch (error) {
        isBad = true
        said.push(`${failed} ${name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (isBad) throw new Error(said.join('\n'))
    return { report: said.join('\n') }
  }

  const namesIn = (names: string): string[] => [...new Set(names.split('\n').map(name => name.trim()).filter(Boolean))]

  return {
    'sessions.new': async ({ name, folder: givenFolder, brief: givenBrief, model: givenModel, window, compactAt }) => {
      if (!isLineBlock(name, 100) || !NAME.test(name)) throw new Error('A name is one line that starts with a letter or a number.')
      const model = chosen('model', givenModel)
      const folder = path.resolve(deps.callerDir, givenFolder)
      if (!isLineBlock(folder, 4096) || !(await fs.stat(folder).catch(() => null))?.isDirectory()) throw new Error(`There is no folder ${folder}`)
      const brief = givenBrief === undefined ? null : path.resolve(deps.callerDir, givenBrief)
      if (brief !== null && (!isLineBlock(brief, 4096) || !(await fs.stat(brief).catch(() => null))?.isFile())) throw new Error(`There is no brief ${brief}`)
      const compacting = compactingAt(compactAt)
      const all = await openRecords()
      if (all.some(record => record.name === name)) throw new Error(`A session called ${name} is open already.`)

      const from = await asking(all)
      // Between sessions in different modes, messages wait for the person. The mode that asks nothing is never passed on.
      const mode = from ? (await transcripts.closedSession(from.id).catch(() => null))?.mode ?? null : null
      const words = ['claude', '-n', quotedBlock(name)]
      if (model) words.push('--model', quotedBlock(model))
      if (mode && mode !== 'plan') words.push('--permission-mode', mode)
      // The first line says that a session was started by another (sessionAuthorshipBlock.ts reads it).
      if (brief) words.push(quotedBlock(`[spawned-by: ${from?.name.replace(/[\]\\"]/g, '') || 'unknown'} via thinkspc sessions]\nRead the brief at ${brief} and carry it out.`))
      const title = window ?? `${await projectOf(name, folder)} workers`
      await openAside(`cd ${quotedBlock(folder)} && ${compacting}${words.join(' ')}`, title)
      const where = title === 'here' ? 'this window' : `the window "${title}"`
      if (await isOpenWithin(name, deps.opensWithinMs ?? 20_000)) return { report: `started ${name} in ${folder}, in ${where}${model ? `, on ${model}` : ''}` }
      return { report: `a tab for ${name} is open in ${where}, but Claude Code does not say yet that it runs. Look at the tab: it may ask something, or claude is not installed.` }
    },

    'sessions.type': async ({ name, text }) => {
      if (!isLineBlock(text, 4000)) throw new Error('Type one line. Longer words go in a file, or in a message to the session.')
      const record = named(name, await openRecords())
      if (record.state === 'waiting') throw new Error(`${name} waits for an answer from the person, and what is typed would give it. Nothing was typed.`)
      const tty = await terminalOf(record)
      if (!tty || !await isStillClaudeSessionBlock(record, { run }) || await iterm.ask(TYPE, [tty, text], true) !== 'typed') throw new Error(`${name} is open, but not in an iTerm tab. Nothing was typed.`)
      return { report: `typed into ${name}` }
    },

    'sessions.close': async ({ names, anyway }) => {
      const own = (await asking(await openRecords()))?.pid
      // One after another: iTerm counts its tabs anew when one closes.
      return each(namesIn(names), name => close(name, anyway === 'true', own), 'left open')
    },

    'sessions.done': async () => {
      const idleFor = ({ since }: OpenClaudeRecordBlock) => (since ? now() - Date.parse(since) : 0)
      const quiet = (await openRecords()).filter(record => isWorker(record.name) && record.state === 'quiet' && idleFor(record) >= IDLE_MS).sort((a, b) => idleFor(b) - idleFor(a))
      const listed = await run('/bin/ps', ['-axo', 'pid=,ppid=,rss=']).catch(() => '')
      const finished: string[] = []
      const others: string[] = []
      let total = 0
      for (const record of quiet) {
        const left = await claudeSessionFilesLeftBlock(record.folder, await transcripts.startedBy(record.id).catch(() => null), git)
        const commits = left.unmergedCommits === null ? (left.unsavedFiles === null ? null : 'no main branch to compare with') : left.unmergedCommits > 0 ? `${count(left.unmergedCommits, 'commit')} not on main` : null
        const reasons = [atWork(record), filesLeft(left.unsavedFiles), commits].filter(Boolean)
        if (reasons.length > 0) { others.push(`  ${record.name}: ${reasons.join(', ')}`); continue }
        const memory = memoryOfTreeBlock(listed, record.pid)
        total += memory ?? 0
        const minutes = Math.round(idleFor(record) / 60_000)
        finished.push(`  ${record.name}  idle ${minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`}${memory ? `, ${memory} MB` : ''}`)
      }
      return { report: [`finished: ${finished.length}${total ? `, ${total} MB` : ''}`, ...finished, ...(others.length > 0 ? ['idle, not finished:', ...others] : [])].join('\n') }
    },

    'sessions.restore': async ({ names, compactAt }) => {
      const listed = await ended(await openRecords())
      if (!names) return { report: listed.length > 0 ? endedText(listed) : 'No session ended in the last day.' }
      const compacting = compactingAt(compactAt)
      return each(namesIn(names), async (name) => {
        const found = listed.filter(entry => entry.name === name || entry.id === name || entry.id.slice(0, 8) === name)
        if (found.length === 0) throw new Error('it did not end in the last day, or is open')
        if (found.length > 1) throw new Error(`${found.length} of that name ended; say which by its id: ${found.map(({ id }) => id.slice(0, 8)).join(', ')}`)
        const closed = await transcripts.closedSession(found[0].id)
        const line = resumeLineBlock(found[0].id, closed, compacting)
        if (isWorker(found[0].name)) await openAside(line, `${await projectOf(found[0].name, closed.folder)} workers`)
        else await openAside(line, 'Restored sessions', true)
        return `back: ${name}`
      }, 'not back')
    },
  }
}
