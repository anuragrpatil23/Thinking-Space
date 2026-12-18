import { f9CompaniesRootBlock } from '@/personal_extension/services/lego_blocks/units/f9CompanyFolderBlock'
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearAll, getAllFilePaths } from '@/services/lego_blocks/integrations/dbBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'
// F9's companies and positions are read from the files on disk: the execution folder is kept
// out of the app's cache, so a stale or partial cache (the real one, filled here) must not decide them.
import { readWebullExecutionOverviewBlock } from '@/personal_extension/services/lego_blocks/integrations/webullExecutionStorageBlock'

const ROOT = 'exec'
const COMPANIES = f9CompaniesRootBlock(ROOT)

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

/** Puts a file into the app's cache, the way the app does after an edit. */
async function cacheBlock(path: string, text: string) {
  const fs = { stat: async () => ({ size: text.length, mtime: 1 }), read: async () => text, write: async () => {} } as unknown as VaultFS
  expect(await syncSingleFile(path, fs)).toBe(true)
}

const position = (id: string) => `---\nid: ${id}\ntitle: ${id}\ncompany_ticker: AAA\n---\n`

describe('readWebullExecutionOverviewBlock', () => {
  let files: Map<string, string>
  beforeEach(async () => {
    await clearAll()
    files = new Map([
      [`${COMPANIES}/ZZZ/ZZZ-index.md`, '---\nid: zzz-own-id\n---\n'],
      [`${COMPANIES}/MMM/MMM-index.md`, '---\nignored: true\n---\n'],
      [`${COMPANIES}/NNN/NNN-index.md`, '---\nignored: yes\n---\n'],
      [`${COMPANIES}/BBB/prices.csv`, 'date,close\n'],
      [`${COMPANIES}/AAA/AAA-index.md`, [
        '---', 'id: AAA-index', 'strategy_notes: hold', 'related_idea_ids: [one, two]', 'program_group: group-a',
        'valuation_note_path: /notes/value.md', 'company_pdf_report_path: reports/a.pdf', '---', 'Body', '',
      ].join('\n')],
      [`${COMPANIES}/AAA/positions/p1.md`, position('p1')],
      [`${COMPANIES}/AAA/archived_positions/p2.md`, position('p2')],
    ])
  })

  it('lists every company with an index, A to Z, ignored ones left out, with every field', async () => {
    const overview = await readWebullExecutionOverviewBlock(ROOT, vaultBlock(files).fs)
    expect(overview.companies.map(c => c.companyTicker)).toEqual(['AAA', 'ZZZ'])
    const { positions, ...company } = overview.companies[0]
    expect(company).toEqual({
      companyTicker: 'AAA',
      indexFilePath: `${COMPANIES}/AAA/AAA-index.md`,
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
    files.set(`${COMPANIES}/BBB/BBB-index.md`, '---\nid: BBB-index\n---\n')
    files.set(`${COMPANIES}/ZZZ/ZZZ-index.md`, '---\nid: zzz-own-id\nstrategy_notes: changed\n---\n')
    files.set(`${COMPANIES}/MMM/MMM-index.md`, '---\nid: MMM-index\n---\n')
    await cacheBlock(`${COMPANIES}/ZZZ/ZZZ-index.md`, '---\ntype: epic\nkey: old\ntitle: old\nstrategy_notes: old\n---\n')
    const after = await readWebullExecutionOverviewBlock(ROOT, fs)
    expect(after.companies.map(c => c.companyTicker)).toEqual(['AAA', 'BBB', 'MMM', 'ZZZ'])
    expect(after.companies[3].strategyNotes).toBe('changed')
  })

  it('lists every position on disk when the cache holds only one of them', async () => {
    const full = (id: string, symbol: string, more = '') => `---\nid: ${id}\nkey: ${id}\ntitle: ${id}\ntype: epic\nstatus: taken\ncompany_ticker: AAA\nsymbol: ${symbol}\nquantity: '3'\ncost: '1.50'\ntags: [one]\n${more}---\nNotes\n`
    files.delete(`${COMPANIES}/AAA/positions/p1.md`)
    files.set(`${COMPANIES}/AAA/positions/b.md`, full('b', 'SYM10'))
    files.set(`${COMPANIES}/AAA/positions/a.md`, full('a', 'SYM2'))
    files.set(`${COMPANIES}/AAA/archived_positions/p2.md`, full('p2', 'SYM1'))
    files.set(`${COMPANIES}/ZZZ/positions/z.md`, full('z', 'SYM3', 'related_nodes: [x]\n'))
    const { fs } = vaultBlock(files)
    const fromDisk = await readWebullExecutionOverviewBlock(ROOT, fs)
    expect(fromDisk.companies.map(c => c.positions.map(p => p.fileName))).toEqual([['p2.md', 'a.md', 'b.md'], ['z.md']])

    // An older copy of one position gets into the cache
    const path = `${COMPANIES}/AAA/positions/a.md`
    await cacheBlock(path, full('a', 'SYM2').replace("quantity: '3'", "quantity: '1'"))
    expect([...await getAllFilePaths()]).toEqual([path])
    expect(await readWebullExecutionOverviewBlock(ROOT, fs)).toEqual(fromDisk)
  })

  it('reads the index files together, not one company at a time', async () => {
    const { fs, seen } = vaultBlock(files)
    await readWebullExecutionOverviewBlock(ROOT, fs)
    expect(seen.mostAtOnce).toBeGreaterThanOrEqual(5)
  })
})
