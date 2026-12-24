import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/nowhere' } }))
vi.mock('../electron/node_modules/electron/index.js', () => ({ app: { getPath: () => '/nowhere' } }))
import { createScheduleSaverBlock, scheduleQuestionBlock, type ScheduleQuestionBlock } from '../electron/src/lego_blocks/scheduleConsentBlock'
import type { ScheduleSpecBlock } from '../electron/src/lego_blocks/scheduleStorageBlock'

// Schedules are kept in a Map here: nothing reaches a real one, launchd or the disk.
const spec = (change: object = {}): ScheduleSpecBlock => ({
  key: 'job', label: 'com.test.job', title: 'Job', enabled: true, managedBy: 'thinking-space', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  execution: { kind: 'shell', command: '/bin/echo', args: ['hi'], cwd: '/tmp/a', env: { A: '1' } },
  schedule: { kind: 'calendar', entries: [{ hour: 9, minute: 0 }] }, ...change,
}) as ScheduleSpecBlock
const run = (change: object) => spec({ execution: { ...spec().execution, ...change } })

let kept: Map<string, ScheduleSpecBlock>
let ask: ReturnType<typeof vi.fn<(question: ScheduleQuestionBlock) => Promise<boolean>>>
let save: (raw: unknown) => Promise<ScheduleSpecBlock>
const jobs = new Set(['com.other.backup'])
beforeEach(() => {
  kept = new Map([['job', spec()]])
  ask = vi.fn(async () => false)
  save = createScheduleSaverBlock({ read: key => kept.get(key) ?? null, write: (next) => { kept.set(next.key, next); return next }, hasJob: label => jobs.has(label), ask })
})

describe('saving a schedule', () => {
  it('asks nothing for a time, a title, on or off, or the same command written another way', async () => {
    for (const change of [{ enabled: false }, { title: 'New' }, { schedule: { kind: 'interval', seconds: 60 } }, { execution: { env: { A: '1' }, cwd: '/tmp/a', args: ['hi'], command: '/bin/echo', kind: 'shell' } }]) await save(spec(change))
    expect(ask).not.toHaveBeenCalled()
    expect(kept.get('job')).toMatchObject(spec())
  })

  it('asks for anything that changes what runs, and a no leaves the schedule as it was', async () => {
    const changes = [run({ command: '/bin/sh' }), run({ args: ['hi', 'x'] }), run({ args: [] }), run({ cwd: '/tmp/b' }), run({ cwd: undefined }), run({ env: { A: '2' } }), run({ env: { A: '1', PATH: '/evil' } }), run({ claudeBinary: '/evil' }),
      spec({ execution: { kind: 'claude-code', prompt: 'x', cwd: '/tmp/a' } }), spec({ label: 'com.test.other' }), spec({ managedBy: 'external' }), spec({ key: 'new' })]
    for (const change of changes) await expect(save(change)).rejects.toThrow('Not saved')
    expect(ask).toHaveBeenCalledTimes(changes.length)
    expect([...kept]).toEqual([['job', spec()]])
  })

  it('saves what was shown on a yes, and does not ask again for it', async () => {
    ask.mockResolvedValue(true)
    await save(run({ command: '/bin/date' }))
    await save({ ...run({ command: '/bin/date' }), enabled: false })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(kept.get('job')).toMatchObject({ enabled: false, execution: { command: '/bin/date' } })
  })

  it('a page cannot answer: a field that says yes is dropped, and a second question waits its turn', async () => {
    await expect(save({ ...spec({ key: 'new' }), agreed: true, confirmed: true, ask: true })).rejects.toThrow('Not saved')
    let answer = (_: boolean) => {}
    ask.mockImplementationOnce(() => new Promise((done) => { answer = done }))
    const first = save(spec({ key: 'one' }))
    await expect(save(spec({ key: 'two' }))).rejects.toThrow('other schedule first')
    answer(true)
    await first
    expect([...kept.keys()]).toEqual(['job', 'one'])
    await expect(save(spec({ key: 'three' }))).rejects.toThrow('Not saved')
  })

  it('refuses a label that is a path or another program\'s, and what is not a schedule, without asking', async () => {
    for (const label of ['../../evil', 'a/b', '.hidden', 'com.apple.Finder', 'x'.repeat(300)]) await expect(save(spec({ key: 'new', label })), label).rejects.toThrow('label')
    for (const raw of [null, 'x', {}, spec({ key: '../job' }), run({ args: 'x' }), run({ cwd: 7 }), run({ env: { A: 1 } }), run({ env: ['x'] })]) await expect(save(raw)).rejects.toThrow()
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('the question', () => {
  it('shows the command, its folder and settings, and that it takes another job\'s place', async () => {
    await expect(save(spec({ key: 'new', label: 'com.other.backup' }))).rejects.toThrow('Not saved')
    const { message, detail, isCut } = ask.mock.calls[0][0]
    expect(message).toContain('“Job”')
    for (const part of ['Command: /bin/echo', 'Argument 1: hi', 'Folder: /tmp/a', 'Setting A = 1', 'takes the place of the job “com.other.backup”']) expect(detail).toContain(part)
    expect(isCut).toBe(false)
  })

  it('hides nothing: a long command says so, and marks that reorder or pad are written out', () => {
    const long = scheduleQuestionBlock(run({ args: ['a'.repeat(5000), 'rm -rf x'] }), null, false)
    expect(long.isCut).toBe(true)
    expect(long.detail).toMatch(/\d+ more characters are not shown/)
    expect(long.whole).toContain('rm -rf x')
    const sly = scheduleQuestionBlock(run({ args: [`ok${'\n'.repeat(3)}\u202Eevil\u0000${' '.repeat(400)}tail`] }), null, false).detail
    expect(sly).toContain('ok ⏎  ⏎  ⏎ \\u{202e}evil\\u{0} [400 spaces] tail')
    const claude = scheduleQuestionBlock(spec({ execution: { kind: 'claude-code', prompt: 'Tidy up', cwd: '/tmp', skipPermissions: true, model: 'm' } }), spec(), false)
    expect(claude.message).toContain('Change what')
    expect(claude.detail).toContain('without asking you')
    expect(claude.detail).toContain('Also: {"model":"m"}')
  })
})

it('no other handler of the app writes a schedule', () => {
  const main = ['index.ts', 'lego_blocks/schedulesIpcBlock.ts'].map((file) => readFileSync(`electron/src/${file}`, 'utf-8')).join('\n')
  expect(main).not.toMatch(/writeScheduleBlock|kickstart/)
  expect(main.match(/registerScheduleSaveIpcBlock\(\)/g)).toHaveLength(1)
})
