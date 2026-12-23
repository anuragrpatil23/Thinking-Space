import { xmlAttrBlock, xmlChildrenBlock, xmlFindBlock, xmlWithAttrBlock, xmlWordsBlock, type XmlElementBlock } from '@/services/lego_blocks/units/xmlTextBlock'

// One worksheet of an Excel file as text: where each cell is, and the sheet with some cells replaced.

export interface XlsxCellPlaceBlock {
  row: number
  col: number
  element: XmlElementBlock
}

export interface XlsxRangeBlock { top: number; left: number; bottom: number; right: number }

export function xlsxRefBlock(row: number, col: number): string {
  let name = ''
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return `${name}${row + 1}`
}

export function xlsxRefPlaceBlock(ref: string | null): { row: number; col: number } | null {
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref?.trim() ?? '')
  if (!match) return null
  let col = 0
  for (const letter of match[1].toUpperCase()) col = col * 26 + letter.charCodeAt(0) - 64
  return { row: Number(match[2]) - 1, col: col - 1 }
}

export function xlsxRangesBlock(refs: string | null): XlsxRangeBlock[] {
  return (refs ?? '').trim().split(/\s+/).flatMap((ref) => {
    const [from, to] = ref.split(':')
    const a = xlsxRefPlaceBlock(from)
    const b = to ? xlsxRefPlaceBlock(to) : a
    return a && b ? [{ top: Math.min(a.row, b.row), left: Math.min(a.col, b.col), bottom: Math.max(a.row, b.row), right: Math.max(a.col, b.col) }] : []
  })
}

interface RowPlace { row: number; element: XmlElementBlock; cells: XlsxCellPlaceBlock[] }

/** The rows and cells of a sheet. A row or cell without an address stands after the one before it. */
export function xlsxRowsBlock(xml: string): RowPlace[] {
  const data = xmlFindBlock(xml, 'worksheet', 'sheetData')
  if (!data) return []
  let row = -1
  return xmlChildrenBlock(xml, data.innerStart, data.innerEnd).filter(child => child.name === 'row').map((element) => {
    row = Number(xmlAttrBlock(element.attrs, 'r') ?? row + 2) - 1
    let col = -1
    const cells = xmlChildrenBlock(xml, element.innerStart, element.innerEnd).filter(child => child.name === 'c').map((cell) => {
      col = xlsxRefPlaceBlock(xmlAttrBlock(cell.attrs, 'r'))?.col ?? col + 1
      return { row, col, element: cell }
    })
    return { row, element, cells }
  })
}

/** A child of a cell as text: its <v>, its <f>. Null when there is none. */
export function xlsxCellPartBlock(xml: string, cell: XmlElementBlock, name: string): { words: string; attrs: string } | null {
  const part = xmlChildrenBlock(xml, cell.innerStart, cell.innerEnd).find(child => child.name === name)
  return part ? { words: xmlWordsBlock(xml.slice(part.innerStart, part.innerEnd)), attrs: part.attrs } : null
}

/** The style a cell gets that is not in the file yet: its row's, or its column's. */
export function xlsxDefaultStyleBlock(xml: string): (row: number, col: number) => number {
  const rows = new Map(xlsxRowsBlock(xml).filter(({ element }) => xmlAttrBlock(element.attrs, 'customFormat') === '1')
    .map(({ row, element }) => [row, Number(xmlAttrBlock(element.attrs, 's') ?? 0)]))
  const cols = xmlFindBlock(xml, 'worksheet', 'cols')
  const styled = cols ? xmlChildrenBlock(xml, cols.innerStart, cols.innerEnd).map(({ attrs }) => (
    { from: Number(xmlAttrBlock(attrs, 'min')) - 1, to: Number(xmlAttrBlock(attrs, 'max')) - 1, style: Number(xmlAttrBlock(attrs, 'style') ?? 0) }
  )) : []
  return (row, col) => rows.get(row) ?? styled.find(({ from, to }) => col >= from && col <= to)?.style ?? 0
}

/** What a cell becomes: new XML for it, or null to take it out. */
export type XlsxCellWriterBlock = (prefix: string, now: { attrs: string; inner: string } | null) => string | null

/** The sheet with these cells written anew. Every other character of it stays. */
export function xlsxPatchSheetBlock(xml: string, changes: Map<number, Map<number, XlsxCellWriterBlock>>): string {
  const data = xmlFindBlock(xml, 'worksheet', 'sheetData')
  if (!data) throw new Error('This sheet has no place for cells, so nothing was saved.')
  const p = data.prefix
  const rows = xlsxRowsBlock(xml)
  const known = new Set(rows.map(({ row }) => row))
  const pieces: string[] = []
  let at = data.innerStart

  const newRow = (row: number) => {
    const cells = [...changes.get(row)!].sort(([a], [b]) => a - b).map(([, write]) => write(p, null) ?? '').join('')
    return cells ? `<${p}row r="${row + 1}">${cells}</${p}row>` : ''
  }
  const added = [...changes.keys()].filter(row => !known.has(row)).sort((a, b) => a - b)

  for (const { row, element, cells } of rows) {
    const before = added.filter(one => one < row && one >= 0)
    if (before.length > 0) {
      pieces.push(xml.slice(at, element.start), ...before.map(newRow))
      at = element.start
      added.splice(0, before.length)
    }
    const wanted = changes.get(row)
    if (!wanted) continue
    const left = [...wanted].sort(([a], [b]) => a - b)
    const inner: string[] = []
    let from = element.innerStart
    const isNew = left.some(([col]) => !cells.some(cell => cell.col === col))
    for (const cell of cells) {
      while (left.length > 0 && left[0][0] < cell.col) {
        inner.push(xml.slice(from, cell.element.start), left.shift()![1](p, null) ?? '')
        from = cell.element.start
      }
      if (left.length > 0 && left[0][0] === cell.col) {
        const now = { attrs: cell.element.attrs, inner: xml.slice(cell.element.innerStart, cell.element.innerEnd) }
        inner.push(xml.slice(from, cell.element.start), left.shift()![1](p, now) ?? '')
        from = cell.element.end
      }
    }
    inner.push(xml.slice(from, element.innerEnd), ...left.map(([, write]) => write(p, null) ?? ''))
    // `spans` is a hint about which columns a row uses; a cell outside it would make it wrong.
    const attrs = isNew ? xmlWithAttrBlock(element.attrs, 'spans', null) : element.attrs
    pieces.push(xml.slice(at, element.start), `<${p}row${attrs}>`, ...inner, `</${p}row>`)
    at = element.end
  }
  pieces.push(xml.slice(at, data.innerEnd), ...added.map(newRow))
  const body = pieces.join('')
  return withDimension(`${xml.slice(0, data.start)}<${p}sheetData${data.attrs}>${body}</${p}sheetData>${xml.slice(data.end)}`)
}

/** <dimension> says which cells are used; it grows with the sheet, and is left alone otherwise. */
function withDimension(xml: string): string {
  const dimension = xmlFindBlock(xml, 'worksheet', 'dimension')
  const [said] = xlsxRangesBlock(dimension ? xmlAttrBlock(dimension.attrs, 'ref') : null)
  if (!dimension || !said) return xml
  const used = { ...said }
  for (const { cells } of xlsxRowsBlock(xml)) for (const { row, col } of cells) {
    used.top = Math.min(used.top, row); used.left = Math.min(used.left, col)
    used.bottom = Math.max(used.bottom, row); used.right = Math.max(used.right, col)
  }
  if (used.top === said.top && used.left === said.left && used.bottom === said.bottom && used.right === said.right) return xml
  const attrs = xmlWithAttrBlock(dimension.attrs, 'ref', `${xlsxRefBlock(used.top, used.left)}:${xlsxRefBlock(used.bottom, used.right)}`)
  return `${xml.slice(0, dimension.start)}<${dimension.prefix}dimension${attrs}/>${xml.slice(dimension.end)}`
}
