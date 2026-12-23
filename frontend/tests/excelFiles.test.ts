import { describe, expect, it } from 'vitest'
import { read as readWithSheetJs } from 'xlsx'
import { decodeTableDocumentBlock, encodeTableDocumentBlock } from '@/services/lego_blocks/integrations/tableDocumentCodecBlock'
import type { TableCellBlock, TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { GARDEN_SHEET, madeUpWorkbook, partsOfWorkbook } from './helpers/madeUpWorkbook'

// Saving wrote a new workbook from a small model of the old one: formulas became their numbers, dates
// became money, and merged cells, notes, widths, charts and filters were gone (2026-12-23).
// docs/reference/blocks/excel-files.md.

const open = (file: Uint8Array) => decodeTableDocumentBlock('a.xlsx', { bytes: file })
const save = (file: Uint8Array, table: TableDocumentBlock) => encodeTableDocumentBlock('a.xlsx', table, file).bytes!
const at = (table: TableDocumentBlock, ref: string, sheet = 0): TableCellBlock => table.sheets[sheet].rows[Number(ref.slice(1)) - 1][ref.charCodeAt(0) - 65]
/** Saves the workbook with these cells changed, and gives its parts and the parts of the file before. */
function edited(changes: Record<string, string>, file = madeUpWorkbook(), sheet = 0) {
  const table = open(file)
  for (const [ref, value] of Object.entries(changes)) at(table, ref, sheet).value = value
  const saved = save(file, table)
  return { saved, before: partsOfWorkbook(file), after: partsOfWorkbook(saved), again: open(saved) }
}
const changedParts = ({ before, after }: ReturnType<typeof edited>) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(name => before[name] !== after[name]).sort()
const cellXml = (sheet: string, ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>.*?</c>)`).exec(sheet)?.[0]

describe('an Excel file, opened and saved', () => {
  it('is the same bytes when nothing was changed, also after looking at another sheet', () => {
    const file = madeUpWorkbook()
    expect(save(file, open(file))).toEqual(file)
    expect(save(file, { ...open(file), activeSheetId: 'sheet-2' })).toEqual(file)
  })

  it('has one cell changed, and every other character as it was', () => {
    const result = edited({ B3: '21' })
    expect(changedParts(result)).toEqual(['xl/workbook.xml', 'xl/worksheets/sheet1.xml'])
    expect(result.after['xl/worksheets/sheet1.xml']).toBe(GARDEN_SHEET.replace('<c r="B3"><v>20</v></c>', '<c r="B3"><v>21</v></c>'))
  })

  it('makes Excel work the formulas out again, and says until then that results are old', () => {
    const result = edited({ B3: '21' })
    expect(result.after['xl/workbook.xml']).toBe(result.before['xl/workbook.xml'].replace('<calcPr calcId="191029"/>', '<calcPr calcId="191029" fullCalcOnLoad="1"/>'))
    expect(open(madeUpWorkbook()).excel).toMatchObject({ hasFormulas: true, oldResults: false })
    expect(result.again.excel).toMatchObject({ oldResults: true })
    // A file without the setting gets it in the place Excel wants it.
    const without = madeUpWorkbook({ 'xl/workbook.xml': result.before['xl/workbook.xml'].replace('<calcPr calcId="191029"/>', '') })
    expect(edited({ B3: '21' }, without).after['xl/workbook.xml']).toContain('</definedNames><calcPr fullCalcOnLoad="1"/></workbook>')
  })

  it('opens in another reader with its formulas, types, merge and widths', () => {
    const { saved } = edited({ B3: '21', A5: 'Moss & <fern>' })
    const sheet = readWithSheetJs(saved, { cellFormula: true, cellStyles: true }).Sheets.Garden
    expect(sheet.B3).toMatchObject({ t: 'n', v: 21 })
    expect(sheet.D3.f).toBe('B3*C3')
    expect(sheet.D5.f).toBe('B5*C5')
    expect(sheet.A5.v).toBe('Moss & <fern>')
    expect(sheet['!merges']).toHaveLength(1)
    expect(sheet['!cols']?.[0]?.width).toBe(31.5)
  })
})

describe('what a cell reads and what typing in it makes', () => {
  it('shows dates, money, percentages and results as Excel does', () => {
    const table = open(madeUpWorkbook())
    const shown = (ref: string) => at(table, ref).excel?.shown ?? at(table, ref).value
    expect(['A3', 'B3', 'B4', 'C3', 'D4', 'E3', 'F3', 'A4', 'A5', 'A6', 'B6'].map(shown))
      .toEqual(['Tomato', '20', '1234.5678', '$1.50', '2,469.14', '18-Dec-2026', '25.60%', 'Bean & pea', 'Fern', '00712', 'TRUE'])
    expect(at(table, 'E3').value).toBe('2026-12-18')
    expect(at(table, 'F3').value).toBe('25.6%')
    expect(at(table, 'D5').excel).toMatchObject({ formula: 'B4*C4', copiedFrom: 'D4' })
  })

  it('stores numbers, dates, percentages and yes or no as what they are, in the style they had', () => {
    const sheet = edited({ B3: '1,250.5', C3: '$2.75', E3: '2027-01-02', E4: '1/3/2027', F3: '30', F4: '12.5%', B6: 'false', A6: '00713', A3: '=1+1' }).after['xl/worksheets/sheet1.xml']
    expect(cellXml(sheet, 'B3')).toBe('<c r="B3"><v>1250.5</v></c>')
    expect(cellXml(sheet, 'C3')).toBe('<c r="C3" s="2"><v>2.75</v></c>')
    expect(cellXml(sheet, 'E3')).toBe('<c r="E3" s="4"><v>46389</v></c>')
    expect(cellXml(sheet, 'E4')).toBe('<c r="E4" s="4"><v>46390</v></c>') // the 3rd of January
    expect(cellXml(sheet, 'F3')).toBe('<c r="F3" s="5"><v>0.3</v></c>')
    expect(cellXml(sheet, 'F4')).toBe('<c r="F4" s="5"><v>0.125</v></c>')
    expect(cellXml(sheet, 'B6')).toBe('<c r="B6" t="b"><v>0</v></c>')
    expect(cellXml(sheet, 'A6')).toBe('<c r="A6" s="6" t="inlineStr"><is><t>00713</t></is></c>')
    expect(cellXml(sheet, 'A3')).toBe('<c r="A3" t="inlineStr"><is><t>=1+1</t></is></c>')
  })

  it('takes the day first where the cell shows it first', () => {
    const styles = partsOfWorkbook(madeUpWorkbook())['xl/styles.xml']
    const file = madeUpWorkbook({ 'xl/styles.xml': styles.replace('d\\-mmm\\-yyyy', 'dd/mm/yyyy') })
    expect(at(open(file), 'E3').excel?.shown).toBe('18/12/2026')
    expect(cellXml(edited({ E3: '1/3/2027' }, file).after['xl/worksheets/sheet1.xml'], 'E3')).toContain('<v>46447</v>')
  })

  it('counts days from 1904 in a file that does', () => {
    const parts = partsOfWorkbook(madeUpWorkbook())
    const file = madeUpWorkbook({ 'xl/workbook.xml': parts['xl/workbook.xml'].replace('<workbookPr ', '<workbookPr date1904="1" ') })
    expect(at(open(file), 'E3').value).toBe('2030-12-19')
    expect(cellXml(edited({ E3: '2030-12-20' }, file).after['xl/worksheets/sheet1.xml'], 'E3')).toContain('<v>46375</v>')
  })

  it('empties a cell and keeps its style; fills cells the file did not have', () => {
    const file = madeUpWorkbook()
    const table = open(file)
    at(table, 'C3').value = ''
    table.sheets[0].rows[5][2] = { value: '9' }
    table.sheets[0].rows.push(['Ivy', '', '', '5'].map(value => ({ value })))
    const sheet = partsOfWorkbook(save(file, table))['xl/worksheets/sheet1.xml']
    expect(cellXml(sheet, 'C3')).toBe('<c r="C3" s="2"/>')
    expect(sheet).toContain('<c r="B6" t="b"><v>1</v></c><c r="C6"><v>9</v></c><c r="D6"')
    // Column D has a style of its own, and a new cell in it gets that one.
    expect(sheet).toContain('<row r="7"><c r="A7" t="inlineStr"><is><t>Ivy</t></is></c><c r="D7" s="3"><v>5</v></c></row></sheetData>')
    expect(sheet).toContain('<dimension ref="A1:F7"/>')
  })
})

describe('what cannot be changed here', () => {
  it('is a formula others copy, a covered cell, a table heading, a pivot table: each says why, and nothing is saved', () => {
    const table = open(madeUpWorkbook())
    expect(at(table, 'D4').excel!.locked).toMatch(/copy this formula/)
    expect(at(table, 'B1').excel!.locked).toMatch(/merged cell.*A1/)
    expect(at(table, 'D3').excel!.locked).toBeUndefined()
    expect(() => edited({ B3: '1', D4: '5' })).toThrow(/D4 in Garden was not saved, nor was anything else/)
    const rels = partsOfWorkbook(madeUpWorkbook())['xl/worksheets/_rels/sheet1.xml.rels']
    const withTable = open(madeUpWorkbook({
      'xl/worksheets/_rels/sheet1.xml.rels': rels.replace('</Relationships>', '<Relationship Id="rId9" Type="http://x/table" Target="../tables/table1.xml"/></Relationships>'),
      'xl/tables/table1.xml': '<table ref="A2:F5"/>',
    }))
    expect(at(withTable, 'C2').excel!.locked).toMatch(/heading/)
    expect(at(withTable, 'C3').excel!.locked).toBeUndefined()
  })

  it('is where a row or column stands, as soon as something in the file depends on it', () => {
    const [garden, birds] = open(madeUpWorkbook()).sheets
    expect(garden.fixed).toBeTruthy()
    expect(birds.fixed).toBeTruthy() // a formula in another sheet may point at it
  })

  it('is said before saving: a signature that will no longer hold', () => {
    expect(open(madeUpWorkbook()).excel!.notices).toEqual([])
    expect(open(madeUpWorkbook({ '_xmlsignatures/sig1.xml': '<x/>' })).excel!.notices[0]).toMatch(/signed/)
  })
})

it('a formula replaced by its result is gone from Excel\'s own list too, and the others stay', () => {
  const file = madeUpWorkbook()
  const table = open(file)
  const { formula: _formula, ...excel } = at(table, 'D3').excel!
  at(table, 'D3').excel = excel
  const after = partsOfWorkbook(save(file, table))
  expect(cellXml(after['xl/worksheets/sheet1.xml'], 'D3')).toBe('<c r="D3" s="3"><v>30</v></c>')
  expect(cellXml(after['xl/worksheets/sheet1.xml'], 'D5')).toBe(cellXml(GARDEN_SHEET, 'D5'))
  expect(after['xl/calcChain.xml']).toBeUndefined()
  expect(after['[Content_Types].xml'] + after['xl/_rels/workbook.xml.rels']).not.toContain('calcChain')
})

it('a new look is added to the styles, and changes only what was asked', () => {
  const file = madeUpWorkbook()
  const table = open(file)
  at(table, 'D3').format = { ...at(table, 'D3').format, bold: true }
  at(table, 'A1').format = { ...at(table, 'A1').format, numberFormat: 'currency', align: 'center' }
  const saved = save(file, table)
  const after = partsOfWorkbook(saved)
  const before = partsOfWorkbook(file)
  expect(after['xl/worksheets/sheet1.xml']).toBe(GARDEN_SHEET.replace('<c r="D3" s="3">', '<c r="D3" s="8">').replace('<c r="A1" s="1" t="s">', '<c r="A1" t="s" s="7">'))
  expect(after['xl/styles.xml']).toContain('<xf numFmtId="4" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" fontId="3" applyFont="1"/></cellXfs>')
  expect(after['xl/styles.xml']).toContain('<cellXfs count="9">')
  expect(after['xl/styles.xml']).toContain(/<borders.*<\/borders>/.exec(before['xl/styles.xml'])![0])
  expect(after['xl/workbook.xml']).toBe(before['xl/workbook.xml']) // no number changed
  const again = open(saved)
  expect(at(again, 'D3').format).toEqual({ ...at(open(file), 'D3').format, bold: true })
  expect(at(again, 'A1').format).toMatchObject({ bold: true, align: 'center', textColor: '#7a0000' })
})

it('a sheet that nothing depends on lets its rows move, each cell with what it is', () => {
  const parts = partsOfWorkbook(madeUpWorkbook())
  const alone = madeUpWorkbook({
    'xl/workbook.xml': parts['xl/workbook.xml'].replace(/<sheet name="Garden"[^>]*>/, '').replace(/<definedNames>.*<\/definedNames>/, ''),
  })
  const table = open(alone)
  expect(table.sheets.map(({ name, fixed }) => [name, fixed])).toEqual([['Birds', undefined]])
  table.sheets[0].rows.splice(1, 1)
  const saved = save(alone, table)
  expect(partsOfWorkbook(saved)['xl/worksheets/sheet2.xml']).toContain('<row r="2"><c r="A2" t="inlineStr"><is><t>Robin</t></is></c><c r="B2"><v>7</v></c></row><row r="3"></row></sheetData>')
  expect(at(open(saved), 'B2')).toMatchObject({ value: '7' })
})

it('a new sheet is added beside the others, and saving again does not add it twice', () => {
  const file = madeUpWorkbook()
  const table = open(file)
  table.sheets.push({ id: 'sheet-new', name: 'Seeds & soil', rows: [[{ value: 'Bed' }, { value: '4' }]] })
  const saved = save(file, table)
  const again = open(saved)
  expect(again.sheets.map(({ name }) => name)).toEqual(['Garden', 'Birds', 'Seeds & soil'])
  expect(at(again, 'B1', 2)).toMatchObject({ value: '4', excel: { type: 'n' } })
  expect(partsOfWorkbook(saved)['xl/worksheets/sheet1.xml']).toBe(GARDEN_SHEET)
  expect(readWithSheetJs(saved).Sheets['Seeds & soil'].B1.v).toBe(4)
  expect(save(saved, table)).toEqual(saved)
})
