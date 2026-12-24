// Reads model diagrams out of the vault, for the Textbooks tab and for a drawing's kit.model: every model
// under any `model-diagrams/` folder, found through the app's markdown file
// index (each kind and each model has a prose page named after its folder),
// its spec read at once and its values only when the engine asks for them.
// A model's pages stay in the vault; its data (spec, weights, values, input
// pictures) is beside them, or, when the model's page names a place in a code
// repo (`code: "<repo>:<path>"` in its front matter), there. Every data file is read through
// diagramDataSourceOrch. Format: modelDiagramFormatBlock. Nothing is written.

import { listFolderEntries, listMarkdownPaths } from '@/services/orchestrators/fileSystemOrch'
import { diagramDataUnreadOrch, diagramFolderCodeRefOrch, listDiagramFolderOrch, readDiagramBytesOrch, readDiagramTextOrch, resolveDiagramFolderOrch } from '@/services/orchestrators/diagramDataSourceOrch'
import { parseFolderMapBlock } from '@/services/lego_blocks/units/folderMapBlock'
import {
  mergeModelWeightsBlock,
  parseModelSpecBlock,
  parseModelValuesBlock,
  parseModelWeightsBlock,
  type ModelWeightsBlock,
  type ModelFormatProblemBlock,
  type ModelSpec,
  type ModelUsePartBlock,
  type ModelValueSliceBlock,
  type ModelValues,
} from '@/services/lego_blocks/units/modelDiagramFormatBlock'
import { expandModelSpecBlock } from '@/services/lego_blocks/units/modelDiagramComposeBlock'
import { splitFrontmatterBlock, splitTitleBlock, frontmatterValueBlock } from '@/services/lego_blocks/units/markdownPageBlock'

const ROOT_FOLDER = 'model-diagrams'
const SPEC_SUFFIX = '.model.yaml'
const TRAINING_FOLDER = 'training'

export interface ModelShelfModelBlock {
  name: string
  /** The model's folder. */
  folder: string
  specPath: string
  pagePath: string
  title: string
  summary: string | null
}

export interface ModelShelfKindBlock {
  name: string
  /** The kind's page; null when a kind folder has models but no page. */
  pagePath: string | null
  title: string
  summary: string | null
  models: ModelShelfModelBlock[]
}

export interface ModelShelfBlock {
  /** The `model-diagrams` folder. */
  root: string
  kinds: ModelShelfKindBlock[]
}

export interface ModelProseBlock {
  path: string
  title: string
  /** The page's text, without frontmatter or its title. */
  markdown: string
}

export interface LoadedModelDiagramBlock {
  specPath: string
  name: string
  kind: string
  /**
   * Null when the spec does not connect; `problems` says why, by name. A model
   * that uses other models is given here already expanded into a flat spec.
   */
  spec: ModelSpec | null
  problems: ModelFormatProblemBlock[]
  /** Each used model and the ops of `spec` that came from it; absent when the model uses none. */
  parts?: ModelUsePartBlock[]
  /** The `values/` files, by name without `.json`, in folder order. */
  inputs: string[]
  modelPage: ModelProseBlock | null
  kindPage: ModelProseBlock | null
}

const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))
const baseOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
const titleFromName = (name: string): string => name.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())

const read = readDiagramTextOrch

/** Where `model-diagrams` sits in a path, as the folder up to and including it. */
const rootOf = (path: string): string | null => {
  const parts = path.split('/')
  const at = parts.lastIndexOf(ROOT_FOLDER)
  return at >= 0 ? parts.slice(0, at + 1).join('/') : null
}

/** A page named after its own folder: `<root>/llm/llm.md`, `<root>/llm/gpt-2/gpt-2.md`. */
const isFolderPage = (path: string): boolean => baseOf(path) === `${baseOf(folderOf(path))}.md`

const prose = async (path: string): Promise<ModelProseBlock | null> => {
  const source = await read(path)
  if (source === null) return null
  const { title, rest } = splitTitleBlock(splitFrontmatterBlock(source).body)
  return { path, title: title ?? titleFromName(baseOf(folderOf(path))), markdown: rest.trim() }
}

const pageHead = async (path: string): Promise<{ title: string; summary: string | null }> => {
  const source = await read(path)
  if (source === null) return { title: titleFromName(baseOf(folderOf(path))), summary: null }
  const { frontmatter, body } = splitFrontmatterBlock(source)
  return { title: splitTitleBlock(body).title ?? titleFromName(baseOf(folderOf(path))), summary: frontmatterValueBlock(frontmatter, 'summary') }
}

/**
 * A model folder holds its spec, or its page names the place in a code repo
 * that does. A training run's folder is never a model: its page and its model
 * file belong to the run (trainingRunsOrch).
 */
const hasSpec = async (folder: string): Promise<boolean> => {
  if (baseOf(folderOf(folder)) === TRAINING_FOLDER) return false
  // One folder out of reach must not take the shelf along
  const { files } = await listFolderEntries(folder).catch(() => ({ files: [] as string[] }))
  return files.includes(`${baseOf(folder)}${SPEC_SUFFIX}`) || await diagramFolderCodeRefOrch(folder) !== null
}

/** Order by where each name first appears in the map; names it leaves out follow, alphabetically. */
const byMapOrder = <T extends { name: string }>(items: T[], order: string[]): T[] => {
  const rank = (name: string) => { const at = order.indexOf(name.toLowerCase()); return at < 0 ? Number.MAX_SAFE_INTEGER : at }
  return items.slice().sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
}

/** Every `model-diagrams` folder: its kinds, then each kind's models, in `_map.md` order. */
export async function loadModelShelfOrch(paths?: string[]): Promise<ModelShelfBlock[]> {
  const all = paths ?? await listMarkdownPaths()
  const roots = new Map<string, { kinds: Set<string>; models: Map<string, Set<string>>; map: string | null }>()
  for (const path of all) {
    const root = rootOf(path)
    if (!root) continue
    let entry = roots.get(root)
    if (!entry) { entry = { kinds: new Set(), models: new Map(), map: null }; roots.set(root, entry) }
    const rest = path.slice(root.length + 1).split('/')
    if (rest.length === 1 && rest[0] === '_map.md') entry.map = path
    else if (rest.length === 2 && isFolderPage(path)) entry.kinds.add(rest[0])
    // a training run's folder has a page too, and is a run, not a model of a kind called training
    else if (rest.length === 3 && rest[0] !== TRAINING_FOLDER && isFolderPage(path)) {
      const models = entry.models.get(rest[0]) ?? new Set<string>()
      models.add(rest[1])
      entry.models.set(rest[0], models)
    }
  }

  const shelves = await Promise.all([...roots.entries()].map(async ([root, found]): Promise<ModelShelfBlock> => {
    const mapSource = found.map ? await read(found.map) : null
    const order = mapSource
      ? parseFolderMapBlock(mapSource).sections.flatMap(section => section.entries.map(entry => entry.key.toLowerCase()))
      : []
    const kindNames = new Set([...found.kinds, ...found.models.keys()])
    const kinds = await Promise.all([...kindNames].map(async (kind): Promise<ModelShelfKindBlock> => {
      const pagePath = found.kinds.has(kind) ? `${root}/${kind}/${kind}.md` : null
      const head = pagePath ? await pageHead(pagePath) : { title: titleFromName(kind), summary: null }
      const models = (await Promise.all([...(found.models.get(kind) ?? [])].map(async (name): Promise<ModelShelfModelBlock | null> => {
        const folder = `${root}/${kind}/${name}`
        if (!await hasSpec(folder)) return null
        const page = `${folder}/${name}.md`
        return { name, folder, specPath: `${folder}/${name}${SPEC_SUFFIX}`, pagePath: page, ...await pageHead(page) }
      }))).filter((model): model is ModelShelfModelBlock => model !== null)
      return { name: kind, pagePath, ...head, models: byMapOrder(models, order) }
    }))
    return { root, kinds: byMapOrder(kinds, order) }
  }))
  // a folder that only happens to be called model-diagrams (a project's sessions, say) holds no model and is no shelf
  return shelves.filter(shelf => shelf.kinds.some(kind => kind.models.length > 0)).sort((a, b) => a.root.localeCompare(b.root))
}

/** The spec path of the model a pointer or chapter line names (`gpt-2`), or null. */
export async function resolveModelOrch(name: string, paths?: string[]): Promise<string | null> {
  const wanted = name.trim().toLowerCase()
  const all = paths ?? await listMarkdownPaths()
  const candidates = all.filter(path => {
    const root = rootOf(path)
    return root !== null && isFolderPage(path) && path.slice(root.length + 1).split('/').length === 3 && baseOf(folderOf(path)).toLowerCase() === wanted
  }).sort((a, b) => a.length - b.length || a.localeCompare(b))
  for (const page of candidates) {
    const folder = folderOf(page)
    if (await hasSpec(folder)) return `${folder}/${baseOf(folder)}${SPEC_SUFFIX}`
  }
  return null
}

/** Whether a page is a model's own prose page, and if so its spec path. */
export async function modelSpecForPageOrch(pagePath: string): Promise<string | null> {
  const root = rootOf(pagePath)
  if (!root || !isFolderPage(pagePath) || pagePath.slice(root.length + 1).split('/').length !== 3) return null
  const folder = folderOf(pagePath)
  return await hasSpec(folder) ? `${folder}/${baseOf(folder)}${SPEC_SUFFIX}` : null
}

/** How deep one model may use another, here and in the expansion. */
const USE_DEPTH = 8

/**
 * A spec that uses other models, expanded into a flat one. Every used model,
 * and every model those use, is found by name through the model index (or by
 * its spec path) and read first, since expansion itself reads nothing. A used
 * model whose own file does not connect is a problem here, by name; one that
 * is not found, a cycle, or a port or shape that disagrees is named by the
 * expansion.
 */
async function expandLoadedSpec(spec: ModelSpec): Promise<{ spec: ModelSpec | null; problems: ModelFormatProblemBlock[]; parts: ModelUsePartBlock[] }> {
  const loaded = new Map<string, ModelSpec | null>()
  const problems: ModelFormatProblemBlock[] = []
  let wanted = [...new Set((spec.uses ?? []).map(use => use.model))]
  // a model is read once however often it is used, so a cycle ends here and is named by the expansion
  for (let depth = 0; depth <= USE_DEPTH && wanted.length > 0; depth++) {
    const next = new Set<string>()
    await Promise.all(wanted.map(async model => {
      loaded.set(model, null)
      const specPath = model.endsWith(SPEC_SUFFIX) ? model : await resolveModelOrch(model)
      if (!specPath) return
      const source = await read(`${await resolveDiagramFolderOrch(folderOf(specPath))}/${baseOf(specPath)}`)
      if (source === null) return
      const parsed = parseModelSpecBlock(source)
      if (!parsed.ok) {
        for (const p of parsed.problems) problems.push({ at: `the used model ${model} > ${p.at}`, message: p.message })
        return
      }
      loaded.set(model, parsed.value)
      for (const use of parsed.value.uses ?? []) next.add(use.model)
    }))
    wanted = [...next].filter(model => !loaded.has(model))
  }
  if (problems.length > 0) return { spec: null, problems, parts: [] }
  const expanded = expandModelSpecBlock(spec, model => loaded.get(model) ?? null, USE_DEPTH)
  return expanded.ok ? { spec: expanded.value, problems: [], parts: expanded.parts } : { spec: null, problems: expanded.problems, parts: [] }
}

/**
 * A model for drawing: its spec read and checked at once (and expanded, when
 * it uses other models), its prose, and the names of its inputs.
 */
export async function loadModelDiagramOrch(specPath: string): Promise<LoadedModelDiagramBlock | null> {
  if (!specPath.endsWith(SPEC_SUFFIX)) return null
  const folder = folderOf(specPath)
  forgetNumbersOf(folder)
  const name = baseOf(specPath).slice(0, -SPEC_SUFFIX.length)
  const kindFolder = folderOf(folder)
  const kind = baseOf(kindFolder)
  // `folder` is where the model's pages are; `at` is where its data is
  const at = await resolveDiagramFolderOrch(folder)
  const [source, values, modelPage, kindPage] = await Promise.all([
    read(`${at}/${baseOf(specPath)}`),
    listDiagramFolderOrch(`${at}/values`),
    prose(`${folder}/${name}.md`),
    prose(`${kindFolder}/${kind}.md`),
  ])
  if (source === null) {
    // files kept in a code repo that can't be read from here: said, with what would fix it
    const why = await diagramDataUnreadOrch(folder, baseOf(specPath))
    if (why) throw why
    return null
  }
  const parsed = parseModelSpecBlock(source)
  const uses = parsed.ok && (parsed.value.uses?.length ?? 0) > 0
  // a spec with no use is handed on as it was read, with nothing else looked up
  const flat = !parsed.ok ? { spec: null, problems: parsed.problems, parts: [] }
    : uses ? await expandLoadedSpec(parsed.value)
      : { spec: parsed.value, problems: [], parts: [] }
  const model: LoadedModelDiagramBlock = {
    specPath,
    name,
    kind,
    spec: flat.spec,
    problems: flat.problems,
    // `index.json` and `weights.json` in a values folder are a training run's own files, never an input
    inputs: values.files.filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)).filter(name => name !== 'index' && name !== 'weights'),
    modelPage,
    kindPage,
  }
  if (uses && flat.spec) model.parts = flat.parts
  return model
}

export class ModelValuesProblemError extends Error {
  constructor(readonly input: string, readonly problems: ModelFormatProblemBlock[]) {
    super(`The values for "${input}" do not match the model: ${problems.map(p => `${p.at}: ${p.message}`).join('; ')}`)
  }
}

const valuesCache = new Map<string, Promise<ModelValues>>()
const weightsCache = new Map<string, Promise<ModelWeightsBlock | null>>()

/** Opened again, a model shows what its files say now: they may have been made anew since. */
function forgetNumbersOf(folder: string): void {
  for (const cache of [valuesCache, weightsCache]) {
    for (const path of [...cache.keys()]) if (path.startsWith(`${folder}/`)) cache.delete(path)
  }
}

/** The model's `weights.json`, shared by every input; null when the model has none. */
function loadModelWeightsOrch(specPath: string, spec: ModelSpec): Promise<ModelWeightsBlock | null> {
  return loadModelWeightsFileOrch(folderOf(specPath), 'weights.json', spec)
}

/**
 * A weights file of a folder (`weights.json` for a model; a training run keeps
 * one for each saved step), read and checked against the model, and kept until
 * the model is opened again; null when the folder has no such file. The one place a weights
 * file is read.
 */
export function loadModelWeightsFileOrch(folder: string, file: string, spec: ModelSpec): Promise<ModelWeightsBlock | null> {
  const path = `${folder}/${file}`
  let weights = weightsCache.get(path)
  if (!weights) {
    weights = resolveDiagramFolderOrch(folder).then(async at => {
      const inFolder = folderOf(`${at}/${file}`)
      if (!(await listDiagramFolderOrch(inFolder)).files.includes(baseOf(file))) return null
      const source = await read(`${at}/${file}`)
      if (source === null) throw new Error(`The weights file ${path} could not be read.`)
      const parsed = parseModelWeightsBlock(source, spec)
      if (!parsed.ok) throw new ModelValuesProblemError('weights', parsed.problems)
      return parsed.value
    })
    weights.catch(() => weightsCache.delete(path))
    weightsCache.set(path, weights)
  }
  return weights
}

/**
 * A values file's text as values for drawing: parsed and checked against the
 * model (names, shapes, the input's name), then the weight slices merged in
 * (the file's own slices win on a clash). A file that does not match throws
 * ModelValuesProblemError, by name. The one place a values file is read, for
 * a model's inputs and for a training run's saved steps alike.
 */
export function parseModelValuesFileOrch(source: string, input: string, spec: ModelSpec, weights: ModelWeightsBlock | null): ModelValues {
  const parsed = parseModelValuesBlock(source, input, spec)
  if (!parsed.ok) throw new ModelValuesProblemError(input, parsed.problems)
  return mergeModelWeightsBlock(parsed.value, weights)
}

/**
 * One input's values with the model's weight slices merged in (the input's
 * own slices win on a clash), read the first time the engine asks and kept
 * for as long as the model is open. The export inlines the same merged object.
 */
export function loadModelValuesOrch(specPath: string, input: string, spec: ModelSpec): Promise<ModelValues> {
  const path = `${folderOf(specPath)}/values/${input}.json`
  let values = valuesCache.get(path)
  if (!values) {
    const source = resolveDiagramFolderOrch(folderOf(specPath)).then(at => read(`${at}/values/${input}.json`))
    values = Promise.all([source, loadModelWeightsOrch(specPath, spec)]).then(([source, weights]) => {
      if (source === null) throw new Error(`The values file ${path} could not be read.`)
      return parseModelValuesFileOrch(source, input, spec, weights)
    })
    values.catch(() => valuesCache.delete(path))
    valuesCache.set(path, values)
  }
  return values
}

const pictureCache = new Map<string, Promise<string | null>>()
/**
 * The picture that went in with an input: `inputs/<input>.png` beside the spec,
 * as an object address an <img> can show. Read-only; null when the model has no such file.
 */
export function loadModelPictureOrch(specPath: string, input: string): Promise<string | null> {
  const path = `${folderOf(specPath)}/inputs/${input}.png`
  let url = pictureCache.get(path)
  if (!url) {
    url = resolveDiagramFolderOrch(folderOf(specPath))
      .then(at => readDiagramBytesOrch(`${at}/inputs/${input}.png`))
      .then(doc => doc ? URL.createObjectURL(new Blob([Uint8Array.from(doc.bytes)], { type: doc.mime })) : null, () => null)
    pictureCache.set(path, url)
  }
  return url
}

/** The model's shared weight slices (the very objects merged into each input), for the export. */
export async function loadModelWeightSlicesOrch(model: LoadedModelDiagramBlock): Promise<Record<string, ModelValueSliceBlock>> {
  if (!model.spec) return {}
  return (await loadModelWeightsOrch(model.specPath, model.spec))?.slices ?? {}
}

/** Every input's values at once, for packaging into an export. */
export async function loadAllModelValuesOrch(model: LoadedModelDiagramBlock): Promise<Record<string, ModelValues>> {
  if (!model.spec) return {}
  const spec = model.spec
  const entries = await Promise.all(model.inputs.map(async input => [input, await loadModelValuesOrch(model.specPath, input, spec)] as const))
  return Object.fromEntries(entries)
}
