import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NIGHT_CELL_LIGHT_BLOCK, nightTextColourBlock, tableCellCssBlock, tableCellShownBlock } from '@/services/lego_blocks/units/tableCellLookBlock'
import type { TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { fromHsl, type Rgb } from './themeColours'

const light = (colour: Rgb) => {
  const [r, g, b] = colour.map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
const rgb = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255) as Rgb

describe('the colours an Excel file gives a cell', () => {
  it.each(['classic', 'kraft', 'ink', 'moon'])('%s at night: the lightest cell is no lighter than the text colours are made for', (theme) => {
    const css = readFileSync(resolve(__dirname, `../src/themes/named/${theme}.css`), 'utf8')
    const night = theme === 'ink' ? css.slice(css.indexOf('.bg-paper')) : css.slice(css.indexOf(`[data-ltm-theme='${theme}'] .dark`))
    const muted = /--muted: ([\d.]+ [\d.]+% [\d.]+%)/.exec(night)![1]
    expect(light(fromHsl(muted))).toBeLessThanOrEqual(NIGHT_CELL_LIGHT_BLOCK)
  })

  it('read at night, and stay the file\'s own by day', () => {
    for (const hex of ['#7a0000', '#0000ff', '#c00000', '#375623', '#ffc000', '#7f7f7f']) {
      expect(contrast(light(rgb(nightTextColourBlock(hex)!)), NIGHT_CELL_LIGHT_BLOCK), hex).toBeGreaterThanOrEqual(4.45)
    }
    expect(nightTextColourBlock('#ffc000')).toBe('#ffc000')
    expect(nightTextColourBlock('#101010')).toBeNull()
    expect(tableCellCssBlock('.x', { textColor: '#7a0000' })[0]).toBe('.x { color: #7a0000; }')
  })

  it('on a fill, words without a colour are black or white, by day and at night', () => {
    expect(tableCellCssBlock('.x', { backgroundColor: '#fff2cc' })).toEqual(['.x { background-color: #fff2cc; color: #000000; }'])
    expect(tableCellCssBlock('.x', { backgroundColor: '#1f3864' })).toEqual(['.x { background-color: #1f3864; color: #ffffff; }'])
    expect(tableCellCssBlock('.x', { backgroundColor: 'url(x)' })).toEqual([])
  })
})

it('typed text shows in the cell\'s format at once; a table that is not Excel shows it as typed', () => {
  const excel = { type: 'n', raw: '0.5', style: 1, code: '0.00%', text: '50%', shown: '50.00%' }
  const table = { kind: 'xlsx', sheets: [], activeSheetId: '' } as TableDocumentBlock
  expect(tableCellShownBlock({ value: '50%', excel, format: { numberFormat: 'percent' } }, table)).toBe('50.00%')
  expect(tableCellShownBlock({ value: '30', excel, format: { numberFormat: 'percent' } }, table)).toBe('30.00%')
  expect(tableCellShownBlock({ value: '50%', excel, format: { numberFormat: 'currency' } }, table)).toBe('$0.50')
  expect(tableCellShownBlock({ value: '0.5000' }, { ...table, kind: 'csv' })).toBe('0.5000')
})
