// Reads XML as text with places in it, so one element can be replaced and every other character stays.

export interface XmlElementBlock {
  /** The tag's name without its prefix, and the prefix with its colon ("x:"). */
  name: string
  prefix: string
  attrs: string
  start: number
  /** Where the opening tag ends, and where the closing tag starts; the same place when it closes itself. */
  innerStart: number
  innerEnd: number
  end: number
  selfClosed: boolean
}

const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([\w.-]+:)?([\w.-]+)((?:"[^"]*"|'[^']*'|[^"'>])*?)(\/?)>/g

/** The direct children of a stretch of XML, in order. */
export function xmlChildrenBlock(xml: string, from = 0, to = xml.length): XmlElementBlock[] {
  const found: XmlElementBlock[] = []
  const tag = new RegExp(TAG)
  tag.lastIndex = from
  let depth = 0
  let open: XmlElementBlock | null = null
  for (let match = tag.exec(xml); match && match.index < to; match = tag.exec(xml)) {
    if (match[3] === undefined) continue
    const end = match.index + match[0].length
    if (match[1]) {
      depth -= 1
      if (depth === 0 && open) { open.innerEnd = match.index; open.end = end; found.push(open); open = null }
      if (depth < 0) break
      continue
    }
    const selfClosed = match[5] === '/'
    if (depth === 0) {
      open = { name: match[3], prefix: match[2] ?? '', attrs: match[4], start: match.index, innerStart: end, innerEnd: end, end, selfClosed }
      if (selfClosed) { found.push(open); open = null; continue }
    }
    if (!selfClosed) depth += 1
  }
  return found
}

/** The element a path of names leads to, from the document's own element down. */
export function xmlFindBlock(xml: string, ...path: string[]): XmlElementBlock | null {
  let from = 0
  let to = xml.length
  let found: XmlElementBlock | null = null
  for (const name of path) {
    found = xmlChildrenBlock(xml, from, to).find(child => child.name === name) ?? null
    if (!found) return null
    from = found.innerStart
    to = found.innerEnd
  }
  return found
}

export function xmlAttrBlock(attrs: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs)
  return match ? xmlDecodeBlock(match[1] ?? match[2] ?? '') : null
}

/** The attributes with one set, or taken off with null. */
export function xmlWithAttrBlock(attrs: string, name: string, value: string | null): string {
  const rest = attrs.replace(new RegExp(`\\s+${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`), '').trimEnd()
  return value === null ? rest : `${rest} ${name}="${xmlEncodeBlock(value)}"`
}

export function xmlEncodeBlock(text: string): string {
  // Characters XML cannot hold are dropped: one of them, and Excel does not open the file.
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
export function xmlDecodeBlock(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => (
    hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : NAMED[name] ?? whole
  ))
}

/** The words in a stretch of XML: its text, CDATA included, tags left out. */
export function xmlWordsBlock(xml: string): string {
  return xml.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/).map(piece => (
    piece.startsWith('<![CDATA[') ? piece.slice(9, -3) : xmlDecodeBlock(piece.replace(/<[^>]*>/g, ''))
  )).join('')
}
