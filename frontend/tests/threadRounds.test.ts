import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ownWordsBlock, readRoundsBlock, topicNumbersInBlock } from '@/services/lego_blocks/units/sessionRoundsBlock'
import { readThreadRoundBlock } from '@/services/lego_blocks/units/threadRoundBlock'
import { createThreadRoundsStore } from '../scripts/agent/threadRoundsStore'
import { threadsCopy } from '../scripts/agent/threadRoundsPlace'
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
  const rounds = (...parts: string[]) => at('talks', 'rounds', ...parts)
  const store = () => createThreadRoundsStore(rounds())
  const git = (...args: string[]) => execFileSync('git', ['-C', at('talks'), ...args], { encoding: 'utf-8' })
  const settledAt = vi.fn(async () => new Map<number, string>())
  const trash = vi.fn(async (files: string[]) => { for (const file of files) fs.rmSync(file) })
  const topicOf = vi.fn(async ({ named, remembered }: { named: number[]; remembered: number | null }) => ({ number: named[0] ?? remembered ?? 7, isNamed: named.length > 0 }))
  const add = (...lines: string[]) => fs.appendFileSync(file, lines.map(entry => `${entry}\n`).join(''))
  const run = (more: object = {}, given: object = {}) => keepRounds(JSON.stringify({ session_id: ID, transcript_path: file, cwd: at('app'), ...given }), {
    copy: at('talks'), settledAt, trash, keepOff: ['Hospital Work'], nameOf: () => 'my-app-session', topicOf,
    projects: [{ key: 'my-app', names: ['my-app', 'My App'], folders: [at('app')] }, { key: 'clinic', names: ['clinic', 'hospital-work'], folders: [at('app', 'clinic')] }], ...more,
  })
  const begin = (folder: string) => fs.writeFileSync(file, `${line({ type: 'system', cwd: folder })}\n`)
  const topicsKept = () => (fs.existsSync(rounds()) ? fs.readdirSync(rounds()).filter(name => /^\d+$/.test(name)) : [])
  const log = () => fs.readFileSync(rounds('log.txt'), 'utf-8')

  beforeEach(() => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rounds-')))
    fs.mkdirSync(at('app', 'clinic'), { recursive: true })
    fs.mkdirSync(at('talks'))
    git('init', '-q')
    git('remote', 'add', 'origin', 'git@github.com:Ada/talks.git')
    file = at(`${ID}.jsonl`)
    picture = at('look.png')
    fs.writeFileSync(picture, PNG)
    begin(at('app'))
    topicOf.mockClear()
    settledAt.mockClear()
    trash.mockClear()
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
    expect(round).toMatchObject({ by: 'my-app-session', says: 'Here it is.', files: [{ name: 'look.png', kind: 'picture' }, { name: 'gone.png', kind: 'other', kept: null }], answer: { text: 'Bigger please' } })
    const folder = rounds()
    expect(fs.readFileSync(path.join(folder, '12', round.files[0].kept!)).equals(PNG)).toBe(true)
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
    expect(topicsKept()).toEqual([])
  })

  it('keeps a round once, also when it runs again or the session was split', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await Promise.all([run(), run()])
    fs.rmSync(rounds('.sessions'), { recursive: true })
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
    expect(topicsKept()).toEqual([])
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

  it('copies a page as well, and names what it does not copy', async () => {
    fs.writeFileSync(at('mock.HTM'), '<p>hi</p>')
    fs.symlinkSync(picture, at('link.png'))
    fs.writeFileSync(at('notes.txt'), 'x')
    add(human('Draw'), shows('t1', [at('mock.HTM'), at('link.png'), at('notes.txt')]), says('One'))
    await run()
    const [round] = await store().list(7)
    expect(round.files.map(({ kind, kept }) => [kind, kept])).toEqual([['page', `${round.id}-1.html`], ['other', null], ['other', null]])
  })

  it('is read again with doubt: a file counts only under the name it was given', () => {
    const id = '20261223T090000-t1'
    const read = (kept: string) => readThreadRoundBlock(id, JSON.stringify({ at: '2026-12-23T09:00:00Z', by: 'w', says: 's', files: [{ name: 'x.png', kept }] }))?.files[0].kept
    expect(read(`${id}-1.png`)).toBe(`${id}-1.png`)
    for (const kept of ['../../x.png', `${id}-2.png`, `${id}-1.svg`, `/${id}-1.png`]) expect(read(kept)).toBeNull()
    expect(readThreadRoundBlock('../x', '{}')).toBeNull()
  })

  it('touches nothing in the folder while nothing is shown, so that nobody who watches it is woken', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await run()
    const before = fs.readdirSync(rounds(), { recursive: true }).map(name => [name, fs.statSync(rounds(String(name))).ctimeMs])
    add(peer('A word'), says('Only words'))
    await run()
    expect(fs.readdirSync(rounds(), { recursive: true }).map(name => [name, fs.statSync(rounds(String(name))).ctimeMs])).toEqual(before)
    add(human('Good'))
    await run()
    expect((await store().list(7))[0].answer?.text).toBe('Good')
  })

  it('looks again at the first turn of a session that went wrong, after others came', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await run({ topicOf: async () => { throw new Error('Could not reach GitHub.') } })
    add(human('Go on'), says('Only words'))
    await run()
    expect((await store().list(7)).map(({ says: words, answer }) => [words, answer?.text])).toEqual([['One', 'Go on']])
  })

  it('leaves nothing for git to take up, and nothing anywhere else', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await run()
    expect(git('status', '--porcelain', '--untracked-files=all')).toBe('')
    expect(fs.existsSync(at('.thinking-space'))).toBe(false)
  })

  it('makes git leave the folder alone also after a line that says otherwise', async () => {
    fs.mkdirSync(rounds())
    fs.writeFileSync(rounds('.gitignore'), '*\n!*.png')
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await run()
    expect(await store().list(7)).toHaveLength(1)
    expect(git('status', '--porcelain', '--untracked-files=all')).toBe('')
  })

  it('keeps nothing, and says why, where git has the file already or the folder leads elsewhere', async () => {
    fs.mkdirSync(rounds())
    fs.writeFileSync(rounds('log.txt'), '')
    git('add', '-f', 'rounds/log.txt')
    add(human('Draw'), shows('t1', [picture]), says('One'))
    expect(await run()).toContain('Git would take up')
    expect(topicsKept()).toEqual([])
    fs.rmSync(at('talks', 'rounds'), { recursive: true })
    git('rm', '-q', '--cached', 'rounds/log.txt')
    fs.mkdirSync(at('else'))
    fs.symlinkSync(at('else'), rounds())
    expect(await run()).toContain('leads somewhere else')
    expect(fs.readdirSync(at('else'))).toEqual([])
  })

  it('changes no file that somebody has put into git, and writes the reason in its log', async () => {
    add(human('Draw'), shows('t1', [picture]), says('One'))
    await run()
    const [{ id }] = await store().list(7)
    git('add', '-f', `rounds/7/${id}.json`)
    add(human('A private answer'), says('Ok'))
    expect(await run()).toBeNull()
    expect(log()).toContain('Git would take up')
    expect(log()).not.toContain('A private answer')
    expect((await store().list(7))[0].answer).toBeNull()
  })

  it('finds the copy among the linked code folders by its repository, and keeps nothing without one', async () => {
    const list = at('linked.json')
    const link = (folders: object[]) => fs.writeFileSync(list, JSON.stringify(folders))
    const id = '11111111-1111-4111-8111-111111111111'
    link([{ id, path: at('app'), kind: 'code' }, { id: id.replace(/^1/, '2'), path: at('talks'), kind: 'code' }])
    expect(await threadsCopy('ada/Talks', list)).toBe(at('talks'))
    expect(await threadsCopy('ada/other', list)).toBeNull()
    link([{ id, path: at('talks'), kind: 'papers' }])
    expect(await threadsCopy('ada/talks', list)).toBeNull()
    add(human('Draw'), shows('t1', [picture]), says('One'))
    expect(await run({ copy: null })).toBeNull()
    expect(fs.existsSync(rounds())).toBe(false)
  })

  it('gives the pictures of a topic settled for a month to the Trash, once a day, and keeps the words', async () => {
    add(human('Draw'), shows('t1', [picture], '#12'), says('One'), human('Next'), shows('t2', [picture], '#13'), says('Two'))
    fs.rmSync(rounds(), { recursive: true, force: true })
    await run()
    await store().add(12, { key: 'old', at: '2026-11-01T09:00:00Z', by: 'w', says: 'Before', paths: [picture] })
    const days = (count: number) => new Date(Date.now() - count * 86_400_000).toISOString()
    settledAt.mockResolvedValue(new Map([[12, days(31)], [13, days(29)]]))
    settledAt.mockClear()
    await run()
    expect(settledAt).not.toHaveBeenCalled()
    fs.utimesSync(rounds('.cleared'), new Date(days(2)), new Date(days(2)))
    await run()
    expect(trash).toHaveBeenCalledTimes(1)
    expect((await store().list(12)).map(({ says: words, files }) => [words, files[0]])).toEqual([['Before', { name: 'look.png', kind: 'other', kept: null }]])
    expect((await store().list(13))[0].files[0].kind).toBe('picture')
  })
})
