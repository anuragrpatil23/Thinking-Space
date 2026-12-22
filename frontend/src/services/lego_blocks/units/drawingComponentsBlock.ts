// The drawing kit's components, as files: pure, no disk.
//
// The shelf is the drawing-kit repo: <name>/<version>/index.js, README.md and,
// when it uses components, its own components.json. A version folder never
// changes once shared. A drawing holds its own copies at
// components/<name>/<version>/, lists the ones it uses itself in
// components.json, and loads them all through one block of script tags that
// `thinkspc drawing add` and `update` write. A component made in a drawing and
// not shared yet is at version "local".
// Guide: src/skills/drawings/SKILL.md. Why: docs/reference/blocks/drawings.md.

export const DRAWING_COMPONENTS_FILE_BLOCK = 'components.json'
export const DRAWING_COMPONENTS_FOLDER_BLOCK = 'components'
export const DRAWING_COMPONENT_ENTRY_BLOCK = 'index.js'
export const DRAWING_COMPONENT_NAME_BLOCK = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
/** The drawing kit's own calls (core). A component may not take one of these names; tests hold it equal to the kit. */
export const DRAWING_KIT_CORE_CALLS_BLOCK = ['drawing', 'labels', 'camera', 'frames', 'theme', 'fullScreen', 'beads', 'setBeads', 'rods', 'tube', 'boxOf', 'panel', 'placeLabels', 'model', 'answers', 'transformer', 'modelNumbers', 'component', 'components']
const BEGIN = '<!-- drawing kit components: thinkspc drawing add and update write this part; components.json says which -->'
const END = '<!-- /drawing kit components -->'

/** name -> version: a whole number, or "local" for one not shared yet. */
export type DrawingComponentsListBlock = Record<string, number | 'local'>

export function parseDrawingComponentsListBlock(text: string | null, where = DRAWING_COMPONENTS_FILE_BLOCK): DrawingComponentsListBlock {
  if (text === null || !text.trim()) return {}
  let raw: unknown
  try { raw = JSON.parse(text) } catch (e) { throw new Error(`${where} is not valid JSON: ${(e as Error).message}`) }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${where} should be an object of name and version, like { "gpt-block": 2 }.`)
  const out: DrawingComponentsListBlock = {}
  for (const [name, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!DRAWING_COMPONENT_NAME_BLOCK.test(name)) throw new Error(`${where}: "${name}" is not a component name (lowercase words joined by hyphens).`)
    if (v !== 'local' && !(Number.isInteger(v) && (v as number) > 0)) throw new Error(`${where}: ${name}'s version should be a whole number or "local", not ${JSON.stringify(v)}.`)
    out[name] = v as number | 'local'
  }
  return out
}

export const formatDrawingComponentsListBlock = (list: DrawingComponentsListBlock): string =>
  JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n'

export const drawingComponentIdBlock = (name: string, version: number | 'local') => `${name}@${version}`

/** One component a drawing holds, with who uses it ("page" or name@version). */
export interface DrawingHeldComponentBlock { name: string; version: number | 'local'; for: string[] }

/**
 * Every component a drawing needs, its own and theirs, each version once.
 * `listOf(name, version)` gives a held copy's own components.json.
 */
export function drawingComponentClosureBlock(own: DrawingComponentsListBlock, listOf: (name: string, version: number | 'local') => DrawingComponentsListBlock): DrawingHeldComponentBlock[] {
  const held = new Map<string, DrawingHeldComponentBlock>()
  const visit = (name: string, version: number | 'local', by: string, path: string[]) => {
    const id = drawingComponentIdBlock(name, version)
    if (path.includes(id)) throw new Error(`Components use each other in a circle: ${[...path, id].join(' -> ')}.`)
    const seen = held.get(id)
    if (seen) { if (!seen.for.includes(by)) seen.for.push(by); return }
    held.set(id, { name, version, for: [by] })
    for (const [n, v] of Object.entries(listOf(name, version))) visit(n, v, id, [...path, id])
  }
  for (const [n, v] of Object.entries(own)) visit(n, v, 'page', [])
  return [...held.values()].sort((a, b) => a.name.localeCompare(b.name) || String(a.version).localeCompare(String(b.version)))
}

const tagOf = (c: DrawingHeldComponentBlock) =>
  `<script src="${DRAWING_COMPONENTS_FOLDER_BLOCK}/${c.name}/${c.version}/${DRAWING_COMPONENT_ENTRY_BLOCK}" data-drawing-component="${drawingComponentIdBlock(c.name, c.version)}" data-drawing-for="${c.for.join(' ')}"></script>`

/**
 * The page with its block of component tags written anew. The block goes where
 * it was, else after the drawing kit's own script; a page with no drawing kit
 * gets its script and the block before its first script.
 */
export function writeDrawingComponentTagsBlock(html: string, held: DrawingHeldComponentBlock[], kitFile = 'drawing-kit.js'): string {
  const block = held.length ? [BEGIN, ...held.map(tagOf), END].join('\n') : ''
  const at = html.indexOf(BEGIN), end = html.indexOf(END)
  if (at >= 0 && end > at) {
    const after = html.slice(end + END.length)
    return html.slice(0, at) + block + (block ? after : after.replace(/^\n/, ''))
  }
  if (!block) return html
  const kit = new RegExp(`<script\\b[^>]*\\ssrc=["']?(?:\\./)?${kitFile.replace(/\./g, '\\.')}["']?[^>]*>\\s*</script\\s*>`, 'i').exec(html)
  if (kit) return html.slice(0, kit.index + kit[0].length) + '\n' + block + html.slice(kit.index + kit[0].length)
  // a page without the drawing kit gets it, first, so kit.component is there for the components
  const first = html.search(/<script\b/i), kitTag = `<script src="${kitFile}"></script>\n`
  if (first < 0) return html + '\n' + kitTag + block + '\n'
  return html.slice(0, first) + kitTag + block + '\n' + html.slice(first)
}

/** The kit.<name>( calls a page makes that are neither core's nor one of its components. */
export function unknownDrawingKitCallsBlock(code: string, core: string[], held: string[]): string[] {
  const known = new Set([...core, ...held.map((n) => n.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()))])
  const called = new Set([...code.matchAll(/\bkit\.([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]))
  return [...called].filter((n) => !known.has(n)).sort()
}

// ---- in a finished page

/** A component as it sits in a finished page. */
export interface DrawingPackedComponentBlock { id: string; name: string; version: string; for: string; sha256: string | null; code: string; start: number; end: number }

/** The code inside a packed block, as it was before packing (build keeps `</script` from closing the block). */
const unpack = (s: string) => s.replace(/^\n/, '').replace(/\n$/, '').replace(/<\\\/(script)/gi, '</$1')
export const packDrawingComponentCodeBlock = (code: string) => code.replace(/<\/script/gi, (m) => `<\\/${m.slice(2)}`)

export function packedDrawingComponentsBlock(html: string): DrawingPackedComponentBlock[] {
  const out: DrawingPackedComponentBlock[] = []
  for (const m of html.matchAll(/<script\b([^>]*\sdata-drawing-component="([^"]+)"[^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\ssrc=/i.test(m[1])) continue
    const id = m[2], at = id.lastIndexOf('@')
    out.push({
      id, name: id.slice(0, at), version: id.slice(at + 1),
      for: /\sdata-drawing-for="([^"]*)"/.exec(m[1])?.[1] ?? 'page',
      sha256: /\sdata-sha256="([0-9a-f]{64})"/.exec(m[1])?.[1] ?? null,
      code: unpack(m[3]), start: m.index!, end: m.index! + m[0].length,
    })
  }
  return out
}

/** A finished page with one component's block swapped for another version, every other byte as it was. */
export function swapPackedDrawingComponentBlock(html: string, was: DrawingPackedComponentBlock, to: { version: number; code: string; sha256: string }): string {
  const id = drawingComponentIdBlock(was.name, to.version)
  const block = `<script data-drawing-component="${id}" data-drawing-for="${was.for}" data-sha256="${to.sha256}">\n${packDrawingComponentCodeBlock(to.code)}\n</script>`
  let out = html.slice(0, was.start) + block + html.slice(was.end)
  // the list at the top, and whoever names the old version as a user
  out = out.replace(/<!-- drawing kit components: ([^>]*?) -->/, (m, list: string) => m.replace(list, list.split(', ').map((x) => (x === was.id ? id : x)).join(', ')))
  return out.replace(/(\sdata-drawing-for="[^"]*)/g, (m) => m.replace(new RegExp(`(^|[\\s"])${was.id.replace(/[.@-]/g, '\\$&')}(?=[\\s"]|$)`, 'g'), `$1${id}`))
}
