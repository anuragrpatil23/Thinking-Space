import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createClaudeSessionTabsBlock } from '../electron/src/lego_blocks/claudeSessionTabsBlock'

// Two rules (docs/contracts/SECURITY.md): only an idle session is ended, with nothing
// but its own empty tab closed; and what is opened again is the conversation that was
// stored, or the one it went on in.

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
const C = 'cccccccc-3333-4333-8333-333333333333'
const BEGAN = 'Wed Dec 23 04:48:47 2026'
let root: string
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'session-store-'))); for (const name of ['sessions', 'projects', 'work']) mkdirSync(join(root, name)) })
afterEach(() => rmSync(root, { recursive: true, force: true }))

const record = (pid: number, more: Record<string, unknown> = {}) =>
  writeFileSync(join(root, 'sessions', `${pid}.json`), JSON.stringify({ pid, procStart: BEGAN, sessionId: A, cwd: join(root, 'work'), name: 'tutor', nameSource: 'user', kind: 'interactive', status: 'idle', ...more }))

function transcript(id: string, entries: object[] = []) {
  const folder = join(root, 'work')
  const home = join(root, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, `${id}.jsonl`), [{ type: 'user', cwd: folder }, ...entries].map(entry => JSON.stringify(entry)).join('\n'))
}
const wentOnIn = (id: string) => ({ type: 'continued-in', continuedInSessionId: id })

interface Process { tty: string; name: string; began?: string; args?: string; /** What ends with it. */ holds?: number[]; ignores?: boolean }
/** A Mac with these processes; a signal ends one, and what it holds. */
function setUp(processes: Record<number, Process>, { title = '' } = {}) {
  const running = new Map(Object.entries(processes).map(([pid, process]) => [Number(pid), process]))
  const did: string[] = []
  const asked: string[][] = []
  const end = (pid: number) => { const gone = running.get(pid); running.delete(pid); gone?.holds?.forEach(end) }
  const tabs = createClaudeSessionTabsBlock({
    sessionsDir: join(root, 'sessions'), transcriptsDir: () => join(root, 'projects'), launchDir: join(root, 'launch'), limitStopIn: async () => null,
    isAlive: pid => running.has(pid),
    ending: {
      helpersEndWithinMs: 600,
      askToEnd: (pid, signal) => { did.push(`${signal} ${pid}`); if (!running.get(pid)?.ignores) end(pid) },
      stopInBackground: async (job) => { did.push(`stop ${job}`); for (const [pid, { args }] of running) if (args?.includes(job)) end(pid) },
    },
    run: async (program, args, script = '') => {
      if (program === '/usr/bin/env') return running.get(Number(args[args.length - 1]))?.began ?? BEGAN
      if (program === '/bin/ps') {
        asked.push(args)
        const [which, value] = args.slice(-2)
        const found = [...running].filter(([pid, { tty }]) => (which === '-t' ? tty === value : which === '-p' ? value.split(',').includes(String(pid)) : true))
        // As ps does when there is nobody.
        if (found.length === 0) throw new Error('Command failed')
        return found.map(([pid, { tty, name, args: line }]) => `${pid} ${tty} ${args[1].includes('comm=') ? name : line ?? name}`).join('\n')
      }
      if (script.includes('close session')) { did.push(`close ${args[1]}`); return 'closed' }
      if (script.includes('create tab')) { did.push(readFileSync(args[1].split(' ').pop()!, 'utf8').split('\n')[1]); return '' }
      if (script.includes('name of s')) return title
      return 'shown'
    },
  })
  return { tabs, did, running, asked }
}
const inShell = (more: Partial<Process> = {}): Record<number, Process> => ({
  8: { tty: 'ttys009', name: '/usr/bin/login' }, 9: { tty: 'ttys009', name: '-zsh', holds: [8] }, 10: { tty: 'ttys009', name: 'claude', ...more }, 20: { tty: 'ttys010', name: 'claude' },
})

describe('storing a session', () => {
  it('ends that one, then its idle shell, and closes the empty tab', async () => {
    record(10)
    transcript(A)
    const { tabs, did, running } = setUp(inShell())
    expect(await tabs.storing(A)).toEqual({ ok: true, value: { id: A, name: 'tutor', unsavedFiles: null } })
    expect(did).toEqual([])
    expect(await tabs.store(A)).toEqual({ ok: true, value: 'stored' })
    expect(did).toEqual(['SIGTERM 10', 'SIGHUP 9', 'close /dev/ttys009'])
    expect([...running.keys()]).toEqual([20])
  })

  it('asks what runs on its own terminal only, and of everything only when that does not answer', async () => {
    record(10)
    transcript(A)
    const { tabs, asked } = setUp(inShell())
    expect(await tabs.store(A)).toEqual({ ok: true, value: 'stored' })
    expect(asked.map(args => args.slice(2).join(' '))).toEqual(['-p 10', '-t ttys009', '-t ttys009', ''])
  })

  it('waits for what the session had started to end, then closes the tab', async () => {
    record(10)
    transcript(A)
    const { tabs, did, running } = setUp({ ...inShell(), 11: { tty: 'ttys009', name: 'npm' }, 12: { tty: 'ttys009', name: '/usr/bin/caffeinate' } })
    setTimeout(() => { running.delete(11); running.delete(12) }, 250)
    expect(await tabs.store(A)).toEqual({ ok: true, value: 'stored' })
    expect(did).toEqual(['SIGTERM 10', 'SIGHUP 9', 'close /dev/ttys009'])
  })

  it('leaves the tab where something else runs in it', async () => {
    record(10)
    transcript(A)
    const { tabs, did } = setUp({ ...inShell(), 11: { tty: 'ttys009', name: '/usr/bin/python3' } })
    expect(await tabs.store(A)).toEqual({ ok: true, value: 'tab-stays' })
    expect(did).toEqual(['SIGTERM 10'])
  })

  it.each([
    ['is at work', { status: 'busy' }, /at work/],
    ['waits for an answer', { status: 'waiting' }, /waits for an answer/],
    ['has something running', { status: 'shell' }, /still running/],
    ['does not say how it stands', { status: 'a newer word' }, /not known/],
  ])('leaves one alone that %s', async (_, more, why) => {
    record(10, more)
    transcript(A)
    const { tabs, did } = setUp(inShell())
    for (const answer of [await tabs.storing(A), await tabs.store(A)]) expect(answer).toMatchObject({ ok: false, message: expect.stringMatching(why) })
    expect(did).toEqual([])
  })

  it('leaves one alone that could not be opened again, or is not a session', async () => {
    record(10)
    const { tabs, did } = setUp(inShell())
    expect(await tabs.store(A)).toMatchObject({ ok: false, message: expect.stringMatching(/nothing to store/) })
    for (const bad of ['', '10', `${A} `, null, B]) expect((await tabs.storing(bad)).ok).toBe(false)
    expect(did).toEqual([])
  })

  it('closes for good one that could not be opened again, but none that is at work', async () => {
    record(10)
    const { tabs, did } = setUp(inShell())
    expect((await tabs.storing(A, true)).ok).toBe(true)
    expect((await tabs.store(A, true)).ok).toBe(true)
    expect(did).not.toEqual([])
    record(10, { status: 'busy' })
    expect(await setUp(inShell()).tabs.storing(A, true)).toMatchObject({ ok: false, message: expect.stringMatching(/at work/) })
  })

  it('signals nothing when the number is another program by now, and never forces one that stays', async () => {
    record(10)
    transcript(A)
    const other = setUp(inShell({ began: 'Wed Dec 23 09:00:00 2026' }))
    expect(await other.tabs.store(A)).toMatchObject({ ok: false, message: expect.stringMatching(/left open/) })
    expect(other.did).toEqual([])
  })

  it('stops one in the background with its own command, and closes the tab it was moved there from', async () => {
    record(10, { sessionId: B, parkedJobId: 'bbbbbbbb' })
    record(30, { sessionId: C, kind: 'bg', jobId: 'bbbbbbbb' })
    transcript(B, [wentOnIn(C)])
    transcript(C)
    const { tabs, did } = setUp({ ...inShell(), 30: { tty: '??', name: 'claude', args: 'claude bg bbbbbbbb' } }, { title: '/dev/ttys009\ttutor (claude)' })
    expect(await tabs.list()).toMatchObject({ ok: true, value: [{ id: C, was: [B] }] })
    expect(await tabs.store(C)).toEqual({ ok: true, value: 'stored' })
    expect(did).toEqual(['stop bbbbbbbb', 'SIGTERM 10', 'SIGHUP 9', 'close /dev/ttys009'])
  })
})

describe('opening it again', () => {
  it('resumes the conversation that was stored', async () => {
    record(10)
    transcript(A, [{ type: 'custom-title', customTitle: 'tutor' }])
    const { tabs, did } = setUp(inShell())
    await tabs.store(A)
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'opened-tab' })
    expect(did[did.length - 1]).toBe(`cd '${join(root, 'work')}' && claude --resume ${A} -n 'tutor'`)
  })

  it('follows it to where it went on, however often it moved', async () => {
    transcript(A, [wentOnIn(B)])
    transcript(B, [{ type: 'assistant' }, wentOnIn(C)])
    transcript(C)
    const { tabs, did } = setUp({})
    await tabs.show(A)
    expect(did[0]).toContain(`--resume ${C}`)
  })

  it('resumes the old one when the one it moved to was left empty', async () => {
    transcript(A, [wentOnIn(B)])
    transcript(B)
    writeFileSync(join(root, 'projects', join(root, 'work').replace(/[^A-Za-z0-9]/g, '-'), `${B}.jsonl`), JSON.stringify({ type: 'ai-title', aiTitle: 'tutor' }))
    const { tabs, did } = setUp({})
    await tabs.show(A)
    expect(did[0]).toContain(`--resume ${A}`)
  })

  it('stays with the old one when the person went on there, or the other is gone, and does not go round in a circle', async () => {
    transcript(A, [wentOnIn(B), { type: 'user' }])
    transcript(B, [wentOnIn(C)])
    const { tabs, did } = setUp({})
    await tabs.show(A)
    await tabs.show(B)
    expect(did[0]).toContain(`--resume ${A}`)
    expect(did[1]).toContain(`--resume ${B}`)
    transcript(C, [wentOnIn(B)])
    expect((await tabs.show(C)).ok).toBe(false)
  })

  it('goes to the tab where it is open under its new id, and starts no second copy', async () => {
    transcript(A, [wentOnIn(B)])
    transcript(B)
    record(20, { sessionId: B })
    const { tabs, did } = setUp(inShell())
    expect(await tabs.show(A)).toEqual({ ok: true, value: 'went-to-tab' })
    expect(did).toEqual([])
  })
})
