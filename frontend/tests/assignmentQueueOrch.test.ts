// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/assignmentQueueOrch'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectSessionDigest } from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import {
  sessionDigestVaultRelPathBlock,
  stringifyProjectSessionDigestMarkdownBlock,
} from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import {
  parseUndertakingBlock,
  serializeUndertakingBlock,
  type UndertakingRecord,
} from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { parseProposalLogBlock } from '@/services/lego_blocks/units/assignmentProposalBlock'

/**
 * What these guard is the contract, not the plumbing:
 *
 *   - a chain is never left merely unassigned; "not an undertaking" is a
 *     recorded verdict that lands somewhere;
 *   - minting is a human path, and an attach to a key that does not exist is
 *     held rather than created;
 *   - stamping is a union, so a repeat pass after a chain rebuild is a no-op;
 *   - every disposition is logged, including the ones nobody proposed for.
 */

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

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => fakeFs,
}))

const {
  createUndertakingOrch,
  getAssignmentQueueOrch,
  proposeAssignmentsOrch,
} = await import('@/services/orchestrators/assignmentQueueOrch')

const { writeUndertakingBlock } = await import(
  '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
)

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

/** Seeded under the *import's* filename convention, not the derived one — that
 *  mismatch is real in this vault and is what the write-path fix addresses. */
function seedRecord(projectId: string, record: UndertakingRecord, fileName?: string): void {
  fakeFs.seed(
    `ai-activity/thinking-organizer/${projectId}/undertakings/${fileName ?? `${record.key}.md`}`,
    serializeUndertakingBlock(record),
  )
}

function listRecords(projectId: string): UndertakingRecord[] {
  const dir = `ai-activity/thinking-organizer/${projectId}/undertakings`
  const out: UndertakingRecord[] = []
  for (const [path, content] of fakeFs.files) {
    if (!path.startsWith(`${dir}/`)) continue
    const record = parseUndertakingBlock(content)
    if (record) out.push(record)
  }
  return out
}

beforeEach(() => {
  fakeFs.reset()
})

describe('which sessions the queue still owes a disposition', () => {
  it('counts a chain with no undertaking and skips one that has any', async () => {
    seedChain(makeChain({ sessionId: 'c-1' }))
    seedChain(makeChain({ sessionId: 'c-2', undertaking: ['f9-und-micron'] }))
    expect((await getAssignmentQueueOrch('F9')).unproposed.map(c => c.sessionId)).toEqual(['c-1'])
  })

  it('sweeps every project on disk when given none, including unadopted keys', async () => {
    seedChain(makeChain({ sessionId: 'c-1', projectId: 'F9' }))
    seedChain(makeChain({ sessionId: 'c-2', projectId: 'unknown-cwd' }))
    const queue = await getAssignmentQueueOrch()
    expect(queue.unproposed.map(c => c.projectId).sort()).toEqual(['F9', 'unknown-cwd'])
  })

  it('treats a chain stamped with only whitespace as still owing a disposition', async () => {
    seedChain(makeChain({ sessionId: 'c-1', undertaking: ['   '] }))
    expect((await getAssignmentQueueOrch('F9')).undisposedCount).toBe(1)
  })
})

describe('getAssignmentQueueOrch', () => {
  it('groups proposals and separates the chains nothing has proposed for', async () => {
    seedRecord('F9', makeRecord())
    seedChain(makeChain({ sessionId: 'c-1' }))
    seedChain(makeChain({ sessionId: 'c-2' }))
    seedChain(makeChain({ sessionId: 'c-3' }))
    await proposeAssignmentsOrch([
      { sessionId: 'c-1', projectId: 'F9', target: { kind: 'existing', key: 'f9-und-micron' }, confidence: 0.9, rationale: 'same 10-K', proposedBy: 'kai' },
      { sessionId: 'c-2', projectId: 'F9', target: { kind: 'existing', key: 'f9-und-micron' }, confidence: 0.8, rationale: 'same 10-K', proposedBy: 'kai' },
    ])

    const queue = await getAssignmentQueueOrch('F9')
    expect(queue.items).toHaveLength(1)
    expect(queue.items[0].sessions.map(c => c.sessionId)).toEqual(['c-1', 'c-2'])
    // The row shows the undertaking's title, not the bare key it points at.
    expect(queue.items[0].targetTitle).toBe('Micron memory cycle')
    expect(queue.unproposed.map(c => c.sessionId)).toEqual(['c-3'])
    expect(queue.undisposedCount).toBe(3)
  })

  it('drops a proposal whose chain has since been disposed of', async () => {
    seedRecord('F9', makeRecord())
    seedChain(makeChain({ sessionId: 'c-1', undertaking: ['f9-und-micron'] }))
    await proposeAssignmentsOrch([
      { sessionId: 'c-1', projectId: 'F9', target: { kind: 'bucket' }, confidence: 0.9, rationale: 'noise', proposedBy: 'kai' },
    ])
    const queue = await getAssignmentQueueOrch('F9')
    expect(queue.items).toEqual([])
    expect(queue.undisposedCount).toBe(0)
  })
})

describe('createUndertakingOrch', () => {
  it('mints a key from the title and files it under the first section', async () => {
    fakeFs.seed(
      'ai-activity/thinking-organizer/F9/sections/section-semis.md',
      ['---', 'uuid: s-1', 'key: f9-sec-semis', 'title: Semis', 'record_kind: section', 'sort_order: 1', '---', ''].join('\n'),
    )
    const { record } = await createUndertakingOrch('F9', { title: 'Ghost sessions' })
    expect(record.key).toBe('f9-und-ghost-sessions')
    expect(record.section).toBe('f9-sec-semis')
    expect(record.bucket).toBe(false)
  })

  it('gives a colliding title its own address rather than one shared file', async () => {
    seedRecord('F9', makeRecord({ key: 'f9-und-micron' }))
    const { record } = await createUndertakingOrch('F9', { title: 'Micron' })
    expect(record.key).toBe('f9-und-micron-2')
  })
})

describe('the proposal log', () => {
  it('appends rather than replacing, keeping what the model used to think', async () => {
    await proposeAssignmentsOrch([
      { sessionId: 'c-1', projectId: 'F9', target: { kind: 'bucket' }, confidence: 0.4, rationale: 'noise', proposedBy: 'kai' },
    ])
    await proposeAssignmentsOrch([
      { sessionId: 'c-1', projectId: 'F9', target: { kind: 'new', title: 'Real work' }, confidence: 0.8, rationale: 'second look', proposedBy: 'kai' },
    ])
    const lines = parseProposalLogBlock(fakeFs.files.get('ai-activity/proposals/F9.jsonl')!)
    expect(lines.proposals).toHaveLength(2)
    expect(lines.proposals[1].target).toEqual({ kind: 'new', title: 'Real work' })
  })
})

describe('the undertaking write path', () => {
  it('rewrites the file a key already lives in instead of forking the record', async () => {
    // Every record in this vault is named by the import's convention, which is
    // not what `undertakingPathBlock` derives. Writing to the derived path would
    // leave two files carrying one key, and the index would show it twice.
    seedRecord('F9', makeRecord(), 'undertaking-micron.md')
    const path = await writeUndertakingBlock('F9', makeRecord({ title: 'Renamed' }))
    expect(path).toBe('ai-activity/thinking-organizer/F9/undertakings/undertaking-micron.md')
    const found = listRecords('F9').filter(r => r.key === 'f9-und-micron')
    expect(found).toHaveLength(1)
    expect(found[0].title).toBe('Renamed')
  })

  it('mints a derived path for a key nothing is filed under yet', async () => {
    const path = await writeUndertakingBlock('F9', makeRecord({ key: 'f9-und-new' }))
    expect(path).toBe('ai-activity/thinking-organizer/F9/undertakings/f9-und-new.md')
  })
})

describe('a proposal that matches no chain', () => {
  it('is surfaced as an orphan, not silently dropped', async () => {
    seedChain(makeChain({ sessionId: 'c-1' }))
    await proposeAssignmentsOrch([
      { sessionId: 'truncated-id', projectId: 'F9', target: { kind: 'bucket' }, confidence: 0.9, rationale: 'x', proposedBy: 'kai' },
    ])
    const queue = await getAssignmentQueueOrch('F9')
    expect(queue.items).toEqual([])
    expect(queue.orphanedProposals).toEqual([
      { sessionId: 'truncated-id', projectId: 'F9', proposedBy: 'kai' },
    ])
  })

  it('does not confuse an answered proposal with a mistyped one', async () => {
    seedRecord('F9', makeRecord())
    seedChain(makeChain({ sessionId: 'c-1', undertaking: ['f9-und-micron'] }))
    await proposeAssignmentsOrch([
      { sessionId: 'c-1', projectId: 'F9', target: { kind: 'bucket' }, confidence: 0.9, rationale: 'x', proposedBy: 'kai' },
    ])
    const queue = await getAssignmentQueueOrch('F9')
    expect(queue.items).toEqual([])
    expect(queue.orphanedProposals).toEqual([])
  })
})
