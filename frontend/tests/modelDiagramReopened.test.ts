// A model's numbers are read once while it is open. Opened again, it shows what its files say by then:
// an agent may have made them anew while the app ran.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'

import { loadModelDiagramOrch, loadModelValuesOrch } from '@/services/orchestrators/modelDiagramsOrch'

const TINY = join(__dirname, 'fixtures/model-diagram-engine/tiny-gpt')
const FOLDER = 'model-diagrams/llm/tiny-gpt'
const SPEC = `${FOLDER}/tiny-gpt.model.yaml`
const VALUES = `${FOLDER}/values/hello.json`
const files = new Map([
  [SPEC, readFileSync(join(TINY, 'tiny-gpt.model.yaml'), 'utf8')],
  [VALUES, readFileSync(join(TINY, 'values/hello.json'), 'utf8')],
])
const reads: string[] = []
vi.mock('@/services/orchestrators/fileSystemOrch', () => ({
  listMarkdownPaths: async () => [],
  getFileContent: async (path: string) => {
    reads.push(path)
    if (!files.has(path)) throw new Error('No such file')
    return { content: files.get(path)! }
  },
  listFolderEntries: async (folder: string) => ({
    folders: [],
    files: [...files.keys()].filter(path => path.slice(0, path.lastIndexOf('/')) === folder).map(path => path.slice(path.lastIndexOf('/') + 1)),
  }),
}))

it('reads the values again when the model is opened again, and not while it is open', async () => {
  const first = await loadModelDiagramOrch(SPEC)
  const before = await loadModelValuesOrch(SPEC, 'hello', first!.spec!)
  expect(await loadModelValuesOrch(SPEC, 'hello', first!.spec!)).toBe(before)
  expect(reads.filter(path => path === VALUES)).toHaveLength(1)

  const made = JSON.parse(files.get(VALUES)!) as { tokens: string[] }
  made.tokens = made.tokens.map(word => `${word}!`)
  files.set(VALUES, JSON.stringify(made))
  const again = await loadModelDiagramOrch(SPEC)
  const after = await loadModelValuesOrch(SPEC, 'hello', again!.spec!)
  expect((after as unknown as { tokens: string[] }).tokens).toEqual(made.tokens)
})
