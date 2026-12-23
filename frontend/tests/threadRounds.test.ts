import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ownWordsBlock, readRoundsBlock, topicNumbersInBlock } from '@/services/lego_blocks/units/sessionRoundsBlock'
import { createThreadRoundsStoreBlock, threadRoundsFolderBlock } from '../electron/src/lego_blocks/threadRoundsStoreBlock'
import { keepRounds } from '../scripts/agent/threadRoundsCommand'

// Rounds: what a session showed the person and what they answered in its window.
// Made-up transcripts and folders only.

const ID = 'aaaaaaaa-1111-4111-8111-111111111111'
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('picture')])
let clock = 0
const time = () => new Date(Date.UTC(2026, 11, 23, 9, 0, clock++)).toISOString()
const line = (value: object) => JSON.stringify({ timestamp: time(), ...value })
const human = (content: unknown, more = {}) => line({ type: 'user', origin: { kind: 'human' }, message: { content }, ...more })
const peer = (content: string) => line({ type: 'user', isMeta: true, origin: { kind: 'peer' }, message: { content } })
const says = (text: string) => line({ type: 'assistant', message: { content: [{ type: 'text', text }] } })
const shows = (id: string, files: string[], caption?: string) => line({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'SendUserFile', input: { files, caption } }] } })
const answered = (id: string, isError = false) => line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] } })

beforeEach(() => { clock = 0 })

describe('reading a transcript', () => {
  it('makes one round of a turn, with its last words and the answer after it', () => {
    const { events, open } = readRoundsBlock([
      human('Draw it'), says('I will.'), shows('t1', ['/tmp/a.png'], 'First'), answered('t1'), shows('t2', ['/tmp/b.png', '/tmp/c.html']), answered('t2'), says('Two ways. The left one is calmer.'),
      human('The left one'), says('Done.'),
    ], null)
    expect(events).toEqual([
      { kind: 'round', round: expect.objectContaining({ key: 't1', says: 'Two ways. The left one is calmer.', captions: ['First'], paths: ['/tmp/a.png', '/tmp/b.png', '/tmp/c.html'] }) },
      { kind: 'answer', key: 't1', at: expect.any(String), text: 'The left one' },
    ])
    expect(open).toBeNull()
  })

  it('makes none of a turn that showed nothing, of a call that failed, or of a sub-agent', () => {
    const inside = JSON.stringify({ ...JSON.parse(shows('t9', ['/tmp/a.png'])), isSidechain: true })
    expect(readRoundsBlock([human('Hi'), says('Hello'), inside, shows('t1', ['/tmp/a.png']), answered('t1', true), says('It failed.'), human('Oh')], null).events).toEqual([])
  })

  it('waits past another session\'s message for the person\'s answer', () => {
    const first = readRoundsBlock([shows('t1', ['/tmp/a.png']), says('Look')], null)
    expect(first.open).toBe('t1')
    const second = readRoundsBlock([peer('Use the blue one'), says('Yes'), human('Not blue')], first.open)
    expect(second.events).toEqual([{ kind: 'answer', key: 't1', at: expect.any(String), text: 'Not blue' }])
  })

  it('leaves out an answer that is not only their own words, and takes no later one for it', () => {
    for (const other of ['<pasted_content id="1">x</pasted_content> do it', '/compact', '!ls', '[spawned-by: a] Read the brief', '<command-name>/clear</command-name>']) {
      const { events } = readRoundsBlock([shows('t1', ['/tmp/a.png']), says('Look'), human(other), says('Ok'), human('And the next thing')], null)
      expect(events.slice(1)).toEqual([expect.objectContaining({ kind: 'answer', text: null })])
    }
    expect(ownWordsBlock([{ type: 'text', text: 'Yes' }, { type: 'image' }, { type: 'text', text: '<system-reminder>x</system-reminder>' }])).toBe('Yes')
  })

  it('reads topic numbers and nothing that only looks like one', () => {
    expect(topicNumbersInBlock(['Topic #193, and #7.', 'https://x.test/a#5 a&#39;s page/#8 #12ab'])).toEqual([193, 7])
  })
})

describe('keeping rounds', () => {
  let home: string
  let file: string
  let picture: string
  const at = (...parts: string[]) => path.join(home, ...parts)
  const store = () => createThreadRoundsStoreBlock(threadRoundsFolderBlock(home))
  const topicOf = vi.fn(async ({ named, remembered }: { named: number[]; remembered: number | null }) => ({ number: named[0] ?? remembered ?? 7, isNamed: named.length > 0 }))
  const add = (...lines: string[]) => fs.appendFileSync(file, lines.map(entry => `${entry}\n`).join(''))
  const run = (more: object = {}, given: object = {}) => keepRounds(JSON.stringify({ session_id: ID, transcript_path: file, cwd: at('app'), ...given }), {
    home, keepOff: ['Hospital Work'], nameOf: () => 'my-app-session', topicOf,
    projects: [{ key: 'my-app', names: ['my-app', 'My App'], folders: [at('app')] }, { key: 'clinic', names: ['clinic', 'hospital-work'], folders: [at('app', 'clinic')] }], ...more,
  })
  const begin = (folder: string) => fs.writeFileSync(file, `${line({ type: 'system', cwd: folder })}\n`)
  const log = () => fs.readFileSync(at('.thinking-space', 'rounds', 'log.txt'), 'utf-8')

  beforeEach(() => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rounds-')))
    fs.mkdirSync(at('app', 'clinic'), { recursive: true })
    file = at(`${ID}.jsonl`)
    picture = at('look.png')
    fs.writeFileSync(picture, PNG)
    begin(at('app'))
    topicOf.mockClear()
  })
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }))

  it('keeps the picture, the words and the answer, after the first file is gone', async () => {
    add(human('Draw'), shows('t1', [picture, at('gone.png')], 'For #12'), says('Here it is.'))
    await run()
    fs.rmSync(picture)
    add(human('Bigger please'))
    add(says('Bigger now.'))
    await run()
    const [round, ...others] = await store().list(12)
    expect(others).toEqual([])
    expect(round).toMatchObject({ by: 'my-app-session', says: 'Here it is.', files: [{ name: 'look.png', kind: 'picture' }, { name: 'gone.png', kind: 'other' }], answer: { text: 'Bigger please' } })
    expect(await store().picture(12, round.id, 0)).toBe(`data:image/png;base64,${PNG.toString('base64')}`)
    expect(await store().latest()).toEqual({ 12: `${round.at.slice(0, 19)}Z` })
    const folder = at('.thinking-space', 'rounds')
    expect(fs.statSync(folder).mode & 0o777).toBe(0o700)
    for (const name of fs.readdirSync(path.join(folder, '12'))) expect(fs.statSync(path.join(folder, '12', name)).mode & 0o777).toBe(0o600)
    expect(fs.existsSync(path.join(folder, 'log.txt'))).toBe(false)
  })

  it('remembers a topic that was named, for the rounds after it', async () => {
    add(human('Draw'), shows('t1', [picture], '#12'), says('One'))
    await run()
    add(human('More'), shows('t2', [picture]), says('Two'))
    await run()
    expect((await store().list(12)).map(round => round.says)).toEqual(['One', 'Two'])
    expect(topicOf.mock.calls.map(([asked]) => asked.remembered)).toEqual([null, 12])
  })

  it('begins with the turn that just ended, and asks for no topic when nothing was shown', async () => {
    add(human('Old'), shows('t0', [picture]), says('Old'), human('Now'), says('Only words'))
    await run()
    expect(topicOf).not.toHaveBeenCalled()
    expect(await store().latest()).toEqual({})
  })

  it('keeps a round once, also when it runs again or the session was split', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await Promise.all([run(), run()])
    fs.rmSync(at('.thinking-space', 'rounds', '.sessions'), { recursive: true })
    await run()
    expect(await store().list(7)).toHaveLength(1)
  })

  it('keeps nothing of a project that stays off GitHub, of an unknown folder, or of a file from there', async () => {
    const show = (shown = picture) => add(human('Draw'), shows(`t${clock}`, [shown]), says('One'))
    begin(at('app', 'clinic')); show(); await run()
    begin(at('elsewhere')); show(); await run()
    begin(at('app')); show(); await run({}, { cwd: at('app', 'clinic') })
    fs.copyFileSync(picture, at('app', 'clinic', 'a.png'))
    begin(at('app')); show(at('app', 'clinic', 'a.png')); await run()
    fs.symlinkSync(at('app', 'clinic'), at('app', 'way-in'))
    begin(at('app')); show(at('app', 'way-in', 'a.png')); await run()
    expect(topicOf).not.toHaveBeenCalled()
    expect(await store().latest()).toEqual({})
  })

  it('never throws: what goes wrong is in its log, and the turn is looked at again', async () => {
    add(human('Draw'), shows('t1', [picture]), says('A private word'))
    await run({ topicOf: async () => { throw new Error('Could not reach GitHub.') } })
    await run({}, { session_id: '../x' })
    await keepRounds('not json', {} as never).catch(() => undefined)
    expect(log()).toContain('Could not reach GitHub.')
    expect(log()).not.toContain('A private word')
    await run()
    expect(await store().list(7)).toHaveLength(1)
  })

  it('gives a page only what is in the folder of a topic', async () => {
    fs.writeFileSync(at('mock.html'), '<p>hi</p>')
    fs.writeFileSync(at('fake.png'), 'not a picture')
    fs.symlinkSync(picture, at('link.png'))
    add(human('Draw'), shows('t1', [at('mock.html'), at('fake.png'), at('link.png')]), says('One'))
    await run()
    const [round] = await store().list(7)
    expect(round.files.map(({ kind }) => kind)).toEqual(['page', 'picture', 'other'])
    expect(await store().page(7, round.id, 0)).toBe(at('.thinking-space', 'rounds', '7', `${round.id}-1.html`))
    await expect(store().picture(7, round.id, 0)).rejects.toThrow()
    await expect(store().picture(7, round.id, 1)).rejects.toThrow('not a picture')
    await expect(store().page(7, '../7/x', 0)).rejects.toThrow('not valid')
    await expect(store().list('7')).rejects.toThrow('not valid')
    // A file whose words were changed cannot point somewhere else, nor can a link put in its place.
    const json = at('.thinking-space', 'rounds', '7', `${round.id}.json`)
    const kept = `${round.id}-1.html`
    fs.rmSync(at('.thinking-space', 'rounds', '7', kept))
    fs.symlinkSync(at('mock.html'), at('.thinking-space', 'rounds', '7', kept))
    await expect(store().page(7, round.id, 0)).rejects.toThrow('not on this Mac')
    fs.writeFileSync(json, JSON.stringify({ ...JSON.parse(fs.readFileSync(json, 'utf-8')), files: [{ name: 'x', kept: '../../../mock.html' }] }))
    await expect(store().page(7, round.id, 0)).rejects.toThrow('not on this Mac')
  })
})
