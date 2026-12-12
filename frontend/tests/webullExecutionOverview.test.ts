import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// F9's company list is read from the index files on disk: the execution folder
// is kept out of the app's cache, so a stale or partial cache must not decide it.
const cachedNodes = vi.hoisted(() => ({ list: [] as unknown[] }))
vi.mock('@/services/lego_blocks/integrations/dbBlock', async (importOriginal) => ({
  ...await importOriginal<object>(),
  getNodesUnderPath: async () => cachedNodes.list,
}))

import { readWebullExecutionOverviewBlock } from '@/personal_extension/services/lego_blocks/integrations/webullExecutionStorageBlock'

const ROOT = 'exec'

/** A read-only vault over a path -> text map. Earlier folders answer later, so reading order cannot give the list its order. */
function vaultBlock(files: Map<string, string>) {
  let running = 0
  const seen = { mostAtOnce: 0 }
  const turn = async (path: string) => {
    running += 1
    seen.mostAtOnce = Math.max(seen.mostAtOnce, running)
    await new Promise(r => setTimeout(r, path.includes('/ZZZ/') ? 0 : 4))
    running -= 1
  }
  const fs = {
    exists: async (path: string) => { await turn(path); return files.has(path) || [...files.keys()].some(k => k.startsWith(`${path}/`)) },
    read: async (path: string) => {
      await turn(path)
      const text = files.get(path)
      if (text === undefined) throw new Error(`no file: ${path}`)
      return text
    },
    list: async (path: string) => {
      const under = [...files.keys()].filter(k => k.startsWith(`${path}/`)).map(k => k.slice(path.length + 1))
      return {
        folders: [...new Set(under.filter(k => k.includes('/')).map(k => k.split('/')[0]))],
        files: under.filter(k => !k.includes('/')),
      }
    },
  } as unknown as VaultFS
  return { fs, seen }
}

const position = (id: string) => `---\nid: ${id}\ntitle: ${id}\ncompany_ticker: AAA\n---\n`

describe('readWebullExecutionOverviewBlock', () => {
  let files: Map<string, string>
  beforeEach(() => {
    cachedNodes.list = []
    files = new Map([
      [`${ROOT}/ZZZ/ZZZ-index.md`, '---\nid: zzz-own-id\n---\n'],
      [`${ROOT}/MMM/MMM-index.md`, '---\nignored: true\n---\n'],
      [`${ROOT}/NNN/NNN-index.md`, '---\nignored: yes\n---\n'],
      [`${ROOT}/BBB/prices.csv`, 'date,close\n'],
      [`${ROOT}/AAA/AAA-index.md`, [
        '---', 'id: AAA-index', 'strategy_notes: hold', 'related_idea_ids: [one, two]', 'program_group: group-a',
        'valuation_note_path: /notes/value.md', 'company_pdf_report_path: reports/a.pdf', '---', 'Body', '',
      ].join('\n')],
      [`${ROOT}/AAA/positions/p1.md`, position('p1')],
      [`${ROOT}/AAA/archived_positions/p2.md`, position('p2')],
    ])
  })

  it('lists every company with an index, A to Z, ignored ones left out, with every field', async () => {
    const overview = await readWebullExecutionOverviewBlock(ROOT, vaultBlock(files).fs)
    expect(overview.companies.map(c => c.companyTicker)).toEqual(['AAA', 'ZZZ'])
    const { positions, ...company } = overview.companies[0]
    expect(company).toEqual({
      companyTicker: 'AAA',
      indexFilePath: `${ROOT}/AAA/AAA-index.md`,
      indexId: 'AAA-index',
      strategyNotes: 'hold',
      relatedIdeaIds: ['one', 'two'],
      programGroupId: 'group-a',
      valuationNotePath: 'notes/value.md',
      companyPdfReportPath: 'reports/a.pdf',
    })
    expect(positions.map(p => [p.fileName, p.status === 'archived'])).toEqual([['p1.md', false], ['p2.md', true]])
    expect(overview.companies[1].indexId).toBe('zzz-own-id')
    expect([overview.companyCount, overview.positionCount]).toEqual([2, 2])
  })

  it('shows what is on disk now, whatever the cache holds', async () => {
    const { fs } = vaultBlock(files)
    await readWebullExecutionOverviewBlock(ROOT, fs)
    files.set(`${ROOT}/BBB/BBB-index.md`, '---\nid: BBB-index\n---\n')
    files.set(`${ROOT}/ZZZ/ZZZ-index.md`, '---\nid: zzz-own-id\nstrategy_notes: changed\n---\n')
    files.set(`${ROOT}/MMM/MMM-index.md`, '---\nid: MMM-index\n---\n')
    cachedNodes.list = [{ filePath: `${ROOT}/ZZZ/ZZZ-index.md`, key: 'old', title: 'old', status: 'active', tags: [], metadata: { strategy_notes: 'old' }, updatedAt: '' }]
    const after = await readWebullExecutionOverviewBlock(ROOT, fs)
    expect(after.companies.map(c => c.companyTicker)).toEqual(['AAA', 'BBB', 'MMM', 'ZZZ'])
    expect(after.companies[3].strategyNotes).toBe('changed')
  })

  it('reads the index files together, not one company at a time', async () => {
    const { fs, seen } = vaultBlock(files)
    await readWebullExecutionOverviewBlock(ROOT, fs)
    expect(seen.mostAtOnce).toBeGreaterThanOrEqual(5)
  })
})
