import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { execFileSync } from 'child_process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { madeUpItermBlock } from './helpers/madeUpItermBlock'
import { createClaudeSessionLimitBlock } from '../electron/src/lego_blocks/claudeSessionLimitBlock'
import { createClaudeSessionTabsBlock } from '../electron/src/lego_blocks/claudeSessionTabsBlock'

// The rule under test (docs/contracts/SECURITY.md): an id goes in, and all that
// comes of it is a tab selected, or a tab opened that resumes that session.

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
let root: string
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'session-tabs-'))); for (const name of ['sessions', 'projects', 'work']) mkdirSync(join(root, name)) })
afterEach(() => rmSync(root, { recursive: true, force: true }))

const record = (pid: number, more: Record<string, unknown> = {}) =>
  writeFileSync(join(root, 'sessions', `${pid}.json`), JSON.stringify({ pid, sessionId: A, cwd: join(root, 'work'), name: 'tutor', nameSource: 'user', kind: 'interactive', status: 'idle', statusUpdatedAt: 1_797_000_000_000, ...more }))

function transcript(id: string, folder: string, entries: object[] = []) {
  const home = join(root, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, `${id}.jsonl`), [{ type: 'user', cwd: folder }, ...entries].map(entry => JSON.stringify(entry)).join('\n'))
}

/** `iterm` answers what osascript is asked; the last word of a command is kept as the file it ran. */
function setUp({ ps = '', iterm = () => 'shown', dead = [] as number[], now = () => 1_000_000 }: { ps?: string; iterm?: (kind: string, args: string[], script: string) => string; dead?: number[]; now?: () => number } = {}) {
  const calls: Array<{ kind: string; args: string[]; launched?: string }> = []
  const run = vi.fn(async (program: string, args: string[], script = '') => {
    if (program === '/bin/ps') return ps
    expect(program).toBe('/usr/bin/osascript')
    expect(args[0]).toBe('-')
    const kind = script.includes('create tab') ? 'open' : script.includes('name of s') ? 'titles' : 'select'
    const file = kind === 'open' ? args[1].split(' ').pop()! : null
    calls.push({ kind, args: args.slice(1), ...(file ? { launched: readFileSync(file, 'utf8') } : {}) })
    return iterm(kind, args.slice(1), script)
  })
  const tabs = createClaudeSessionTabsBlock({
    sessionsDir: join(root, 'sessions'), transcriptsDir: () => join(root, 'projects'), launchDir: join(root, 'launch'), isAlive: pid => !dead.includes(pid), run, now,
    limitStopIn: createClaudeSessionLimitBlock(join(root, 'limits.json')),
  })
  return { tabs, run, calls }
}

describe('starting one', () => {
  const plan = () => ({ name: 'my-app-coordinator', folder: join(root, 'work'), words: "You are the coordinator; don't `run` $(this)." })
  it('runs claude with its name and first message in a new tab, as plain words to the shell, once', async () => {
    const { tabs, calls } = setUp()
    expect(await tabs.start(plan())).toEqual({ ok: true, value: 'opened-tab' })
    expect(calls).toHaveLength(1)
    expect(calls[0].launched).toContain(`cd '${join(root, 'work')}' && claude -n 'my-app-coordinator' 'You are the coordinator; don'\\''t \`run\` $(this).'\n`)
    expect(calls[0].launched).not.toContain('permission')
    expect(await tabs.start(plan())).toMatchObject({ ok: false })
  })

  it('opens beside the workers of the same repository, whichever worktree they are in', async () => {
    const [code, tree] = [join(root, 'work'), join(root, 'tree')]
    mkdirSync(tree)
    writeFileSync(join(tree, '.git'), `gitdir: ${code}/.git/worktrees/tree\n`)
    record(10, { name: 'w-my-app-one', cwd: tree })
    record(11, { sessionId: B, name: 'w-other-one', cwd: join(root, 'projects') })
    record(12, { sessionId: B.replace(/2/g, '3'), name: 'tutor', cwd: code })
    const ps = '10 ttys001 claude\n11 ttys002 claude\n12 ttys003 claude\n'
    const worker = setUp({ ps })
    await worker.tabs.start({ ...plan(), name: 'w-my-app-69' })
    expect(worker.calls[0].args.slice(1)).toEqual(['/dev/ttys001'])
    const coordinator = setUp({ ps })
    await coordinator.tabs.start(plan())
    expect(coordinator.calls[0].args.slice(1)).toEqual(['/dev/ttys003'])
  })

  it('refuses what could be read as an option or as a second line, and finds one that is open by its name', async () => {
    const { tabs, calls } = setUp()
    for (const bad of [{ name: '--dangerously-skip-permissions' }, { words: 'one\ntwo' }, { folder: 'a\nb' }]) expect((await tabs.start({ ...plan(), ...bad })).ok).toBe(false)
    expect(calls).toEqual([])
    expect(await tabs.named('tutor')).toBeNull()
    record(10)
    expect(await tabs.named('tutor')).toBe(A)
  })
})

describe('open sessions', () => {
  it('lists what Claude Code records, without processes or terminals', async () => {
    record(10, { status: 'waiting', waitingFor: 'permission prompt' })
    record(11, { sessionId: B, kind: 'bg', status: 'newer word', nameSource: 'derived', jobId: 'bbbbbbbb' })
    expect(await setUp().tabs.list()).toEqual({ ok: true, value: [
      { id: A, name: 'tutor', isNamed: true, folder: join(root, 'work'), worktreeOf: null, state: 'waiting', waitingFor: 'permission prompt', since: '2026-12-11T14:40:00.000Z', limitResetsAt: null, warmUntil: null, isBackground: false, was: [] },
      { id: B, name: 'tutor', isNamed: false, folder: join(root, 'work'), worktreeOf: null, state: null, waitingFor: null, since: '2026-12-11T14:40:00.000Z', limitResetsAt: null, warmUntil: null, isBackground: true, was: [] },
    ] })
  })

  it('leaves out what is dead, not as expected, or turned over to background sessions, and never opens a key', async () => {
    record(10)
    record(11, { sessionId: '../../x' })
    record(12, { cwd: 'relative' })
    record(13, { pid: 99 })
    record(14, { kind: 'other' })
    record(15, { parkedJobId: 'bbbbbbbb' })
    writeFileSync(join(root, 'sessions', '16.json'), 'not json')
    mkdirSync(join(root, 'sessions', '17.json'))
    writeFileSync(join(root, 'sessions', '18.key'), 'secret')
    expect(await setUp({ dead: [10] }).tabs.list()).toEqual({ ok: true, value: [] })
  })

  it('says which repository a worktree is of, from its own file and without git', async () => {
    const tree = join(root, 'tree')
    mkdirSync(join(tree, 'src'), { recursive: true })
    writeFileSync(join(tree, '.git'), 'gitdir: /code/garden/.git/worktrees/tree\n')
    mkdirSync(join(root, 'work', '.git'))
    mkdirSync(join(root, 'module'))
    writeFileSync(join(root, 'module', '.git'), 'gitdir: ../.git/modules/module\n')
    record(10, { cwd: join(tree, 'src') })
    record(11)
    record(12, { cwd: join(root, 'module') })
    const { tabs, run } = setUp()
    const answer = await tabs.list()
    expect(answer.ok && answer.value.map(session => session.worktreeOf)).toEqual(['/code/garden', null, null])
    expect(run).not.toHaveBeenCalled()
  })

  it('is empty where Claude Code was never used', async () => {
    rmSync(join(root, 'sessions'), { recursive: true })
    expect(await setUp().tabs.list()).toEqual({ ok: true, value: [] })
  })
})

describe('showing a session', () => {
  it('takes an id and nothing else', async () => {
    const { tabs, run } = setUp()
    for (const bad of ['', 'x', `${A}; rm -rf /`, `../${A}`, A.toUpperCase(), 7, null, { toString: () => A }, [A]]) expect((await tabs.show(bad)).ok, String(bad)).toBe(false)
    expect(await tabs.show(A)).toEqual({ ok: false, message: 'That session is not on this Mac any more.' })
    expect(run).not.toHaveBeenCalled()
  })

  it('goes to the tab of an open one by its terminal, and never starts a second copy', async () => {
    record(10)
    transcript(A, join(root, 'work'))
    const { tabs, calls } = setUp({ ps: '   9 ttys001  zsh\n  10 ttys022  claude --resume x\n' })
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'went-to-tab' })
    expect(calls).toEqual([{ kind: 'select', args: ['/dev/ttys022'] }])
    const elsewhere = setUp({ ps: '  10 ttys022  claude\n', iterm: () => 'none' })
    expect(await elsewhere.tabs.show(A)).toEqual({ ok: false, message: 'That session is open, but not in an iTerm tab.' })
    expect(elsewhere.calls.map(call => call.kind)).toEqual(['select'])
  })

  it('resumes a closed one in the folder it began in, as it was started', async () => {
    const folder = join(root, "it's $(here)")
    mkdirSync(folder)
    transcript(A, folder, [
      { type: 'custom-title', customTitle: 'old' }, { type: 'custom-title', customTitle: "w-o'brien $(x)" },
      { type: 'permission-mode', permissionMode: 'auto' }, { type: 'assistant', cwd: '/elsewhere', message: { model: 'claude-opus-5-5' } },
    ])
    record(20, { sessionId: B, name: 'w-other', cwd: folder })
    record(21, { sessionId: B, name: 'talked to', cwd: folder })
    const { tabs, calls } = setUp({ ps: '  20 ttys003 claude\n  21 ttys004 claude\n' })
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'opened-tab' })
    const [{ args, launched }] = calls
    expect(args[0]).toMatch(/^\/usr\/bin\/env DISABLE_AUTO_UPDATE=true \/bin\/zsh -li [A-Za-z0-9_./-]+$/)
    expect(args.slice(1)).toEqual(['/dev/ttys003'])
    // What the shell makes of it, with `claude` standing in: the values come out as they were, and nothing in them ran.
    const file = join(root, 'check')
    writeFileSync(file, `claude() { pwd; printf '%s\\n' "$@"; }\n${launched!.split('\n')[1]}`)
    expect(execFileSync('/bin/sh', [file], { encoding: 'utf8' }).trim().split('\n')).toEqual([
      folder, '--resume', A, '-n', "w-o'brien $(x)", '--model', 'claude-opus-5-5', '--permission-mode', 'auto',
    ])
    // Once, though: iTerm gives a new tab in the window the same file, which is a plain shell by then.
    const tab = args[0].split(' ').pop()!
    writeFileSync(tab, `${launched!.split('\n')[0]}\necho the command`)
    expect(execFileSync('/bin/zsh', ['-f', tab], { encoding: 'utf8' })).toBe('the command\n')
    expect(readFileSync(tab, 'utf8')).toBe('exec /bin/zsh -il\n')
  })

  it('passes on no option from a transcript that is not one it knows', async () => {
    transcript(A, join(root, 'work'), [
      { type: 'custom-title', customTitle: '--dangerously-skip-permissions' }, { type: 'permission-mode', permissionMode: 'bypassPermissions' }, { type: 'assistant', message: { model: 'x; rm' } },
    ])
    const { tabs, calls } = setUp()
    await tabs.show(A)
    expect(calls[0].launched!.split('\n')[1]).toBe(`cd '${join(root, 'work')}' && claude --resume ${A}`)
  })

  it('refuses when the folder is gone or not the one the transcript is kept under', async () => {
    transcript(A, join(root, 'gone'))
    expect(await setUp().tabs.show(A)).toEqual({ ok: false, message: `The folder it ran in is gone: ${join(root, 'gone')}` })
    writeFileSync(join(root, 'projects', join(root, 'gone').replace(/[^A-Za-z0-9]/g, '-'), `${A}.jsonl`), JSON.stringify({ cwd: '/' }))
    expect((await setUp().tabs.show(A)).ok).toBe(false)
  })

  it('opens a closed one once, however often it is clicked while it starts', async () => {
    transcript(A, join(root, 'work'))
    let clock = 1_000_000
    const { tabs, calls } = setUp({ now: () => clock })
    const answers = await Promise.all([tabs.show(A), tabs.show(A)])
    expect(answers.map(answer => answer.ok).sort()).toEqual([false, true])
    clock += 31_000
    expect((await tabs.show(A)).ok).toBe(true)
    expect(calls).toHaveLength(2)
  })

  it('finds the tab that shows a background session, or opens one for it', async () => {
    record(10, { kind: 'bg', jobId: 'aaaaaaaa', name: 'talk' })
    record(11, { sessionId: B, parkedJobId: 'cccccccc' })
    const attached = setUp({ ps: ' 10 ttys009 claude bg-spare\n 50 ttys005 claude attach aaaaaaaa\n' })
    expect(await attached.tabs.show(A)).toEqual({ ok: true, value: 'went-to-tab' })
    expect(attached.calls[0].args).toEqual(['/dev/ttys005'])

    const hosted = setUp({ ps: ' 11 ttys007 claude\n', iterm: kind => (kind === 'titles' ? '/dev/ttys007\t✳ talk (claude)' : 'shown') })
    expect(await hosted.tabs.show(A)).toEqual({ ok: true, value: 'went-to-tab' })
    expect(hosted.calls.map(call => [call.kind, call.args])).toEqual([['titles', ['/dev/ttys007']], ['select', ['/dev/ttys007']]])

    const nowhere = setUp({ ps: ' 11 ttys007 claude\n', iterm: () => '/dev/ttys007\tanother talk (claude)' })
    expect(await nowhere.tabs.show(A)).toEqual({ ok: true, value: 'opened-tab' })
    expect(nowhere.calls[1].launched!.split('\n')[1]).toBe(`cd '${join(root, 'work')}' && claude attach aaaaaaaa`)
  })

  it('says in plain words that macOS refused, and looks again when a tab closed meanwhile', async () => {
    record(10)
    const ps = '  10 ttys022  claude\n'
    const refused = await setUp({ ps, iterm: () => { throw new Error('execution error: Not authorized to send Apple events to iTerm. (-1743)') } }).tabs.show(A)
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining('System Settings') })
    let tries = 0
    expect(await setUp({ ps, iterm: () => { tries += 1; if (tries < 3) throw new Error('Invalid index. (-1719)'); return 'shown' } }).tabs.show(A)).toEqual({ ok: true, value: 'went-to-tab' })
  })

  it('does not try to open twice, and leaves no file behind when it fails', async () => {
    transcript(A, join(root, 'work'))
    const { tabs, calls } = setUp({ iterm: () => { throw new Error('Invalid index. (-1719)') } })
    expect((await tabs.show(A)).ok).toBe(false)
    expect(calls).toHaveLength(1)
    expect(readdirSync(join(root, 'launch'))).toEqual([])
  })
})

describe('in an iTerm whose windows change places', () => {
  const windows = () => [
    { id: 11, tabs: [['/dev/ttys001'], ['/dev/ttys002']] },
    { id: 22, tabs: [['/dev/ttys003'], ['/dev/ttys004', '/dev/ttys005'], ['/dev/ttys006']] },
    { id: 33, tabs: [['/dev/ttys007'], ['/dev/ttys008'], ['/dev/ttys009']], isInDock: true },
  ]
  const show = async (tty: string, more: Parameters<typeof madeUpItermBlock>[1] = {}) => {
    const iterm = madeUpItermBlock(windows(), more)
    record(10)
    const { tabs } = setUp({ ps: `  10 ${tty.slice(5)}  claude\n`, iterm: (_kind, args, script) => iterm.run(script, args) })
    return { answer: await tabs.show(A), iterm }
  }

  it('goes to every tab, in front, behind or in the Dock', async () => {
    for (const tty of windows().flatMap(window => window.tabs.flat())) {
      const { answer, iterm } = await show(tty)
      expect(answer, tty).toEqual({ ok: true, value: 'went-to-tab' })
      expect(iterm.front(), tty).toBe(tty)
    }
  })

  it('tries once more, and does not say it went there when it did not', async () => {
    const slow = await show('/dev/ttys006', { ignoredSelections: 3 })
    expect(slow.answer).toEqual({ ok: true, value: 'went-to-tab' })
    expect(slow.iterm.front()).toBe('/dev/ttys006')
    const stuck = await show('/dev/ttys006', { ignoredSelections: 99 })
    expect(stuck.answer).toEqual({ ok: false, message: expect.stringContaining('did not go to it') })
  })

  it('opens a new tab in the window of its neighbour', async () => {
    transcript(A, join(root, 'work'))
    record(20, { sessionId: B })
    const iterm = madeUpItermBlock(windows())
    const { tabs } = setUp({ ps: '  20 ttys008  claude\n', iterm: (_kind, args, script) => iterm.run(script, args) })
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'opened-tab' })
    expect(iterm.newTabsIn).toEqual([33])
    expect(iterm.newWindows).toEqual([])
  })

  it('opens in a window of its own when only others are open: a worker, or another project, whatever is in front', async () => {
    transcript(A, join(root, 'work'))
    record(20, { sessionId: B, name: 'w-garden-one' })
    record(21, { sessionId: B.replace(/2/g, '3'), cwd: join(root, 'projects') })
    const iterm = madeUpItermBlock(windows())
    const { tabs } = setUp({ ps: '  20 ttys001  claude\n  21 ttys008  claude\n', iterm: (_kind, args, script) => iterm.run(script, args) })
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'opened-tab' })
    expect(iterm.newTabsIn).toEqual([])
    expect(iterm.newWindows).toHaveLength(1)
  })
})
