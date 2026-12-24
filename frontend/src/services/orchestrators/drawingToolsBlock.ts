// `thinkspc drawing new | build | check`. Node only; the command line registers
// it through drawingCapabilityBlock. Packing is drawingPackBlock (pure), what
// counts as a fault is drawingCheckBlock (pure); this is the disk around them.
// Looking at a page in Chrome is drawingCheckToolBlock, adopting one drawingAdoptToolBlock. Guide for authors: src/skills/drawings/SKILL.md.

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { drawingModelCallsBlock, packDrawingBlock, withDrawingAnswersBlock, withDrawingModelsBlock, type DrawingPackResult } from '../lego_blocks/units/drawingPackBlock'
import { recordDrawingAnswersBlock } from '../lego_blocks/integrations/drawingRecordBlock'
import type { DrawingModelDataBlock } from '../lego_blocks/units/drawingModelBlock'
import { readDiagramTextOrch, resolveDiagramFolderOrch, setDiagramCodeReposBlock } from '@/services/orchestrators/diagramDataSourceOrch'
import { loadModelDiagramOrch, resolveModelOrch } from '@/services/orchestrators/modelDiagramsOrch'
import { createDiskCodeReposBlock, drawingWeightsFromRepoBlock } from '../lego_blocks/integrations/drawingCodeReposBlock'
import type { DrawingAdoptInput, DrawingBuildInput, DrawingCheckInput, DrawingNewInput, DrawingToolResult, DrawingToolsBlock } from '../lego_blocks/units/drawingCapabilityBlock'
import { atomicWriteFileSyncBlock } from '../../../electron/src/lego_blocks/atomicWriteBlock'
import { latestPackageVersionBlock, readPackageFileBlock } from '../lego_blocks/integrations/npmPackageCacheBlock'
import { createDrawingComponentToolsBlock } from '../lego_blocks/integrations/drawingComponentToolsBlock'
import { adoptDrawingBlock } from '../lego_blocks/integrations/drawingAdoptToolBlock'
import { checkDrawingBlock } from '../lego_blocks/integrations/drawingCheckToolBlock'
import { DRAWING_KIT_FILE_BLOCK, DRAWING_NAME_BLOCK, DRAWING_PARTS_FOLDER_BLOCK, drawingPartsLineBlock, fileSizeWordBlock, isFileBlock, isFolderBlock, type FoundDrawingBlock } from '../lego_blocks/units/drawingFilesBlock'

declare const __THINKSPC_DRAWING_KIT__: string | undefined
declare const __THINKSPC_DRAWING_MODEL__: string | undefined
declare const __THINKSPC_DRAWING_TRANSFORMER__: string | undefined

const kitSource = () => {
  if (typeof __THINKSPC_DRAWING_KIT__ === 'undefined' || !__THINKSPC_DRAWING_KIT__) throw new Error('This build of thinkspc carries no drawing kit.')
  return __THINKSPC_DRAWING_KIT__
}
/** The vault syncs to every device through iCloud, so no file a drawing puts there is larger (Anurag, 2026-12-18). */
const VAULT_LIMIT = 20 * 1024 * 1024

/** Every model's own page under a `model-diagrams` folder of the vault (root/kind/model/model.md), as vault paths. */
function modelPagesBlock(vaultRoot: string): string[] {
  const out: string[] = []
  const walk = (dir: string, depth: number) => {
    let names: fs.Dirent[]
    try { names = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const d of names) {
      if (!d.isDirectory() || d.name.startsWith('.') || d.name === 'node_modules') continue
      const full = path.join(dir, d.name)
      if (d.name !== 'model-diagrams') { if (depth < 9) walk(full, depth + 1); continue }
      for (const kind of fs.readdirSync(full, { withFileTypes: true })) {
        if (!kind.isDirectory() || kind.name.startsWith('.')) continue
        for (const model of fs.readdirSync(path.join(full, kind.name), { withFileTypes: true })) {
          if (model.isDirectory() && isFileBlock(path.join(full, kind.name, model.name, `${model.name}.md`))) out.push(path.relative(vaultRoot, path.join(full, kind.name, model.name, `${model.name}.md`)).split(path.sep).join('/'))
        }
      }
    }
  }
  walk(vaultRoot, 0)
  return out
}

/** The models a page names, read where the app would find them, as the data build packs in. */
async function drawingModelsBlock(vaultRoot: string, html: string, notes: string[]): Promise<{ name: string; json: string }[]> {
  // the page's own code only: the kit's copy shows kit.model in its notes
  const calls = drawingModelCallsBlock(html.replace(/<script>\s*\/\/ The drawing kit\. Sets `kit`\.[\s\S]*?<\/script>/g, ''))
  if (!calls.size) return []
  setDiagramCodeReposBlock(createDiskCodeReposBlock())
  const pages = modelPagesBlock(vaultRoot)
  const out: { name: string; json: string }[] = []
  for (const [name, asked] of calls) {
    const specPath = await resolveModelOrch(name, pages)
    if (!specPath) throw new Error(`No model called ${name} in any model-diagrams folder of the vault.`)
    const model = await loadModelDiagramOrch(specPath)
    if (!model?.spec) throw new Error(`The model ${name} could not be read${model?.problems.length ? `: ${model.problems.map((p) => `${p.at}: ${p.message}`).join('; ')}` : '.'}`)
    const inputs = asked.map((i) => i || model.inputs[0]).filter((i, k, all) => i && all.indexOf(i) === k)
    const missing = inputs.filter((i) => !model.inputs.includes(i))
    if (missing.length) throw new Error(`The model ${name} has no input ${missing.map((i) => `"${i}"`).join(', ')}. It has: ${model.inputs.join(', ') || 'none'}.`)
    const at = await resolveDiagramFolderOrch(path.posix.dirname(specPath))
    const values: Record<string, string> = {}
    for (const input of inputs) {
      const text = await readDiagramTextOrch(`${at}/values/${input}.json`)
      if (text === null) throw new Error(`The values of ${name} for "${input}" could not be read.`)
      values[input] = text
    }
    const weights = await readDiagramTextOrch(`${at}/weights.json`)
    const data: DrawingModelDataBlock = { name, spec: model.spec, values, ...(weights ? { weights } : {}) }
    const json = JSON.stringify(data)
    notes.push(`the model ${name}, with ${inputs.join(', ') || 'no input'}: ${(json.length / 1048576).toFixed(2)} MB`)
    out.push({ name, json })
  }
  return out
}

/** Every `.html-parts` folder of the vault, and of the folder the command runs in. */
function partsFolders(vaultRoot: string): string[] {
  const out = new Set<string>()
  for (let d = process.cwd(); ; d = path.dirname(d)) { if (isFolderBlock(path.join(d, DRAWING_PARTS_FOLDER_BLOCK))) out.add(path.join(d, DRAWING_PARTS_FOLDER_BLOCK)); if (path.dirname(d) === d || d === vaultRoot) break }
  const walk = (dir: string, depth: number) => {
    let entries: fs.Dirent[] = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (!e.isDirectory()) continue
      if (e.name === DRAWING_PARTS_FOLDER_BLOCK) out.add(path.join(dir, e.name))
      else if (depth < 10 && !e.name.startsWith('.') && e.name !== 'node_modules') walk(path.join(dir, e.name), depth + 1)
    }
  }
  walk(vaultRoot, 0)
  return [...out]
}

/** The page a drawing starts from. `names` is its import map: each module's name and address. */
function firstPage({ title, subject, names }: { title: string; subject: string; names: [string, string][] }): string {
  const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${subject ? `<meta name="drawing-folder" content="${safe(subject)}">\n` : ''}<title>${safe(title)}</title>
<script type="importmap">
{"imports": {
${names.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}
}}
</script>
<style>
:root { color-scheme: light dark; background: Canvas; color: CanvasText }
[data-theme=light] { color-scheme: light }
[data-theme=dark] { color-scheme: dark }
html, body, #stage { height: 100%; margin: 0 }
canvas { display: block }
</style>
<div id="stage"></div>
<script src="${DRAWING_KIT_FILE_BLOCK}"></script>
<script type="module">
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000)
camera.position.set(0, 2, 10)
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
document.getElementById('stage').append(renderer.domElement)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true

const d = kit.drawing({ THREE, scene, camera, renderer, controls })
</script>
</html>
`
}

export function createDrawingToolsBlock(vaultRoot: string): DrawingToolsBlock {
  /** A folder named from here, from the vault, or in full. */
  const folderOf = (given: string): string => (path.isAbsolute(given) ? given : [path.resolve(given), path.join(vaultRoot, given)].find((p) => isFolderBlock(p)) ?? (isFolderBlock(path.dirname(path.resolve(given))) && !isFolderBlock(path.dirname(path.join(vaultRoot, given))) ? path.resolve(given) : path.join(vaultRoot, given)))
  const partsOf = (given: string): string => { const f = folderOf(given); return path.basename(f) === DRAWING_PARTS_FOLDER_BLOCK ? f : path.join(f, DRAWING_PARTS_FOLDER_BLOCK) }

  const find = (name: string, inside?: string): FoundDrawingBlock => {
    const places = inside ? [partsOf(inside)] : partsFolders(vaultRoot)
    const hits = places.map((p) => path.join(p, name)).filter((f) => isFileBlock(path.join(f, `${name}.html`)))
    if (!hits.length) throw new Error(`No drawing "${name}" in ${inside ? places[0] : `any ${DRAWING_PARTS_FOLDER_BLOCK} folder of the vault`}. Start one with: thinkspc drawing new ${name} --to "<the folder its finished page goes in>"`)
    if (hits.length > 1) throw new Error(`There are ${hits.length} drawings called "${name}". Say which with --in:\n${hits.map((h) => `  --in "${path.dirname(path.dirname(h))}"`).join('\n')}`)
    return { name, folder: hits[0], source: path.join(hits[0], `${name}.html`), concepts: path.dirname(path.dirname(hits[0])) }
  }

  const pack = async (d: FoundDrawingBlock, newKit = false, standalone = false): Promise<DrawingPackResult> => {
    const notes: string[] = [], within = path.dirname(d.folder), kitFile = path.join(d.folder, DRAWING_KIT_FILE_BLOCK)
    const html = fs.readFileSync(d.source, 'utf8')
    if (html.includes(DRAWING_KIT_FILE_BLOCK) && (newKit || !isFileBlock(kitFile))) { atomicWriteFileSyncBlock(kitFile, kitSource()); notes.push(`the kit of this thinkspc was put in as ${DRAWING_KIT_FILE_BLOCK}; rebuilds keep it`) }
    const got = await packDrawingBlock({
      html,
      readLocal: async (rel) => {
        const p = path.resolve(d.folder, rel)
        // a drawing may use its own folder and what its neighbours share, nothing above them
        if (p !== within && !p.startsWith(within + path.sep)) return null
        return isFileBlock(p) ? new Uint8Array(fs.readFileSync(p)) : null
      },
      readPackage: readPackageFileBlock,
    })
    const models = await drawingModelsBlock(vaultRoot, got.html, notes)
    if (models.length) {
      if (typeof __THINKSPC_DRAWING_MODEL__ === 'undefined' || !__THINKSPC_DRAWING_MODEL__) throw new Error('This build of thinkspc carries no model part for kit.model.')
      got.html = withDrawingModelsBlock(got.html, models, __THINKSPC_DRAWING_MODEL__)
    }
    // the runner of a page that uses kit.transformer; its weights only in a standalone page, never in the vault
    const transformers = [...html.matchAll(/kit\.transformer\(\s*\{([^}]*)\}/g)].map((m) => ({ name: /\bname\s*:\s*(['"`])([^'"`]+)\1/.exec(m[1])?.[2], weights: /\bweights\s*:\s*(['"`])([^'"`]+)\1/.exec(m[1])?.[2] }))
    if (transformers.length) {
      if (typeof __THINKSPC_DRAWING_TRANSFORMER__ === 'undefined' || !__THINKSPC_DRAWING_TRANSFORMER__) throw new Error('This build of thinkspc carries no runner for kit.transformer.')
      let tags = `<script>${__THINKSPC_DRAWING_TRANSFORMER__.replace(/<\/script/gi, '<\\/script')}</script>\n`
      for (const t of standalone ? transformers : []) {
        if (!t.name || !t.weights) throw new Error("kit.transformer needs its name and weights written out: kit.transformer({ name: 'maths-30m', weights: 'Learn-AI:math-world/data/runs/maths-30m/final.pt' }).")
        const w = await drawingWeightsFromRepoBlock(t.name, t.weights)
        tags = `<script type="application/octet-stream" data-drawing-weights="${t.name}">${Buffer.from(w.bytes).toString('base64')}</script>\n${tags}`
        got.parts.push({ name: `the model ${t.name}`, bytes: Math.ceil(w.bytes.length * 4 / 3) }); notes.push(w.note)
      }
      if (!standalone) notes.push('kit.transformer: no weights in this page, so its model answers only in a page built with --standalone (written outside the vault)')
      got.html = got.html.replace(/<script\b/i, (m) => tags + m)
    }
    // the recorded answers of a page that uses kit.answers (made by build, kept beside the page)
    const answers = path.join(d.folder, `${d.name}.answers.gz`)
    if (isFileBlock(answers)) {
      const gz = fs.readFileSync(answers)
      got.html = withDrawingAnswersBlock(got.html, gz.toString('base64'))
      got.parts.push({ name: 'recorded answers', bytes: Math.ceil(gz.length * 4 / 3) })
    }
    return { ...got, notes: [...notes, ...got.notes] }
  }

  const create = async (input: DrawingNewInput): Promise<DrawingToolResult> => {
    const { name } = input
    if (!DRAWING_NAME_BLOCK.test(name)) throw new Error('A drawing is named in lowercase words joined by hyphens, like jet-engine.')
    let parts: string, subject = ''
    if (input.to) { const to = folderOf(input.to); parts = path.join(path.dirname(to), DRAWING_PARTS_FOLDER_BLOCK); subject = path.basename(to) }
    else if (input.in) parts = partsOf(input.in)
    else {
      const all = partsFolders(vaultRoot)
      if (all.length !== 1) throw new Error(`Say which folder the finished page goes in: thinkspc drawing new ${name} --to "<subject folder>".${all.length ? `\nThe vault keeps drawings under:\n${all.map((p) => `  ${path.relative(vaultRoot, path.dirname(p))}/<subject folder>`).join('\n')}` : ''}`)
      parts = all[0]
    }
    const folder = path.join(parts, name)
    if (fs.existsSync(folder)) throw new Error(`${folder} is already there.`)
    const version = input.three ?? (await latestPackageVersionBlock('three'))
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Write the three.js version whole, like --three 0.187.0')
    const from = `https://cdn.jsdelivr.net/npm/three@${version}`, minor = +version.split('.')[1]
    const has = async (p: string) => readPackageFileBlock({ name: 'three', version, path: p }).then(() => true, () => false)
    // some releases carry smaller copies, some do not
    const small = (await has('build/three.module.min.js')) ? '.min' : ''
    const names: [string, string][] = [['three', `${from}/build/three.module${small}.js`]]
    if (minor >= 167 && (await has(`build/three.webgpu${small}.js`)) && (await has(`build/three.tsl${small}.js`))) names.push(['three/webgpu', `${from}/build/three.webgpu${small}.js`], ['three/tsl', `${from}/build/three.tsl${small}.js`])
    names.push(['three/addons/', `${from}/examples/jsm/`])
    const title = input.title ?? name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
    fs.mkdirSync(folder, { recursive: true })
    fs.writeFileSync(path.join(folder, DRAWING_KIT_FILE_BLOCK), kitSource())
    fs.writeFileSync(path.join(folder, `${name}.html`), firstPage({ title, subject, names }))
    return { path: path.join(folder, `${name}.html`), report: `Started ${path.join(folder, `${name}.html`)}\nthree.js ${version}. Everything in the page is yours to change or delete.\nNext: thinkspc drawing check ${name}, and when it is good, thinkspc drawing build ${name}` }
  }

  const build = async (input: DrawingBuildInput): Promise<DrawingToolResult> => {
    const d = find(input.name, input.in), html = fs.readFileSync(d.source, 'utf8')
    let out = input.to ? folderOf(input.to) : ''
    if (!out) {
      const said = /<meta\s+name="drawing-folder"\s+content="([^"]*)"/i.exec(html)?.[1].replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      const beside = fs.readdirSync(d.concepts, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && isFileBlock(path.join(d.concepts, e.name, `${d.name}.html`))).map((e) => e.name)
      const folder = said ?? (beside.length === 1 ? beside[0] : undefined)
      if (!folder) throw new Error(`The page does not say where its finished copy goes. Put <meta name="drawing-folder" content="<subject folder>"> in it, or build with --to "<folder>".`)
      out = path.join(d.concepts, folder)
      if (path.relative(d.concepts, out).startsWith('..')) throw new Error(`drawing-folder must be a folder inside ${d.concepts}.`)
    }
    const notes: string[] = []
    if (/\bkit\.answers\(/.test(html)) {
      // record what the page's list has and the data file does not, from the live source, in a page packed for it
      const first = await pack(d, input.kit === 'latest')
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkspc-record-')), page = path.join(tmp, `${d.name}.html`)
      fs.writeFileSync(page, first.html)
      try { notes.push(...await recordDrawingAnswersBlock(page, path.join(d.folder, `${d.name}.answers.gz`), { chrome: input.chrome, again: input.again, limit: VAULT_LIMIT, outside: path.join(os.homedir(), 'Downloads') })) }
      finally { fs.rmSync(tmp, { recursive: true, force: true }) }
    }
    const got = await pack(d, input.kit === 'latest', !!input.standalone), bytes = Buffer.byteLength(got.html)
    // a page with a model's weights inside never goes in the vault: the weights stay in their repo
    if (input.standalone) {
      const away = input.to && path.relative(vaultRoot, path.resolve(input.to)).startsWith('..') ? path.resolve(input.to) : path.join(os.homedir(), 'Downloads')
      const file = path.join(away, `${d.name}.html`)
      atomicWriteFileSyncBlock(file, got.html)
      return { path: file, report: [`Built ${file}, with the model inside, outside the vault (a page that carries weights never goes in it)`,
        `${fileSizeWordBlock(bytes)}: ${drawingPartsLineBlock(got.parts)}`,
        ...got.notes.map((n) => `- ${n}`), ...notes.map((n) => `- ${n}`)].join('\n') }
    }
    got.notes.push(...notes)
    // a page that loads nothing from elsewhere is built as it is: say so, so silence is not taken for a fault
    if (got.html === html) got.notes.push('nothing to pack: the page loads nothing from elsewhere, so the built page is the page as it was')
    const inVault = !path.relative(vaultRoot, path.resolve(out)).startsWith('..'), over = inVault && bytes > VAULT_LIMIT
    if (over) out = path.join(os.homedir(), 'Downloads')
    const file = path.join(out, `${d.name}.html`)
    atomicWriteFileSyncBlock(file, got.html)
    return { path: file, report: [
      over ? `The page is ${fileSizeWordBlock(bytes)}, and no file a drawing puts in the vault may be over 20 MB, because the vault syncs to every device. So it was written outside the vault: ${file}\nTo keep it in the vault, carry less: see what takes the room below.` : `Built ${file}`,
      `${fileSizeWordBlock(bytes)}: ${drawingPartsLineBlock(got.parts)}`,
      ...got.notes.map((n) => `- ${n}`)].join('\n') }
  }

  /** A finished page: its path, or its name, found in the vault outside every .html-parts folder. */
  const finishedPage = (given: string, inside?: string): string => {
    if (/\.html?$/i.test(given)) {
      const p = [path.resolve(given), path.join(vaultRoot, given)].find(isFileBlock)
      if (!p) throw new Error(`There is no page ${given}.`)
      return p
    }
    const hits: string[] = [], top = inside ? folderOf(inside) : vaultRoot
    const walk = (dir: string, depth: number) => {
      let entries: fs.Dirent[] = []
      try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
      for (const e of entries) {
        if (e.isFile() && e.name === `${given}.html`) hits.push(path.join(dir, e.name))
        else if (e.isDirectory() && depth < 12 && !e.name.startsWith('.') && e.name !== 'node_modules') walk(path.join(dir, e.name), depth + 1)
      }
    }
    walk(top, 0)
    if (!hits.length) throw new Error(`No page ${given}.html in ${top}.`)
    if (hits.length > 1) throw new Error(`There are ${hits.length} pages called ${given}.html. Give the one you mean by its path:\n${hits.map((h) => `  thinkspc drawing adopt "${h}"`).join('\n')}`)
    return hits[0]
  }

  return {
    create,
    build,
    check: (input: DrawingCheckInput) => checkDrawingBlock({ vaultRoot, find, pack }, input),
    adopt: async (input: DrawingAdoptInput) => adoptDrawingBlock(finishedPage(input.name.trim(), input.in)),
    ...createDrawingComponentToolsBlock(find, kitSource),
  }
}
