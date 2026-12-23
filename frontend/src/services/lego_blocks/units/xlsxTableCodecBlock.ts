import {
  createEmptyCellBlock,
  createEmptyTableDocumentBlock,
  type TableCellBlock,
  type TableCellExcelBlock,
  type TableDocumentBlock,
  type TableSheetBlock,
} from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import {
  xlsxCellPartBlock,
  xlsxDefaultStyleBlock,
  xlsxPatchSheetBlock,
  xlsxRangesBlock,
  xlsxRefBlock,
  xlsxRowsBlock,
  type XlsxCellWriterBlock,
  type XlsxRangeBlock,
} from '@/services/lego_blocks/units/xlsxSheetXmlBlock'
import { XLSX_NO_STYLES_BLOCK, XlsxStylesBlock } from '@/services/lego_blocks/units/xlsxStylesBlock'
import { xlsxEditTextBlock, xlsxShownBlock, xlsxTypedBlock } from '@/services/lego_blocks/units/xlsxValueBlock'
import { XlsxZipBlock } from '@/services/lego_blocks/units/xlsxZipBlock'
import { xmlAttrBlock, xmlChildrenBlock, xmlEncodeBlock, xmlFindBlock, xmlWithAttrBlock, xmlWordsBlock } from '@/services/lego_blocks/units/xmlTextBlock'

// An Excel file as a table, and back. Saving never makes a new workbook: it takes the file as it is and
// writes only the cells that differ from it, so what this app does not know about survives.
// Why, and what is refused: docs/reference/blocks/excel-files.md.

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

interface SheetPart { id: string; name: string; path: string; kind: string }

interface Book {
  zip: XlsxZipBlock
  workbookPath: string
  workbook: string
  relsPath: string
  sheets: SheetPart[]
  strings: string[]
  styles: XlsxStylesBlock
  date1904: boolean
}

const relsPathOf = (path: string) => path.replace(/([^/]+)$/, '_rels/$1.rels')

/** Where a relationship's target is, seen from the part that names it. */
function resolvePath(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const steps = from.split('/').slice(0, -1)
  for (const step of target.split('/')) {
    if (step === '..') steps.pop()
    else if (step !== '.') steps.push(step)
  }
  return steps.join('/')
}

function relationsOf(zip: XlsxZipBlock, path: string): Array<{ id: string; kind: string; path: string }> {
  const xml = zip.text(relsPathOf(path))
  const root = xml ? xmlFindBlock(xml, 'Relationships') : null
  if (!xml || !root) return []
  return xmlChildrenBlock(xml, root.innerStart, root.innerEnd)
    .filter(({ attrs }) => xmlAttrBlock(attrs, 'TargetMode') !== 'External')
    .map(({ attrs }) => ({
      id: xmlAttrBlock(attrs, 'Id') ?? '',
      kind: (xmlAttrBlock(attrs, 'Type') ?? '').split('/').pop()!,
      path: resolvePath(path, xmlAttrBlock(attrs, 'Target') ?? ''),
    }))
}

function openBook(bytes: Uint8Array): Book {
  const zip = XlsxZipBlock.read(bytes)
  const rootRels = zip.text('_rels/.rels')
  const root = rootRels ? xmlFindBlock(rootRels, 'Relationships') : null
  const main = root ? xmlChildrenBlock(rootRels!, root.innerStart, root.innerEnd).find(({ attrs }) => xmlAttrBlock(attrs, 'Type')?.endsWith('/officeDocument')) : null
  const workbookPath = (main && xmlAttrBlock(main.attrs, 'Target')?.replace(/^\//, '')) || 'xl/workbook.xml'
  const workbook = zip.text(workbookPath)
  if (!workbook) throw new Error('This is not an Excel workbook: it has no list of sheets.')
  const relations = relationsOf(zip, workbookPath)
  const list = xmlFindBlock(workbook, 'workbook', 'sheets')
  const sheets = (list ? xmlChildrenBlock(workbook, list.innerStart, list.innerEnd) : []).map(({ attrs }, at) => {
    const relation = relations.find(({ id }) => id === (/(?:^|\s)[\w.-]+:id\s*=\s*["']([^"']*)/.exec(attrs)?.[1] ?? ''))
    return { id: `sheet-${at + 1}`, name: xmlAttrBlock(attrs, 'name') ?? `Sheet${at + 1}`, path: relation?.path ?? '', kind: relation?.kind ?? '' }
  })
  const properties = xmlFindBlock(workbook, 'workbook', 'workbookPr')
  return {
    zip,
    workbookPath,
    workbook,
    relsPath: relsPathOf(workbookPath),
    sheets,
    strings: readStrings(zip.text(relations.find(({ kind }) => kind === 'sharedStrings')?.path ?? '')),
    styles: new XlsxStylesBlock(zip.text(relations.find(({ kind }) => kind === 'styles')?.path ?? '') ?? XLSX_NO_STYLES_BLOCK),
    date1904: /^(1|true)$/.test(xmlAttrBlock(properties?.attrs ?? '', 'date1904') ?? ''),
  }
}

/** The words of a text with formatted runs; how a Japanese word is said aloud (rPh) is not part of them. */
function wordsOf(xml: string, from: number, to: number): string {
  return xmlChildrenBlock(xml, from, to).map((part) => {
    if (part.name === 't') return xmlWordsBlock(xml.slice(part.innerStart, part.innerEnd))
    return part.name === 'r' ? wordsOf(xml, part.innerStart, part.innerEnd) : ''
  }).join('')
}

function readStrings(xml: string | null): string[] {
  const root = xml ? xmlFindBlock(xml, 'sst') : null
  if (!xml || !root) return []
  return xmlChildrenBlock(xml, root.innerStart, root.innerEnd).filter(({ name }) => name === 'si').map(item => wordsOf(xml, item.innerStart, item.innerEnd))
}

const inside = ({ top, left, bottom, right }: XlsxRangeBlock, row: number, col: number) => row >= top && row <= bottom && col >= left && col <= right

/** The ranges of a sheet that are one thing, so that one cell of them cannot change alone. */
function lockedRanges(book: Book, sheet: SheetPart, xml: string): Array<{ range: XlsxRangeBlock; why: string }> {
  const found: Array<{ range: XlsxRangeBlock; why: string }> = []
  const lock = (refs: string | null, why: string, to: (range: XlsxRangeBlock) => XlsxRangeBlock = range => range) => {
    for (const range of xlsxRangesBlock(refs)) found.push({ range: to(range), why })
  }
  for (const { cells } of xlsxRowsBlock(xml)) for (const { element } of cells) {
    const formula = xlsxCellPartBlock(xml, element, 'f')
    const kind = formula && xmlAttrBlock(formula.attrs, 't')
    if (kind === 'array') lock(xmlAttrBlock(formula!.attrs, 'ref'), 'One formula fills several cells here. It can be changed in Excel.')
    if (kind === 'dataTable') lock(xmlAttrBlock(formula!.attrs, 'ref'), 'This is part of a what-if table. It can be changed in Excel.')
  }
  for (const relation of relationsOf(book.zip, sheet.path)) {
    const part = relation.kind === 'table' || relation.kind === 'pivotTable' ? book.zip.text(relation.path) : null
    if (!part) continue
    if (relation.kind === 'pivotTable') lock(xmlAttrBlock(xmlFindBlock(part, 'pivotTableDefinition', 'location')?.attrs ?? '', 'ref'), 'This is part of a pivot table. It can be changed in Excel.')
    const table = xmlFindBlock(part, 'table')
    // The table's own part names its columns too: change one of the two, and Excel calls the file damaged.
    if (table && xmlAttrBlock(table.attrs, 'headerRowCount') !== '0') lock(xmlAttrBlock(table.attrs, 'ref'), 'This is the heading of a column in an Excel table. It can be changed in Excel.', range => ({ ...range, bottom: range.top }))
  }
  return found
}

const mergedRanges = (xml: string) => {
  const list = xmlFindBlock(xml, 'worksheet', 'mergeCells')
  return list ? xmlChildrenBlock(xml, list.innerStart, list.innerEnd).flatMap(({ attrs }) => xlsxRangesBlock(xmlAttrBlock(attrs, 'ref'))) : []
}

/** Parts of a sheet that say nothing about where a cell is. With any other part, moving cells would part them from it. */
const PLACELESS = new Set(['sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'sheetData', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'sheetCalcPr', 'phoneticPr'])

function readCells(book: Book, sheet: SheetPart, xml: string): { cells: Map<number, Map<number, TableCellBlock>>; hasFormulas: boolean; plainRows: boolean } {
  const cells = new Map<number, Map<number, TableCellBlock>>()
  const shared = new Map<string, { formula: string; ref: string; alone: boolean }>()
  const locks = lockedRanges(book, sheet, xml)
  const merged = mergedRanges(xml)
  const rows = xlsxRowsBlock(xml)
  let hasFormulas = false
  let plainRows = true
  for (const { element } of rows) if (xmlAttrBlock(element.attrs, 'ht') || xmlAttrBlock(element.attrs, 's') || xmlAttrBlock(element.attrs, 'hidden') || xmlAttrBlock(element.attrs, 'outlineLevel')) plainRows = false
  for (const { cells: places } of rows) for (const { row, col, element } of places) {
    const formula = xlsxCellPartBlock(xml, element, 'f')
    if (formula && xmlAttrBlock(formula.attrs, 't') === 'shared' && formula.words) {
      const ref = xmlAttrBlock(formula.attrs, 'ref')
      const [range] = xlsxRangesBlock(ref)
      shared.set(xmlAttrBlock(formula.attrs, 'si') ?? '', { formula: formula.words, ref: xlsxRefBlock(row, col), alone: !range || (range.top === range.bottom && range.left === range.right) })
    }
  }
  for (const { row, cells: places } of rows) {
    const line = new Map<number, TableCellBlock>()
    cells.set(row, line)
    for (const { col, element } of places) {
      const type = xmlAttrBlock(element.attrs, 't') ?? 'n'
      const style = Number(xmlAttrBlock(element.attrs, 's') ?? 0)
      const raw = type === 'inlineStr' ? '' : xlsxCellPartBlock(xml, element, 'v')?.words ?? ''
      const code = book.styles.codeOf(style)
      const excel: TableCellExcelBlock = { type, raw, style, code, text: raw }
      if (type === 's') excel.text = book.strings[Number(raw)] ?? ''
      else if (type === 'inlineStr') {
        const own = xmlChildrenBlock(xml, element.innerStart, element.innerEnd).find(({ name }) => name === 'is')
        excel.text = own ? wordsOf(xml, own.innerStart, own.innerEnd) : ''
      } else if (type === 'b') excel.text = raw === '1' ? 'TRUE' : raw === '0' ? 'FALSE' : ''
      else if (type === 'n' && raw !== '' && Number.isFinite(Number(raw))) {
        excel.text = xlsxEditTextBlock(Number(raw), code, book.date1904)
        excel.shown = xlsxShownBlock(Number(raw), code, book.date1904)
      }
      if (type !== 'n' && type !== 'b' && type !== 'e' && code !== 'General' && excel.text) excel.shown = xlsxShownBlock(excel.text, code, book.date1904)
      if (excel.shown === excel.text) delete excel.shown

      const formula = xlsxCellPartBlock(xml, element, 'f')
      if (formula) {
        hasFormulas = true
        const group = xmlAttrBlock(formula.attrs, 't') === 'shared' ? shared.get(xmlAttrBlock(formula.attrs, 'si') ?? '') : undefined
        excel.formula = formula.words || group?.formula || ''
        if (group && !formula.words) excel.copiedFrom = group.ref
        // The file writes a copied formula once. Take that one away, and the others have none.
        if (group && formula.words && !group.alone) excel.locked = 'Other cells copy this formula. It can be changed in Excel.'
      }
      const lock = locks.find(({ range }) => inside(range, row, col))
      if (lock) excel.locked = lock.why
      line.set(col, { value: excel.text, format: book.styles.formatOf(style), excel })
    }
  }
  // Cells these ranges cover may not be in the file at all, and are locked just the same.
  const cover = (range: XlsxRangeBlock, why: string, first: boolean) => {
    if ((range.bottom - range.top + 1) * (range.right - range.left + 1) > 20_000) return
    for (let row = range.top; row <= range.bottom; row++) for (let col = range.left; col <= range.right; col++) {
      if (!first && row === range.top && col === range.left) continue
      const line = cells.get(row) ?? new Map<number, TableCellBlock>()
      cells.set(row, line)
      const cell = line.get(col) ?? { value: '', excel: { type: '', raw: '', style: 0, code: 'General', text: '' } }
      line.set(col, { ...cell, excel: { ...cell.excel!, locked: why } })
    }
  }
  for (const range of merged) cover(range, `Part of a merged cell. What it says is in ${xlsxRefBlock(range.top, range.left)}.`, false)
  for (const { range, why } of locks) cover(range, why, true)
  return { cells, hasFormulas, plainRows }
}

export function decodeXlsxTableBlock(bytes: Uint8Array): TableDocumentBlock {
  const book = openBook(bytes)
  let hasFormulas = false
  const read = book.sheets.map((sheet) => {
    const xml = sheet.kind === 'worksheet' ? book.zip.text(sheet.path) : null
    if (!xml) return { sheet, cells: new Map<number, Map<number, TableCellBlock>>(), locked: 'This sheet is not a table (a chart, for instance). It can be seen in Excel, and is kept as it is.' }
    const { cells, hasFormulas: some, plainRows } = readCells(book, sheet, xml)
    hasFormulas ||= some
    const root = xmlFindBlock(xml, 'worksheet')!
    const placed = !plainRows || xmlChildrenBlock(xml, root.innerStart, root.innerEnd).some(({ name }) => !PLACELESS.has(name))
    return { sheet, cells, placed }
  })
  const named = Boolean(xmlFindBlock(book.workbook, 'workbook', 'definedNames'))
  const sheets: TableSheetBlock[] = read.map(({ sheet, cells, locked, placed }) => ({
    id: sheet.id,
    name: sheet.name,
    rows: gridOf(cells),
    ...(locked && { locked }),
    ...((placed || hasFormulas || named) && { fixed: 'Rows and columns can only be put in or taken out in Excel: formulas, widths or merged cells here would no longer fit. Cells can be emptied, and rows added at the end.' }),
  }))
  if (sheets.length === 0) return createEmptyTableDocumentBlock('xlsx')
  const notices = book.zip.names().some(name => name.startsWith('_xmlsignatures/')) ? ['This workbook is signed. The signature will no longer hold once a change is saved.'] : []
  return {
    kind: 'xlsx',
    sheets,
    activeSheetId: sheets.find(({ locked }) => !locked)?.id ?? sheets[0].id,
    excel: { date1904: book.date1904, hasFormulas, oldResults: hasFormulas && recalculates(book.workbook), notices },
  }
}

function gridOf(cells: Map<number, Map<number, TableCellBlock>>): TableCellBlock[][] {
  let height = 1
  let width = 1
  for (const [row, line] of cells) for (const col of line.keys()) { height = Math.max(height, row + 1); width = Math.max(width, col + 1) }
  return Array.from({ length: height }, (_, row) => Array.from({ length: width }, (_, col) => cells.get(row)?.get(col) ?? createEmptyCellBlock('')))
}

function endOf(places: Map<number, unknown> | undefined, least: number): number {
  let end = least
  for (const at of places?.keys() ?? []) end = Math.max(end, at + 1)
  return end
}

/** The file with this table's changes in it: the same bytes when there are none. */
export function saveXlsxTableBlock(original: Uint8Array, document: TableDocumentBlock): Uint8Array {
  const book = openBook(original)
  const { zip, styles } = book
  let numbersChanged = false
  let formulaGone = false
  let hasFormulas = false
  let touched = false
  const added: TableSheetBlock[] = []

  for (const draft of document.sheets) {
    const sheet = book.sheets.find(({ id }) => id === draft.id) ?? book.sheets.find(({ name }) => name === draft.name)
    if (!sheet) { added.push(draft); continue }
    const xml = sheet.kind === 'worksheet' ? zip.text(sheet.path) : null
    if (!xml) continue
    const { cells, hasFormulas: some } = readCells(book, sheet, xml)
    hasFormulas ||= some
    const defaultStyle = xlsxDefaultStyleBlock(xml)
    const changes = new Map<number, Map<number, XlsxCellWriterBlock>>()
    const change = (row: number, col: number, writer: XlsxCellWriterBlock) => {
      if (!changes.has(row)) changes.set(row, new Map())
      changes.get(row)!.set(col, writer)
    }
    const height = endOf(cells, draft.rows.length)
    for (let row = 0; row < height; row++) {
      const line = cells.get(row)
      const width = endOf(line, draft.rows[row]?.length ?? 0)
      for (let col = 0; col < width; col++) {
        const was = line?.get(col)
        const now = draft.rows[row]?.[col] ?? createEmptyCellBlock('')
        const wasExcel = was?.excel
        const nowExcel = now.excel
        if (!was && now.value === '' && !now.format && !nowExcel) continue
        const base = nowExcel?.style ?? defaultStyle(row, col)
        const style = styles.styleFor(base, now.format ?? (nowExcel ? undefined : styles.formatOf(base)))
        const sameWords = Boolean(wasExcel) && now.value === wasExcel!.text && (nowExcel?.formula ?? '') === (wasExcel!.formula ?? '')
          && (!nowExcel || nowExcel.text !== now.value || (nowExcel.type === wasExcel!.type && nowExcel.raw === wasExcel!.raw))
        if (sameWords && style === wasExcel!.style) continue
        if (sameWords && nowExcel) {
          change(row, col, (p, cell) => (cell ? `<${p}c${xmlWithAttrBlock(cell.attrs, 's', String(style))}>${cell.inner}</${p}c>` : `<${p}c r="${xlsxRefBlock(row, col)}" s="${style}"/>`))
          continue
        }
        if (wasExcel?.locked) throw new Error(`${xlsxRefBlock(row, col)} in ${sheet.name} was not saved, nor was anything else. ${wasExcel.locked}`)
        numbersChanged = true
        formulaGone ||= wasExcel?.formula !== undefined
        change(row, col, p => newCell(p, row, col, now, style, book))
      }
    }
    if (changes.size > 0) { zip.setText(sheet.path, xlsxPatchSheetBlock(xml, changes)); touched = true }
  }

  if (!touched && added.length === 0) return original
  for (const sheet of added) addSheet(book, sheet)
  if (styles.changed) saveStyles(book)
  // Excel keeps a list of its formulas, and calls the file damaged when one in it is gone. Without the list it makes a new one.
  if (formulaGone) removePart(book, 'calcChain')
  // The results in the file are from before the change: Excel works them out when it opens it.
  if (hasFormulas && numbersChanged) book.workbook = withRecalculation(book.workbook)
  zip.setText(book.workbookPath, book.workbook)
  return zip.write()
}

function newCell(p: string, row: number, col: number, cell: TableCellBlock, style: number, book: Book): string | null {
  const open = `<${p}c r="${xlsxRefBlock(row, col)}"${style > 0 ? ` s="${style}"` : ''}`
  if (cell.value === '') return cell.excel || style > 0 ? `${open}/>` : null
  const own = cell.excel
  // A cell that moved with its row is still what it was, whatever its words look like.
  if (own && own.text === cell.value && own.raw !== '' && own.formula === undefined && own.type !== 'inlineStr') return `${open}${own.type === 'n' ? '' : ` t="${own.type}"`}><${p}v>${xmlEncodeBlock(own.raw)}</${p}v></${p}c>`
  const wasText = own !== undefined && ['s', 'str', 'inlineStr'].includes(own.type) && own.text !== '' && xlsxTypedBlock(own.text, 'General', false, false).kind === 'number'
  const typed = own && own.text === cell.value && own.type === 'inlineStr' ? { kind: 'text' as const } : xlsxTypedBlock(cell.value, book.styles.codeOf(style), book.date1904, wasText)
  if (typed.kind === 'number') return `${open}><${p}v>${typed.value}</${p}v></${p}c>`
  if (typed.kind === 'truth') return `${open} t="b"><${p}v>${typed.value ? 1 : 0}</${p}v></${p}c>`
  const space = /^\s|\s$|[\n\r\t]| {2,}/.test(cell.value) ? ' xml:space="preserve"' : ''
  return `${open} t="inlineStr"><${p}is><${p}t${space}>${xmlEncodeBlock(cell.value)}</${p}t></${p}is></${p}c>`
}

const recalculates = (workbook: string) => /^(1|true)$/.test(xmlAttrBlock(xmlFindBlock(workbook, 'workbook', 'calcPr')?.attrs ?? '', 'fullCalcOnLoad') ?? '')

function withRecalculation(workbook: string): string {
  const now = xmlFindBlock(workbook, 'workbook', 'calcPr')
  if (now) return `${workbook.slice(0, now.start)}<${now.prefix}calcPr${xmlWithAttrBlock(now.attrs, 'fullCalcOnLoad', '1')}/>${workbook.slice(now.end)}`
  const root = xmlFindBlock(workbook, 'workbook')!
  // Its place is after these; Excel minds the order.
  const before = xmlChildrenBlock(workbook, root.innerStart, root.innerEnd).filter(({ name }) => ['sheets', 'functionGroups', 'externalReferences', 'definedNames'].includes(name)).pop()!
  return `${workbook.slice(0, before.end)}<${root.prefix}calcPr fullCalcOnLoad="1"/>${workbook.slice(before.end)}`
}

/** Puts an element last inside a document's own element. */
function append(xml: string, xmlOf: (prefix: string) => string, ...path: string[]): string {
  const into = xmlFindBlock(xml, ...path)!
  if (into.selfClosed) return `${xml.slice(0, into.start)}<${into.prefix}${into.name}${into.attrs}>${xmlOf(into.prefix)}</${into.prefix}${into.name}>${xml.slice(into.end)}`
  return `${xml.slice(0, into.innerEnd)}${xmlOf(into.prefix)}${xml.slice(into.innerEnd)}`
}

/** A new part, in the two lists where Excel looks for it. Its relationship's id. */
function addPart(book: Book, path: string, xml: string, kind: string, contentType: string): string {
  const { zip } = book
  zip.setText(path, xml)
  zip.setText('[Content_Types].xml', append(zip.text('[Content_Types].xml')!, p => `<${p}Override PartName="/${path}" ContentType="${contentType}"/>`, 'Types'))
  const rels = zip.text(book.relsPath)!
  let number = 1
  while (new RegExp(`["']rId${number}["']`).test(rels)) number += 1
  zip.setText(book.relsPath, append(rels, p => `<${p}Relationship Id="rId${number}" Type="${REL}/${kind}" Target="/${path}"/>`, 'Relationships'))
  return `rId${number}`
}

function removePart(book: Book, kind: string): void {
  const { zip } = book
  const part = relationsOf(zip, book.workbookPath).find(relation => relation.kind === kind)
  if (!part) return
  zip.remove(part.path)
  const without = (path: string, root: string, isIt: (attrs: string) => boolean) => {
    const xml = zip.text(path)!
    const list = xmlFindBlock(xml, root)!
    const line = xmlChildrenBlock(xml, list.innerStart, list.innerEnd).find(({ attrs }) => isIt(attrs))
    if (line) zip.setText(path, xml.slice(0, line.start) + xml.slice(line.end))
  }
  without('[Content_Types].xml', 'Types', attrs => xmlAttrBlock(attrs, 'PartName') === `/${part.path}`)
  without(book.relsPath, 'Relationships', attrs => xmlAttrBlock(attrs, 'Id') === part.id)
}

function saveStyles(book: Book): void {
  const part = relationsOf(book.zip, book.workbookPath).find(({ kind }) => kind === 'styles')
  if (part) book.zip.setText(part.path, book.styles.xml)
  else addPart(book, 'xl/styles.xml', book.styles.xml, 'styles', `${TYPE}.styles+xml`)
}

function addSheet(book: Book, sheet: TableSheetBlock): void {
  let number = book.sheets.length + 1
  while (book.zip.names().includes(`xl/worksheets/sheet${number}.xml`)) number += 1
  const path = `xl/worksheets/sheet${number}.xml`
  const rows = sheet.rows.map((cells, row) => {
    const line = cells.map((cell, col) => (cell.value === '' && !cell.format ? '' : newCell('', row, col, cell, book.styles.styleFor(0, cell.format), book) ?? '')).join('')
    return line && `<row r="${row + 1}">${line}</row>`
  }).join('')
  const id = addPart(book, path, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`, 'worksheet', `${TYPE}.worksheet+xml`)
  const list = xmlFindBlock(book.workbook, 'workbook', 'sheets')!
  const highest = Math.max(0, ...xmlChildrenBlock(book.workbook, list.innerStart, list.innerEnd).map(({ attrs }) => Number(xmlAttrBlock(attrs, 'sheetId')) || 0))
  book.workbook = append(book.workbook, p => `<${p}sheet xmlns:r="${REL}" name="${xmlEncodeBlock(sheet.name)}" sheetId="${highest + 1}" r:id="${id}"/>`, 'workbook', 'sheets')
}
