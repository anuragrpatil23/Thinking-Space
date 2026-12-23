import type { TableCellBlock, TableCellFormatBlock, TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { XlsxStylesBlock } from '@/services/lego_blocks/units/xlsxStylesBlock'
import { xlsxShownBlock, xlsxTypedBlock, xlsxFormatNameBlock } from '@/services/lego_blocks/units/xlsxValueBlock'

// How a table's cell looks: its words, and the colours its file gives it, readable by day and at night.

/** What the grid shows while the cell is not being typed in: in an Excel file, what Excel would show. */
export function tableCellShownBlock(cell: TableCellBlock | undefined, table: TableDocumentBlock | null): string {
  if (!cell) return ''
  const { value, format, excel } = cell
  if (table?.kind !== 'xlsx' || value === '') return value
  const wasFormat = excel ? xlsxFormatNameBlock(excel.code) : undefined
  const code = (format?.numberFormat ?? 'general') === (wasFormat ?? 'general') ? excel?.code ?? 'General' : XlsxStylesBlock.codeOfName(format?.numberFormat)
  if (excel && value === excel.text && code === excel.code) return excel.shown ?? value
  const date1904 = table.excel?.date1904 ?? false
  const typed = xlsxTypedBlock(value, code, date1904, false)
  return typed.kind === 'number' ? xlsxShownBlock(typed.value, code, date1904) : value
}

type Rgb = [number, number, number]
const rgbOf = (hex: string): Rgb => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255) as Rgb
const light = (colour: Rgb) => {
  const [r, g, b] = colour.map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** The lightest cell at night has this much light in it (tests/tableCellLook.test.ts holds the themes to it). */
export const NIGHT_CELL_LIGHT_BLOCK = 0.042

/** A file's text colour on a night cell: lighter until it reads. Null for near-black, which is only "no colour" said aloud. */
export function nightTextColourBlock(hex: string): string | null {
  let colour = rgbOf(hex)
  if (light(colour) < 0.02) return null
  while ((light(colour) + 0.05) / (NIGHT_CELL_LIGHT_BLOCK + 0.05) < 4.5) colour = colour.map(part => part + (1 - part) * 0.08) as Rgb
  return `#${colour.map(part => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`
}

const cssColour = (input: string | undefined) => (/^#[\da-f]{6}([\da-f]{2})?$/i.test(input?.trim() ?? '') ? input!.trim().slice(0, 7) : null)

/** The rules for one cell. On a fill of its own, words without a colour are black or white, whichever reads. */
export function tableCellCssBlock(selector: string, format: TableCellFormatBlock | undefined): string[] {
  if (!format) return []
  const text = cssColour(format.textColor)
  const fill = cssColour(format.backgroundColor)
  const words: string[] = []
  if (format.bold) words.push('font-weight: 700')
  if (format.italic) words.push('font-style: italic')
  if (format.underline) words.push('text-decoration: underline')
  if (format.align) words.push(`text-align: ${format.align}`)
  if (fill) words.push(`background-color: ${fill}`, `color: ${text ?? (light(rgbOf(fill)) > 0.18 ? '#000000' : '#ffffff')}`)
  else if (text) words.push(`color: ${text}`)
  const rules = words.length > 0 ? [`${selector} { ${words.join('; ')}; }`] : []
  if (text && !fill) rules.push(`.dark ${selector} { color: ${nightTextColourBlock(text) ?? 'inherit'}; }`)
  return rules
}

export function cssColourForPickerBlock(input: string | undefined, fallback = '#111111'): string {
  return cssColour(input) ?? fallback
}
