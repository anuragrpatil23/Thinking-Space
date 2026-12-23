import type { TableCellFormatBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { xlsxBuiltInCodeBlock, xlsxFormatNameBlock } from '@/services/lego_blocks/units/xlsxValueBlock'
import { xmlAttrBlock, xmlChildrenBlock, xmlEncodeBlock, xmlFindBlock, xmlWithAttrBlock, type XmlElementBlock } from '@/services/lego_blocks/units/xmlTextBlock'

// The styles of an Excel file. They are only ever added to: a style in the file keeps its number and its
// words, so every cell that nobody touched looks as it did.

export const XLSX_NO_STYLES_BLOCK = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>'

const CODES: Record<string, { id: number } | { code: string }> = {
  general: { id: 0 }, number: { id: 4 }, percent: { id: 10 }, date: { id: 14 }, text: { id: 49 }, currency: { code: '"$"#,##0.00' },
}
/** A font's parts in the order Excel writes them. */
const FONT_ORDER = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme']

const hex = (argb: string | null) => (argb && /^([\da-f]{2})?[\da-f]{6}$/i.test(argb) ? `#${argb.slice(-6).toLowerCase()}` : undefined)
const isOn = (part: XmlElementBlock | undefined) => Boolean(part) && !/^(0|false|none)$/.test(xmlAttrBlock(part!.attrs, 'val') ?? '1')

export class XlsxStylesBlock {
  private readonly made = new Map<string, number>()
  private readonly formats = new Map<number, TableCellFormatBlock | undefined>()
  private readonly codes = new Map<number, string>()
  /** The groups as read, until something is added and every place moves. */
  private readonly lists = new Map<string, XmlElementBlock[]>()
  changed = false

  constructor(public xml: string) {
    for (const { attrs } of this.list('numFmts')) this.codes.set(Number(xmlAttrBlock(attrs, 'numFmtId')), xmlAttrBlock(attrs, 'formatCode') ?? 'General')
  }

  private list(name: string): XmlElementBlock[] {
    let items = this.lists.get(name)
    if (!items) {
      const group = xmlFindBlock(this.xml, 'styleSheet', name)
      items = group ? xmlChildrenBlock(this.xml, group.innerStart, group.innerEnd) : []
      this.lists.set(name, items)
    }
    return items
  }

  private partsOf(element: XmlElementBlock | undefined): XmlElementBlock[] {
    return element ? xmlChildrenBlock(this.xml, element.innerStart, element.innerEnd) : []
  }

  private idIn(style: number, name: string): number {
    return Number(xmlAttrBlock(this.list('cellXfs')[style]?.attrs ?? '', name) ?? 0)
  }

  codeOf(style: number): string {
    const id = this.idIn(style, 'numFmtId')
    return this.codes.get(id) ?? xlsxBuiltInCodeBlock(id)
  }

  /** The code a format picked in the toolbar stands for. */
  static codeOfName(name: TableCellFormatBlock['numberFormat']): string {
    const wanted = CODES[name ?? 'general']
    return 'code' in wanted ? wanted.code : xlsxBuiltInCodeBlock(wanted.id)
  }

  formatOf(style: number): TableCellFormatBlock | undefined {
    if (this.formats.has(style)) return this.formats.get(style)
    const format: TableCellFormatBlock = {}
    const font = this.partsOf(this.list('fonts')[this.idIn(style, 'fontId')])
    const fontPart = (name: string) => font.find(part => part.name === name)
    if (isOn(fontPart('b'))) format.bold = true
    if (isOn(fontPart('i'))) format.italic = true
    if (isOn(fontPart('u'))) format.underline = true
    const colour = hex(xmlAttrBlock(fontPart('color')?.attrs ?? '', 'rgb'))
    if (colour) format.textColor = colour
    const pattern = this.partsOf(this.list('fills')[this.idIn(style, 'fillId')]).find(part => part.name === 'patternFill')
    const fill = hex(xmlAttrBlock(this.partsOf(pattern).find(part => part.name === 'fgColor')?.attrs ?? '', 'rgb'))
    if (fill && xmlAttrBlock(pattern!.attrs, 'patternType') !== 'none') format.backgroundColor = fill
    const align = xmlAttrBlock(this.partsOf(this.list('cellXfs')[style]).find(part => part.name === 'alignment')?.attrs ?? '', 'horizontal')
    if (align === 'left' || align === 'center' || align === 'right') format.align = align
    const name = xlsxFormatNameBlock(this.codeOf(style))
    if (name) format.numberFormat = name
    const result = Object.keys(format).length > 0 ? format : undefined
    this.formats.set(style, result)
    return result
  }

  /** The style that is this one with the format's changes, and nothing else of it changed. */
  styleFor(base: number, format: TableCellFormatBlock | undefined): number {
    const was = this.formatOf(base) ?? {}
    const want = format ?? {}
    const differs = (key: keyof TableCellFormatBlock) => (want[key] || undefined) !== (was[key] || undefined)
    const newNumber = (want.numberFormat ?? 'general') !== (was.numberFormat ?? 'general')
    const newFont = differs('bold') || differs('italic') || differs('underline') || differs('textColor')
    if (!newNumber && !newFont && !differs('align') && !differs('backgroundColor')) return base
    const key = JSON.stringify([base, want.bold, want.italic, want.underline, want.textColor, want.backgroundColor, want.align, want.numberFormat])
    const known = this.made.get(key)
    if (known !== undefined) return known

    const xf = this.list('cellXfs')[base]
    let attrs = xf?.attrs.replace(/\/\s*$/, '') ?? ' numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"'
    const alignment = this.partsOf(xf).find(part => part.name === 'alignment')
    let inner = xf ? this.xml.slice(xf.innerStart, xf.innerEnd) : ''
    const p = xf?.prefix ?? ''
    if (differs('align')) {
      const next = `<${p}alignment${xmlWithAttrBlock(alignment?.attrs ?? '', 'horizontal', want.align ?? null)}/>`
      inner = alignment ? inner.replace(this.xml.slice(alignment.start, alignment.end), next) : next + inner
      attrs = xmlWithAttrBlock(attrs, 'applyAlignment', '1')
    }
    if (newFont) attrs = xmlWithAttrBlock(xmlWithAttrBlock(attrs, 'fontId', String(this.addFont(this.idIn(base, 'fontId'), want, differs))), 'applyFont', '1')
    if (differs('backgroundColor')) {
      const fill = want.backgroundColor
        ? this.add('fills', `<${p}fill><${p}patternFill patternType="solid"><${p}fgColor rgb="FF${want.backgroundColor.slice(1).toUpperCase()}"/><${p}bgColor indexed="64"/></${p}patternFill></${p}fill>`)
        : 0
      attrs = xmlWithAttrBlock(xmlWithAttrBlock(attrs, 'fillId', String(fill)), 'applyFill', '1')
    }
    if (newNumber) attrs = xmlWithAttrBlock(xmlWithAttrBlock(attrs, 'numFmtId', String(this.numberId(want.numberFormat))), 'applyNumberFormat', '1')
    const index = this.add('cellXfs', inner ? `<${p}xf${attrs}>${inner}</${p}xf>` : `<${p}xf${attrs}/>`)
    this.made.set(key, index)
    return index
  }

  private addFont(id: number, want: TableCellFormatBlock, differs: (key: keyof TableCellFormatBlock) => boolean): number {
    const font = this.list('fonts')[id]
    const p = font?.prefix ?? ''
    const parts = new Map(this.partsOf(font).map(part => [part.name, this.xml.slice(part.start, part.end)]))
    const put = (name: string, xml: string | null) => { if (xml) parts.set(name, xml); else parts.delete(name) }
    if (differs('bold')) put('b', want.bold ? `<${p}b/>` : null)
    if (differs('italic')) put('i', want.italic ? `<${p}i/>` : null)
    if (differs('underline')) put('u', want.underline ? `<${p}u/>` : null)
    if (differs('textColor')) put('color', want.textColor ? `<${p}color rgb="FF${want.textColor.slice(1).toUpperCase()}"/>` : null)
    const inner = [...parts].sort(([a], [b]) => FONT_ORDER.indexOf(a) - FONT_ORDER.indexOf(b)).map(([, xml]) => xml).join('')
    return this.add('fonts', `<${p}font>${inner}</${p}font>`)
  }

  private numberId(name: TableCellFormatBlock['numberFormat']): number {
    const wanted = CODES[name ?? 'general']
    if ('id' in wanted) return wanted.id
    for (const [id, code] of this.codes) if (code === wanted.code) return id
    const id = Math.max(163, ...this.codes.keys()) + 1
    this.codes.set(id, wanted.code)
    this.add('numFmts', `<numFmt numFmtId="${id}" formatCode="${xmlEncodeBlock(wanted.code)}"/>`)
    return id
  }

  /** Puts one more in a group, at its end, and says which it is. */
  private add(group: string, xml: string): number {
    this.changed = true
    this.lists.clear()
    const found = xmlFindBlock(this.xml, 'styleSheet', group)
    const root = xmlFindBlock(this.xml, 'styleSheet')
    if (!root) throw new Error('The styles of this workbook cannot be read, so nothing was saved.')
    const p = root.prefix
    const named = xml.replace(/<(\/?)(?=numFmt )/, `<$1${p}`)
    if (!found) {
      // Only numFmts can be missing here, and it is the first of the groups.
      this.xml = `${this.xml.slice(0, root.innerStart)}<${p}${group} count="1">${named}</${p}${group}>${this.xml.slice(root.innerStart)}`
      return 0
    }
    const count = xmlChildrenBlock(this.xml, found.innerStart, found.innerEnd).length
    const inner = this.xml.slice(found.innerStart, found.innerEnd)
    const attrs = xmlWithAttrBlock(found.attrs, 'count', String(count + 1))
    this.xml = `${this.xml.slice(0, found.start)}<${found.prefix}${group}${attrs}>${inner}${named}</${found.prefix}${group}>${this.xml.slice(found.end)}`
    return count
  }
}
