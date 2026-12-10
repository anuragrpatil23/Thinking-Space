import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DIAGRAM_FORMATS_FILE_BLOCK,
  DIAGRAM_FORMATS_SCRIPT_BLOCK,
  DIAGRAM_FORMAT_KEYWORDS_BLOCK,
  diagramFileKindBlock,
  diagramFolderFilesBlock,
  diagramFormatEnumerationBlock,
  loadDiagramFormatsBlock,
  plainDiagramDocumentBlock,
  readDiagramFileBlock,
  unknownDiagramFormatKeywordsBlock,
  validateDiagramFormatBlock,
} from './helpers/diagramFormatsBlock'
import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { MODEL_OP_KINDS, parseModelSpecBlock, parseModelValuesBlock, parseModelWeightsBlock, type ModelFormatProblemBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { METHOD_MARK_RULES, METHOD_PART_KINDS, parseMethodSpecBlock, parseMethodValuesBlock } from '../src/services/lego_blocks/units/methodDiagramFormatBlock'
import {
  TRAINING_PIECE_KINDS,
  parseTrainingCurveBlock,
  parseTrainingLandscapeBlock,
  parseTrainingRunBlock,
  parseTrainingSnapshotBlock,
  parseTrainingValuesIndexBlock,
  parseTrainingWorldBlock,
} from '../src/services/lego_blocks/units/trainingRunFormatBlock'

// docs/contracts/DIAGRAM-FORMATS.md: one description of the model-drawing
// files, which the side that writes them and the side that reads them both
// check against. These tests hold our side to it: the fixed lists in the code
// equal the description's, every fixture and every real file matches it, a
// broken file is refused by it for the reason the parser gives, and the two
// checkers (ours, and the Python one the writing side runs) say the same.

const FIXTURES = join(__dirname, 'fixtures')
const ENGINE = join(FIXTURES, 'model-diagram-engine')
const TINY = join(ENGINE, 'tiny-gpt')
const METHODS = join(FIXTURES, 'method-diagrams')
const SMALL_RUN = join(FIXTURES, 'training-run/small-run')
const text = (path: string) => readFileSync(path, 'utf8')
const refusals = (folder: string) => diagramFolderFilesBlock(folder).flatMap(({ path, kind }) =>
  validateDiagramFormatBlock(kind, readDiagramFileBlock(join(folder, path))).map(problem => `${path} (${kind}): ${problem.at} ${problem.message}`))

// The vault, found as the app finds it: THINKSPC_VAULT_ROOT, in the environment or the repo's .env.
const vaultRoot = (): string | null => {
  if (process.env.THINKSPC_VAULT_ROOT) return process.env.THINKSPC_VAULT_ROOT
  const env = join(__dirname, '../../.env')
  const line = existsSync(env) ? text(env).split('\n').find(l => l.startsWith('THINKSPC_VAULT_ROOT=')) : undefined
  return line ? line.slice('THINKSPC_VAULT_ROOT='.length).trim().replace(/^["']|["']$/g, '') : null
}
const CONCEPTS = join(vaultRoot() ?? '/nonexistent', 'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts')
const folders = (parent: string): string[] => (existsSync(parent) ? readdirSync(parent, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => join(parent, entry.name)) : [])
/** Every model and run folder of the vault, as the folder its files are really in (its page's code line). */
const realFolders = folders(join(CONCEPTS, 'model-diagrams')).flatMap(kind => folders(kind)).map(diagramDataFolderBlock).filter(folder => existsSync(folder)).sort()
const realMethods = folders(join(CONCEPTS, 'method-diagrams')).sort()

describe('the description of the diagram file formats', () => {
  it('uses only the keywords both checkers read, and describes every kind it lists', () => {
    const formats = loadDiagramFormatsBlock()
    expect(unknownDiagramFormatKeywordsBlock()).toEqual([])
    for (const [kind, about] of Object.entries(formats.kinds)) {
      expect(formats.definitions[kind], kind).toBeTruthy()
      expect(() => new RegExp(about.path), kind).not.toThrow()
      expect(about.file && about.written_by && about.read_by, kind).toBeTruthy()
    }
    // the path rules sort a folder's files into kinds, the first match winning
    expect(['gpt-2.model.yaml', 'weights.json', 'values/sky.json', 'values/index.json', 'values/468315/weights.json', 'values/468315/q7.json', 'run.yaml', 'snapshots/12.json', 'input_table/12.json', 'input_table/index.json', 'landscape.json', 'ppo.method.yaml', 'input_table/12.f16', 'inputs/sky.txt', 'gpt-2.md']
      .map(path => diagramFileKindBlock(path))).toEqual(['model', 'weights', 'values', 'values_index', 'weights', 'values', 'run', 'snapshot', 'input_table', 'input_table_index', 'landscape', 'method', null, null, null])
    expect(diagramFileKindBlock('values/kettering.json', true)).toBe('method_values')
  })

  it('holds the fixed lists the code uses: the op kinds, the part kinds, the mark rules and the piece kinds', () => {
    expect([...MODEL_OP_KINDS]).toEqual(diagramFormatEnumerationBlock('op_kind'))
    expect([...METHOD_PART_KINDS]).toEqual(diagramFormatEnumerationBlock('part_kind'))
    expect([...METHOD_MARK_RULES]).toEqual(diagramFormatEnumerationBlock('mark_rule'))
    expect([...TRAINING_PIECE_KINDS]).toEqual(diagramFormatEnumerationBlock('piece_kind'))
  })
})

describe('the fixtures the parsers are tested with', () => {
  it('match the description, every file of them', () => {
    for (const folder of [ENGINE, TINY, METHODS, SMALL_RUN]) {
      expect(diagramFolderFilesBlock(folder).length, folder).toBeGreaterThan(0)
      expect(refusals(folder), folder).toEqual([])
    }
    expect(diagramFolderFilesBlock(SMALL_RUN).map(file => file.kind).sort()).toEqual(['curve', 'input_table', 'input_table_index', 'landscape', 'run', 'snapshot', 'snapshot', 'values_index', 'world'])
  })

  it('are read by the parsers too, so the description and the parsers accept the same files', () => {
    const ok = <T>(result: { ok: true; value: T } | { ok: false; problems: ModelFormatProblemBlock[] }, what: string): T => {
      if (!result.ok) throw new Error(`${what}: ${result.problems.map(p => `${p.at} ${p.message}`).join('; ')}`)
      return result.value
    }
    const run = ok(parseTrainingRunBlock(text(join(SMALL_RUN, 'run.yaml'))), 'run.yaml')
    ok(parseTrainingWorldBlock(text(join(SMALL_RUN, 'world.json')), run), 'world.json')
    ok(parseTrainingCurveBlock(text(join(SMALL_RUN, 'curve.json')), run), 'curve.json')
    for (const step of run.snapshot_steps) ok(parseTrainingSnapshotBlock(text(join(SMALL_RUN, `snapshots/${step}.json`)), step, run), `snapshots/${step}.json`)
    ok(parseTrainingLandscapeBlock(text(join(SMALL_RUN, 'landscape.json')), run), 'landscape.json')
    ok(parseTrainingValuesIndexBlock(text(join(SMALL_RUN, 'values/index.json')), run), 'values/index.json')
    const tiny = ok(parseModelSpecBlock(text(join(TINY, 'tiny-gpt.model.yaml'))), 'tiny-gpt.model.yaml')
    ok(parseModelValuesBlock(text(join(TINY, 'values/hello.json')), 'hello', tiny), 'values/hello.json')
    ok(parseModelWeightsBlock(text(join(TINY, 'weights.json')), tiny), 'weights.json')
    const gpt2 = ok(parseModelSpecBlock(text(join(ENGINE, 'gpt-2.model.yaml'))), 'gpt-2.model.yaml')
    ok(parseModelValuesBlock(text(join(ENGINE, 'values/sky.json')), 'sky', gpt2), 'values/sky.json')
    for (const name of readdirSync(METHODS).filter(file => file.endsWith('.method.yaml'))) ok(parseMethodSpecBlock(text(join(METHODS, name))), name)
  })
})

// A file broken in one place: the description refuses it there, and the parser refuses it for the same thing.
interface Broken { name: string; kind: string; doc: unknown; at: string; says: string; parser: () => ModelFormatProblemBlock[]; parserSays: RegExp }
const change = (path: string, edit: (doc: any) => void): unknown => { const doc = plainDiagramDocumentBlock(readDiagramFileBlock(path)) as any; edit(doc); return doc }
const problemsOf = (result: { ok: boolean; problems?: ModelFormatProblemBlock[] }): ModelFormatProblemBlock[] => result.ok ? [] : result.problems ?? []
const smallRun = () => { const run = parseTrainingRunBlock(text(join(SMALL_RUN, 'run.yaml'))); if (!run.ok) throw new Error('the small run does not parse'); return run.value }
const tinySpec = () => { const spec = parseModelSpecBlock(text(join(TINY, 'tiny-gpt.model.yaml'))); if (!spec.ok) throw new Error('tiny-gpt does not parse'); return spec.value }
const yamlOf = (doc: unknown) => JSON.stringify(doc) // JSON is YAML
const broken = (): Broken[] => {
  const cases: Broken[] = []
  const add = (name: string, kind: string, doc: unknown, at: string, says: string, parser: (source: string) => { ok: boolean; problems?: ModelFormatProblemBlock[] }, parserSays: RegExp) =>
    cases.push({ name, kind, doc, at, says, parser: () => problemsOf(parser(yamlOf(doc))), parserSays })
  const model = join(TINY, 'tiny-gpt.model.yaml')
  add('an op of a kind that is not on the list', 'model', change(model, d => { d.ops[1].kind = 'conv' }), 'ops[1].kind', 'is "conv", which is not one of input, embed', parseModelSpecBlock, /^ops\[1\].*The kind "conv" is not one of the known kinds/)
  add('a tensor that is neither activation nor weight', 'model', change(model, d => { d.tensors[0].role = 'bias' }), 'tensors[0].role', 'is "bias", which is not one of activation, weight', parseModelSpecBlock, /^tensors\[0\].*neither activation nor weight/)
  add('an attention op with no heads', 'model', change(model, d => { delete d.ops.find((op: any) => op.kind === 'attention').heads }), `ops[${(plainDiagramDocumentBlock(readDiagramFileBlock(model)) as any).ops.findIndex((op: any) => op.kind === 'attention')}]`, 'has no heads', parseModelSpecBlock, /An attention op needs "heads"/)
  add('a model with no steps', 'model', change(model, d => { d.steps = [] }), 'steps', 'has 0 entries, and needs 1 or more', parseModelSpecBlock, /^steps No steps are given/)
  const values = join(TINY, 'values/hello.json')
  const asValues = (source: string) => parseModelValuesBlock(source, 'hello', tinySpec())
  add('values that cannot be traced to a run', 'values', change(values, d => { delete d.run_id }), 'file', 'has no run_id', asValues, /^run_id No run id is given/)
  add('a slice with no rows', 'values', change(values, d => { delete d.slices.x0.rows }), 'slices.x0', 'has no rows', asValues, /^slices\.x0 A slice needs "shape" and "rows"/)
  add('an attention map whose col_ids is not a list', 'values', change(values, d => { d.attention.attn['1'] = { rows: [[1]], col_ids: 'all' } }), 'attention.attn.1', '', asValues, /^attention\.attn\.1 A head's map is a list of rows, or \{ rows, row_ids, col_ids \}/)
  const run = join(SMALL_RUN, 'run.yaml')
  add('a menu piece of an unknown kind', 'run', change(run, d => { d.menu[1].kind = 'emoji' }), 'menu[1].kind', 'is "emoji", which is not one of word, letter, digit, symbol, mark', parseTrainingRunBlock, /^menu\[1\] has an unknown kind "emoji"/)
  add('a run with no snapshot steps', 'run', change(run, d => { delete d.snapshot_steps }), 'file', 'has no snapshot_steps', parseTrainingRunBlock, /^snapshot_steps is missing/)
  add('a world level that is not [times, ids, shares, other]', 'world', change(join(SMALL_RUN, 'world.json'), d => { d.positions[0].levels['1'] = [10, [2, 3], [0.7, 0.3]] }), 'positions[0].levels.1', 'has 3 entries, and needs 4 or more',
    source => parseTrainingWorldBlock(source, smallRun()), /^positions\[0\]\.levels\.1 is not \[times, ids, shares, other\]/)
  add('a snapshot whose piece shadow has two numbers', 'snapshot', change(join(SMALL_RUN, 'snapshots/0.json'), d => { d.arrows.pieces[0] = [0, 0] }), 'arrows.pieces[0]', 'has 2 entries, and needs 3 or more',
    source => parseTrainingSnapshotBlock(source, 0, smallRun()), /arrows\.pieces needs one 3-number shadow/)
  add('a landscape point with no loss on the slice', 'landscape', change(join(SMALL_RUN, 'landscape.json'), d => { delete d.path[0].loss_on_slice }), 'path[0]', 'has no loss_on_slice',
    source => parseTrainingLandscapeBlock(source, smallRun()), /^landscape\.json path\[0\] has no number for loss_on_slice/)
  add('a landscape grid row that is not numbers', 'landscape', change(join(SMALL_RUN, 'landscape.json'), d => { d.loss[2][1] = null }), 'loss[2][1]', 'is null, and has to be number',
    source => parseTrainingLandscapeBlock(source, smallRun()), /^landscape\.json loss\[2\] is not 3 numbers/)
  add('a values index whose step details do not say whether it is a snapshot step', 'values_index', change(join(SMALL_RUN, 'values/index.json'), d => { delete d.step_details[0].snapshot_step }), 'step_details[0]', 'has no snapshot_step',
    source => parseTrainingValuesIndexBlock(source, smallRun()), /^values\/index\.json step_details\[0\] needs a step and snapshot_step/)
  const method = join(METHODS, readdirSync(METHODS).filter(file => file.endsWith('.method.yaml')).sort()[0])
  add('a method part of a kind that is not on the list', 'method', change(method, d => { d.parts[0].kind = 'dance' }), 'parts[0].kind', 'is "dance", which is not one of question, text, model', parseMethodSpecBlock, /has the kind "dance", which is not one of question, text, model/)
  add('a method mark worked out by a rule that is not on the list', 'method', change(method, d => { d.parts.find((p: any) => p.kind === 'mark').rule = 'guess' }), '', 'is "guess", which is not one of surprise, log', parseMethodSpecBlock, /has the rule "guess", which is not one of surprise, log/)
  return cases
}

describe('a file broken in one place', () => {
  it.each(broken().map(item => [item.name, item] as const))('%s: refused by the description there, and by the parser for the same thing', (_name, item) => {
    const found = validateDiagramFormatBlock(item.kind, item.doc)
    expect(found.length, 'the description refuses it').toBeGreaterThan(0)
    expect(found.some(problem => problem.at.startsWith(item.at) && problem.message.includes(item.says)), JSON.stringify(found)).toBe(true)
    const parsed = item.parser().map(problem => `${problem.at} ${problem.message}`)
    expect(parsed.some(line => item.parserSays.test(line)), JSON.stringify(parsed)).toBe(true)
  })

  it('a field the description does not have is refused, even where the parser would read past it', () => {
    // 2026-12-09: a run's values wrote col_ids on attention maps, and the parser dropped them without a word
    const doc = change(join(TINY, 'values/hello.json'), d => { d.attention.attn['1'] = { rows: [[1]], row_ids: [4], column_numbers: [0] } })
    expect(parseModelValuesBlock(JSON.stringify(doc), 'hello', tinySpec()).ok).toBe(true)
    expect(validateDiagramFormatBlock('values', doc).map(problem => `${problem.at} ${problem.message}`)).toContain('attention.attn.1 has the field "column_numbers", which the description does not have')
    expect(validateDiagramFormatBlock('input_table', { rows: 4, columns: 4, dtype: 'float32', base64: 'AAAA' })).toEqual([{ at: 'dtype', message: 'is "float32", and has to be "float16"' }])
  })
})

describe.skipIf(realFolders.length === 0)('the real files, where the vault says they are', () => {
  it('every file of every model and run folder matches the description', () => {
    const refused: string[] = []
    const counted: Record<string, number> = {}
    for (const folder of realFolders) {
      for (const { path, kind } of diagramFolderFilesBlock(folder)) {
        counted[kind] = (counted[kind] ?? 0) + 1
        for (const problem of validateDiagramFormatBlock(kind, readDiagramFileBlock(join(folder, path)), 3)) refused.push(`${folder}/${path} (${kind}): ${problem.at} ${problem.message}`)
      }
    }
    console.log(`against the description, ${realFolders.length} folders: ${Object.entries(counted).sort().map(([kind, n]) => `${n} ${kind}`).join(', ')}; refused: ${refused.length}`)
    expect(refused).toEqual([])
    expect(Object.values(counted).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
  }, 180_000)

  it.skipIf(realMethods.length === 0)('each method in the vault is taken or refused by the description as it is by the parser', () => {
    const lines: string[] = []
    for (const folder of realMethods) {
      for (const { path, kind } of diagramFolderFilesBlock(folder).filter(file => file.kind === 'method')) {
        const described = validateDiagramFormatBlock(kind, readDiagramFileBlock(join(folder, path)), 3)
        const parsed = parseMethodSpecBlock(text(join(folder, path)))
        lines.push(`${path}: ${described.length ? 'refused' : 'matches'}`)
        expect(described.length === 0, `${path}: the description says ${JSON.stringify(described)}, the parser ${JSON.stringify(problemsOf(parsed).slice(0, 3))}`).toBe(parsed.ok)
        if (!parsed.ok) continue
        for (const values of diagramFolderFilesBlock(folder).filter(file => file.kind === 'method_values')) {
          const name = values.path.slice(values.path.lastIndexOf('/') + 1, -5)
          expect(validateDiagramFormatBlock('method_values', readDiagramFileBlock(join(folder, values.path)), 3).length === 0, values.path).toBe(parseMethodValuesBlock(text(join(folder, values.path)), name, parsed.value).ok)
        }
      }
    }
    console.log(`methods in the vault: ${lines.join('; ')}`)
  }, 60_000)
})

// What both checkers are run on: every fixture, every broken file, and a few real files of each kind.
const sample = (): Array<{ id: string; kind: string; doc: unknown }> => {
  const out: Array<{ id: string; kind: string; doc: unknown }> = []
  for (const folder of [ENGINE, TINY, METHODS, SMALL_RUN]) for (const { path, kind } of diagramFolderFilesBlock(folder)) out.push({ id: `${folder}/${path}`, kind, doc: plainDiagramDocumentBlock(readDiagramFileBlock(join(folder, path))) })
  for (const item of broken()) out.push({ id: `broken: ${item.name}`, kind: item.kind, doc: item.doc })
  for (const folder of [...realFolders, ...realMethods]) {
    const seen: Record<string, number> = {}
    for (const { path, kind } of diagramFolderFilesBlock(folder)) {
      // two of each kind in a folder is enough to compare the checkers; the test above reads them all
      if ((seen[kind] = (seen[kind] ?? 0) + 1) <= 2) out.push({ id: `${folder}/${path}`, kind, doc: plainDiagramDocumentBlock(readDiagramFileBlock(join(folder, path))) })
    }
  }
  return out
}

describe('the two checkers of the description', () => {
  const python = (() => { try { execFileSync('python3', ['-c', 'import json, yaml'], { stdio: 'ignore' }); return true } catch { return false } })()

  it.skipIf(!python)('the Python checker the writing side runs says the same as ours, problem for problem', () => {
    const items = sample()
    const dir = mkdtempSync(join(tmpdir(), 'diagram-formats-'))
    try {
      writeFileSync(join(dir, 'items.json'), JSON.stringify(items))
      const driver = [
        'import importlib.util, json, sys',
        `spec = importlib.util.spec_from_file_location('diagram_formats', ${JSON.stringify(DIAGRAM_FORMATS_SCRIPT_BLOCK)})`,
        'F = importlib.util.module_from_spec(spec); spec.loader.exec_module(F)',
        `root = F.load_description(${JSON.stringify(DIAGRAM_FORMATS_FILE_BLOCK)})`,
        'assert F.unknown_keywords(root) == [], F.unknown_keywords(root)',
        'items = json.load(open(sys.argv[1]))',
        "print(json.dumps({'keywords': sorted(F.KEYWORDS), 'kinds': {i['id']: F.kind_of(i['id'].split('/small-run/')[-1], False, root) for i in items if '/small-run/' in i['id']}, 'problems': [[list(p) for p in F.validate(i['kind'], i['doc'], root)] for i in items]}))",
      ].join('\n')
      const said = JSON.parse(execFileSync('python3', ['-c', driver, join(dir, 'items.json')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })) as { keywords: string[]; kinds: Record<string, string | null>; problems: string[][][] }
      expect(said.keywords).toEqual([...DIAGRAM_FORMAT_KEYWORDS_BLOCK].sort())
      for (const [id, kind] of Object.entries(said.kinds)) expect(kind, id).toBe(diagramFileKindBlock(id.split('/small-run/')[1]))
      items.forEach((item, i) => {
        expect(said.problems[i].map(([at, message]) => ({ at, message })), item.id).toEqual(validateDiagramFormatBlock(item.kind, item.doc))
      })
      console.log(`the Python checker and ours agree on ${items.length} documents (${items.filter((_, i) => said.problems[i].length > 0).length} refused)`)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }, 180_000)

  // ajv is in node_modules only because another package brings it; where it is there, a full JSON Schema
  // validator has to give the same verdict as our small one, so the description means what JSON Schema says.
  const Ajv = (() => { try { return createRequire(import.meta.url)('ajv') as new (options: object) => { addSchema: (schema: object, key: string) => void; getSchema: (key: string) => ((doc: unknown) => boolean) | undefined } } catch { return null } })()
  it.skipIf(!Ajv)('a full JSON Schema validator gives the same verdict on every document', () => {
    const ajv = new Ajv!({ schemaId: 'auto', unknownFormats: 'ignore' })
    ajv.addSchema(JSON.parse(text(DIAGRAM_FORMATS_FILE_BLOCK)), 'formats')
    const items = sample()
    for (const item of items) {
      const validate = ajv.getSchema(`formats#/definitions/${item.kind}`)
      expect(validate, item.kind).toBeTruthy()
      expect(validate!(item.doc), item.id).toBe(validateDiagramFormatBlock(item.kind, item.doc).length === 0)
    }
    console.log(`ajv and ours agree on ${items.length} documents`)
  }, 180_000)
})
