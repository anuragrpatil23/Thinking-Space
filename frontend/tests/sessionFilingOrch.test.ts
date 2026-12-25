// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/assignmentRecordOrch'
import '@/services/orchestrators/sessionFilingOrch'
import '@/services/orchestrators/soFarSectionsOrch'
import '@/services/orchestrators/assignmentQueueOrch'
import '@/services/orchestrators/aiActivityUndertakingOrch'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseProjectSessionDigestMarkdownBlock, sessionDigestVaultRelPathBlock, stringifyProjectSessionDigestMarkdownBlock, type ProjectSessionDigest } from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import { parseUndertakingBlock, serializeUndertakingBlock, type UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'

// Filing happens by itself, and what the person decides stands (docs/contracts/ASSIGNMENT.md).

class FakeVaultFS {
  readonly files = new Map<string, string>()
  private readonly dirs = new Set<string>([''])

  seed(path: string, content: string): void {
    this.files.set(path, content)
    const parts = path.split('/')
    let cursor = ''
    for (let i = 0; i < parts.length - 1; i += 1) {
      cursor = cursor ? `${cursor}/${parts[i]}` : parts[i]
      this.dirs.add(cursor)
    }
  }

  reset(): void {
    this.files.clear()
    this.dirs.clear()
    this.dirs.add('')
  }

  async read(path: string): Promise<string> {
    const content = this.files.get(path)
    if (content == null) throw new Error(`No such file: ${path}`)
    return content
  }

  async write(path: string, data: string): Promise<void> {
    this.seed(path, data)
  }

  async delete(path: string): Promise<void> {
    this.files.delete(path)
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.dirs.has(path)
  }

  async mkdir(path: string): Promise<void> {
    const parts = path.split('/')
    let cursor = ''
    for (const part of parts) {
      cursor = cursor ? `${cursor}/${part}` : part
      this.dirs.add(cursor)
    }
  }

  async list(path: string): Promise<{ files: string[]; folders: string[] }> {
    if (!this.dirs.has(path)) throw new Error(`Missing folder: ${path}`)
    const files = new Set<string>()
    const folders = new Set<string>()
    for (const filePath of this.files.keys()) {
      if (!filePath.startsWith(`${path}/`)) continue
      const rest = filePath.slice(path.length + 1)
      if (rest.includes('/')) folders.add(rest.slice(0, rest.indexOf('/')))
      else files.add(rest)
    }
    for (const dir of this.dirs) {
      if (!dir.startsWith(`${path}/`)) continue
      const rest = dir.slice(path.length + 1)
      if (!rest.includes('/')) folders.add(rest)
    }
    return { files: [...files].sort(), folders: [...folders].sort() }
  }
}

const fakeFs = new FakeVaultFS()
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => fakeFs }))

const { fileClaimsOrch, fileSessionOrch, fileTopicOrch, mergeLinesOrch, sectionOfTopicOrch, takeLineAwayOrch } = await import('@/services/orchestrators/sessionFilingOrch')
const { getSectionBlock, getUndertakingBlock, listUndertakingsBlock, writeSectionBlock } = await import('@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock')
const { appendProposalsBlock } = await import('@/services/lego_blocks/integrations/assignmentLogStoreBlock')
const { createUndertakingOrch } = await import('@/services/orchestrators/assignmentQueueOrch')
const { addUndertakingCommentOrch, updateUndertakingFieldsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

function makeChain(overrides: Partial<ProjectSessionDigest> = {}): ProjectSessionDigest {
  const sessionId = overrides.sessionId ?? 'c-1'
  return {
    projectId: 'F9',
    sessionId,
    path: `native/claude/${sessionId}.jsonl`,
    hadClear: false,
    date: '2026-06-02',
    title: 'Micron read',
    summary: 'Read the 10-K.',
    source: 'claude-code',
    msgCount: 20,
    durationMs: 60_000,
    activeDurationMs: 1_800_000,
    startedIso: '2026-06-02T10:00:00.000Z',
    endedIso: '2026-06-02T10:01:00.000Z',
    inputHash: 'h',
    generatedAt: '2026-06-02T10:05:00.000Z',
    model: 'test',
    generator: 'claude',
    filesWritten: [],
    filesRead: [],
    undertaking: [],
    // Required on the record, so a fixture that omits it is not a valid digest.
    // Defaults false: a fixture asserting the reasoning-mode ladder should say
    // so explicitly rather than inherit it.
    thinking: false,
    ...overrides,
  }
}

function seedChain(digest: ProjectSessionDigest): void {
  fakeFs.seed(
    sessionDigestVaultRelPathBlock(digest.projectId, digest.sessionId),
    stringifyProjectSessionDigestMarkdownBlock(digest),
  )
}

function readChain(projectId: string, sessionId: string): ProjectSessionDigest | null {
  const raw = fakeFs.files.get(sessionDigestVaultRelPathBlock(projectId, sessionId))
  return raw ? parseProjectSessionDigestMarkdownBlock(raw) : null
}

function makeRecord(overrides: Partial<UndertakingRecord> = {}): UndertakingRecord {
  return {
    uuid: 'u-1',
    key: 'f9-und-micron',
    title: 'Micron memory cycle',
    projectId: 'proj-uuid',
    section: 'f9-sec-semis',
    createdAt: '2026-06-01',
    updatedAt: '2026-06-01',
    sortOrder: 1,
    tags: [],
    proposedTags: [],
    grewOutOf: [],
    fedBy: [],
    produced: [],
    chains: [],
    files: [],
    origin: 'manual',
    bucket: false,
    head: 'HBM is the thesis.',
    comments: [],
    ...overrides,
  }
}

const LINES = 'ai-activity/thinking-organizer/F9/undertakings/'
const seedRecord = (projectId: string, record: UndertakingRecord) => fakeFs.seed(`ai-activity/thinking-organizer/${projectId}/undertakings/${record.key}.md`, serializeUndertakingBlock(record))
const line = (key: string) => { const text = fakeFs.files.get(`${LINES}${key}.md`); return text ? parseUndertakingBlock(text) : null }
const lines = () => [...fakeFs.files.keys()].filter(path => path.startsWith(LINES))
const on = (sessionId: string) => readChain('F9', sessionId)?.undertaking
const S = 'aaaaaaaa-1111-4111-8111-111111111111'
const claim = (key: string, proposedAt: string, more: object = {}) => appendProposalsBlock('F9', [{ sessionId: S, projectId: 'F9', target: { kind: 'existing', key }, confidence: 1, rationale: '', proposedBy: 'in-session', proposedAt, ...more }])
const sitting = (sessionId: string, day: number, more: Partial<ProjectSessionDigest> = {}) => seedChain(makeChain({ sessionId, startedIso: `2026-12-${day}T10:00:00.000Z`, endedIso: `2026-12-${day}T12:00:00.000Z`, date: `2026-12-${day}`, ...more }))

/** What the log says was filed without anyone asking. */
const filedByItself = () => [...fakeFs.files].filter(([path]) => path.includes('/assignment-log/')).flatMap(([, text]) => text.trim().split('\n').map(row => JSON.parse(row))).filter(row => row.decidedBy === 'auto')

beforeEach(() => {
  fakeFs.reset()
})

describe('filing by itself', () => {
  it('files a sitting whose record comes after the answer, once, and says so in the log', async () => {
    seedRecord('F9', makeRecord({ key: 'a', head: '' }))
    await claim('a', '2026-12-10T11:00:00Z', { head: 'It binds on capacity.' })
    expect(await fileClaimsOrch('F9')).toEqual([])
    sitting(S, 10)
    expect(await fileClaimsOrch('F9')).toEqual([{ sessionId: S, keys: ['a'] }])
    expect(on(S)).toEqual(['a'])
    expect(line('a')!.head).toBe('It binds on capacity.')
    expect(filedByItself()).toMatchObject([{ sessionId: S, correctedTo: { key: 'a' } }])
    const before = new Map(fakeFs.files)
    expect(await fileClaimsOrch('F9')).toEqual([])
    expect(new Map(fakeFs.files)).toEqual(before)
  })

  it('goes by the sitting an answer was given in; one without looks to the next answer, and a later answer in it corrects', async () => {
    for (const key of ['a', 'b', 'c']) seedRecord('F9', makeRecord({ key, uuid: key }))
    sitting(S, 10); sitting(`${S}::two`, 12); sitting(`${S}::three`, 14); sitting(`${S}::four`, 16)
    await claim('a', '2026-12-10T11:00:00Z')
    await claim('b', '2026-12-14T11:00:00Z')
    await fileClaimsOrch('F9')
    expect([on(S), on(`${S}::two`), on(`${S}::three`), on(`${S}::four`)]).toEqual([['a'], ['b'], ['b'], []])
    await claim('c', '2026-12-14T11:30:00Z')
    await fileClaimsOrch('F9')
    expect(on(`${S}::three`)).toEqual(['c'])
    expect(line('a')!.head).toBe('HBM is the thesis.')
  })

  it('files an agreed backfill at the very sitting, and unless the session spoke for itself in it', async () => {
    for (const key of ['a', 'b']) seedRecord('F9', makeRecord({ key, uuid: key }))
    sitting(S, 10); sitting(`${S}::two`, 12); sitting(`${S}::three`, 14)
    const old = (sessionId: string, day: number) => claim('a', '2026-12-20T09:00:00Z', { sessionId, proposedBy: 'backfill', since: `2026-12-${day}T11:00:00Z`, until: `2026-12-${day}T11:00:00Z` })
    await old(S, 10); await old(`${S}::two`, 12)
    await fileClaimsOrch('F9')
    expect([on(S), on(`${S}::two`), on(`${S}::three`)]).toEqual([['a'], ['a'], []])
    await claim('b', '2026-12-12T11:00:00Z')
    await fileClaimsOrch('F9')
    expect([on(S), on(`${S}::two`), on(`${S}::three`)]).toEqual([['a'], ['b'], []])
  })

  it('files under both lines a session named, once the one it asked for is there', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    sitting(S, 10)
    await claim('a', '2026-12-10T11:00:00Z')
    await claim('', '2026-12-10T11:00:08Z', { target: { kind: 'new', title: 'AT&T: a pass', head: 'Paid for being the narrowest point.' } })
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual(['a'])
    seedRecord('F9', makeRecord({ key: 'att', uuid: 'att', title: 'AT&T: a pass', head: '' }))
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual(['a', 'att'])
    expect(line('att')!.head).toBe('Paid for being the narrowest point.')
  })

  it('never touches what the person decided, files no guess, and leaves an unknown line alone', async () => {
    seedRecord('F9', makeRecord({ key: 'a' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    sitting(S, 10)
    await claim('b', '2026-12-10T11:00:00Z', { proposedBy: 'kai' })
    await claim('gone', '2026-12-10T11:00:00Z')
    expect(await fileClaimsOrch('F9')).toEqual([])
    await claim('a', '2026-12-10T11:10:00Z')
    await fileClaimsOrch('F9')
    const undo = await fileSessionOrch({ projectId: 'F9', sessionId: S, from: 'a' })
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual([])
    await undo()
    expect(on(S)).toEqual(['a'])
    // A record made anew without it gets the person's choice back.
    sitting(S, 10)
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual(['a'])
    // Filed by hand, with nothing in the log.
    sitting('hand', 11, { undertaking: ['b'] })
    await claim('a', '2026-12-11T11:00:00Z', { sessionId: 'hand' })
    await fileClaimsOrch('F9')
    expect(on('hand')).toEqual(['b'])
  })

  it('files a session under another project\'s line, moves it, and undoes that', async () => {
    sitting(S, 10, { undertaking: ['f9-dell'] })
    const undo = await fileSessionOrch({ projectId: 'F9', sessionId: S, from: 'f9-dell', to: 'other-dell' })
    expect(on(S)).toEqual(['other-dell'])
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual(['other-dell'])
    await undo()
    expect(on(S)).toEqual(['f9-dell'])
  })

  it('takes a line off every record of a sitting, and files none of them again', async () => {
    seedRecord('F9', makeRecord({ key: 'a' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    sitting(S, 10, { undertaking: ['b'] }); sitting('fork', 10); sitting('bare', 10)
    await claim('a', '2026-12-10T11:00:00Z', { sessionId: 'fork' })
    await fileClaimsOrch('F9')
    expect(on('fork')).toEqual(['a'])
    const copies = ['fork', 'bare', 'gone'].map(sessionId => ({ projectId: 'F9', sessionId }))
    const undo = await fileSessionOrch({ projectId: 'F9', sessionId: S, copies, from: 'a' })
    // The person decided about the sitting, so what a copy's session says later changes nothing.
    await claim('a', '2026-12-10T11:30:00Z', { sessionId: 'bare' })
    await fileClaimsOrch('F9')
    expect([S, 'fork', 'bare'].map(on)).toEqual([['b'], [], []])
    await undo()
    expect([S, 'fork', 'bare'].map(on)).toEqual([['b'], ['a'], []])
  })

  it('does not make a change later that could not be written, nor one while a copy cannot be read', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    sitting(S, 10); sitting('fork', 10, { undertaking: ['b'] })
    const copies = [{ projectId: 'F9', sessionId: 'fork' }]
    const [read, write] = [fakeFs.read.bind(fakeFs), fakeFs.write.bind(fakeFs)]
    const unwritable = vi.spyOn(fakeFs, 'write').mockImplementation(async (path, text) => { if (path.includes('/fork')) throw new Error('The disk is full'); await write(path, text) })
    await expect(fileSessionOrch({ projectId: 'F9', sessionId: S, copies, from: 'b', to: 'a' })).rejects.toThrow('The disk is full')
    unwritable.mockRestore()
    await fileClaimsOrch('F9')
    expect([on(S), on('fork')]).toEqual([[], ['b']])
    sitting('fork', 10, { undertaking: ['b', 'c'] })
    const before = new Map(fakeFs.files)
    const unreadable = vi.spyOn(fakeFs, 'read').mockImplementation(async (path) => { if (path.includes('/fork')) throw new Error('not downloaded'); return read(path) })
    await expect(fileSessionOrch({ projectId: 'F9', sessionId: S, copies, from: 'b', to: 'a' })).rejects.toThrow('cannot be read')
    unreadable.mockRestore()
    expect(new Map(fakeFs.files)).toEqual(before)
  })

  it('puts a topic and the time each session was on it under a line', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    sitting(S, 10); sitting(`${S}::two`, 12)
    const filed = await fileTopicOrch({ line: 'a', topic: { number: 69, title: 'A canvas' }, sessions: [{ id: S, since: '2026-12-12T10:30:00Z', until: '2026-12-12T11:00:00Z' }] })
    expect(filed?.title).toBe('Micron memory cycle')
    expect(line('a')!.topics).toEqual(['#69 A canvas'])
    expect([on(S), on(`${S}::two`)]).toEqual([[], ['a']])
    await expect(fileTopicOrch({ line: 'nope', topic: { number: 1, title: 'x' }, sessions: [] })).rejects.toThrow('no line nope')
  })

  it('takes a topic before anyone worked on it, finds its line again, and lets it go when another is named', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    seedRecord('F9', makeRecord({ key: 'b', uuid: 'b', title: 'Another', topics: ['#6 Six'] }))
    sitting(S, 10)
    const topic = { number: 69, title: 'A canvas' }
    const worked = [{ id: S, since: '2026-12-10T10:30:00Z', until: '2026-12-10T11:00:00Z' }]
    expect(await fileTopicOrch({ topic, sessions: worked })).toBeNull()
    await fileTopicOrch({ line: 'a', topic, sessions: [] })
    expect([line('a')!.topics, on(S)]).toEqual([['#69 A canvas'], []])
    // Without a line named, the sessions go where the topic is.
    expect((await fileTopicOrch({ topic, sessions: worked }))?.key).toBe('a')
    expect(on(S)).toEqual(['a'])
    await fileTopicOrch({ line: 'b', topic, sessions: [] })
    expect([line('a')!.topics ?? [], line('b')!.topics]).toEqual([[], ['#6 Six', '#69 A canvas']])
  })
})

describe('the sections of a project', () => {
  it('are found by any capitals, in their order, with the topics of each line, and a merged line where it went', async () => {
    await writeSectionBlock('F9', { uuid: 's2', key: 's-two', title: 'Two', projectId: 'F9', sortOrder: 2, origin: '', body: '' })
    await writeSectionBlock('F9', { uuid: 's1', key: 's-one', title: 'One', projectId: 'F9', sortOrder: 1, origin: '', body: '' })
    seedRecord('F9', makeRecord({ key: 'a', section: 's-one', topics: ['#7 T'] }))
    seedRecord('F9', makeRecord({ key: 'b', uuid: 'b', section: 's-two', mergedInto: 'a' }))
    sitting(S, 10)
    const { readSoFarSectionsOrch } = await import('@/services/orchestrators/soFarSectionsOrch')
    const found = await readSoFarSectionsOrch('f9')
    expect(found?.sections).toEqual([{ key: 's-one', title: 'One', topics: [] }, { key: 's-two', title: 'Two', topics: [] }])
    expect(found?.lines).toEqual([{ key: 'a', section: 's-one', topics: ['#7 T'] }, { key: 'b', section: 's-one', topics: [] }])
    expect(await readSoFarSectionsOrch('nobody')).toBeNull()
  })

  it('name a topic of a tab until a line has it, in one of them only', async () => {
    for (const [key, sortOrder] of [['s-one', 1], ['s-two', 2]] as const) await writeSectionBlock('F9', { uuid: key, key, title: key, projectId: 'F9', sortOrder, origin: 'by hand', body: 'A note.' })
    seedRecord('F9', makeRecord({ key: 'a', section: 's-two' }))
    sitting(S, 10)
    const { putTopicInSectionOrch, readSoFarSectionsOrch } = await import('@/services/orchestrators/soFarSectionsOrch')
    const topics = async () => (await readSoFarSectionsOrch('f9'))!.sections.map(section => section.topics)
    const topic = { number: 69, title: 'A canvas' }
    await putTopicInSectionOrch({ project: 'f9', section: 's-one', topic: { number: 6, title: 'Six' } })
    await putTopicInSectionOrch({ project: 'f9', section: 's-one', topic })
    expect(await topics()).toEqual([['#6 Six', '#69 A canvas'], []])
    await putTopicInSectionOrch({ project: 'f9', section: 's-two', topic })
    expect(await topics()).toEqual([['#6 Six'], ['#69 A canvas']])
    expect(await sectionOfTopicOrch(6)).toEqual({ key: 's-one', title: 's-one' })
    // The line's own section speaks from here on.
    await fileTopicOrch({ line: 'a', topic: { number: 6, title: 'Six' }, sessions: [] })
    expect(await topics()).toEqual([[], ['#69 A canvas']])
    expect(await sectionOfTopicOrch(6)).toEqual({ key: 's-two', title: 's-two' })
    await putTopicInSectionOrch({ project: 'f9', section: null, topic })
    expect([await topics(), await sectionOfTopicOrch(69)]).toEqual([[[], []], null])
    expect((await getSectionBlock('F9', 's-one'))).toEqual({ uuid: 's-one', key: 's-one', title: 's-one', projectId: 'F9', sortOrder: 1, origin: 'by hand', body: 'A note.' })
    await expect(putTopicInSectionOrch({ project: 'f9', section: 'gone', topic })).rejects.toThrow('not in So Far')
  })
})

describe('fixing it', () => {
  it('takes back a new line and what was filed under it, and undoes that; one that was seen stays', async () => {
    seedRecord('F9', makeRecord({ key: 'a', isNew: true }))
    sitting(S, 10)
    await claim('a', '2026-12-10T11:00:00Z')
    await fileClaimsOrch('F9')
    const undo = await takeLineAwayOrch('F9', 'a')
    expect([line('a'), on(S)]).toEqual([null, []])
    await undo()
    expect([line('a')!.isNew, on(S)]).toEqual([true, ['a']])
    await updateUndertakingFieldsOrch('F9', 'a', { title: 'Renamed' })
    expect(line('a')!.isNew).toBeUndefined()
    await expect(takeLineAwayOrch('F9', 'a')).rejects.toThrow('sessions under this line')
  })

  it('merges one line into another, keeps its words and its address, and undoes it', async () => {
    seedRecord('F9', makeRecord({ key: 'a', title: 'Small', head: 'Small came out.', topics: ['#7 T'], comments: [{ date: '2026-12-01', author: '', text: 'Mine' }] }))
    seedRecord('F9', makeRecord({ key: 'b', uuid: 'b', title: 'Big', head: 'Big came out.', grewOutOf: ['a'] }))
    seedRecord('F9', makeRecord({ key: 'c', uuid: 'c', grewOutOf: ['a'] }))
    sitting(S, 10, { undertaking: ['a'] }); sitting('both', 11, { undertaking: ['a', 'b'] })
    const undo = await mergeLinesOrch('F9', 'a', 'b')
    expect([on(S), on('both')]).toEqual([['b'], ['b']])
    expect(line('b')).toMatchObject({ head: 'Big came out.', topics: ['#7 T'], grewOutOf: [] })
    expect(line('b')!.comments.map(({ text }) => text)).toEqual(['From "Small", merged into this: Small came out.', 'Mine'])
    // Its address leads on, it is in no list, and it is not given out again.
    expect((await getUndertakingBlock('F9', 'a'))!.key).toBe('b')
    const living = await listUndertakingsBlock('F9')
    expect(living.map(({ key }) => key)).toEqual(['b', 'c'])
    expect(living[1].grewOutOf).toEqual(['b'])
    await claim('a', '2026-12-13T11:00:00Z', { sessionId: 'late' })
    sitting('late', 13)
    await fileClaimsOrch('F9')
    expect(on('late')).toEqual(['b'])
    await undo()
    expect([on(S), on('both'), line('a')!.mergedInto, line('b')!.comments]).toEqual([['a'], ['a', 'b'], undefined, []])
    await expect(mergeLinesOrch('F9', 'a', 'a')).rejects.toThrow('same line')
  })

  it('takes out and moves a session that is under a line by the key of one merged into it', async () => {
    seedRecord('F9', makeRecord({ key: 'a', mergedInto: 'b' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    sitting(S, 10, { undertaking: ['a'] }); sitting('two', 11, { undertaking: ['a'] })
    await fileSessionOrch({ projectId: 'F9', sessionId: S, from: 'b' })
    await fileSessionOrch({ projectId: 'F9', sessionId: 'two', from: 'b', to: 'c' })
    expect([on(S), on('two')]).toEqual([[], ['c']])
  })

  it('undoes a merge without what was written after it', async () => {
    seedRecord('F9', makeRecord({ key: 'a', title: 'Small', head: 'Small came out.\n\nIn two parts.', tags: ['x'], comments: [{ date: '2026-12-01', author: '', text: 'Of a' }] }))
    seedRecord('F9', makeRecord({ key: 'b', uuid: 'b', comments: [{ date: '2026-12-01', author: '', text: 'Of b' }] }))
    sitting(S, 10, { undertaking: ['a'] }); sitting('moved', 11, { undertaking: ['a'] })
    const undo = await mergeLinesOrch('F9', 'a', 'b')
    await addUndertakingCommentOrch('F9', 'b', 'Written since')
    await updateUndertakingFieldsOrch('F9', 'b', { title: 'Named since' })
    await fileSessionOrch({ projectId: 'F9', sessionId: 'moved', from: 'b', to: 'c' })
    await undo()
    expect(line('b')).toMatchObject({ title: 'Named since', tags: [], head: 'HBM is the thesis.' })
    expect(line('b')!.comments.map(({ text }) => text)).toEqual(['Written since', 'Of b'])
    expect(line('a')!.mergedInto).toBeUndefined()
    expect([on(S), on('moved')]).toEqual([['a'], ['c']])
  })

  it('does not undo over what was changed since, and says so', async () => {
    sitting(S, 10)
    const undo = await fileSessionOrch({ projectId: 'F9', sessionId: S, to: 'a' })
    await fileSessionOrch({ projectId: 'F9', sessionId: S, from: 'a', to: 'b' })
    await expect(undo()).rejects.toThrow('changed again')
    expect(on(S)).toEqual(['b'])
  })

  it('takes a line away from the sessions of every project, and never the line it was merged into', async () => {
    seedRecord('F9', makeRecord({ key: 'a', isNew: true })); seedRecord('F9', makeRecord({ key: 'old', uuid: 'o', mergedInto: 'b' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    seedChain(makeChain({ projectId: 'Vault', sessionId: 'far', undertaking: ['a'] }))
    const undo = await takeLineAwayOrch('F9', 'a')
    expect(readChain('Vault', 'far')?.undertaking).toEqual([])
    await undo()
    expect(readChain('Vault', 'far')?.undertaking).toEqual(['a'])
    await expect(takeLineAwayOrch('F9', 'old')).rejects.toThrow('not there any more')
    expect(line('b')).not.toBeNull()
  })

  it('keeps a line that another project\'s session is under by the key of one merged into it', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    seedRecord('F9', makeRecord({ key: 'b' }))
    seedChain(makeChain({ projectId: 'Garden', sessionId: 'g', undertaking: ['a'] }))
    await mergeLinesOrch('F9', 'a', 'b')
    await expect(takeLineAwayOrch('F9', 'b')).rejects.toThrow('There are sessions under this line')
    expect(line('b')).not.toBeNull()
  })

  it('files nothing and changes no log while a log cannot be read', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    sitting(S, 10)
    await claim('a', '2026-12-10T11:00:00Z')
    await fileClaimsOrch('F9')
    await fileSessionOrch({ projectId: 'F9', sessionId: S, from: 'a' })
    const before = new Map(fakeFs.files)
    const read = fakeFs.read.bind(fakeFs)
    for (const part of ['/assignment-log/', '/proposals/']) {
      const failing = vi.spyOn(fakeFs, 'read').mockImplementation(async (path) => { if (path.includes(part)) throw new Error('not downloaded'); return read(path) })
      await expect(fileClaimsOrch('F9')).rejects.toThrow('not downloaded')
      if (part === '/proposals/') await expect(claim('a', '2026-12-10T11:30:00Z')).rejects.toThrow('not downloaded')
      else await expect(fileSessionOrch({ projectId: 'F9', sessionId: S, to: 'a' })).rejects.toThrow('not downloaded')
      failing.mockRestore()
    }
    // What the person decided is still in the log, and still stands.
    expect(new Map(fakeFs.files)).toEqual(before)
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual([])
  })

  it('files nothing while a line or a session of the project cannot be read, and does at the next look', async () => {
    for (const key of ['a', 'b']) seedRecord('F9', makeRecord({ key }))
    sitting(S, 10)
    await claim('a', '2026-12-10T11:00:00Z')
    const read = fakeFs.read.bind(fakeFs)
    for (const part of ['/undertakings/', '/sessions/']) {
      const failing = vi.spyOn(fakeFs, 'read').mockImplementation(async (path) => { if (path.includes(part)) throw new Error('not downloaded'); return read(path) })
      expect(await fileClaimsOrch('F9')).toEqual([])
      failing.mockRestore()
      expect(on(S)).toEqual([])
    }
    await fileClaimsOrch('F9')
    expect(on(S)).toEqual(['a'])
  })

  it('changes no session when the log of it cannot be written', async () => {
    seedRecord('F9', makeRecord({ key: 'a' }))
    sitting(S, 10)
    const write = fakeFs.write.bind(fakeFs)
    const failing = vi.spyOn(fakeFs, 'write').mockImplementation(async (path, text) => { if (!path.includes('/assignment-log/')) await write(path, text) })
    await expect(fileSessionOrch({ projectId: 'F9', sessionId: S, to: 'a' })).rejects.toThrow('could not be written')
    failing.mockRestore()
    expect(on(S)).toEqual([])
  })

  it('lets the person decide while it files by itself, and never writes over their words', async () => {
    seedRecord('F9', makeRecord({ key: 'a', head: '' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    sitting(S, 10)
    await claim('a', '2026-12-10T11:00:00Z', { head: 'From the session.' })
    const write = fakeFs.write.bind(fakeFs)
    const writes = vi.spyOn(fakeFs, 'write').mockImplementation(async (path, text) => {
      await write(path, text)
      // The person writes a result between the filing and its last step.
      if (path.includes('/sessions/')) { writes.mockRestore(); seedRecord('F9', makeRecord({ key: 'a', head: 'Mine.' })) }
    })
    const [, undo] = await Promise.all([fileClaimsOrch('F9'), fileSessionOrch({ projectId: 'F9', sessionId: S, to: 'b' })])
    expect(on(S)).toEqual(['a', 'b'])
    expect(line('a')!.head).toBe('Mine.')
    await undo()
    expect(on(S)).toEqual(['a'])
  })

  it('does not give a merged line\'s key to a new one', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-small', mergedInto: 'b' })); seedRecord('F9', makeRecord({ key: 'b', uuid: 'b' }))
    expect((await createUndertakingOrch('F9', { title: 'Small' })).record.key).toBe('f9-und-small-2')
  })
})

describe('recordAssignmentOrch', () => {
  const SESSION = '3f3ea0fb-362b-4694-b744-cd5135c868d0'

  const readProposals = () =>
    (fakeFs.files.get('ai-activity/proposals/F9.jsonl') ?? '')
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line))

  it('writes a proposal into the one log, not a private parked file', async () => {
    // The whole point of the collapse: an in-session answer used to land in
    // `pending-assignments/`, which had a writer and no reader, so it reached
    // no index or count. It is the same claim a sweep makes — only the
    // provenance differs — so it goes in the proposal log as `in-session`.
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    seedRecord('F9', makeRecord({ uuid: 'u-2', key: 'f9-und-semiconductor-physics', title: 'Transistors' }))

    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const result = await recordAssignmentOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-micron', 'f9-und-semiconductor-physics'],
      head: 'HBM capacity is the whole thesis.',
    })

    expect(result.path).toBe('ai-activity/proposals/F9.jsonl')
    expect(fakeFs.files.has('ai-activity/pending-assignments/' + SESSION + '.json')).toBe(false)

    const written = readProposals()
    expect(written).toHaveLength(2)
    expect(written.every(p => p.sessionId === SESSION && p.proposedBy === 'in-session')).toBe(true)
    expect(written.every(p => p.confidence === 1)).toBe(true)
    expect(written.map(p => p.target)).toEqual([
      { kind: 'existing', key: 'f9-und-micron' },
      { kind: 'existing', key: 'f9-und-semiconductor-physics' },
    ])
    // The head rides on the primary undertaking only, and on an `existing`
    // target — which a proposal could not carry before this change.
    expect(written[0].head).toBe('HBM capacity is the whole thesis.')
    expect(written[1].head).toBeUndefined()
  })

  it('refuses a key that names no undertaking, rather than minting from a typo', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const result = await recordAssignmentOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-micron', 'f9-und-mircon-typo'],
    })

    expect(result.written).toBe(1)
    expect(result.rejected).toEqual([
      {
        key: 'f9-und-mircon-typo',
        reason: 'no undertaking with this key in F9 — pass --newTitle to mint one, or fix the key',
      },
    ])
    expect(readProposals()).toHaveLength(1)
  })

  it('throws rather than half-recording when every key is refused', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    await expect(
      recordAssignmentOrch({ sessionId: SESSION, projectId: 'F9', undertakings: ['nope'] }),
    ).rejects.toThrow(/Nothing recorded/)
    expect(fakeFs.files.has('ai-activity/proposals/F9.jsonl')).toBe(false)
  })

  it('mints only with a newTitle, and carries the resemblance to what already exists', async () => {
    // The guard the capability path never had: an agent mid-session cannot see
    // the 30 undertakings it might be duplicating. Advisory, never a block.
    seedRecord('F9', makeRecord({ key: 'f9-und-the-cognition-tide', title: 'The Cognition Tide — AI and where value goes' }))
    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const result = await recordAssignmentOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-cognition-tide-value'],
      why: 'f9-und-the-cognition-tide is the tide; this is where the money goes.',
      newTitle: 'The Cognition Tide — where value actually goes',
      section: 'f9-sec-worldly-understanding',
      head: 'Value accrues to whoever holds the bottleneck.',
    })

    expect(result.similar).toEqual([
      { key: 'f9-und-the-cognition-tide', title: 'The Cognition Tide — AI and where value goes' },
    ])
    // The line is there at once, marked, and the claim names it by its key: a title can change.
    const [proposal] = readProposals()
    expect(proposal.target).toEqual({ kind: 'existing', key: result.newLine!.key })
    expect(proposal.rationale).toBe('f9-und-the-cognition-tide is the tide; this is where the money goes.')
    expect(proposal.similar).toEqual(result.similar)
    expect(line(result.newLine!.key)).toMatchObject({ isNew: true, origin: 'in-session', head: 'Value accrues to whoever holds the bottleneck.' })
    // Given again, it is the same line.
    const again = await recordAssignmentOrch({ sessionId: SESSION, projectId: 'F9', undertakings: ['x'], newTitle: 'The Cognition Tide — where value actually goes', why: 'As before.' })
    expect(again.newLine).toBeNull()
    expect(lines()).toHaveLength(2)
  })

  it('adds no line without saying why, or in a section that is not there', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const ask = { sessionId: SESSION, projectId: 'F9', undertakings: ['new'], newTitle: 'Micron memory cycle, again' }
    await expect(recordAssignmentOrch(ask)).rejects.toThrow(/--why.*Closest: f9-und-micron/)
    await writeSectionBlock('F9', { uuid: 's', key: 'f9-sec-semis', title: 'Semis', projectId: '', createdAt: '', updatedAt: '', sortOrder: 1 } as never)
    await expect(recordAssignmentOrch({ ...ask, why: 'It is different.' })).rejects.toThrow(/close to f9-und-micron.*File it there/)
    await expect(recordAssignmentOrch({ ...ask, why: 'f9-und-micron is the first cycle.' })).rejects.toThrow(/--section, one of: f9-sec-semis \(Semis\)/)
    expect(lines()).toHaveLength(1)
  })

  it('previews without writing, and previews exactly what it would write', async () => {
    // The preview shares its resolution with the write on purpose: a dry run
    // computing its own answer would eventually reassure an agent about a
    // write that then behaved differently.
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    const { previewAssignmentRecordOrch, recordAssignmentOrch } = await import(
      '@/services/orchestrators/assignmentRecordOrch'
    )
    const args = {
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-micron', 'f9-und-typo'],
    }

    const preview = await previewAssignmentRecordOrch(args)
    expect(preview.dryRun).toBe(true)
    expect(preview.written).toBe(1)
    expect(preview.rejected).toHaveLength(1)
    expect(preview.path).toBe('ai-activity/proposals/F9.jsonl')
    expect(fakeFs.files.has('ai-activity/proposals/F9.jsonl')).toBe(false)

    const real = await recordAssignmentOrch(args)
    expect(real.dryRun).toBe(false)
    expect(real.written).toBe(preview.written)
    expect(real.rejected).toEqual(preview.rejected)
  })

  it('reports which other sessions already fed the strand being joined', async () => {
    // The question an agent mid-session cannot answer for itself: am I adding
    // to the right strand? The head and a few recent sittings settle it.
    seedRecord('F9', makeRecord({ key: 'f9-und-micron', head: 'HBM is the thesis.' }))
    seedChain(makeChain({ sessionId: 'c-1', title: 'Micron Q3 teardown', date: '2026-07-01', undertaking: ['f9-und-micron'] }))
    seedChain(makeChain({ sessionId: 'c-2', title: 'DRAM pricing check', date: '2026-08-02', undertaking: ['f9-und-micron'] }))
    seedChain(makeChain({ sessionId: 'c-3', title: 'Unrelated', date: '2026-08-03', undertaking: ['f9-und-other'] }))

    const { previewAssignmentRecordOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const preview = await previewAssignmentRecordOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-micron'],
    })

    expect(preview.context).toHaveLength(1)
    const [context] = preview.context
    expect(context.head).toBe('HBM is the thesis.')
    expect(context.sessionCount).toBe(2)
    // Newest first, so the most recognisable sitting is the one read first.
    expect(context.recentSessions.map(s => s.title)).toEqual(['DRAM pricing check', 'Micron Q3 teardown'])
  })

  it('does not count the asking session as context for itself', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    seedChain(makeChain({ sessionId: SESSION, title: 'This very session', date: '2026-08-17', undertaking: ['f9-und-micron'] }))
    const { previewAssignmentRecordOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const preview = await previewAssignmentRecordOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['f9-und-micron'],
    })
    expect(preview.context[0].sessionCount).toBe(0)
  })

  it('reports no context for a mint, which by definition joins nothing', async () => {
    const { previewAssignmentRecordOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const preview = await previewAssignmentRecordOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['brand-new'],
      why: 'Nothing is there yet.',
      newTitle: 'A genuinely new strand',
    })
    expect(preview.context).toEqual([])
  })

  it('spends newTitle on one key only, since it describes one mint', async () => {
    const { recordAssignmentOrch } = await import('@/services/orchestrators/assignmentRecordOrch')
    const result = await recordAssignmentOrch({
      sessionId: SESSION,
      projectId: 'F9',
      undertakings: ['brand-new-one', 'brand-new-two'],
      why: 'Nothing is there yet.',
      newTitle: 'Only one of these has a title',
    })
    expect(result.written).toBe(1)
    expect(result.rejected).toEqual([
      {
        key: 'brand-new-two',
        reason: 'newTitle describes only one new undertaking, and it is already spoken for',
      },
    ])
  })
})

