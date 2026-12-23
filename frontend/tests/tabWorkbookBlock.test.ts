import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readZipMembersBlock } from '@/services/lego_blocks/units/zipMembersBlock'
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

  it('groups in lakhs and crores when the column says so, as the format of that name does', async () => {
    const styles = async (column: TabWorkbookColumnBlock) => {
      const bytes = await buildTabWorkbookBlock([{ name: 'A', columns: [column], rows: [[1234567.5]] }])
      return new TextDecoder().decode((await readZipMembersBlock(bytes)).members.find(member => member.name === 'xl/styles.xml')!.bytes)
    }
    const said = await styles({ header: 'Amount', kind: 'number', grouping: 'indian' })
    expect(said).toBe(await styles({ header: 'Amount', kind: 'number', numberFormat: TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK }))
    expect(said).not.toBe(await styles({ header: 'Amount', kind: 'number' }))
  })

  it('says what is wrong with the sheets', () => {
    expect(checkTabWorkbookBlock([])).toMatch(/at least one/)
    expect(checkTabWorkbookBlock([{ name: 'a/b', columns: [{ header: 'x' }], rows: [] }])).toMatch(/cannot be used/)
    expect(checkTabWorkbookBlock([{ name: 'A', columns: [{ header: 'x' }], rows: [] }, { name: 'a', columns: [{ header: 'x' }], rows: [] }])).toMatch(/Two sheets/)
  })
})
