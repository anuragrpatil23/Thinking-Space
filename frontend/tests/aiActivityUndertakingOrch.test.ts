// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/aiActivityUndertakingOrch'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectSessionDigest } from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import type { ProjectChainRollup } from '@/services/orchestrators/aiActivityChainsOrch'
import {
  sessionDigestVaultRelPathBlock,
  stringifyProjectSessionDigestMarkdownBlock,
} from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import { serializeUndertakingBlock, type UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { serializeSectionBlock, type SectionRecord } from '@/services/lego_blocks/units/aiActivitySectionBlock'
import { listSectionsBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'

/**
 * The seam these tests guard: an undertaking's head is stored and its tail is
 * derived. Anything that lets the tail get written into the record is a bug —
 * that is exactly how `ranges/` went stale.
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

  async read(path: string): Promise<string> {
    const content = this.files.get(path)
    if (content == null) throw new Error(`Missing file: ${path}`)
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

// The registry is how a project's authored records get found at all. Empty by
// default so most tests exercise only the derived half.
let registry: Array<{ project: string; paths: string[] }> = []
const taskSources: Record<string, { dir: string; label: string }> = {}

vi.mock('@/services/lego_blocks/integrations/projectRegistryLoaderBlock', () => ({
  loadProjectRegistryBlock: async () => {},
}))
// Only the caches are stubbed: `relativizeRegistryEntriesBlock` is pure and
// shared with discovery, so the real one is what these tests should exercise.
vi.mock('@/services/lego_blocks/units/projectRegistryBlock', async importActual => ({
  ...(await importActual<typeof import('@/services/lego_blocks/units/projectRegistryBlock')>()),
  readCachedProjectRegistryBlock: () => registry,
  readCachedProjectTaskSourcesBlock: () => taskSources,
}))

function makeRecord(overrides: Partial<UndertakingRecord> = {}): UndertakingRecord {
  return {
    uuid: 'u-1',
    key: 'f9-und-micron',
    title: 'Micron memory cycle',
    projectId: 'F9',
    section: 'semis',
    createdAt: '2026-06-01',
    updatedAt: '2026-06-01',
    sortOrder: 1,
    tags: ['held'],
    proposedTags: ['machinery'],
    grewOutOf: [],
    fedBy: [],
    produced: [],
    chains: ['c-1', 'c-2'],
    files: [],
    origin: 'manual',
    bucket: false,
    head: 'HBM is the thesis.',
    comments: [],
    ...overrides,
  }
}

/**
 * One session digest — and therefore, since chains are derived from these, one
 * sitting per fixture unless two are deliberately placed close in time.
 *
 * The hour is derived from the key's numeric suffix (`c-1` → 10:00, `c-2` →
 * 14:00) so distinct fixtures land more than `IDLE_GAP_HOURS` apart and stay
 * distinct chains. That spacing is now load-bearing in a way it never was when
 * each chain was its own file: grouping is by time, so two fixtures sharing a
 * timestamp would merge into one sitting and quietly halve every count below.
 */
function makeChain(overrides: Partial<ProjectSessionDigest> = {}): ProjectSessionDigest {
  const sessionId = overrides.sessionId ?? 'c-1'
  const ordinal = Number(/(\d+)$/.exec(sessionId)?.[1] ?? 1)
  const date = overrides.date ?? '2026-06-02'
  // Two-hour slots keep every fixture more than IDLE_GAP_HOURS from its
  // neighbours (so they stay distinct sittings) while staying a valid hour for
  // ordinals up to 10.
  const hour = String((ordinal * 2) % 22).padStart(2, '0')
  const startedIso = overrides.startedIso ?? `${date}T${hour}:00:00.000Z`
  // The window is the source of truth for duration now — a rollup derives
  // `durationMs` from its members' start and end rather than trusting a stored
  // number, so a fixture that states a duration must state a window that agrees.
  const durationMs = overrides.durationMs ?? 60_000
  return {
    projectId: 'F9',
    sessionId,
    path: `native/claude/${sessionId}.jsonl`,
    date,
    title: 'Micron read',
    summary: 'Read the 10-K.',
    source: 'claude-code',
    msgCount: 20,
    durationMs,
    activeDurationMs: 0,
    startedIso,
    endedIso: new Date(Date.parse(startedIso) + durationMs).toISOString(),
    hadClear: false,
    inputHash: 'h',
    generatedAt: `${date}T${hour}:05:00.000Z`,
    model: 'test',
    generator: 'claude',
    filesWritten: ['vault://F9/micron.md'],
    filesRead: [],
    undertaking: [],
    // Required on the record, so a fixture that omits it is not a valid digest.
    // Defaults false: a fixture asserting the reasoning-mode ladder should say
    // so explicitly rather than inherit it.
    thinking: false,
    ...overrides,
  }
}

/** One session digest as the single-member chain rollup it derives into.
 *  `collapseChainWindowsBlock` operates on sittings, and a lone session is the
 *  smallest sitting there is. */
function rollup(digest: ProjectSessionDigest): ProjectChainRollup {
  return {
    projectId: digest.projectId,
    chainKey: `${digest.projectId}::${digest.sessionId}`,
    sessions: [digest],
    title: digest.title,
    date: digest.date,
    startedIso: digest.startedIso,
    endedIso: digest.endedIso,
    durationMs: digest.durationMs,
    activeDurationMs: digest.activeDurationMs,
    msgCount: digest.msgCount,
    filesWritten: digest.filesWritten,
    filesRead: digest.filesRead,
    undertaking: digest.undertaking,
  }
}

/** Flat, addressed by session id — the only address there is. */
function seedChain(digest: ProjectSessionDigest): void {
  fakeFs.seed(
    sessionDigestVaultRelPathBlock(digest.projectId, digest.sessionId),
    stringifyProjectSessionDigestMarkdownBlock(digest),
  )
}

function seedRecord(record: UndertakingRecord): void {
  fakeFs.seed(
    `ai-activity/thinking-organizer/${record.projectId}/undertakings/${record.key}.md`,
    serializeUndertakingBlock(record),
  )
}

function makeSection(over: Partial<SectionRecord> = {}): SectionRecord {
  return {
    uuid: 's-uuid',
    key: 'f9-sec-ideas',
    title: 'Ideas',
    projectId: 'proj-uuid',
    sortOrder: 1,
    origin: 'test',
    body: 'Section.',
    ...over,
  }
}

function seedSectionRecord(record: SectionRecord): void {
  fakeFs.seed(
    `ai-activity/thinking-organizer/F9/sections/${record.key.replace(/[^A-Za-z0-9._-]+/g, '-')}.md`,
    serializeSectionBlock(record),
  )
}

function seedAsk(projectRoot: string, key: string, title: string, createdAt: string): void {
  fakeFs.seed(
    `${projectRoot}/thinking-organizer/epics/${key}.md`,
    `---\nkey: ${key}\ntitle: "${title}"\ntype: epic\nrecord_kind: epic\ncreated_at: "${createdAt}"\n---\n\nAsk.\n`,
  )
}

beforeEach(() => {
  fakeFs.files.clear()
  registry = []
})

describe('collapseChainWindowsBlock', () => {
  it('keeps the longest of two overlapping windows, so duration is not double-counted', async () => {
    // PreCompact and SessionEnd both firing on one sitting: same session id,
    // same clock. This is the case the collapse exists for.
    const { collapseChainWindowsBlock } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const collapsed = collapseChainWindowsBlock([
      rollup(makeChain({
          sessionId: 'c-1#w1',
          durationMs: 60_000,
          startedIso: '2026-06-02T10:00:00.000Z',
          endedIso: '2026-06-02T10:01:00.000Z',
        })),
      rollup(makeChain({
          sessionId: 'c-1#w2',
          durationMs: 90_000,
          startedIso: '2026-06-02T10:00:00.000Z',
          endedIso: '2026-06-02T10:01:30.000Z',
        })),
    ])

    expect(collapsed).toHaveLength(1)
    expect(collapsed[0].durationMs).toBe(90_000)
  })

  it('keeps disjoint windows of the same session — they are separate sittings', async () => {
    // The `#w` suffix comes from idle-gap splitting, not from duplicate hook
    // fires. Two windows days apart are two days of work, and collapsing them
    // to the longer one silently deleted the other from every tail.
    const { collapseChainWindowsBlock } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const collapsed = collapseChainWindowsBlock([
      rollup(makeChain({
          sessionId: 'c-1',
          date: '2026-06-19',
          durationMs: 4_849_749,
          startedIso: '2026-06-19T20:43:59.000Z',
          endedIso: '2026-06-19T22:04:49.000Z',
        })),
      rollup(makeChain({
          sessionId: 'c-1#w2',
          date: '2026-06-23',
          durationMs: 7_785_561,
          startedIso: '2026-06-23T00:18:24.000Z',
          endedIso: '2026-06-23T02:28:10.000Z',
        })),
    ])

    expect(collapsed.map(c => c.chainKey)).toEqual(['F9::c-1', 'F9::c-1#w2'])
  })

  it('chains a run of overlapping windows into one sitting', async () => {
    // A overlaps B, B overlaps C, A and C do not touch. All three are one
    // sitting, so the cluster end has to be a high-water mark.
    const { collapseChainWindowsBlock } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const collapsed = collapseChainWindowsBlock([
      rollup(makeChain({
          sessionId: 'c-1#w1',
          durationMs: 60_000,
          startedIso: '2026-06-02T10:00:00.000Z',
          endedIso: '2026-06-02T10:01:00.000Z',
        })),
      rollup(makeChain({
          sessionId: 'c-1#w2',
          durationMs: 120_000,
          startedIso: '2026-06-02T10:00:30.000Z',
          endedIso: '2026-06-02T10:02:30.000Z',
        })),
      rollup(makeChain({
          sessionId: 'c-1#w3',
          durationMs: 30_000,
          startedIso: '2026-06-02T10:02:00.000Z',
          endedIso: '2026-06-02T10:02:30.000Z',
        })),
    ])

    expect(collapsed.map(c => c.chainKey)).toEqual(['F9::c-1#w2'])
  })

  it('leaves distinct sessions alone', async () => {
    const { collapseChainWindowsBlock } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const collapsed = collapseChainWindowsBlock([
      rollup(makeChain({ sessionId: 'c-1#w1', startedIso: '2026-06-02T10:00:00.000Z' })),
      rollup(makeChain({ sessionId: 'c-2#w1', startedIso: '2026-06-03T10:00:00.000Z' })),
    ])

    expect(collapsed.map(c => c.chainKey)).toEqual(['F9::c-1#w1', 'F9::c-2#w1'])
  })
})

describe('listUndertakingsOrch', () => {
  it('derives the tail from chains rather than from the record', async () => {
    seedRecord(makeRecord())
    seedChain(makeChain({ sessionId: 'c-1', date: '2026-06-02', durationMs: 60_000 }))
    seedChain(makeChain({
      sessionId: 'c-2',
      date: '2026-06-03',
      durationMs: 120_000,
      startedIso: '2026-06-03T10:00:00.000Z',
      filesWritten: ['vault://F9/hbm.md'],
    }))

    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const views = await listUndertakingsOrch('F9')

    expect(views).toHaveLength(1)
    expect(views[0].tail).toMatchObject({
      chainCount: 2,
      durationMs: 180_000,
      dayCount: 2,
      firstDate: '2026-06-02',
      lastDate: '2026-06-03',
      files: ['vault://F9/hbm.md', 'vault://F9/micron.md'],
    })
  })

  it('sums active duration for the sparkline, falling back to wall-clock per un-healed chain', async () => {
    seedRecord(makeRecord())
    // c-1: healed — 30m wall-clock but only 5m of active work (long pauses).
    seedChain(makeChain({ sessionId: 'c-1', date: '2026-06-02', durationMs: 1_800_000, activeDurationMs: 300_000 }))
    // c-2: pre-field digest (activeDurationMs 0) → falls back to its wall-clock.
    seedChain(makeChain({
      sessionId: 'c-2',
      date: '2026-06-03',
      durationMs: 600_000,
      activeDurationMs: 0,
      startedIso: '2026-06-03T10:00:00.000Z',
    }))

    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const views = await listUndertakingsOrch('F9')

    expect(views[0].tail.durationMs).toBe(2_400_000) // wall-clock unchanged
    expect(views[0].tail.activeDurationMs).toBe(900_000) // 300k active + 600k fallback
    const byDate = Object.fromEntries(views[0].tail.density.map(d => [d.date, d.activeDurationMs]))
    expect(byDate['2026-06-02']).toBe(300_000)
    expect(byDate['2026-06-03']).toBe(600_000)
  })

  it('picks up chains that name the undertaking even when the record does not list them', async () => {
    seedRecord(makeRecord({ chains: [] }))
    seedChain(makeChain({ sessionId: 'c-9', undertaking: ['f9-und-micron'] }))

    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const views = await listUndertakingsOrch('F9')

    expect(views[0].tail.chainCount).toBe(1)
  })

  it('filters to a section', async () => {
    seedRecord(makeRecord({ key: 'a', section: 'semis' }))
    seedRecord(makeRecord({ key: 'b', section: 'grid', sortOrder: 2 }))

    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const views = await listUndertakingsOrch('F9', 'grid')

    expect(views.map(v => v.record.key)).toEqual(['b'])
  })

  it('returns an empty list for a project with no store rather than throwing', async () => {
    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await expect(listUndertakingsOrch('Nonexistent')).resolves.toEqual([])
  })
})

describe('getUndertakingOrch', () => {
  it('resolves the tail via the chain-directory id, not the record projectId (UUID)', async () => {
    // Production shape: the record lives under the directory id `F9`, but its
    // `projectId` frontmatter is the project's stable UUID. Chains live under
    // `chains/F9/`. Reading chains by `record.projectId` looks in
    // `chains/<uuid>/`, finds nothing, and every detail page shows 0 sessions.
    const record = makeRecord({ projectId: '8bf4d342-uuid', chains: ['c-1'] })
    fakeFs.seed(
      `ai-activity/thinking-organizer/F9/undertakings/${record.key}.md`,
      serializeUndertakingBlock(record),
    )
    seedChain(makeChain({ sessionId: 'c-1', date: '2026-06-03', durationMs: 90_000 }))

    const { getUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const view = await getUndertakingOrch('F9', record.key)

    expect(view).not.toBeNull()
    expect(view!.tail.chainCount).toBe(1)
    expect((view!.chains ?? []).map(c => c.chainKey)).toEqual(['F9::c-1'])
  })

  it('never writes the derived tail back into the record', async () => {
    seedRecord(makeRecord())
    seedChain(makeChain())

    const before = fakeFs.files.get('ai-activity/thinking-organizer/F9/undertakings/f9-und-micron.md')
    const { listUndertakingsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await listUndertakingsOrch('F9')

    expect(fakeFs.files.get('ai-activity/thinking-organizer/F9/undertakings/f9-und-micron.md')).toBe(before)
  })
})

describe('updateUndertakingHeadOrch', () => {
  it('rewrites the head and moves updated_at but not created_at', async () => {
    seedRecord(makeRecord())

    const { updateUndertakingHeadOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const { record } = await updateUndertakingHeadOrch('F9', 'f9-und-micron', '  Commodity DRAM is noise.  ')

    expect(record.head).toBe('Commodity DRAM is noise.')
    expect(record.createdAt).toBe('2026-06-01')
    expect(record.updatedAt).not.toBe('2026-06-01')
  })

  it('throws on an unknown key instead of silently creating a record', async () => {
    const { updateUndertakingHeadOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await expect(updateUndertakingHeadOrch('F9', 'nope', 'x')).rejects.toThrow(/not found/i)
  })
})

describe('undertaking comments', () => {
  it('adds a dated comment newest-first and persists it to the body', async () => {
    seedRecord(makeRecord())
    const { addUndertakingCommentOrch, getUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    await addUndertakingCommentOrch('F9', 'f9-und-micron', '  first comment  ')
    const { record } = await addUndertakingCommentOrch('F9', 'f9-und-micron', 'second comment')

    expect(record.comments).toHaveLength(2)
    expect(record.comments[0].text).toBe('second comment') // newest first
    expect(record.comments[1].text).toBe('first comment') // trimmed
    expect(record.comments[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    // Round-trips through the store, not just the returned object.
    const reread = await getUndertakingOrch('F9', 'f9-und-micron')
    expect(reread!.record.comments.map(n => n.text)).toEqual(['second comment', 'first comment'])
  })

  it('rejects an empty comment', async () => {
    seedRecord(makeRecord())
    const { addUndertakingCommentOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await expect(addUndertakingCommentOrch('F9', 'f9-und-micron', '   ')).rejects.toThrow(/empty/i)
  })

  it('removes a comment by its position in the newest-first list', async () => {
    seedRecord(makeRecord({ comments: [
      { date: '2026-07-31', author: '', text: 'newest' },
      { date: '2026-06-02', author: '', text: 'oldest' },
    ] }))
    const { removeUndertakingCommentOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    const { record } = await removeUndertakingCommentOrch('F9', 'f9-und-micron', 0)
    expect(record.comments.map(n => n.text)).toEqual(['oldest'])
  })

  it('throws on an out-of-range comment index rather than silently no-op', async () => {
    seedRecord(makeRecord())
    const { removeUndertakingCommentOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await expect(removeUndertakingCommentOrch('F9', 'f9-und-micron', 3)).rejects.toThrow(/no comment/i)
  })
})

describe('updateUndertakingFieldsOrch', () => {
  it('patches title, section, and grew_out_of, moving updated_at', async () => {
    seedRecord(makeRecord())
    const { updateUndertakingFieldsOrch, getUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    await updateUndertakingFieldsOrch('F9', 'f9-und-micron', {
      title: '  Micron — the cycle turns  ',
      section: 'f9-sec-ideas',
      grewOutOf: ['f9-und-tsmc'],
    })

    const { record } = (await getUndertakingOrch('F9', 'f9-und-micron'))!
    expect(record.title).toBe('Micron — the cycle turns') // trimmed
    expect(record.section).toBe('f9-sec-ideas')
    expect(record.grewOutOf).toEqual(['f9-und-tsmc'])
    expect(record.updatedAt).not.toBe('2026-06-01')
  })

  it('leaves untouched fields alone', async () => {
    seedRecord(makeRecord({ tags: ['held'], head: 'Original head.' }))
    const { updateUndertakingFieldsOrch, getUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await updateUndertakingFieldsOrch('F9', 'f9-und-micron', { section: 'f9-sec-ideas' })
    const { record } = (await getUndertakingOrch('F9', 'f9-und-micron'))!
    expect(record.tags).toEqual(['held'])
    expect(record.head).toBe('Original head.')
  })

  it('refuses an empty title rather than blanking it', async () => {
    seedRecord(makeRecord())
    const { updateUndertakingFieldsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await expect(updateUndertakingFieldsOrch('F9', 'f9-und-micron', { title: '   ' })).rejects.toThrow(/empty/i)
  })
})

describe('section management', () => {
  it('creates a section with a slugged key and next sort order', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-ideas', sortOrder: 1 }))
    const { createSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    const { record } = await createSectionOrch('F9', '  Company Studies  ')
    expect(record.key).toBe('f9-sec-company-studies')
    expect(record.title).toBe('Company Studies')
    expect(record.sortOrder).toBe(2)

    const managed = await listSectionsBlock('F9')
    expect(managed.map(m => m.title)).toContain('Company Studies')
  })

  it('de-duplicates a colliding section key', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-ideas', title: 'Ideas' }))
    const { createSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const { record } = await createSectionOrch('F9', 'Ideas')
    expect(record.key).toBe('f9-sec-ideas-2')
  })

  it('renames a section', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-ideas', title: 'Ideas' }))
    const { renameSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await renameSectionOrch('F9', 'f9-sec-ideas', 'Theses')
    const managed = await listSectionsBlock('F9')
    expect(managed.find(m => m.key === 'f9-sec-ideas')!.title).toBe('Theses')
  })

  it('reorders by renumbering sort_order', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-a', title: 'A', sortOrder: 1 }))
    seedSectionRecord(makeSection({ key: 'f9-sec-b', title: 'B', sortOrder: 2 }))
    const { reorderSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    await reorderSectionOrch('F9', 'f9-sec-b', 'up')
    const managed = await listSectionsBlock('F9')
    expect(managed.map(m => m.key)).toEqual(['f9-sec-b', 'f9-sec-a'])
  })

  it('does not delete a section with lines in it', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-ideas' }))
    seedRecord(makeRecord({ key: 'u-1', section: 'f9-sec-ideas' }))
    const { deleteSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')

    await expect(deleteSectionOrch('F9', 'f9-sec-ideas')).rejects.toThrow(/move them first/i)
  })

  it('deletes an empty section', async () => {
    seedSectionRecord(makeSection({ key: 'f9-sec-empty', title: 'Empty' }))
    const { deleteSectionOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    await deleteSectionOrch('F9', 'f9-sec-empty')
    expect((await listSectionsBlock('F9')).some(m => m.key === 'f9-sec-empty')).toBe(false)
  })
})

describe('tagUndertakingOrch', () => {
  function seedVocabulary(tags: string[]): void {
    fakeFs.seed('ai-activity/thinking-organizer/F9/tags.yaml', `tags:\n${tags.map(t => `  - "${t}"`).join('\n')}\n`)
  }

  it('adds a tag that exists in the vocabulary', async () => {
    seedRecord(makeRecord({ tags: [] }))
    seedVocabulary(['held', 'watchlist'])

    const { tagUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await tagUndertakingOrch('F9', 'f9-und-micron', { add: ['watchlist'] })

    expect(result.record.tags).toEqual(['watchlist'])
    expect(result.rejected).toEqual([])
  })

  it('refuses a tag outside the vocabulary, which is what stops fragmentation', async () => {
    seedRecord(makeRecord({ tags: [] }))
    seedVocabulary(['bucket 2'])

    const { tagUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await tagUndertakingOrch('F9', 'f9-und-micron', { add: ['bucket 2 - momentum phase'] })

    expect(result.record.tags).toEqual([])
    expect(result.rejected).toEqual(['bucket 2 - momentum phase'])
  })

  it('extends the vocabulary on disk when allowNew is set', async () => {
    seedRecord(makeRecord({ tags: [] }))
    seedVocabulary(['held'])

    const { tagUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await tagUndertakingOrch('F9', 'f9-und-micron', { add: ['fab-equipment'], allowNew: true })

    expect(result.added).toEqual(['fab-equipment'])
    expect(fakeFs.files.get('ai-activity/thinking-organizer/F9/tags.yaml')).toContain('fab-equipment')
  })

  it('promotes an accepted proposal out of proposedTags', async () => {
    seedRecord(makeRecord({ tags: [], proposedTags: ['machinery'] }))
    seedVocabulary(['machinery'])

    const { tagUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await tagUndertakingOrch('F9', 'f9-und-micron', { accept: ['machinery'] })

    expect(result.record.tags).toEqual(['machinery'])
    expect(result.record.proposedTags).toEqual([])
  })

  it('swaps a tag in one call, applying removals before additions', async () => {
    seedRecord(makeRecord({ tags: ['watchlist'] }))
    seedVocabulary(['watchlist', 'held'])

    const { tagUndertakingOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await tagUndertakingOrch('F9', 'f9-und-micron', { remove: ['watchlist'], add: ['held'] })

    expect(result.record.tags).toEqual(['held'])
  })
})

/**
 * The `chain repair orchestrators` block that used to sit here is gone with the
 * thing it repaired.
 *
 * `chain.set_files` backfilled file pointers onto chains written before
 * extraction existed; pointers are now recomputed from the transcript on every
 * read, so there is no frozen copy left to backfill. `chain.set_project` moved a
 * chain file between project directories; the equivalent is
 * `setSessionProjectOrch`, covered where the session store is tested. Neither
 * capability's *purpose* was dropped — the class of staleness they existed to
 * repair was.
 */

describe('listChainsOrch', () => {
  it('bounds by date inclusively', async () => {
    seedChain(makeChain({ sessionId: 'c-1', date: '2026-06-01' }))
    seedChain(makeChain({ sessionId: 'c-2', date: '2026-06-02' }))
    seedChain(makeChain({ sessionId: 'c-3', date: '2026-06-03' }))

    const { listChainsOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const chains = await listChainsOrch({ projectId: 'F9', from: '2026-06-02', to: '2026-06-03' })

    // Newest sitting first — the order every surface renders in.
    expect(chains.map(c => c.chainKey)).toEqual(['F9::c-3', 'F9::c-2'])
  })

})

describe('getOpenTasksOrch', () => {
  it('returns tasks no undertaking fed on, oldest first, case-insensitive on keys', () => {
    seedAsk('acceleration_core/F9', 'f9-qt-e-318', 'history of silicon chips?', '2026-03-17')
    seedAsk('acceleration_core/F9', 'f9-ic-e-499', 'learn more about LAM Research', '2026-03-01')
    seedAsk('acceleration_core/F9', 'f9-ide-e-800', 'wafer supply short', '2026-03-18')
    // An undertaking fed on the silicon-chips task (display-case key).
    seedRecord(makeRecord({ key: 'u-phys', fedBy: ['F9-QT-E-318'] }))

    return import('@/services/orchestrators/aiActivityUndertakingOrch').then(async m => {
      const result = await m.getOpenTasksOrch({ projectId: 'F9', projectRoot: 'acceleration_core/F9' })
      // f9-qt-e-318 was fed on → not open. The other two remain, oldest first.
      expect(result.open.map(a => a.key)).toEqual(['f9-ic-e-499', 'f9-ide-e-800'])
      expect(result.answeredCount).toBe(1)
      expect(result.totalTasks).toBe(3)
    })
  })

  it('returns everything open when nothing fed on', async () => {
    seedAsk('acceleration_core/F9', 'f9-mi-e-503', 'rare earths bottleneck', '2026-02-26')
    seedRecord(makeRecord({ key: 'u-x', fedBy: [] }))
    const { getOpenTasksOrch } = await import('@/services/orchestrators/aiActivityUndertakingOrch')
    const result = await getOpenTasksOrch({ projectId: 'F9', projectRoot: 'acceleration_core/F9' })
    expect(result.open).toHaveLength(1)
    expect(result.answeredCount).toBe(0)
  })
})
