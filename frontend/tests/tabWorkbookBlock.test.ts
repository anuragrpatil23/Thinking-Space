// @vitest-environment jsdom
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { xlsxShownBlock } from '@/services/lego_blocks/units/xlsxValueBlock'
import { readZipMembersBlock } from '@/services/lego_blocks/units/zipMembersBlock'
import type { TabWorkbookPrintBlock } from '@/services/lego_blocks/units/tabWorkbookPrintBlock'
import { TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK, buildTabWorkbookBlock, checkTabWorkbookBlock, type TabWorkbookColumnBlock } from '@/services/lego_blocks/units/tabWorkbookBlock'

const read = async (bytes: Uint8Array) => {
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  return book
}

describe('a workbook a tab makes', () => {
  it('keeps each column\'s format, real dates, and the frozen header and first column', async () => {
    const bytes = await buildTabWorkbookBlock([
      {
        name: 'Performance',
        freeze: { rows: 1, columns: 1 },
        columns: [
          { header: 'Holding' },
          { header: 'Bought', kind: 'date' },
          { header: 'Value', kind: 'number', numberFormat: TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK },
        ],
        rows: [['Fund A', '2026-04-01', 1234567.5], ['Fund B', null, 42]],
      },
      { name: 'Notes', columns: [{ header: 'Note' }], rows: [['two sheets']] },
    ])
    const book = await read(bytes)
    expect(book.worksheets.map(sheet => sheet.name)).toEqual(['Performance', 'Notes'])
    const sheet = book.getWorksheet('Performance')!
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', xSplit: 1, ySplit: 1 })
    expect(sheet.getCell('A1').value).toBe('Holding')
    const bought = sheet.getCell('B2')
    expect(bought.value).toBeInstanceOf(Date)
    expect((bought.value as Date).toISOString().slice(0, 10)).toBe('2026-04-01')
    expect(bought.numFmt).toBe('dd/mm/yyyy')
    expect(sheet.getCell('C2').value).toBe(1234567.5)
    // exceljs's own reader drops the backslashes on load; the file itself keeps them, as Excel needs.
    const styles = (await readZipMembersBlock(bytes)).members.find(member => member.name === 'xl/styles.xml')!
    expect(new TextDecoder().decode(styles.bytes)).toContain(TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK.replace(/>/g, '&gt;'))
    expect(sheet.getCell('B3').value).toBeNull()
  })

  it('keeps the minus of an amount in lakhs in every program', async () => {
    const sheet = (await read(await buildTabWorkbookBlock([{ name: 'A', columns: [{ header: 'In', kind: 'number', grouping: 'indian' }], rows: [[-1234567.5], [1234567.5], [-12]] }]))).getWorksheet('A')!
    expect([sheet.getCell('A2').numFmt, sheet.getCell('A4').numFmt].map(format => format.split(';')[1].startsWith('-'))).toEqual([true, true])
    expect(sheet.getCell('A3').numFmt).toContain('[>=10000000]')
  })

  it('is a file Excel opens whatever the rows hold: no figure, a character of a PDF, half an emoji, a text without end', async () => {
    const bytes = await buildTabWorkbookBlock([{ name: 'A', columns: [{ header: 'Share', kind: 'number' }, { header: 'What' }], rows: [[0 / 0, 'Caf\u0000é\u000b \u{1F331}'], [1 / 0, 'half \ud83c'], [2, 'x'.repeat(40_000)]] }])
    const { members } = await readZipMembersBlock(bytes)
    const file = (name: string) => new TextDecoder().decode(members.find(member => member.name === name)!.bytes)
    expect(file('xl/worksheets/sheet1.xml')).not.toMatch(/NaN|Infinity/)
    const sheet = (await read(bytes)).getWorksheet('A')!
    expect([sheet.getCell('A2').value, sheet.getCell('A3').value, sheet.getCell('A4').value]).toEqual([null, null, 2])
    expect([sheet.getCell('B2').value, sheet.getCell('B3').value]).toEqual(['Café \u{1F331}', 'half '])
    expect(sheet.getCell('B4').value).toHaveLength(32_767)
  })

  it('never turns a day into another, and leaves one Excel does not know as it is written', async () => {
    const sheet = (await read(await buildTabWorkbookBlock([{ name: 'A', columns: [{ header: 'Day', kind: 'date' }], rows: [['2026-02-31'], ['1899-05-01'], ['1900-03-01']] }]))).getWorksheet('A')!
    expect([sheet.getCell('A2').value, sheet.getCell('A3').value]).toEqual(['2026-02-31', '1899-05-01'])
    expect((sheet.getCell('A4').value as Date).toISOString().slice(0, 10)).toBe('1900-03-01')
  })

  it('makes a column wide enough for what it shows, and puts a long text on more lines', async () => {
    const sheet = (await read(await buildTabWorkbookBlock([{
      name: 'A',
      columns: [{ header: 'Day', kind: 'date', dateFormat: 'd mmmm yyyy' }, { header: 'In', kind: 'number' }, { header: 'What' }],
      rows: [['2026-09-28', -98765432, 'word '.repeat(30)]],
    }]))).getWorksheet('A')!
    expect(sheet.getColumn(1).width).toBeGreaterThanOrEqual('28 September 2026'.length)
    expect(sheet.getColumn(2).width).toBeGreaterThanOrEqual('-98,765,432.00'.length)
    expect(sheet.getCell('C2').alignment?.wrapText).toBe(true)
  })

  it('groups in lakhs and crores when the column says so, as the format of that name does', async () => {
    const styles = async (column: TabWorkbookColumnBlock) => {
      const bytes = await buildTabWorkbookBlock([{ name: 'A', columns: [column], rows: [[1234567.5]] }])
      return new TextDecoder().decode((await readZipMembersBlock(bytes)).members.find(member => member.name === 'xl/styles.xml')!.bytes)
    }
    const said = await styles({ header: 'Amount', kind: 'number', grouping: 'indian' })
    expect(said).toBe(await styles({ header: 'Amount', kind: 'number', numberFormat: TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK }))
    expect(said).not.toBe(await styles({ header: 'Amount', kind: 'number' }))
  })

  it('shows every amount in lakhs and crores, above zero and below, however large', async () => {
    const shown: Array<[number, string]> = [
      [0, '0.00'], [999.5, '999.50'], [99_999, '99,999.00'], [100_000, '1,00,000.00'], [1_234_567.5, '12,34,567.50'], [9_999_999, '99,99,999.00'],
      [10_000_000, '1,00,00,000.00'], [987_654_321, '98,76,54,321.00'], [1_000_000_000, '1,00,00,00,000.00'], [1_234_567_890.25, '1,23,45,67,890.25'], [123_456_789_012, '1,23,45,67,89,012.00'],
      // What rounds up to the next step is grouped as what it shows.
      [99_999.996, '1,00,000.00'], [999_999_999.996, '1,00,00,00,000.00'],
    ]
    const rows = shown.flatMap(([value, words]) => (value ? [[value, words], [-value, `-${words}`]] : [[value, words]])) as Array<[number, string]>
    const { members } = await readZipMembersBlock(await buildTabWorkbookBlock([{ name: 'A', columns: [{ header: 'In', kind: 'number', grouping: 'indian' }], rows: rows.map(([value]) => [value]) }]))
    const xml = (name: string) => new DOMParser().parseFromString(new TextDecoder().decode(members.find(member => member.name === name)!.bytes), 'text/xml')
    // Read from the file itself: exceljs drops the backslashes on load.
    const styles = xml('xl/styles.xml')
    const codes = new Map([...styles.getElementsByTagName('numFmt')].map(one => [one.getAttribute('numFmtId'), one.getAttribute('formatCode')!]))
    const looks = [...styles.getElementsByTagName('cellXfs')[0].getElementsByTagName('xf')].map(one => codes.get(one.getAttribute('numFmtId')))
    const cells = [...xml('xl/worksheets/sheet1.xml').getElementsByTagName('c')].slice(1)
    expect(cells.map((cell, at) => xlsxShownBlock(rows[at][0], looks[Number(cell.getAttribute('s'))]!, false))).toEqual(rows.map(([, words]) => words))
  })

  it('prints as asked, and says so in the file Excel reads', async () => {
    const bytes = await buildTabWorkbookBlock([{
      name: 'Accounts',
      freeze: { rows: 1 },
      above: [{ cells: ['Garden accounts', 2026], look: 'bold' }, ['Made-up figures']],
      columns: [{ header: 'What' }, { header: 'Amount', kind: 'number' }],
      rows: [
        { cells: ['Seeds'], look: 'group' },
        ['Beans', 12],
        { cells: ['Tools'], look: 'group', startsPage: true },
        ['Spade', { value: -1234567, numberFormat: '(##\\,##\\,##0)', italic: true }],
        { cells: ['Total', -1234555], look: 'total' },
      ],
      print: { paper: 'A4', landscape: true, pagesWide: 1, margins: { top: 2.54 }, centered: true, repeatHeadings: true, repeatColumns: 1, header: '&CGarden', footer: '&RPage &P of &N', area: 'A1:B8' },
    }])
    const sheet = (await read(bytes)).getWorksheet('Accounts')!
    expect(sheet.pageSetup).toMatchObject({ paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, horizontalCentered: true, printTitlesRow: '1:3', printTitlesColumn: 'A:A', printArea: 'A1:B8' })
    expect(sheet.pageSetup.margins).toMatchObject({ top: 1, bottom: 0.75, left: 0.7 })
    expect(sheet.headerFooter).toMatchObject({ oddHeader: '&CGarden', oddFooter: '&RPage &P of &N' })
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 3 })

    expect(sheet.getCell('A1').font.bold).toBe(true)
    expect([sheet.getCell('B1').value, sheet.getCell('B1').numFmt ?? 'General']).toEqual([2026, 'General'])
    expect([sheet.getCell('A3').value, sheet.getCell('A3').font.bold]).toEqual(['What', true])
    // The shade runs over the empty cell too.
    expect(sheet.getCell('B4').fill).toMatchObject({ pattern: 'solid' })
    expect(sheet.getCell('B5').numFmt).toBe('#,##0.00')
    expect(sheet.getCell('B7').font.italic).toBe(true)
    expect(sheet.getCell('B8').border).toMatchObject({ top: { style: 'thin' }, bottom: { style: 'double' } })

    // What exceljs's own reader leaves out or takes for granted.
    const { members } = await readZipMembersBlock(bytes)
    const file = (name: string) => new TextDecoder().decode(members.find(member => member.name === name)!.bytes)
    expect(file('xl/worksheets/sheet1.xml')).toMatch(/<pageSetup[^>]*fitToHeight="0"/)
    expect(file('xl/worksheets/sheet1.xml')).toMatch(/<rowBreaks count="1" manualBreakCount="1"><brk id="5"/)
    const names = file('xl/workbook.xml').replace(/&apos;/g, "'")
    expect(names).toContain("'Accounts'!$A$1:$B$8")
    expect(names).toContain("'Accounts'!$A:$A,'Accounts'!$1:$3")
  })

  it('has nothing about printing in it when nothing was said', async () => {
    const sheet = (await read(await buildTabWorkbookBlock([{ name: 'A', columns: [{ header: 'x' }], rows: [['y']] }]))).getWorksheet('A')!
    expect(sheet.pageSetup.printTitlesRow).toBeUndefined()
    expect(sheet.pageSetup.fitToPage).toBeFalsy()
  })

  it('says what cannot be printed so, before a file is made that Excel calls damaged', () => {
    const wrong = (name: string, print: TabWorkbookPrintBlock) => checkTabWorkbookBlock([{ name, columns: [{ header: 'x' }], rows: [], print }])
    expect(wrong('A', { pagesWide: 0 })).toMatch(/pagesWide/)
    expect(wrong('A', { area: 'everything' })).toMatch(/A1:F40/)
    expect(wrong('A', { margins: { top: -1 } })).toMatch(/centimetres/)
    expect(wrong('A', { footer: 'x'.repeat(256) })).toMatch(/255/)
    expect(wrong("Mum's", { repeatHeadings: true })).toMatch(/apostrophe/)
    expect(wrong("Mum's", { pagesWide: 1 })).toBeNull()
  })

  it('says what is wrong with the sheets', () => {
    expect(checkTabWorkbookBlock([])).toMatch(/at least one/)
    expect(checkTabWorkbookBlock([{ name: 'a/b', columns: [{ header: 'x' }], rows: [] }])).toMatch(/cannot be used/)
    expect(checkTabWorkbookBlock([{ name: 'A', columns: [{ header: 'x' }], rows: [] }, { name: 'a', columns: [{ header: 'x' }], rows: [] }])).toMatch(/Two sheets/)
  })
})
