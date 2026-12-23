import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import type { PdfJsLikeBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
// @ts-expect-error a plain Node script, without types
import { PASSWORD, madeUpStatements } from '../scripts/made-up-statements.mjs'

// The starter's way in, over the real readers, a vault in memory and made-up files. What everybody
// who copies it gets with it: nothing twice, and one file that cannot be read stops no other.

const world = vi.hoisted(() => ({
  passwords: [] as Array<{ label: string; value: string }>,
  marked: [] as unknown[],
  inbox: [] as Array<{ id: string; subject: string; attachments: Array<{ name: string; type: string; bytes: Uint8Array }> }>,
}))
vi.mock('@/components/kit/DataKit', async () => ({
  ...await import('@/services/orchestrators/tabDataOrch'),
  tabField: (await import('@/services/lego_blocks/units/tabRecordCodecBlock')).tabField,
  saveTabFilesOrch: (await import('@/services/orchestrators/tabFilesOrch')).saveTabFilesOrch,
}))
vi.mock('@/components/kit/DocumentKit', async () => {
  const { DocumentError } = await import('@/services/lego_blocks/units/documentProblemBlock')
  const { readSheetRowsBlock } = await import('@/services/lego_blocks/units/sheetRowsBlock')
  const { readZipMembersBlock } = await import('@/services/lego_blocks/units/zipMembersBlock')
  const { readPdfTextPositionsBlock } = await import('@/services/lego_blocks/units/pdfTextPositionsBlock')
  const { getVaultFS } = await import('@/services/lego_blocks/integrations/fsBlock')
  // Loaded here, not inside the first test: how long it takes depends on how busy the Mac is.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as PdfJsLikeBlock
  type Source = { path: string } | { bytes: Uint8Array }
  const bytesOf = async (source: Source) => new Uint8Array('path' in source ? await getVaultFS().readBytes(source.path) : source.bytes)
  return {
    DocumentError,
    canReadTabDocumentsOrch: () => true,
    readTabSheetOrch: async (_tab: string, source: Source) => readSheetRowsBlock(await bytesOf(source), world.passwords),
    readTabPdfTextOrch: async (_tab: string, source: Source) => readPdfTextPositionsBlock(pdfjs, await bytesOf(source), world.passwords),
    readTabZipOrch: async (_tab: string, path: string) => (await readZipMembersBlock(await bytesOf({ path }), world.passwords)).members,
  }
})
vi.mock('@/components/kit/ServiceKit', () => ({
  fetchTabMailOrch: async (_tab: string, query: { skipIds?: string[] }) => ({ messages: world.inbox.filter(mail => !query.skipIds?.includes(mail.id)), more: false, tooLarge: [] }),
  markTabMailOrch: async (...change: unknown[]) => { world.marked.push(change); return { marked: [], missing: [] } },
}))

import { loadTabLogRowsOrch } from '@/services/orchestrators/tabDataOrch'
import { saveTabFilesOrch } from '@/services/orchestrators/tabFilesOrch'
import { bringInMailOrch, readFilesOrch, readSavedOrch, saidOf } from '@/personal_extension/reference-tabs/starter-statements/bringInOrch'
import { FILES, TAB, filesRead, lines, pathOf } from '@/personal_extension/reference-tabs/starter-statements/statementsBlock'

const made = Object.fromEntries((await madeUpStatements() as Array<[string, Uint8Array]>).map(([name, bytes]) => [name, new Uint8Array(bytes)]))
const drop = async (...names: string[]) => readSavedOrch(await saveTabFilesOrch(TAB, FILES, names.map(name => ({ name, bytes: made[name] }))))
const kept = async () => (await loadTabLogRowsOrch(lines)).map(line => [line.day, line.account, line.what, line.amount])

beforeEach(() => {
  resetVaultFSInstance()
  setVaultFSInstance(createMemoryVaultFsBlock().fs)
  Object.assign(world, { passwords: [], marked: [], inbox: [] })
})

describe('statements on their way in', () => {
  it('come from a spreadsheet and from a PDF alike, two coffees on one day being two lines', async () => {
    const outcomes = await drop('Everyday November.xlsx', 'Savings November.pdf')
    expect(saidOf(outcomes)).toEqual({ text: '7 new lines', tone: 'good' })
    expect(await kept()).toEqual([
      ['2026-11-02', 'Everyday 4417', 'Rent', -1250],
      ['2026-11-03', 'Everyday 4417', 'Coffee', -3.4],
      ['2026-11-03', 'Everyday 4417', 'Coffee', -3.4],
      ['2026-11-12', 'Everyday 4417', 'Seeds and soil', -46.15],
      ['2026-11-27', 'Everyday 4417', 'Salary', 3120.5],
      ['2026-11-28', 'Savings 9020', 'From Everyday', 600],
      ['2026-11-30', 'Savings 9020', 'Interest', 112345.67],
    ])
  })

  it('are not taken twice: the same file again, or the same lines in another file', async () => {
    await drop('Everyday November.xlsx')
    expect(saidOf(await drop('Everyday November.xlsx')).text).toBe('Nothing new: all 5 lines were here already')
    // The zip holds October, and November again as a PDF.
    expect(saidOf(await drop('Both.zip')).text).toBe('2 new lines')
    expect(await kept()).toHaveLength(7)
  })

  it('go on when one cannot be read, and each says why', async () => {
    const outcomes = await drop('Damaged.pdf', 'Protected.zip', 'Everyday November.xlsx')
    expect(saidOf(outcomes)).toEqual({ text: '5 new lines. 2 files could not be read', tone: 'bad' })
    const read = await loadTabLogRowsOrch(filesRead)
    expect(read.map(file => [file.file, Boolean(file.why), file.locked])).toEqual([['Damaged.pdf', true, false], ['Protected.zip', true, true], ['Everyday November.xlsx', false, false]])

    world.passwords = [{ label: 'Savings', value: PASSWORD }]
    expect(saidOf(await readFilesOrch([pathOf(read[1])])).text).toBe('1 new line')
    expect((await loadTabLogRowsOrch(filesRead))[1]).toMatchObject({ file: 'Protected.zip', why: '', locked: false })
  })

  it('come by mail once, and the mailbox is left as it was', async () => {
    world.inbox = [{ id: 'mail-1', subject: 'Your statement', attachments: [{ name: 'Everyday November.xlsx', type: '', bytes: made['Everyday November.xlsx'] }] }]
    expect(saidOf((await bringInMailOrch('Statements')).outcomes).text).toBe('5 new lines')
    expect((await bringInMailOrch('Statements')).none).toBe(true)
    expect(world.marked).toEqual([])
  })
})
