import { generateKeyPairSync, createVerify } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createThreadsToolsBlock, type RoundTopicBlock } from '@/services/lego_blocks/integrations/threadsToolsBlock'
import { threadsBotTokenBlock, threadsListenersBlock } from '@/services/lego_blocks/integrations/threadsBotBlock'
import { readThreadPostBlock, threadWorkSpellsBlock, threadWorkersSinceBlock, writeThreadPostBlock } from '@/services/lego_blocks/units/threadPostBlock'
import { registerThreadsToolsBlock, runThreadsCapabilityBlock, threadsArgsBlock } from '@/services/lego_blocks/units/threadsCapabilityBlock'
import type { ThreadsSettingsBlock } from '@/services/lego_blocks/units/threadsSettingsBlock'
import { buildCLIInvokePayload, resolveCommandShortcut } from '../scripts/agent/capabilityRunner'

// `thinkspc threads`, against a GitHub that is only a list.

const ID = 'aaaaaaaa-1111-4111-8111-111111111111'
const SETTINGS: ThreadsSettingsBlock = { repo: 'ada/talks', person: 'Ada', keepOff: ['Hospital Work', 'secret'], botFolder: '/nowhere' }
const WAITING = 'waiting for Ada'

interface Issue { number: number; title: string; body: string; labels: string[]; parent: number | null; open: boolean; comments: string[]; artifacts: Array<{ number: number; type: string; body: string; html_url: string; versions: number }> }

function setUp(more: { settings?: Partial<ThreadsSettingsBlock>; sessionId?: string | undefined; isPrivate?: boolean; hide?: number; usage?: string; file?: (work: unknown) => Promise<{ title: string } | null>; mustBeLine?: (line: string) => Promise<unknown>; files?: Record<string, string>; now?: () => number; hasFile?: (path: string) => Promise<boolean>; rounds?: Parameters<typeof createThreadsToolsBlock>[0]['rounds']; keepRounds?: Parameters<typeof createThreadsToolsBlock>[0]['keepRounds']; listening?: string[]; saidAt?: (topic: number) => string; trouble?: (asked: string) => 'before' | 'after' | number | null } = {}) {
  const issue = (number: number, title: string, labels: string[], parent: number | null, open = true): Issue => ({ number, title, labels, parent, open, body: 'An idea', comments: [], artifacts: [] })
  const issues = [issue(1, 'my-app', ['project'], null), issue(2, 'general', ['channel'], 1), issue(3, 'ideas', ['channel'], 1), issue(4, 'ideas', ['channel'], null), issue(7, 'A canvas', [], 3), issue(8, 'Old', [], 2, false)]
  const writes: string[] = []
  const at = (number: number) => issues.find(entry => entry.number === number)!
  let hide = more.hide ?? 0
  /** What goes wrong: the request does not arrive, its answer is lost, or GitHub refuses with a status. */
  const github = vi.fn(async (method: string, below: string, body?: unknown) => {
    const trouble = more.trouble?.(`${method} ${below.replace(/\?.*$/, '')}`) ?? null
    if (trouble === 'before') throw new Error('Could not reach GitHub.')
    if (typeof trouble === 'number') throw Object.assign(new Error(`GitHub refused (${trouble}): no`), { status: trouble })
    const answer = await answered(method, below, body)
    if (trouble === 'after') throw new Error('Could not reach GitHub.')
    return answer
  })
  const answered = async (method: string, below: string, body?: unknown): Promise<unknown> => {
    const given = body as Record<string, never>
    if (below === 'graphql') {
      const shown = hide > 0 ? [] : issues
      hide -= 1
      return { data: { repository: { isPrivate: more.isPrivate ?? true, issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: shown.map(entry => ({
        number: entry.number, title: entry.title, body: entry.body, state: entry.open ? 'OPEN' : 'CLOSED', databaseId: entry.number * 10,
        parent: entry.parent ? { number: entry.parent } : null, comments: { totalCount: entry.comments.length }, labels: { nodes: entry.labels.map(name => ({ name })) },
      })) } } } }
    }
    expect(below.startsWith('repos/ada/talks/issues')).toBe(true)
    const [, number, what, which] = below.slice('repos/ada/talks/issues'.length).split(/[/?]/)
    if (what === 'artifacts') {
      const own = at(Number(number)).artifacts
      if (method === 'GET') return /^\d+$/.test(which) ? { artifact: own.find(entry => entry.number === Number(which)), versions: [] } : own
      writes.push(`${method} ${below.slice('repos/ada/talks/issues'.length)}`)
      if (method === 'POST') own.push({ number: own.length + 1, type: given.type, body: given.body, html_url: `https://github.com/ada/talks/issues/${number}/artifacts/${own.length + 1}`, versions: 1 })
      else Object.assign(own.find(entry => entry.number === Number(which))!, { body: given.body, versions: own.find(entry => entry.number === Number(which))!.versions + 1 })
      return own.find(entry => entry.number === (Number(which) || own.length))
    }
    if (method === 'GET') return at(Number(number)).comments.map(text => ({ body: text, created_at: more.saidAt?.(Number(number)) ?? '2026-12-22T10:00:00Z' }))
    writes.push(`${method} ${below.slice('repos/ada/talks/issues'.length)}`)
    if (!number) {
      const made = { ...issue(issues.length + 20, given.title, given.labels ?? [], null), body: given.body }
      issues.push(made)
      return { id: made.number * 10, number: made.number, html_url: `https://github.com/ada/talks/issues/${made.number}` }
    }
    if (what === 'comments') at(Number(number)).comments.push(given.body)
    if (what === 'sub_issues') at(Number(given.sub_issue_id) / 10).parent = Number(number)
    if (what === 'labels' && method === 'POST') at(Number(number)).labels.push(...(given.labels as string[]))
    if (what === 'labels' && method === 'DELETE') at(Number(number)).labels = at(Number(number)).labels.filter(name => name !== decodeURIComponent(below.split('/').pop()!))
    if (method === 'PATCH') Object.assign(at(Number(number)), given.body ? { body: given.body } : { open: false })
    return null
  }
  const register = vi.fn()
  const tools = createThreadsToolsBlock({
    settings: { ...SETTINGS, ...more.settings }, repo: { owner: 'ada', name: 'talks' }, github, sessionId: 'sessionId' in more ? more.sessionId : ID, wait: async () => undefined,
    projects: async () => [['my-app', 'My App', 'the app'], ['garden'], ['hospital-work', 'Clinic']],
    usageLog: async () => more.usage ?? '', now: more.now ?? (() => Date.UTC(2026, 11, 22, 11)), hasFile: more.hasFile, rounds: more.rounds, keepRounds: more.keepRounds,
    file: more.file as never, mustBeLine: more.mustBeLine ?? (async () => undefined),
    readFile: async name => { const words = more.files?.[name]; if (words === undefined) throw new Error('ENOENT'); return words },
    listeners: { register, isListening: name => more.listening?.includes(name) ?? false, idsOf: name => (name === 'my-app-coordinator' ? ['c'] : []) },
  })
  return { tools, issues, at, writes, register, github }
}

afterEach(() => registerThreadsToolsBlock(null))

describe('a session that did it before there was a topic', () => {
  const GIVEN = { as: 'w-one', where: '8', text: 'Drew the first canvas', session: ID, from: '2026-07-18T01:00:00Z', until: '2026-07-18T02:00:00Z' }

  it('is in the record once, also of a settled topic, and was never on it', async () => {
    const { tools, at } = setUp({ sessionId: undefined })
    await tools['threads.past'](GIVEN)
    await tools['threads.past'](GIVEN)
    expect(at(8).comments).toHaveLength(1)
    const post = { ...readThreadPostBlock(at(8).comments[0]), at: '2026-12-22T10:00:00Z' }
    expect(post).toMatchObject({ text: 'Drew the first canvas', work: { step: 'past', id: ID, from: '2026-07-18T01:00:00.000Z', until: '2026-07-18T02:00:00.000Z' } })
    expect(threadWorkSpellsBlock([post])).toEqual([])
    expect(threadWorkersSinceBlock([post], '2026-12-01T00:00:00Z')).toEqual([])
  })

  it('can be one part of a session that was gone on with later', async () => {
    const { tools, at } = setUp()
    await tools['threads.past']({ ...GIVEN, session: `${ID}::1771537540654` })
    expect(readThreadPostBlock(at(8).comments[0]).work).toMatchObject({ id: `${ID}::1771537540654` })
    await expect(tools['threads.past']({ ...GIVEN, session: `${ID}::a b` })).rejects.toThrow('its record')
  })

  it('is refused without a real id or with times that cannot be', async () => {
    const { tools, writes } = setUp()
    await expect(tools['threads.past']({ ...GIVEN, session: 'w-two' })).rejects.toThrow('its record')
    for (const until of ['2026-07-17T00:00:00Z', '2027-01-01T00:00:00Z', 'soon']) await expect(tools['threads.past']({ ...GIVEN, until })).rejects.toThrow('--from and --until')
    expect(writes).toEqual([])
  })
})

describe('a result and its line in So Far', () => {
  it('puts the topic there with the time each session was on it, before it posts', async () => {
    const other = ID.replace(/a/g, 'b')
    const file = vi.fn(async () => ({ title: 'The canvas' }))
    const { tools, at } = setUp({ file })
    at(7).comments.push(writeThreadPostBlock({ session: 'w-one', text: 'x', work: { step: 'start', id: other, brief: null } }), writeThreadPostBlock({ session: 'w-one', text: 'x', work: { step: 'stop', id: other } }), writeThreadPostBlock({ session: 'w-two', text: 'x', work: { step: 'start', id: ID, brief: null } }))
    expect((await tools['threads.result']({ as: 'my-app-coordinator', where: '7', text: 'Done.', line: 'my-app-und-canvas' })).report).toContain('under "The canvas"')
    expect(file).toHaveBeenCalledWith({ line: 'my-app-und-canvas', topic: { number: 7, title: 'A canvas' }, sessions: [
      { id: other, since: '2026-12-22T10:00:00Z', until: '2026-12-22T10:00:00Z' }, { id: ID, since: '2026-12-22T10:00:00Z', until: '2026-12-22T11:00:00.000Z' },
    ] })
  })

  it('can be said when a topic is opened or work begins, and is known when the result comes', async () => {
    const file = vi.fn(async () => ({ title: 'The canvas' }))
    const { tools } = setUp({ file })
    expect((await tools['threads.topic']({ as: 'w-a', where: 'my-app/ideas', title: 'New', text: 'x', line: 'l-1' })).report).toContain('under "The canvas"')
    expect(file).toHaveBeenLastCalledWith({ line: 'l-1', topic: { number: 26, title: 'New' }, sessions: [] })
    expect((await tools['threads.work']({ as: 'w-a', where: '7', line: 'l-1' })).report).toContain('under "The canvas"')
    expect(file).toHaveBeenLastCalledWith({ line: 'l-1', topic: { number: 7, title: 'A canvas' }, sessions: [] })
    expect((await tools['threads.result']({ as: 'w-a', where: '7', text: 'Done.' })).report).toContain('under "The canvas"')
    expect(file).toHaveBeenLastCalledWith(expect.objectContaining({ topic: { number: 7, title: 'A canvas' }, sessions: [expect.objectContaining({ id: ID })] }))
    const none = setUp({ file: async () => null, mustBeLine: async () => { throw new Error('There is no line nope') } })
    await expect(none.tools['threads.topic']({ as: 'w-a', where: 'my-app', title: 'New', text: 'x', line: 'nope' })).rejects.toThrow('no line nope')
    await expect(none.tools['threads.work']({ as: 'w-a', where: '7', line: 'nope' })).rejects.toThrow('no line nope')
    expect(none.writes).toEqual([])
    expect((await none.tools['threads.result']({ as: 'w-a', where: '7', text: 'Done.' })).report).toContain('under no line')
  })

  it('can be given to a settled topic, and posts nothing', async () => {
    const file = vi.fn(async () => ({ title: 'The canvas' }))
    const { tools, writes } = setUp({ file })
    expect((await tools['threads.line']({ as: 'w-a', where: '8', line: 'l-1' })).report).toBe('8. Old is under "The canvas" in So Far.')
    expect(file).toHaveBeenCalledWith({ line: 'l-1', topic: { number: 8, title: 'Old' }, sessions: [] })
    await expect(tools['threads.line']({ as: 'w-a', where: '2', line: 'l-1' })).rejects.toThrow('Only a topic')
    expect(writes).toEqual([])
  })

  it('posts nothing when the line is not there', async () => {
    const { tools, writes } = setUp({ file: async () => { throw new Error('There is no line nope') } })
    await expect(tools['threads.result']({ as: 'my-app-coordinator', where: '7', text: 'Done.', line: 'nope' })).rejects.toThrow('no line nope')
    expect(writes).toEqual([])
  })
})

describe('a brief', () => {
  const words = 'Do this first.\n\nAsk @grace; <details>not that</details>\n\n</details> stays.'

  const files = { 'a.md': `${words}\n`, 'b.md': 'Another', 'long.md': 'x'.repeat(65_536) }
  const isAttaching = (asked: string) => asked.includes('/artifacts')

  it('is attached to the topic once, whole, and the post only says where', async () => {
    const { tools, at } = setUp({ files })
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    expect(at(7).comments[0]).toMatch(/Started on this\.\n\n<!-- brief:1 -->\n\[The brief\]\(https:\/\/github\.com\/ada\/talks\/issues\/7\/artifacts\/1\)$/)
    expect(readThreadPostBlock(at(7).comments[0])).toMatchObject({ text: 'Started on this.', briefArtifact: 1 })
    expect(at(7).artifacts[0].body).not.toContain('@grace')
    expect((await tools['threads.read']({ where: '7' })).report).toContain('(Its brief is attached: thinkspc threads brief 7)')
    expect((await tools['threads.brief']({ where: '7' })).report).toBe(words)
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    await tools['threads.stop']({ as: 'w-a', where: '7' })
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    expect(at(7).comments.map(body => readThreadPostBlock(body).briefArtifact)).toEqual([1, undefined, undefined])
    expect(at(7).artifacts).toMatchObject([{ versions: 1 }])
  })

  it('that changed is a new version of the same one', async () => {
    const { tools, at } = setUp({ files })
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'b.md' })
    expect(at(7).artifacts).toMatchObject([{ body: 'Another', versions: 2 }])
    expect(at(7).comments.map(body => readThreadPostBlock(body).briefArtifact)).toEqual([1, 1])
    expect((await tools['threads.brief']({ where: '7' })).report).toBe('Another')
  })

  it('is the one given last, also when that is an earlier one again', async () => {
    const { tools, at } = setUp({ files })
    at(7).comments.push(writeThreadPostBlock({ session: 'w-old', text: 'Started on this.', brief: words }))
    for (const [brief, says] of [['b.md', 'Another'], ['a.md', words], ['b.md', 'Another']]) {
      await tools['threads.work']({ as: 'w-a', where: '7', brief })
      expect((await tools['threads.brief']({ where: '7' })).report).toBe(says)
    }
    expect(at(7).artifacts).toHaveLength(1)
  })

  it('stays where it is when an older post holds its words', async () => {
    const { tools, at } = setUp({ files })
    at(7).comments.push(writeThreadPostBlock({ session: 'w-old', text: 'Started on this.', brief: words }))
    expect((await tools['threads.brief']({ where: '7' })).report).toBe(words)
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    expect(at(7).artifacts).toEqual([])
    expect(readThreadPostBlock(at(7).comments[1])).not.toHaveProperty('briefArtifact')
  })

  it('goes into the post, with why, where GitHub does not let it be attached', async () => {
    for (const status of [403, 404, 410, 422]) {
      const { tools, at } = setUp({ files, trouble: asked => (isAttaching(asked) ? status : null) })
      for (const { report } of [await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' }), await tools['threads.topic']({ as: 'w-a', where: 'my-app/ideas', title: 'New', text: 'Build it.', brief: 'a.md' })]) expect(report).toContain("The brief's words are in the post itself")
      for (const body of [at(7).comments[0], at(26).body]) expect(readThreadPostBlock(body).brief).toBe(words)
      expect(at(7).comments[0]).not.toContain('@grace')
      expect((await tools['threads.read']({ where: '7' })).report).toContain(`(Its brief, ${words.length} characters: thinkspc threads brief 7)`)
      await tools['threads.topic']({ as: 'w-a', where: 'my-app/ideas', title: 'New', text: 'Build it.', brief: 'a.md' })
      expect((await tools['threads.brief']({ where: '26' })).report).toBe(words)
    }
  })

  it('is refused before anything is posted when it cannot be read, is too long, or its project is kept off GitHub', async () => {
    const { tools, writes, issues } = setUp({ files })
    await expect(tools['threads.work']({ as: 'w-a', where: '7', brief: 'no.md' })).rejects.toThrow('no.md cannot be read')
    await expect(tools['threads.work']({ as: 'w-a', where: '7', brief: 'long.md' })).rejects.toThrow('GitHub takes 65,536 characters')
    issues.push({ number: 50, title: 'secret', labels: ['project'], parent: null, open: true, body: '', comments: [], artifacts: [] }, { number: 52, title: 'Q', labels: [], parent: 50, open: true, body: '', comments: [], artifacts: [] })
    for (const run of [tools['threads.work']({ as: 'w-a', where: '52', brief: 'a.md' }), tools['threads.brief']({ where: '52' })]) await expect(run).rejects.toThrow('does not go on GitHub')
    for (const brief of ['no.md', 'long.md']) await expect(tools['threads.topic']({ as: 'w-lead', where: 'my-app/ideas', title: 'New', text: 'Build it.', brief })).rejects.toThrow('Nothing was posted')
    expect(writes).toEqual([])
    expect((await tools['threads.brief']({ where: '7' })).report).toBe('There is no brief in 7. A canvas.')
  })

  it('can come with the topic, and is not put there again by who starts from it', async () => {
    const { tools, at } = setUp({ files })
    await tools['threads.topic']({ as: 'w-lead', where: 'my-app/ideas', title: 'New', text: 'Build it.', brief: 'a.md' })
    expect(readThreadPostBlock(at(26).body)).toMatchObject({ text: 'Build it.', briefArtifact: 1 })
    await tools['threads.work']({ as: 'w-a', where: '26', brief: 'a.md' })
    expect(readThreadPostBlock(at(26).comments[0])).not.toHaveProperty('briefArtifact')
    expect((await tools['threads.brief']({ where: '26' })).report).toBe(words)
    expect(at(26).artifacts).toHaveLength(1)
  })

  // Every request of the command, gone wrong for good; then the command given again.
  const steps = ['POST repos/ada/talks/issues', 'POST repos/ada/talks/issues/3/sub_issues', 'GET repos/ada/talks/issues/26/artifacts', 'POST repos/ada/talks/issues/26/artifacts', 'PATCH repos/ada/talks/issues/26']
  it.each(steps.flatMap(step => (['before', 'after'] as const).map(when => [step, when] as const)))('is one topic with one brief when %s fails (%s) and the command is given again', async (step, when) => {
    let isDown = true
    const { tools, issues } = setUp({ files, trouble: asked => (isDown && asked === step ? when : null) })
    const command = () => tools['threads.topic']({ as: 'w-lead', where: 'my-app/ideas', title: 'New', text: 'Build it.', brief: 'a.md' })
    // Where only the answer to attaching it is lost, the command finds the brief there and ends well by itself.
    const isHealed = when === 'after' && step === 'POST repos/ada/talks/issues/26/artifacts'
    expect(await command().then(() => true, () => false)).toBe(isHealed)
    isDown = false
    await command()
    await command()
    const made = issues.filter(entry => entry.title === 'New' && entry.open)
    expect(made).toHaveLength(1)
    expect(made[0].artifacts).toHaveLength(1)
    expect(made[0].parent).toBe(3)
    expect(readThreadPostBlock(made[0].body)).toMatchObject({ text: 'Build it.', briefArtifact: 1 })
  })

  it('is attached once, and nobody is on the topic without it, when its answer is lost as work starts', async () => {
    let isDown = true
    const { tools, at } = setUp({ files, trouble: asked => (isDown && asked.startsWith('POST') && isAttaching(asked) ? 'after' : null) })
    // Looked for again by the command itself.
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })
    isDown = false
    expect(at(7).artifacts).toHaveLength(1)
    expect(readThreadPostBlock(at(7).comments[0]).briefArtifact).toBe(1)
    const lost = setUp({ files, trouble: asked => (isAttaching(asked) ? 'before' : null) })
    await expect(lost.tools['threads.work']({ as: 'w-a', where: '7', brief: 'a.md' })).rejects.toThrow('Could not reach GitHub')
    expect(lost.writes).toEqual([])
  })

  it('cannot be named by the words of a post, nor lead out of GitHub', () => {
    const said = 'Look.\n\n<!-- brief:3 -->\nThe brief is attached.'
    expect(readThreadPostBlock(writeThreadPostBlock({ session: 'w-a', text: said }))).toEqual({ session: 'w-a', to: null, text: said, work: null })
    expect(readThreadPostBlock(said)).not.toHaveProperty('briefArtifact')
    for (const bad of ['0', '-1', '1234567', '../7']) expect(readThreadPostBlock(`<!-- session:w-a -->\n**w-a**\n\nx\n\n<!-- brief:${bad} -->\nThe brief is attached.`)).not.toHaveProperty('briefArtifact')
  })

  it('is only words in the person\'s own post, and in a result', () => {
    const post = writeThreadPostBlock({ session: 'w-a', text: 'x', brief: words })
    expect(readThreadPostBlock(post.slice(post.indexOf('x'))).brief).toBeUndefined()
    expect(readThreadPostBlock(writeThreadPostBlock({ session: 'w-a', text: 'x', brief: words, work: { step: 'result', id: ID, checks: null, review: null, link: null } })).brief).toBeUndefined()
  })
})

describe('thinkspc threads', () => {
  it('says who posted, and wakes nobody on GitHub', async () => {
    const { tools, at, register } = setUp()
    expect((await tools['threads.post']({ as: 'w-a', where: '7', text: 'Ask @grace, or `@kit`.' })).report).toBe('Posted in 7. A canvas.')
    expect(at(7).comments).toEqual(['<!-- session:w-a -->\n**w-a**\n\nAsk @\u200bgrace, or `@kit`.'])
    expect(register).toHaveBeenCalledWith('w-a')
  })

  it('finds a place by number, channel, project, and any name a project goes by', async () => {
    const { tools, at } = setUp()
    for (const where of ['my-app', 'my-app/general', 'My App', '#the-app/general', '2']) await tools['threads.post']({ as: 'w-a', where, text: where })
    expect(at(2).comments).toHaveLength(5)
    await tools['threads.post']({ as: 'w-a', where: 'ideas', text: 'x' })
    expect(at(4).comments).toHaveLength(1)
  })

  it('makes a project\'s general and ideas at their first post, other channels only when asked, and no project of its own', async () => {
    const { tools, issues } = setUp()
    await tools['threads.topic']({ as: 'w-a', where: 'garden/ideas', title: 'Tomatoes', text: 'More of them?' })
    const byTitle = (title: string, parent: number | null) => issues.find(entry => entry.title === title && entry.parent === parent)!
    const garden = byTitle('garden', null)
    expect(byTitle('Tomatoes', byTitle('ideas', garden.number).number)).toBeDefined()
    await expect(tools['threads.post']({ as: 'w-a', where: 'garden/pests', text: 'x' })).rejects.toThrow('Nothing called garden/pests')
    await expect(tools['threads.post']({ as: 'w-a', where: 'elsewhere', text: 'x' })).rejects.toThrow('not one of the projects')
    expect((await tools['threads.channel']({ where: 'garden/pests' })).report).toBe('#garden/pests is there.')
  })

  it('waits for an issue GitHub does not list yet', async () => {
    const { tools } = setUp({ hide: 2 })
    expect((await tools['threads.read']({ where: '7' })).report).toContain('An idea')
  })

  it('makes no second channel while GitHub does not list the first', async () => {
    const { tools, issues } = setUp({ hide: 2 })
    await tools['threads.post']({ as: 'w-a', where: 'my-app/ideas', text: 'x' })
    expect(issues).toHaveLength(6)
  })

  it('never lets kept-off work onto GitHub, by any of its names, nor anything before the person has said what is kept off', async () => {
    const { tools, writes, issues } = setUp()
    for (const where of ['hospital-work', 'clinic/ideas', 'Hospital Work', 'secret']) await expect(tools['threads.topic']({ as: 'w-a', where, title: 't', text: 'x' }), where).rejects.toThrow('does not go on GitHub')
    await expect(tools['threads.channel']({ where: 'clinic/design' })).rejects.toThrow('does not go on GitHub')
    // One that was there before it was kept off.
    issues.push({ number: 50, title: 'secret', labels: ['project'], parent: null, open: true, body: '', comments: [], artifacts: [] }, { number: 51, title: 'general', labels: ['channel'], parent: 50, open: true, body: '', comments: [], artifacts: [] }, { number: 52, title: 'Q', labels: [], parent: 51, open: true, body: '', comments: [], artifacts: [] })
    await expect(tools['threads.post']({ as: 'w-a', where: '52', text: 'x' })).rejects.toThrow('does not go on GitHub')
    await expect(tools['threads.move']({ as: 'w-a', where: '7', into: '51' })).rejects.toThrow('does not go on GitHub')
    expect(writes).toEqual([])
    for (const settings of [{ keepOff: null }, { person: '' }]) {
      const none = setUp({ settings })
      await expect(none.tools['threads.post']({ as: 'w-a', where: '7', text: 'x' })).rejects.toThrow('until the person has said')
      expect(none.github).not.toHaveBeenCalled()
    }
  })

  it('refuses a public repository', async () => {
    const { tools, writes } = setUp({ isPrivate: false })
    await expect(tools['threads.post']({ as: 'w-a', where: '7', text: 'x' })).rejects.toThrow('is public')
    expect(writes).toEqual([])
  })

  it('lets a session the person answered take itself off a topic it never started on, once', async () => {
    const { tools, at } = setUp()
    at(7).comments.push(writeThreadPostBlock({ session: 'w-a', text: 'North or south?' }), 'North.')
    await expect(tools['threads.stop']({ as: 'w-b', where: '7' })).resolves.toMatchObject({ report: expect.stringContaining('nothing to stop') })
    expect((await tools['threads.stop']({ as: 'w-a', where: '7' })).report).toContain('you stopped')
    expect(readThreadPostBlock(at(7).comments[2]).work).toMatchObject({ step: 'stop' })
    expect((await tools['threads.stop']({ as: 'w-a', where: '7' })).report).toContain('nothing to stop')
    expect(at(7).comments).toHaveLength(3)
  })

  it('stops a seventh session post in a row; word of starting and stopping does not count; the person\'s answer starts it again', async () => {
    const { tools, at } = setUp()
    at(7).comments.push('Go on.')
    for (let i = 0; i < 4; i += 1) { await tools['threads.work']({ as: 'w-a', where: '7' }); await tools['threads.stop']({ as: 'w-a', where: '7' }) }
    for (let i = 0; i < 6; i += 1) await tools['threads.post']({ as: 'w-a', where: '7', text: 'more' })
    const before = at(7).comments.length
    await expect(tools['threads.post']({ as: 'w-b', where: '7', text: 'a seventh' })).rejects.toThrow('Not posted: 6 session posts in a row')
    expect(at(7).comments).toHaveLength(before)
    expect(at(7).labels).toEqual([WAITING])
    at(7).comments.push('Yes, that one.')
    await tools['threads.post']({ as: 'w-a', where: '7', text: 'thank you' })
    expect(at(7).labels).toEqual([])
  })

  it('takes any number of rounds, and what the person asked in a window for their word', async () => {
    const { tools, at } = setUp()
    for (let round = 0; round < 8; round += 1) await tools['threads.result']({ as: 'w-a', where: '7', text: `Result ${round}` })
    for (let count = 0; count < 5; count += 1) await tools['threads.post']({ as: 'w-a', where: '7', text: `talk ${count}` })
    await tools['threads.fix']({ as: 'w-a', where: '7', text: 'Thinner.', by: 'Ada' })
    for (let count = 0; count < 5; count += 1) await tools['threads.post']({ as: 'w-a', where: '7', text: `more ${count}` })
    expect(at(7).labels).toEqual([])
  })

  it('makes a topic wait for the person when they are named, and says how another session hears of it', async () => {
    const { tools, at } = setUp({ listening: ['w-b'] })
    expect((await tools['threads.post']({ as: 'w-a', where: '7', text: 'Which?', to: 'ada' })).report).toContain('waits for Ada')
    expect(at(7).comments[0]).toContain('**w-a** to: Ada')
    expect(at(7).labels).toEqual([WAITING])
    // Not answered yet, so it still waits.
    expect((await tools['threads.post']({ as: 'w-a', where: '7', text: 'And?', to: 'w-b' })).report).toContain('will be woken')
    expect(at(7).labels).toEqual([WAITING])
    expect((await tools['threads.post']({ as: 'w-a', where: '7', text: 'Or?', to: 'w-c' })).report).toContain('SendMessage to w-c: "[threads 7]')
    await expect(tools['threads.post']({ as: 'w-a', where: 'my-app', text: 'x', to: 'w-b' })).rejects.toThrow('open a topic')
  })

  it('keeps the record of a piece of work: started, moved out of ideas, and its result waiting for the person', async () => {
    const { tools, at } = setUp({ files: { 'briefs/a.md': 'Build it.' } })
    await tools['threads.work']({ as: 'w-a', where: '7', brief: 'briefs/a.md' })
    expect(at(7).parent).toBe(2)
    await tools['threads.result']({ as: 'ui', where: '7', text: 'It works.', checks: 'All pass', link: 'https://github.com/a/b/pull/1' })
    expect(at(7).comments.map(readThreadPostBlock)).toEqual([
      { session: 'w-a', to: null, text: 'Started on this.', work: { step: 'start', id: ID, brief: 'briefs/a.md', wasIdea: true }, briefArtifact: 1 },
      { session: 'ui', to: 'Ada', text: 'It works.', work: { step: 'result', id: ID, checks: 'All pass', review: null, link: 'https://github.com/a/b/pull/1' } },
    ])
    expect(at(7).labels).toEqual([WAITING])
    expect((await tools['threads.read']({ where: '7' })).report).not.toContain('work:')
  })

  it('refuses what would make no record', async () => {
    const { tools, writes } = setUp()
    await expect(tools['threads.work']({ as: 'w-a', where: '2' })).rejects.toThrow('Only a topic')
    await expect(tools['threads.work']({ as: 'w-a', where: '8' })).rejects.toThrow('is settled')
    await expect(tools['threads.result']({ as: 'w-a', where: '7', text: 'x', link: 'https://evil.example/pull/1' })).rejects.toThrow('--link')
    await expect(setUp({ sessionId: undefined }).tools['threads.work']({ as: 'w-a', where: '7' })).rejects.toThrow('Claude Code session')
    for (const as of ['two words', 'a -->', 'Ada']) await expect(tools['threads.post']({ as, where: '7', text: 'x' }), as).rejects.toThrow()
    expect(writes).toEqual([])
  })

  it('settles a topic once nothing in it is open, and tells the place it was in', async () => {
    const { tools, at, issues } = setUp()
    issues.push({ number: 9, title: 'Inside', labels: [], parent: 7, open: true, body: '', comments: [], artifacts: [] })
    await expect(tools['threads.settle']({ as: 'w-a', where: '7', text: 'Yes' })).rejects.toThrow('Still open inside it: 9. Inside')
    await expect(tools['threads.move']({ as: 'w-a', where: '7', into: '9' })).rejects.toThrow('inside itself')
    await tools['threads.settle']({ as: 'w-a', where: '9', text: 'No' })
    await tools['threads.settle']({ as: 'w-a', where: '7', text: 'Yes' })
    expect(at(7).open).toBe(false)
    expect(readThreadPostBlock(at(7).comments.slice(-1)[0]).text).toBe('Settled: Yes')
    expect(readThreadPostBlock(at(3).comments[0]).text).toBe('#7 A canvas, settled: Yes')
  })

  it('says how much of the given share is used, by the coordinator and whoever worked on its topics', async () => {
    const at = Date.UTC(2026, 11, 22, 10) / 1000
    const row = (minute: number, sid: string, weekly: number, cost: number) => JSON.stringify({ t: at + minute * 60, sid, sd: weekly, sdr: at + 86_400, cost, model: 'm' })
    const usage = [row(0, 'c', 10, 1), row(5, 'c', 11, 2), row(5.1, ID, 11, 1), row(10, ID, 13, 3), row(10.1, 'zz', 13, 1), row(20, 'zz', 18, 6)].join('\n')
    const { tools, at: issue } = setUp({ usage })
    expect((await tools['threads.share']({ where: 'my-app' })).report).toContain('No share of the week is given')
    issue(2).comments.push('@my-app-coordinator Work through #ideas with 4% of this week.')
    await tools['threads.work']({ as: 'w-a', where: '7' })
    const said = (await tools['threads.share']({ where: 'my-app' })).report
    expect(said).toContain('3.0% of the week used, of the 4% Ada gave my-app')
    expect(said).toContain('There is room')
    issue(2).comments.push('@my-app-coordinator Work through #ideas with 3% of this week.')
    expect((await tools['threads.share']({ where: 'my-app' })).report).toContain('used up')
  })

  it('writes down what the person gave a topic, and says what is left of it', async () => {
    const at = Date.UTC(2026, 11, 22, 10)
    const row = (minute: number, weekly: number, cost: number) => JSON.stringify({ t: at / 1000 + minute * 60, sid: ID, sd: weekly, sdr: at / 1000 + 86_400, cost, model: 'm' })
    let now = at
    const { tools, at: issue } = setUp({ usage: [row(0, 10, 1), row(10, 12, 3)].join('\n'), now: () => now })
    expect((await tools['threads.share']({ where: '7' })).report).toContain('Nothing is given')
    await tools['threads.give']({ as: 'w-a', where: '7', share: '3', for: '1h' })
    expect(readThreadPostBlock(issue(7).comments[0])).toEqual({ session: 'w-a', to: null, text: 'Ada gave this 3% of the week and 1h.', work: { step: 'give', id: ID, share: 3, until: '2026-12-22T11:00:00.000Z' } })
    now = at + 35 * 60_000
    expect((await tools['threads.share']({ where: '7' })).report).toBe('2.0% of the week used, of 3%. 25m left.')
    await tools['threads.give']({ as: 'w-a', where: '7', share: '2%' })
    expect((await tools['threads.share']({ where: '7' })).report).toBe('2.0% of the week used, of 2%: used up.')
    for (const bad of [{}, { share: '0' }, { share: 'some' }, { for: '9d' }, { for: '' }]) await expect(tools['threads.give']({ as: 'w-a', where: '7', ...bad }), JSON.stringify(bad)).rejects.toThrow()
    await expect(tools['threads.give']({ as: 'w-a', where: 'my-app', share: '3' })).rejects.toThrow('Only a topic')
  })

  it('counts the work on topics inside the one the share was given to', async () => {
    const OTHER = 'bbbbbbbb-2222-4222-8222-222222222222'
    const at = Date.UTC(2026, 11, 22, 10) / 1000
    const row = (minute: number, weekly: number, cost: number) => JSON.stringify({ t: at + minute * 60, sid: OTHER, sd: weekly, sdr: at + 86_400, cost, model: 'm' })
    const { tools, at: issue } = setUp({ usage: [row(1, 10, 1), row(10, 12, 3)].join('\n') })
    await tools['threads.give']({ as: 'w-a', where: '7', share: '3' })
    await tools['threads.topic']({ as: 'w-a', where: '7', title: 'A part of it', text: 'The first step' })
    const part = Number((await tools['threads.open']({ where: '7' })).report.match(/(\d+)\. A part of it/)![1])
    issue(part).comments.push(writeThreadPostBlock({ session: 'w-b', text: 'Started on this.', work: { step: 'start', id: OTHER, brief: null } }))
    expect((await tools['threads.share']({ where: '7' })).report).toBe('2.0% of the week used, of 3%.')
  })

  it('sets a topic aside where a list shows it, until someone takes it up', async () => {
    const { tools, at } = setUp()
    await tools['threads.work']({ as: 'w-a', where: '7' })
    await tools['threads.pause']({ as: 'w-a', where: '7', text: 'Three of five.\n\n## Next\n- The rest\n\n## Files\n- notes/state.md' })
    expect((await tools['threads.open']({})).report).toContain('7. A canvas (2 posts) [paused]')
    expect((await tools['threads.read']({ where: '7' })).report).toContain('notes/state.md')
    // Whoever paused it is not on it any more.
    await tools['threads.work']({ as: 'w-b', where: '7' })
    expect(at(7).labels).toEqual([])
  })

  it('keeps where a topic stands, and reads that and what came after it', async () => {
    const { tools, at } = setUp()
    const read = async (all?: string) => (await tools['threads.read']({ where: '7', ...(all ? { all } : {}) })).report
    at(7).comments.push('The first talk')
    expect(await read()).toContain('The first talk')
    await tools['threads.state']({ as: 'w-a', where: '7', text: 'One is done.\n## Next\n- two' })
    await tools['threads.state']({ as: 'w-a', where: '7', text: 'One is done.\n## Next\n- two' })
    expect(at(7).comments).toHaveLength(2)
    at(7).comments.push('Then three')
    expect(await read()).toContain('1 older posts are left out')
    expect(await read()).toMatch(/- two[^]*Then three/)
    expect(await read()).not.toContain('The first talk')
    expect(await read('true')).toContain('The first talk')
    await tools['threads.state']({ as: 'w-b', where: '7', text: 'Two are done.\n## Next\n- three' })
    expect(await read()).not.toContain('Then three')
    await expect(tools['threads.state']({ as: 'w-a', where: '7', text: 'x'.repeat(6_001) })).rejects.toThrow('a page')
    for (const text of ['x', `${'x'.repeat(201)}\n## Next\n- y`, 'One.\n## Next\nA whole paragraph', `One.\n## Next\n- ${'x'.repeat(300)}`]) await expect(tools['threads.state']({ as: 'w-a', where: '7', text })).rejects.toThrow('Not written')
    await expect(tools['threads.state']({ as: 'w-a', where: 'my-app', text: 'One.\n## Next\n- x' })).rejects.toThrow('Only the work on a topic')
  })

  it('writes down what is to change after a result, and waits for nobody then', async () => {
    const { tools, at } = setUp()
    await tools['threads.work']({ as: 'w-a', where: '7' })
    await tools['threads.result']({ as: 'w-a', where: '7', text: 'It draws.' })
    expect(at(7).labels).toEqual([WAITING])
    for (let twice = 0; twice < 2; twice += 1) await tools['threads.fix']({ as: 'w-a', where: '7', text: 'The line is too thick.', by: 'ada' })
    expect(at(7).labels).toEqual([])
    expect(at(7).comments).toHaveLength(3)
    expect(readThreadPostBlock(at(7).comments[2])).toMatchObject({ text: 'The line is too thick.', work: { step: 'fix', id: ID, by: 'Ada' } })
    await tools['threads.fix']({ as: 'w-b', where: '7', text: 'No test.' })
    expect(readThreadPostBlock(at(7).comments[3]).work).toMatchObject({ by: 'w-b' })
  })

  it('brings a topic back on a day, or not any more', async () => {
    const { tools, at } = setUp()
    const mark = () => readThreadPostBlock(at(7).comments.slice(-1)[0]).work
    await tools['threads.remind']({ as: 'w-a', where: '7', on: '2027-01-04' })
    expect(mark()).toEqual({ step: 'remind', id: ID, on: '2027-01-04' })
    await tools['threads.remind']({ as: 'w-a', where: '7', on: 'none' })
    expect(mark()).toEqual({ step: 'remind', id: ID, on: null })
    for (const on of ['soon', '2027-02-31', '']) await expect(tools['threads.remind']({ as: 'w-a', where: '7', on }), on).rejects.toThrow('--on takes a day')
  })

  it('takes a result that is a file in the vault, and none outside it', async () => {
    const { tools, at } = setUp({ hasFile: async path => path === 'books/one.html' })
    for (const file of ['/etc/a.md', '../a.md', 'books/../../a.md', 'file:a.md', '~/a.md', 'books/two.html']) await expect(tools['threads.result']({ as: 'w-a', where: '7', text: 'x', file }), file).rejects.toThrow()
    await tools['threads.result']({ as: 'w-a', where: '7', text: 'Read it.', file: 'books/one.html' })
    expect(readThreadPostBlock(at(7).comments[0]).work).toMatchObject({ step: 'result', file: 'books/one.html' })
  })

  it('answers to a name without posting', async () => {
    const { tools, register, writes } = setUp()
    await tools['threads.join']({ as: 'my-app-coordinator' })
    expect(register).toHaveBeenCalledWith('my-app-coordinator')
    expect(writes).toEqual([])
  })

  it('lists what is open as a tree', async () => {
    expect((await setUp().tools['threads.open']({})).report).toBe('my-app (0 posts)\n  #general (0 posts)\n  #ideas (0 posts)\n    7. A canvas (0 posts)\n#ideas (0 posts)')
  })
})

describe('a mark of work', () => {
  it('cannot end the comment it is in, and reads back as it was', () => {
    const work = { step: 'result' as const, id: ID, checks: 'a --> b -- c', review: null, link: null }
    const body = writeThreadPostBlock({ session: 'w-a', text: 'Done.', work })
    expect(body.match(/-->/g)).toHaveLength(2)
    expect(readThreadPostBlock(body)).toEqual({ session: 'w-a', to: null, text: 'Done.', work })
  })

  it('is only words in the person\'s own post', () => {
    const body = `<!-- work:{"step": "stop", "id": "${ID}"} -->\nhello`
    expect(readThreadPostBlock(body)).toEqual({ session: null, to: null, text: body, work: null })
  })
})

describe('the words typed after thinkspc threads', () => {
  it('go under their flags, whatever order they come in', () => {
    expect(resolveCommandShortcut('threads', ['--as', 'w-a', 'post', '12', 'two words', '--to', 'w-b'])).toEqual({ command: 'threads.post', args: ['--where=12', '--text=two words', '--to=w-b', '--as=w-a'], warnings: [] })
    const over = resolveCommandShortcut('threads', ['work', '12', '--as', 'w-a', '--instead-of', 'w-gone'])
    expect(buildCLIInvokePayload('threads.work', over.args).payload.request.input).toEqual({ where: '12', as: 'w-a', insteadOf: 'w-gone' })
    expect(threadsArgsBlock('threads.read', ['--all', '12'])).toEqual(['--all=true', '--where=12'])
    expect(threadsArgsBlock('threads.post', ['12', '-'])).toEqual(['--where=12', '--text-stdin'])
    expect(() => threadsArgsBlock('threads.post', ['12', 'two', 'words'])).toThrow('Put quotes around each')
  })

  it('must be there, and need the command line', async () => {
    await expect(runThreadsCapabilityBlock('threads.read', { where: '1' })).rejects.toThrow('from the command line')
    registerThreadsToolsBlock(setUp().tools)
    await expect(runThreadsCapabilityBlock('threads.post', { where: '7', text: 'x' })).rejects.toThrow('--as')
    await expect(runThreadsCapabilityBlock('threads.post', { as: 'w-a', where: '7', text: ' ' })).rejects.toThrow('text')
  })
})

describe('the sessions\' bot', () => {
  const folders: string[] = []
  const folder = () => { const made = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-bot-')); folders.push(made); return made }
  afterEach(() => { for (const made of folders.splice(0)) fs.rmSync(made, { recursive: true, force: true }) })

  it('signs in for one repository and issues only, and again only when it has to', async () => {
    const home = folder()
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
    fs.writeFileSync(path.join(home, 'key.pem'), privateKey)
    fs.writeFileSync(path.join(home, 'app.json'), JSON.stringify({ id: 5, slug: 'bot', installation: 6 }))
    let now = Date.UTC(2026, 11, 22)
    const ask = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ token: `t${ask.mock.calls.length}` })))
    const token = (name = 'talks') => threadsBotTokenBlock(home, { owner: 'ada', name }, ask, () => now)
    expect(await token()).toBe('t1')
    expect(await token()).toBe('t1')
    expect(await token('other')).toBe('t2')
    now += 3_600_000
    expect(await token('other')).toBe('t3')
    const [url, init] = ask.mock.calls[0]
    expect(url).toBe('https://api.github.com/app/installations/6/access_tokens')
    expect(init.redirect).toBe('error')
    expect(JSON.parse(String(init.body))).toEqual({ repositories: ['talks'], permissions: { issues: 'write' } })
    const [head, claims, signature] = (init.headers as Record<string, string>).Authorization.replace('Bearer ', '').split('.')
    expect(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, signature, 'base64url')).toBe(true)
    expect(fs.statSync(path.join(home, 'token.json')).mode & 0o777).toBe(0o600)
    await expect(threadsBotTokenBlock(folder(), { owner: 'ada', name: 'talks' }, ask)).rejects.toThrow('not set up')
  })

  it('notes which session answers to a name, the newest one', () => {
    const home = folder()
    const file = (id: string) => path.join(home, 'sessions', `${id}.json`)
    threadsListenersBlock(home, 'old').register('w-a')
    const mine = threadsListenersBlock(home, 'new', () => Date.UTC(2026, 11, 22, 9))
    mine.register('w-a')
    expect(fs.existsSync(file('old'))).toBe(false)
    expect(JSON.parse(fs.readFileSync(file('new'), 'utf-8'))).toEqual({ name: 'w-a', since: '2026-12-22T09:00:00Z', seen: [], before: ['old'], names: [] })
    // Opened anew, or renamed: what it used before still counts for the share given to that name.
    expect(mine.idsOf('w-a')).toEqual(['new', 'old'])
    mine.register('w-b')
    expect(mine.idsOf('w-a')).toEqual(['new', 'old'])
    mine.register('w-a')
    expect(mine.isListening('w-a')).toBe(false)
    fs.writeFileSync(path.join(home, 'sessions', 'new.pid'), JSON.stringify({ pid: process.pid }))
    expect(mine.isListening('w-a')).toBe(true)
  })
})

describe('rounds, kept on this computer', () => {
  const ASKED = { project: 'my-app', sessionId: ID, name: 'w-one', named: [], remembered: null }
  /** The choice of a topic, as the hook's part is given it. */
  async function setUpChoice(more: Parameters<typeof setUp>[0] = {}) {
    let choose!: RoundTopicBlock
    const set = setUp({ ...more, keepRounds: async (_given, given) => { choose = given; return null } })
    await set.tools['threads.round']({ text: '{}' })
    return { ...set, topicOf: (asked: object) => choose({ ...ASKED, ...asked }) }
  }

  it('are read after the posts, with what the person answered', async () => {
    const { tools, writes } = setUp({ rounds: async topic => (topic === 7 ? [{ at: '2026-12-23T09:30:00Z', by: 'w-one', says: 'Two ways.', files: [{ name: 'look.png' }], answer: { at: '2026-12-23T09:40:00Z', text: 'The left one' }, folder: '/home/rounds/7' }] : []) })
    const { report } = await tools['threads.read']({ where: '7' })
    expect(report).toContain('not on GitHub (/home/rounds/7)')
    expect(report).toContain('--- 2026-12-23 09:30 UTC, w-one showed look.png\nTwo ways.\n\nAda answered in the window: The left one')
    expect((await tools['threads.read']({ where: 'my-app/general' })).report).not.toContain('Shown to')
    expect(writes).toEqual([])
  })

  it('belong to a named open topic of the same project, else to the remembered one', async () => {
    const { topicOf } = await setUpChoice()
    expect(await topicOf({ named: [99, 8, 4, 7] })).toEqual({ number: 7, isNamed: true })
    expect(await topicOf({ remembered: 7 })).toEqual({ number: 7, isNamed: false })
    expect(await topicOf({ named: [8], remembered: 8 })).toBeNull()
    expect(await topicOf({ project: 'garden', named: [7] })).toBeNull()
    await expect(topicOf({ project: 'hospital-work', named: [7] })).rejects.toThrow()
  })

  it('belong to the topic the session is on, and on several to the last one it said something in', async () => {
    const { topicOf, tools, issues } = await setUpChoice({ saidAt: topic => `2026-12-22T10:00:0${topic === 9 ? 1 : 0}Z` })
    issues.push({ ...issues.find(issue => issue.number === 7)!, number: 9, title: 'Another', comments: [], labels: [] })
    await tools['threads.post']({ where: '9', text: 'A word', as: 'w-one' })
    expect(await topicOf({})).toEqual({ number: 9, isNamed: false })
    await tools['threads.work']({ where: '7', as: 'w-one' })
    expect(await topicOf({})).toEqual({ number: 7, isNamed: false })
    await tools['threads.work']({ where: '9', as: 'w-one' })
    expect(await topicOf({})).toEqual({ number: 9, isNamed: false })
    expect(await topicOf({ sessionId: 'other', name: 'w-two' })).toBeNull()
  })
})
