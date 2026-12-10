// The one description of the model-drawing file formats, read for tests:
// docs/contracts/diagram-formats.schema.json (rules: docs/contracts/DIAGRAM-FORMATS.md).
// It is checked here with the same small part of JSON Schema, and the same
// words for each problem, as scripts/diagram_formats.py, the checker the
// writing side (Learn-AI) runs: tests/diagramFormats.test.ts runs both on the
// same files and fails if they differ. The app's hand-written parsers stay as
// they are; they also check what a description cannot (ids that resolve,
// shapes that add up).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load as loadYaml } from 'js-yaml'

type Json = unknown
type Schema = Record<string, Json>
export interface DiagramFormatProblemBlock { at: string; message: string }
export interface DiagramFormatsBlock {
  kinds: Record<string, { file: string; path: string; written_by: string; read_by: string }>
  definitions: Record<string, Schema>
}

// this file is <repo>/frontend/tests/helpers/<file>
const REPO = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))))
export const DIAGRAM_FORMATS_FILE_BLOCK = join(REPO, 'docs/contracts/diagram-formats.schema.json')
export const DIAGRAM_FORMATS_SCRIPT_BLOCK = join(REPO, 'scripts/diagram_formats.py')

/** The keywords the description may use; scripts/diagram_formats.py holds the same list. */
export const DIAGRAM_FORMAT_KEYWORDS_BLOCK = ['$ref', 'type', 'enum', 'const', 'required', 'properties', 'additionalProperties', 'items', 'minItems', 'maxItems', 'minimum', 'minLength', 'anyOf', 'allOf', 'if', 'then']
const NOTES = ['description', 'title', '$comment']

let loaded: DiagramFormatsBlock | null = null
export function loadDiagramFormatsBlock(): DiagramFormatsBlock {
  return (loaded ??= JSON.parse(readFileSync(DIAGRAM_FORMATS_FILE_BLOCK, 'utf8')) as DiagramFormatsBlock)
}

const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v)
const typeOf = (v: Json): string =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v === 'object' ? 'object' : typeof v
const isType = (v: Json, type: string): boolean => typeOf(v) === type || (type === 'number' && typeOf(v) === 'integer')
const show = (v: Json): string => { const text = JSON.stringify(v) ?? String(v); return text.length <= 60 ? text : `${text.slice(0, 57)}...` }
const same = (a: Json, b: Json): boolean => a === b && typeOf(a) === typeOf(b)

function check(doc: Json, schema: Schema, root: DiagramFormatsBlock, at: string, out: DiagramFormatProblemBlock[], limit: number): void {
  if (out.length >= limit) return
  const say = (message: string, where = at) => { out.push({ at: where, message }) }
  if (typeof schema.$ref === 'string') check(doc, root.definitions[schema.$ref.slice(schema.$ref.lastIndexOf('/') + 1)], root, at, out, limit)
  if (schema.type !== undefined) {
    const types = (Array.isArray(schema.type) ? schema.type : [schema.type]) as string[]
    if (!types.some(type => isType(doc, type))) { say(`is ${show(doc)}, and has to be ${types.join(' or ')}`); return }
  }
  if ('const' in schema && !same(doc, schema.const)) say(`is ${show(doc)}, and has to be ${show(schema.const)}`)
  if (Array.isArray(schema.enum) && !schema.enum.some(e => same(doc, e))) say(`is ${show(doc)}, which is not one of ${schema.enum.join(', ')}`)
  if (typeof doc === 'number' && typeof schema.minimum === 'number' && doc < schema.minimum) say(`is ${show(doc)}, and has to be ${schema.minimum} or more`)
  if (typeof doc === 'string' && doc.length < ((schema.minLength as number | undefined) ?? 0)) say('is empty')
  if (isObject(doc)) {
    for (const name of (schema.required as string[] | undefined) ?? []) if (!(name in doc)) say(`has no ${name}`)
    const props = (schema.properties as Record<string, Schema> | undefined) ?? {}
    const extra = schema.additionalProperties
    for (const [name, value] of Object.entries(doc)) {
      const here = at ? `${at}.${name}` : name
      if (name in props) check(value, props[name], root, here, out, limit)
      else if (extra === false) say(`has the field "${name}", which the description does not have`)
      else if (isObject(extra)) check(value, extra, root, here, out, limit)
    }
  }
  if (Array.isArray(doc)) {
    if (doc.length < ((schema.minItems as number | undefined) ?? 0)) say(`has ${doc.length} entries, and needs ${schema.minItems as number} or more`)
    if (typeof schema.maxItems === 'number' && doc.length > schema.maxItems) say(`has ${doc.length} entries, and may have ${schema.maxItems} at most`)
    const items = schema.items
    if (Array.isArray(items)) items.slice(0, doc.length).forEach((item, i) => check(doc[i], item as Schema, root, `${at}[${i}]`, out, limit))
    else if (isObject(items)) for (let i = 0; i < doc.length && out.length < limit; i++) check(doc[i], items, root, `${at}[${i}]`, out, limit)
  }
  for (const part of (schema.allOf as Schema[] | undefined) ?? []) check(doc, part, root, at, out, limit)
  if (Array.isArray(schema.anyOf)) {
    const tries: DiagramFormatProblemBlock[][] = []
    let fits = false
    for (const part of schema.anyOf as Schema[]) {
      const found: DiagramFormatProblemBlock[] = []
      check(doc, part, root, at, found, limit)
      if (found.length === 0) { fits = true; break }
      tries.push(found)
    }
    // the form that came closest says most about what is wrong: one of the right type, then the fewest problems
    const wrongType = (found: DiagramFormatProblemBlock[]) => (found[0].at === at && found[0].message.includes(', and has to be ') ? 1 : 0)
    const further = (a: DiagramFormatProblemBlock[], b: DiagramFormatProblemBlock[]) => wrongType(a) - wrongType(b) || a.length - b.length
    if (!fits) out.push(...tries.reduce((best, next) => (further(next, best) < 0 ? next : best)).slice(0, 3))
  }
  if (isObject(schema.if)) {
    const found: DiagramFormatProblemBlock[] = []
    check(doc, schema.if, root, at, found, 1)
    if (found.length === 0 && isObject(schema.then)) check(doc, schema.then, root, at, out, limit)
  }
}

/** A YAML or JSON document as plain JSON values: a date becomes its text (YAML reads `2026-11-26` as a date). */
export function plainDiagramDocumentBlock(doc: Json): Json {
  if (doc instanceof Date) return doc.toISOString().slice(0, 10)
  if (Array.isArray(doc)) return doc.map(plainDiagramDocumentBlock)
  if (isObject(doc)) return Object.fromEntries(Object.entries(doc).map(([key, value]) => [key, plainDiagramDocumentBlock(value)]))
  return doc
}

/** Every way a document does not match the description of its kind; empty when it matches. */
export function validateDiagramFormatBlock(kind: string, doc: Json, limit = 20): DiagramFormatProblemBlock[] {
  const root = loadDiagramFormatsBlock()
  if (!(kind in root.kinds)) throw new Error(`${kind} is not a file kind of the description (${Object.keys(root.kinds).join(', ')})`)
  const out: DiagramFormatProblemBlock[] = []
  check(plainDiagramDocumentBlock(doc), { $ref: `#/definitions/${kind}` }, root, '', out, limit)
  return out.map(problem => ({ at: problem.at || 'file', message: problem.message }))
}

/** One of the description's fixed lists, such as `op_kind`. */
export function diagramFormatEnumerationBlock(name: string): string[] {
  return [...(loadDiagramFormatsBlock().definitions[name].enum as string[])]
}

/** Keywords in the description that the checkers do not read; has to be empty. */
export function unknownDiagramFormatKeywordsBlock(): string[] {
  const found = new Set<string>()
  const walk = (schema: Json): void => {
    if (!isObject(schema)) return
    for (const [key, value] of Object.entries(schema)) {
      if (key === 'properties') Object.values(value as object).forEach(walk)
      else if (['items', 'additionalProperties', 'if', 'then', 'anyOf', 'allOf'].includes(key)) (Array.isArray(value) ? value : [value]).forEach(walk)
      else if (!DIAGRAM_FORMAT_KEYWORDS_BLOCK.includes(key) && !NOTES.includes(key)) found.add(key)
    }
  }
  Object.values(loadDiagramFormatsBlock().definitions).forEach(walk)
  return [...found].sort()
}

/** A file's kind, from its path inside its model, run or method folder; null for a file that is no format (a picture, a .f16). */
export function diagramFileKindBlock(path: string, methodFolder = false): string | null {
  for (const [kind, about] of Object.entries(loadDiagramFormatsBlock().kinds)) {
    if (new RegExp(about.path).test(path)) return methodFolder && kind === 'values' ? 'method_values' : kind
  }
  return null
}

/** A file read as the document it holds: YAML for .yaml, JSON otherwise. */
export function readDiagramFileBlock(path: string): Json {
  const text = readFileSync(path, 'utf8')
  return /\.ya?ml$/.test(path) ? loadYaml(text) : JSON.parse(text)
}

/** Every file of a model, run or method folder that has a kind, with its kind. */
export function diagramFolderFilesBlock(folder: string): Array<{ path: string; kind: string }> {
  if (!existsSync(folder)) return []
  const walk = (inside: string): string[] => readdirSync(join(folder, inside)).sort().flatMap((name) => {
    const path = inside ? `${inside}/${name}` : name
    return statSync(join(folder, path)).isDirectory() ? walk(path) : [path]
  })
  const paths = walk('')
  // a run's folder may hold a method file too: it is drawn from the run's own files, so its values stay a model's values
  const method = paths.some(path => !path.includes('/') && path.endsWith('.method.yaml')) && !paths.includes('run.yaml')
  return paths.flatMap((path) => { const kind = diagramFileKindBlock(path, method); return kind ? [{ path, kind }] : [] })
}
