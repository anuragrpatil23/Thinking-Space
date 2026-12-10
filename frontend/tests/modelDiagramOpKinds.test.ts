// The model layout's scenes for five real models, held to what they were before each op kind became one
// self-contained piece: one hash for the whole view and for every step, without numbers and (where the
// model has a saved input) with them. MODEL_SCENES_WRITE=1 takes them again, on purpose only.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { parseModelSpecBlock, parseModelValuesBlock, type ModelSpec, type ModelValues } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { expandModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramComposeBlock'
import { layoutModelDiagramBlock, modelDiagramStopsBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'

const VAULT_MODELS = join(homedir(), 'Library/Mobile Documents/iCloud~md~obsidian/Documents/Long-Term-Memory-iCloud',
  'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams')
const folderOf = (folder: string) => diagramDataFolderBlock(join(VAULT_MODELS, folder))
const BEFORE = join(__dirname, 'fixtures/model-diagram-engine/scenes.before.json')
const MODELS = [['llm/gpt-2', 'gpt-2'], ['vlm/qwen3.5-9b', 'qwen3.5-9b'], ['training/maths-1m', 'maths-1m'], ['llm/transformer-block', 'transformer-block'], ['llm/maths-1m-from-parts', 'maths-1m-from-parts']] as const

const read = (folder: string, name: string): ModelSpec | null => {
  const file = join(folderOf(folder), `${name}.model.yaml`)
  if (!existsSync(file)) return null
  const p = parseModelSpecBlock(readFileSync(file, 'utf8'))
  if (!p.ok) throw new Error(`${name}: ${JSON.stringify(p.problems)}`)
  if (!p.value.uses?.length) return p.value
  const flat = expandModelSpecBlock(p.value, (model) => read(`llm/${model}`, model))
  if (!flat.ok) throw new Error(`${name}: ${JSON.stringify(flat.problems)}`)
  return flat.value
}
const hash = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16)

describe('the model layout draws what it drew before the op kinds became pieces', () => {
  for (const [folder, name] of MODELS) {
    const spec = read(folder, name)
    it.skipIf(!spec)(`${name}: the whole view and every step, with and without numbers`, () => {
      const now: Record<string, string> = {}
      const values = join(folderOf(folder), 'values'), first = existsSync(values) ? readdirSync(values).filter((f) => f.endsWith('.json') && f !== 'index.json').sort()[0] : undefined
      let saved: ModelValues | null = null
      if (first) {
        const raw = JSON.parse(readFileSync(join(values, first), 'utf8')), weights = join(folderOf(folder), 'weights.json')
        if (existsSync(weights)) raw.slices = { ...JSON.parse(readFileSync(weights, 'utf8')).slices, ...raw.slices }
        const v = parseModelValuesBlock(JSON.stringify(raw), first, spec!)
        if (v.ok) saved = v.value
      }
      for (const [label, v] of [['shape', null], ['numbers', saved]] as const) {
        if (label === 'numbers' && !v) continue
        for (const focus of [null, ...modelDiagramStopsBlock(spec!).map((s) => s.id)]) {
          now[`${label}:${focus ?? 'whole'}`] = hash(layoutModelDiagramBlock(spec!, v, { focus, t: 3, sel: {}, feedback: false, pass: 0, showNew: false, open: focus }))
        }
      }
      const all: Record<string, Record<string, string>> = existsSync(BEFORE) ? JSON.parse(readFileSync(BEFORE, 'utf8')) : {}
      if (process.env.MODEL_SCENES_WRITE === '1') { all[name] = now; writeFileSync(BEFORE, `${JSON.stringify(all, null, 1)}\n`); return }
      expect(now).toEqual(all[name])
    })
  }
})
