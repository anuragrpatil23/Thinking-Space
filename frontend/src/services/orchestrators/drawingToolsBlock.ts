// `thinkspc drawing new | build | check`. Node only; the command line registers
// it through drawingCapabilityBlock. Packing is drawingPackBlock (pure), what
// counts as a fault is drawingCheckBlock (pure); this is the disk and the
// browser around them. Guide for authors: src/skills/drawings/SKILL.md.

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { drawingModelCallsBlock, packDrawingBlock, withDrawingAnswersBlock, withDrawingModelsBlock, type DrawingPackResult } from '../lego_blocks/units/drawingPackBlock'
import { recordDrawingAnswersBlock } from '../lego_blocks/integrations/drawingRecordBlock'
import type { DrawingModelDataBlock } from '../lego_blocks/units/drawingModelBlock'
import { readDiagramTextOrch, resolveDiagramFolderOrch, setDiagramCodeReposBlock } from '@/services/orchestrators/diagramDataSourceOrch'
import { loadModelDiagramOrch, resolveModelOrch } from '@/services/orchestrators/modelDiagramsOrch'
import { createDiskCodeReposBlock, drawingWeightsFromRepoBlock } from '../lego_blocks/integrations/drawingCodeReposBlock'
import type { DrawingAdoptInput, DrawingBuildInput, DrawingCheckInput, DrawingNewInput, DrawingToolResult, DrawingToolsBlock } from '../lego_blocks/units/drawingCapabilityBlock'
import { drawingRecoverScriptsBlock, drawingRuntimeAddressesBlock } from '../lego_blocks/units/drawingAdoptBlock'
import {
  DRAWING_BLANK_BELOW_BLOCK, DRAWING_SLOW_MS_BLOCK, DRAWING_STAGE_SCRIPT_BLOCK, DRAWING_TEXT_SCRIPT_BLOCK,
  DRAWING_BUTTONS_SCRIPT_BLOCK, DRAWING_WATCH_GPU_SCRIPT_BLOCK, DRAWING_KEEP_STAGE_SCRIPT_BLOCK, drawingCoverPlanBlock, drawingHideCssBlock, drawingPressScriptBlock, drawingStepsBlock, isDrawingOpeningBlock, drawingReportBlock, drawnShareBlock, stackPngsBlock, overlappingDrawingTextsBlock, readPngBlock, type DrawingCheckFindings, type DrawingTextBlock,
} from '../lego_blocks/units/drawingCheckBlock'
import { atomicWriteFileSyncBlock } from '../../../electron/src/lego_blocks/atomicWriteBlock'
import { latestPackageVersionBlock, readPackageFileBlock } from '../lego_blocks/integrations/npmPackageCacheBlock'
import { createDrawingComponentToolsBlock } from '../lego_blocks/integrations/drawingComponentToolsBlock'
import { ChromePictureStalledError, openHeadlessChromeBlock, type HeadlessChromeBlock } from '../lego_blocks/integrations/headlessChromeBlock'

declare const __THINKSPC_DRAWING_KIT__: string | undefined
declare const __THINKSPC_DRAWING_MODEL__: string | undefined
declare const __THINKSPC_DRAWING_TRANSFORMER__: string | undefined

const KIT_FILE = 'drawing-kit.js'
const PARTS = '.html-parts'
const NAME = /^[a-z0-9][a-z0-9-]*$/
const kitSource = () => {
  if (typeof __THINKSPC_DRAWING_KIT__ === 'undefined' || !__THINKSPC_DRAWING_KIT__) throw new Error('This build of thinkspc carries no drawing kit.')
  return __THINKSPC_DRAWING_KIT__
}
/** The vault syncs to every device through iCloud, so no file a drawing puts there is larger (Anurag, 2026-12-18). */
const VAULT_LIMIT = 20 * 1024 * 1024
const isFile = (p: string) => { try { return fs.statSync(p).isFile() } catch { return false } }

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
          if (model.isDirectory() && isFile(path.join(full, kind.name, model.name, `${model.name}.md`))) out.push(path.relative(vaultRoot, path.join(full, kind.name, model.name, `${model.name}.md`)).split(path.sep).join('/'))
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
const isFolder = (p: string) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`)
/** Every part of a built page, largest first; the ones under a kilobyte together. */
const partsLine = (parts: { name: string; bytes: number }[]) => {
  const all = [...parts].sort((a, b) => b.bytes - a.bytes), big = all.filter((p) => p.bytes >= 1024), small = all.filter((p) => p.bytes < 1024)
  return [...big.map((p) => `${p.name} ${kb(p.bytes)}`), ...(small.length ? [`${small.length === 1 ? small[0].name : `${small.length} smaller parts`} ${kb(small.reduce((a, p) => a + p.bytes, 0))}`] : [])].join(', ')
}

interface Found { name: string; folder: string; source: string; concepts: string }

/** Every `.html-parts` folder of the vault, and of the folder the command runs in. */
function partsFolders(vaultRoot: string): string[] {
  const out = new Set<string>()
  for (let d = process.cwd(); ; d = path.dirname(d)) { if (isFolder(path.join(d, PARTS))) out.add(path.join(d, PARTS)); if (path.dirname(d) === d || d === vaultRoot) break }
  const walk = (dir: string, depth: number) => {
    let entries: fs.Dirent[] = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (!e.isDirectory()) continue
      if (e.name === PARTS) out.add(path.join(dir, e.name))
      else if (depth < 10 && !e.name.startsWith('.') && e.name !== 'node_modules') walk(path.join(dir, e.name), depth + 1)
    }
  }
  walk(vaultRoot, 0)
  return [...out]
}

export function createDrawingToolsBlock(vaultRoot: string): DrawingToolsBlock {
  /** A folder named from here, from the vault, or in full. */
  const folderOf = (given: string): string => (path.isAbsolute(given) ? given : [path.resolve(given), path.join(vaultRoot, given)].find((p) => isFolder(p)) ?? (isFolder(path.dirname(path.resolve(given))) && !isFolder(path.dirname(path.join(vaultRoot, given))) ? path.resolve(given) : path.join(vaultRoot, given)))
  const partsOf = (given: string): string => { const f = folderOf(given); return path.basename(f) === PARTS ? f : path.join(f, PARTS) }

  const find = (name: string, inside?: string): Found => {
    const places = inside ? [partsOf(inside)] : partsFolders(vaultRoot)
    const hits = places.map((p) => path.join(p, name)).filter((f) => isFile(path.join(f, `${name}.html`)))
    if (!hits.length) throw new Error(`No drawing "${name}" in ${inside ? places[0] : `any ${PARTS} folder of the vault`}. Start one with: thinkspc drawing new ${name} --to "<the folder its finished page goes in>"`)
    if (hits.length > 1) throw new Error(`There are ${hits.length} drawings called "${name}". Say which with --in:\n${hits.map((h) => `  --in "${path.dirname(path.dirname(h))}"`).join('\n')}`)
    return { name, folder: hits[0], source: path.join(hits[0], `${name}.html`), concepts: path.dirname(path.dirname(hits[0])) }
  }

  const pack = async (d: Found, newKit = false, standalone = false): Promise<DrawingPackResult> => {
    const notes: string[] = [], within = path.dirname(d.folder), kitFile = path.join(d.folder, KIT_FILE)
    const html = fs.readFileSync(d.source, 'utf8')
    if (html.includes(KIT_FILE) && (newKit || !isFile(kitFile))) { atomicWriteFileSyncBlock(kitFile, kitSource()); notes.push(`the kit of this thinkspc was put in as ${KIT_FILE}; rebuilds keep it`) }
    const got = await packDrawingBlock({
      html,
      readLocal: async (rel) => {
        const p = path.resolve(d.folder, rel)
        // a drawing may use its own folder and what its neighbours share, nothing above them
        if (p !== within && !p.startsWith(within + path.sep)) return null
        return isFile(p) ? new Uint8Array(fs.readFileSync(p)) : null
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
    if (isFile(answers)) {
      const gz = fs.readFileSync(answers)
      got.html = withDrawingAnswersBlock(got.html, gz.toString('base64'))
      got.parts.push({ name: 'recorded answers', bytes: Math.ceil(gz.length * 4 / 3) })
    }
    return { ...got, notes: [...notes, ...got.notes] }
  }

  const create = async (input: DrawingNewInput): Promise<DrawingToolResult> => {
    const { name } = input
    if (!NAME.test(name)) throw new Error('A drawing is named in lowercase words joined by hyphens, like jet-engine.')
    let parts: string, subject = ''
    if (input.to) { const to = folderOf(input.to); parts = path.join(path.dirname(to), PARTS); subject = path.basename(to) }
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
    const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
    fs.mkdirSync(folder, { recursive: true })
    fs.writeFileSync(path.join(folder, KIT_FILE), kitSource())
    fs.writeFileSync(path.join(folder, `${name}.html`), `<!doctype html>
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
<script src="${KIT_FILE}"></script>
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
`)
    return { path: path.join(folder, `${name}.html`), report: `Started ${path.join(folder, `${name}.html`)}\nthree.js ${version}. Everything in the page is yours to change or delete.\nNext: thinkspc drawing check ${name}, and when it is good, thinkspc drawing build ${name}` }
  }

  const build = async (input: DrawingBuildInput): Promise<DrawingToolResult> => {
    const d = find(input.name, input.in), html = fs.readFileSync(d.source, 'utf8')
    let out = input.to ? folderOf(input.to) : ''
    if (!out) {
      const said = /<meta\s+name="drawing-folder"\s+content="([^"]*)"/i.exec(html)?.[1].replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      const beside = fs.readdirSync(d.concepts, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && isFile(path.join(d.concepts, e.name, `${d.name}.html`))).map((e) => e.name)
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
        `${kb(bytes)}: ${partsLine(got.parts)}`,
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
      over ? `The page is ${kb(bytes)}, and no file a drawing puts in the vault may be over 20 MB, because the vault syncs to every device. So it was written outside the vault: ${file}\nTo keep it in the vault, carry less: see what takes the room below.` : `Built ${file}`,
      `${kb(bytes)}: ${partsLine(got.parts)}`,
      ...got.notes.map((n) => `- ${n}`)].join('\n') }
  }

  /** A finished page: its path, or its name, found in the vault outside every .html-parts folder. */
  const finishedPage = (given: string, inside?: string): string => {
    if (/\.html?$/i.test(given)) {
      const p = [path.resolve(given), path.join(vaultRoot, given)].find(isFile)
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
  /** Pack without writing anything, reading files from `folder` and nothing above `within`. */
  const dryPack = (html: string, folder: string, within: string, read?: string[]) => packDrawingBlock({
    html,
    readLocal: async (rel) => {
      const p = path.resolve(folder, rel)
      if (p !== within && !p.startsWith(within + path.sep)) return null
      if (!isFile(p)) return null
      read?.push(path.relative(folder, p))
      return new Uint8Array(fs.readFileSync(p))
    },
    readPackage: readPackageFileBlock,
  })
  const isAddress = (s: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(s)
  const fonts = (s: string) => /fonts\.(googleapis|gstatic)\.com/.test(s)

  const adopt = async (input: DrawingAdoptInput): Promise<DrawingToolResult> => {
    const page = finishedPage(input.name.trim(), input.in)
    const name = path.basename(page).replace(/\.html?$/i, ''), subject = path.dirname(page), concepts = path.dirname(subject)
    const refuse = (why: string[]): never => { throw new Error([`${page} was not adopted, and nothing was changed:`, ...why.map((w) => `- ${w}`)].join('\n')) }
    if (page.split(path.sep).includes(PARTS)) refuse(['it is inside a .html-parts folder, so it is a source already'])
    if (!NAME.test(name)) refuse([`a drawing is named in lowercase words joined by hyphens, and this page is ${path.basename(page)}`])
    const folder = path.join(concepts, PARTS, name), source = path.join(folder, `${name}.html`)
    const finished = fs.readFileSync(page, 'utf8')
    const next = `Next: thinkspc drawing check ${name} (it builds a copy and opens it with no network), then thinkspc drawing build ${name}, which writes the packed page over ${page}.`

    // ---- a source there already: it builds, or it lost files the finished page still holds
    if (isFile(source)) {
      const html = fs.readFileSync(source, 'utf8')
      const got = await dryPack(html, folder, path.dirname(folder)).catch((e: Error) => refuse([e.message]))
      const lost = got.outside.filter((a) => !isAddress(a) && a !== KIT_FILE && a !== 'a module named while the page runs')
      const away = got.outside.filter((a) => isAddress(a) && !fonts(a))
      if (!lost.length) return { path: source, report: [`${name} has its source already, at ${source}, and it builds as it is. Nothing was changed.`, ...away.map((a) => `- it still loads ${a} from the network`), next].join('\n') }
      let back: Map<string, string>
      try { back = drawingRecoverScriptsBlock(html, finished) } catch (e) { return refuse([`its source names ${lost.join(', ')}, which are not beside it`, (e as Error).message]) }
      const missing = lost.filter((f) => !back.has(f) || path.resolve(folder, f).startsWith(folder + path.sep) === false)
      if (missing.length) refuse([`its source names ${missing.join(', ')}, and neither its folder nor the finished page holds a copy`])
      for (const f of lost) atomicWriteFileSyncBlock(path.resolve(folder, f), back.get(f)!)
      return { path: source, report: [`${name} has its source at ${source}, which names ${lost.join(', ')} without holding ${lost.length > 1 ? 'them' : 'it'}.`,
        `Put back from the finished page, as build had packed ${lost.length > 1 ? 'them' : 'it'}: ${lost.map((f) => path.join(folder, f)).join(', ')}`, next].join('\n') }
    }

    // ---- no source: the finished page becomes it, if everything it loads can be packed
    if (fs.existsSync(folder)) refuse([`${folder} is there without ${name}.html in it; move it aside first`])
    const read: string[] = []
    const got = await dryPack(finished, subject, subject, read).catch((e: Error) => refuse([e.message]))
    const why = got.outside.filter((a) => !fonts(a)).map((a) => (a === 'a module named while the page runs' ? 'it imports a module by a name it works out while it runs'
      : isAddress(a) ? `it loads ${a}, which is not an npm address with a whole version (like https://unpkg.com/three@0.160.0/...), so which file it is cannot be told` : `it names ${a}, and there is no such file beside it`))
    for (const a of drawingRuntimeAddressesBlock(finished)) why.push(`its code names ${a}, which it may fetch while it runs; build cannot pack that`)
    if (why.length) refuse(why)
    const copied = [...new Set(read)].filter((f) => f !== path.basename(page))
    // The page last: a source that is there is trusted, and built over the finished page
    for (const f of copied) atomicWriteFileSyncBlock(path.join(folder, f), fs.readFileSync(path.join(subject, f)))
    atomicWriteFileSyncBlock(source, fs.readFileSync(page))
    const beside = fs.readdirSync(concepts, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && isFile(path.join(concepts, e.name, `${name}.html`)))
    return { path: source, report: [
      `Adopted ${page}`,
      `Its source is ${source}: the page as it was, letter for letter.`,
      got.packages.length ? `It loads ${got.packages.join(', ')}, at the version${got.packages.length > 1 ? 's' : ''} it names; build packs ${got.packages.length > 1 ? 'them' : 'it'} inside, so the built page opens with no network.` : 'It loads nothing from the network.',
      ...(copied.length ? [`Files beside it that it uses, copied in: ${copied.join(', ')}`] : []),
      ...(got.outside.some(fonts) ? ['It links Google Fonts, which stay outside: with no network it uses the next font in its list.'] : []),
      `Built now, it would be ${kb(Buffer.byteLength(got.html))}: ${partsLine(got.parts)}`,
      ...(beside.length > 1 ? [`Other folders beside ${path.basename(subject)} hold a ${name}.html too, so build it with --to "${subject}".`] : []),
      next].join('\n') }
  }

  const check = async (input: DrawingCheckInput): Promise<DrawingToolResult> => {
    try { return await inspect(input, false) } catch (e) {
      if (!(e instanceof ChromePictureStalledError)) throw e
      return inspect(input, true)
    }
  }

  const inspect = async (input: DrawingCheckInput, software: boolean): Promise<DrawingToolResult> => {
    // ---- what to look at: a drawing by name, a page by path, or an address
    // an address may say where to look: page.html#step=16 (and anything else after the # goes to the page on every opening)
    const cut = input.name.indexOf('#'), said = new URLSearchParams(cut >= 0 ? input.name.slice(cut + 1) : '')
    const bare = cut >= 0 ? input.name.slice(0, cut) : input.name, given = /^file:\/\//i.test(bare) ? fileURLToPath(bare) : bare
    const saidStep = said.get('step'); said.delete('step'); said.delete('theme')
    const extra = said.toString(), liveSources = new Set<string>()
    let momentNames: string[] = []
    const notes: string[] = software ? ['Chrome gave no pictures with the graphics chip (a sleeping display can do that), so this was drawn in software; speed was not measured'] : []
    const asFile = [path.resolve(given), path.join(vaultRoot, given)].find((p) => /\.html?$/i.test(given) && isFile(p))
    let url: string, name: string, coverTo: string
    const folderFor = (n: string) => path.resolve(input.out ?? path.join(os.tmpdir(), 'thinking-space-drawings', n))
    let folder: string
    if (/^https?:\/\//i.test(given)) { url = given; name = new URL(given).host.replace(/[^\w.-]+/g, '-'); folder = folderFor(name); coverTo = folder }
    else if (asFile) { url = pathToFileURL(asFile).href; name = path.basename(asFile).replace(/\.html?$/i, ''); folder = folderFor(name); const own = path.join(path.dirname(path.dirname(asFile)), PARTS, name); coverTo = isFolder(own) ? own : path.dirname(asFile) }
    else {
      const d = find(given, input.in), got = await pack(d)
      name = d.name; folder = folderFor(name); coverTo = d.folder
      notes.push(...got.notes)
      fs.mkdirSync(folder, { recursive: true })
      fs.writeFileSync(path.join(folder, `${name}.html`), got.html)
      url = pathToFileURL(path.join(folder, `${name}.html`)).href
    }
    fs.mkdirSync(folder, { recursive: true })
    for (const f of fs.readdirSync(folder)) if (/^(light|dark)-.*\.png$|^sheet\.(png|html)$/.test(f)) fs.rmSync(path.join(folder, f))
    const [W, H] = (input.size ?? '1400,900').split(/[,x]/).map(Number)
    if (!(W > 100 && H > 100 && W < 6000 && H < 6000)) throw new Error('--size is width,height in pixels, like 1400,900')
    const themes = (input.themes ?? 'light,dark').split(',').map((t) => t.trim()).filter((t): t is 'light' | 'dark' => t === 'light' || t === 'dark')
    const served = /^https?:/.test(url), own = served ? new URL(url).origin : ''
    const asked = drawingStepsBlock(input.steps ?? saidStep)
    // a cover alone needs no picture of every step: one look at the page, then the cover (--steps all for the full run)
    const coverOnly = !!input.cover && asked === null && !input.press
    const wanted = coverOnly ? [] : asked === 'all' ? null : asked

    const f: DrawingCheckFindings = { name, size: `${W} x ${H}`, folder, sheet: path.join(folder, 'sheet.png'), moments: 0, handshake: false, stepsAsked: (Array.isArray(asked) && asked.some((n) => n > 0)) || (!!input.cover && !drawingCoverPlanBlock(input.cover).every((i) => i.kind !== 'step' || isDrawingOpeningBlock(i.step))), shots: [], errors: [], network: [], slow: [], speed: null, notes, gpu: '' }
    /** One Chrome, and how to look at the page with it. Light and dark are looked at side by side, each in its own. */
    const look = async (work: (s: Awaited<ReturnType<typeof session>>) => Promise<void>) => {
      const chrome = await openHeadlessChromeBlock({ width: W, height: H, chrome: input.chrome, software, args: ['--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] })
      try { await work(await session(chrome)) } finally { await chrome.close() }
    }
    const session = async (chrome: HeadlessChromeBlock) => {
    const { cdp, js } = chrome
    let at = 'opening'
    const fault = (raw: string) => {
      const text = raw.split('\n').slice(0, 2).join(' ').replace(/data:[^\s)]{60,}/g, 'data:...').replace(/\s+/g, ' ').slice(0, 220)
      const same = f.errors.find((e) => e.text === text)
      if (same) same.times++; else f.errors.push({ text, at, times: 1 })
    }
      chrome.on('Runtime.exceptionThrown', (p: { exceptionDetails: { text: string; exception?: { description?: string } } }) => fault(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text))
      chrome.on('Runtime.consoleAPICalled', (p: { type: string; args: { value?: unknown; description?: string }[] }) => { if (p.type === 'error') fault(p.args.map((a) => String(a.value ?? a.description ?? '')).join(' ')) })
      const page = () => url.split('#')[0]
      const asked = (u: string) => {
        if (/^(data|blob|about|chrome|devtools):/.test(u) || u.split('#')[0] === page()) return
        const short = u.startsWith('file:') ? `the file ${decodeURIComponent(u).split('/').slice(-2).join('/')}` : u.split('?')[0].slice(0, 120)
        const same = f.network.find((n) => n.url === short)
        if (same) same.times++; else f.network.push({ url: short, times: 1, own: !!own && u.startsWith(own) })
      }
      chrome.on('Network.requestWillBeSent', (p: { request: { url: string } }) => asked(p.request.url))
      const scripts = new Map<string, string>()
      chrome.on('Network.requestWillBeSent', (p: { requestId: string; type?: string; request: { url: string } }) => { if (p.type === 'Script') scripts.set(p.requestId, p.request.url.split('?')[0].slice(0, 120)) })
      chrome.on('Network.loadingFailed', (p: { requestId: string; canceled?: boolean }) => {
        const u = scripts.get(p.requestId)
        if (u && !p.canceled && !f.missing?.includes(u)) (f.missing ??= []).push(u)
      })
      chrome.on('Network.webSocketCreated', (p: { url: string }) => asked(p.url.replace(/^ws/, 'http')))
      await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable')
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: DRAWING_WATCH_GPU_SCRIPT_BLOCK })
      // a finished file has to work with no network, so it is opened with none
      if (!served) await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
      await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false })
      const media = (theme: string, calm: boolean) => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] })
      const open = async (hash: string) => {
        await cdp('Page.navigate', { url: 'about:blank' })
        const all = [hash, extra].filter(Boolean).join('&')
        await cdp('Page.navigate', { url: `${page()}${all ? `#${all}` : ''}` })
        const t = Date.now()
        while (Date.now() - t < 30000) { if (await js('location.href !== "about:blank" && document.readyState === "complete"').catch(() => false)) break; await sleep(60) }
        await js('Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]).then(() => new Promise((r) => setTimeout(r, 300)))').catch((e: Error) => fault(e.message))
        // a page that loads its scene or starts its renderer late has not named its moments yet
        for (let i = 0; i < 12 && !(await js('!!window.drawing || !!document.querySelector("canvas,svg")')); i++) await sleep(250)
        // the kit's own question to a live source (kit.answers): said once in the report, not listed as the page's
        for (const u of await js<string[]>('[...(window.__drawingLiveSources ?? [])]').catch(() => [] as string[])) liveSources.add(u)
      }
      type Clip = { x: number; y: number; width: number; height: number }
      const shoot = async (clip: Clip | null, scale: number, format = 'png') => {
        const box = clip ?? { x: 0, y: await js<number>('scrollY'), width: W, height: H }
        // only for a stage larger than the window, because it makes the page lay itself out again
        const y = await js<number>('scrollY'), beyond = box.width > W || box.height > H || box.y < y - 1 || box.y + box.height > y + H + 1
        const part = async (y0: number, h: number) => Buffer.from((await cdp<{ data: string }>('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 86 } : {}), clip: { x: box.x, y: y0, width: box.width, height: h, scale }, captureBeyondViewport: beyond })).data, 'base64')
        // a large detailed picture is taken in bands: the command line's runtime drops a message of many megabytes from Chrome and never says so
        const band = Math.ceil(240 / scale)
        if (format !== 'png' || box.height <= band) return part(box.y, box.height)
        const bands: Buffer[] = []
        for (let y0 = 0; y0 < box.height; y0 += band) bands.push(await part(box.y + y0, Math.min(band, box.height - y0)))
        return Buffer.from(stackPngsBlock(bands.map((b) => readPngBlock(b))))
      }
      /** Wait until the picture stops changing; a drawing that always moves gets a short while. True if it did stop. */
      const settle = async (clip: Clip | null) => {
        await sleep(180)
        let before = await shoot(clip, 0.12)
        for (let i = 0; i < 7; i++) { await sleep(120); const now = await shoot(clip, 0.12); if (now.equals(before)) return true; before = now }
        return false
      }
      const has = (what: string) => js<boolean>(`!!(window.drawing && ${what})`)
      const stageOf = async (): Promise<Clip | null> => {
        const s = await js<(Clip & { top: number }) | null>(DRAWING_STAGE_SCRIPT_BLOCK)
        if (s && (s.top < 0 || s.top + s.height > H)) { await js(`scrollBy(0, ${s.top} - Math.max(0, (innerHeight - ${s.height}) / 2))`); await sleep(120) }
        return s && { x: s.x, y: s.y, width: s.width, height: s.height }
      }
      const take = async (label: string, theme: 'light' | 'dark', n: number) => {
        at = `${label}, ${theme}`
        const stage = await stageOf(), still = await settle(stage)
        const file = path.join(folder, `${theme}-${String(n).padStart(2, '0')}.png`)
        fs.writeFileSync(file, await shoot(stage && stage.height > H ? stage : null, 1))
        const seen = await js<{ texts: DrawingTextBlock[]; inside: string[]; under: string[] }>(DRAWING_TEXT_SCRIPT_BLOCK)
        // the drawing alone, without the words laid over it
        await js(`(() => { const s = document.createElement('style'); s.id = '__check'; s.textContent = ${JSON.stringify(stage ? '*{visibility:hidden!important}canvas,svg,svg *{visibility:visible!important}' : '')}; document.head.append(s) })()`)
        const bare = await shoot(stage, 0.25)
        await js(`document.getElementById('__check').remove()`)
        f.shots.push({ at: label, theme, file, overlaps: [...overlappingDrawingTextsBlock(seen.texts, seen.inside), ...seen.under], cut: seen.texts.filter((t) => t.cut).map((t) => `"${t.text}"`), blank: drawnShareBlock(readPngBlock(bare)) < DRAWING_BLANK_BELOW_BLOCK })
        return still
      }
      const speedOf = async (label: string, start = '') => {
        at = label
        const ms = await js<number>(`(async () => { ${start}; const t = []; let last = performance.now(); const end = last + 1100; await new Promise((done) => { const f = (now) => { t.push(now - last); last = now; now < end ? requestAnimationFrame(f) : done() }; requestAnimationFrame(f) }); t.sort((a, b) => a - b); return t[Math.floor(t.length * .9)] ?? 0 })()`, 30000)
        if (ms > DRAWING_SLOW_MS_BLOCK) f.slow.push({ at: label, ms: Math.round(ms) })
        f.speed = { ms: Math.max(f.speed?.ms ?? 0, Math.round(ms)) }
      }

      return { cdp, js, fault, media, open, shoot, settle, has, stageOf, take, speedOf, say: (where: string) => { at = where } }
    }

      const presses = input.press?.split(',').map((s) => s.trim()).filter(Boolean) ?? []
      /** Press the button a label means; '' when it was pressed, else why not. */
      const pressing = async (js: <T>(code: string) => Promise<T>, label: string): Promise<string> => {
        const got = await js<{ pressed: boolean; many: string[] }>(drawingPressScriptBlock(label))
        return got.pressed ? '' : got.many.length ? `"${label}" could be any of ${got.many.slice(0, 6).map((m) => `"${m}"`).join(', ')}, so none was pressed; give more of its words` : `there is no button "${label}"`
      }
      await Promise.all((coverOnly ? themes.slice(0, 1) : themes).map((theme) => look(async ({ js, fault, media, open, has, take, say }) => {
        say(`opening, ${theme}`)
        await media(theme, true)
        await open(`theme=${theme}`)
        if (await has('drawing.setTheme')) await js(`drawing.setTheme(${JSON.stringify(theme)})`).catch((e: Error) => fault(e.message))
        const names = (await has('drawing.go')) ? await js<string[]>('[...(drawing.moments ?? [])].map((m, i) => String(m?.name ?? m ?? i + 1))') : []
        f.moments = names.length; f.handshake = names.length > 0; momentNames = names
        if (coverOnly) await take('as it opens', theme, 0)
        else if (names.length) {
          for (const n of wanted ?? names.map((_, i) => i + 1)) {
            if (n > names.length) continue
            // 0: the page before any step, as it opens (a page's own "whole drawing")
            if (n === 0) { say(`as it opens, ${theme}`); await take('as it opens', theme, 0); continue }
            say(`step ${n}, ${theme}`)
            await js(`Promise.resolve(drawing.go(${n})).then(() => 1)`).catch((e: Error) => fault(e.message))
            await take(`step ${n}`, theme, n)
          }
        } else if (wanted) {
          // a page that answers to #step= without naming its steps
          await take('as it opens', theme, 0)
          for (const n of wanted.filter((k) => k > 0)) { await open(`step=${n}&theme=${theme}`); await take(`step ${n}`, theme, n) }
        } else {
          const still = await take('as it opens', theme, 0)
          if (!still) { if (!f.notes.includes('it is always moving, which is not a fault')) f.notes.push('it is always moving, which is not a fault'); await sleep(2500); await take('3 seconds on', theme, 1) }
        }
        if (!names.length && !presses.length && !coverOnly && !wanted && theme === themes[0]) f.unseen = await js<string[]>(DRAWING_BUTTONS_SCRIPT_BLOCK).catch(() => [])
        for (const [i, label] of presses.entries()) {
          say(`${label}, ${theme}`)
          const why = await pressing(js, label)
          if (!why) { await sleep(900); await take(label, theme, 100 + i) } else if (theme === themes[0]) f.notes.push(why)
        }
      })))
      await look(async ({ cdp, js, media, open, stageOf, settle, shoot, speedOf, say }) => {
      // ---- speed, with motion allowed, once
      if (!input.quick && !software && !coverOnly) {
        await media(themes[0] ?? 'light', false)
        await open(`theme=${themes[0] ?? 'light'}`)
        if (f.handshake) for (const n of wanted ?? Array.from({ length: f.moments }, (_, i) => i + 1)) await speedOf(n ? `step ${n}` : 'as it opens', n ? `try { drawing.go(${n}) } catch {}` : '')
        else await speedOf('as it opens')
      }
      f.gpu = await js<string>(`(async () => { if (!window.__checkWebGPU) return ''; const a = await navigator.gpu?.requestAdapter(); return a ? 'drawn with WebGPU' : 'the page asked for WebGPU and this Chrome has none' })()`).catch(() => '')

      // ---- the cover: one moment as a person would see it, without the kit's bar
      if (input.cover) {
        const plan = drawingCoverPlanBlock(input.cover), moving = plan.some((i) => i.kind === 'wait')
        await media('light', !moving)
        const first = plan.find((i) => i.kind === 'step' && !isDrawingOpeningBlock(i.step)), n = first?.kind === 'step' ? Number(first.step) : 0
        let why = ''
        if (first?.kind === 'step' && !f.handshake) {
          // a page that names no steps may still answer to #step=: it counts only if the picture changes
          if (!n) why = `the page names no steps, so it has no step "${first.step}"`
          else {
            await open('theme=light'); const s0 = await stageOf(); await settle(s0)
            const plain = await shoot(s0, 0.12)
            await open(`theme=light&step=${n}`); const s1 = await stageOf(); await settle(s1)
            if ((await shoot(s1, 0.12)).equals(plain)) why = `the page names no steps, and opened at #step=${n} it looks just as it does opened plainly`
          }
        } else await open('theme=light')
        for (const item of plan) {
          if (why) break
          say(`the cover, ${item.kind === 'step' ? `step ${item.step}` : item.kind === 'wait' ? `${item.ms / 1000} seconds` : `pressing ${item.label}`}`)
          if (item.kind === 'wait') await sleep(item.ms)
          else if (item.kind === 'press') {
            for (let k = 0; k < item.times && !why; k++) { why = await pressing(js, item.label); if (!why) await sleep(k + 1 < item.times ? 350 : 900) }
          } else if (isDrawingOpeningBlock(item.step)) {
            // as it opens: the page was just opened and sent to no step
          } else if (f.handshake) {
            const k = Number(item.step), at = k ? k : momentNames.indexOf(item.step) + 1
            if (at < 1 || at > momentNames.length) why = `there is no step "${item.step}"; the page's steps are ${momentNames.map((m, i) => `${i + 1} ${m}`).join(', ')}`
            else await js(`Promise.resolve(drawing.go(${at})).then(() => 1)`)
          } else if (item !== first) why = 'a page that names no steps can be opened at one #step= only'
        }
        if (why) f.notes.unshift(`No cover was written: ${why}. To say where the cover is: a time after it opens (--cover "3s"), buttons pressed in order (--cover "press Next x15"), both (--cover "press Run, 4s"), or a step the page names through window.drawing.`)
        else {
          await js(`(() => { const s = document.createElement('style'); s.textContent = '.kit-bar{display:none!important}'; document.head.append(s) })()`)
          const hide = input.hide?.trim()
          if (hide && hide !== 'all' && hide !== 'stage' && !(await js<boolean>(`(() => { try { return document.querySelectorAll(${JSON.stringify(hide)}).length > 0 } catch { return false } })()`))) f.notes.push(`--hide "${hide}" names nothing in the page (or is not CSS), so nothing was hidden`)
          if (hide === 'stage' && !(await js<boolean>(DRAWING_KEEP_STAGE_SCRIPT_BLOCK).catch(() => false))) f.notes.push('--hide stage found no canvas or svg to keep')
          if (hide) await js(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(drawingHideCssBlock(hide))}; document.head.append(s) })()`).catch(() => undefined)
          const stage = await stageOf()
          if (!moving) await settle(stage)
          let box = stage ?? { x: 0, y: 0, width: W, height: H }
          // the drawing only: the kit records which bands of its stage are covered (its bar, the page's walls)
          const free = (await js<string | null>(`document.querySelector('[data-drawing-stage]')?.dataset.drawingFree ?? null`).catch(() => null))?.split(' ').map(Number)
          if (stage && free?.length === 4 && free.every((n) => n >= 0)) {
            const [top, right, foot, left] = free, cut = { x: box.x + left, y: box.y + top, width: box.width - left - right, height: box.height - top - foot }
            if (cut.width >= box.width * 0.3 && cut.height >= box.height * 0.3) box = cut
          } else if (stage && !hide) f.notes.push('the cover is the largest picture with whatever the page lays over it; --hide stage leaves only that picture, --hide all every canvas and svg, --hide "<selectors>" leaves out just those')
          fs.writeFileSync(path.join(coverTo, 'cover.jpg'), await shoot(box, 600 / box.width, 'jpeg'))
          fs.writeFileSync(path.join(coverTo, 'cover.json'), JSON.stringify({ title: (await js<string>('document.title').catch(() => '')).trim().slice(0, 200) }) + '\n')   // the shelf shows it over the map's line
          f.notes.push(`cover: ${path.join(coverTo, 'cover.jpg')}`)
        }
      }

      // ---- one sheet with all of them
      say('the contact sheet')
      const order = [...new Set(f.shots.map((s) => s.at))].flatMap((a) => f.shots.filter((s) => s.at === a).sort((x, y) => themes.indexOf(x.theme) - themes.indexOf(y.theme))), columns = Math.min(order.length, order.length > 8 ? 6 : themes.length * 2)
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
      const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:12px;background:#888;display:grid;grid-template-columns:repeat(${columns},460px);gap:10px;width:max-content;font:600 15px system-ui}figure{margin:0;background:#fff}img{display:block;width:460px}figcaption{padding:3px 8px}</style>${order.map((s) => `<figure><img src="${path.basename(s.file)}"><figcaption>${esc(s.at)}, ${s.theme}</figcaption></figure>`).join('')}`
      fs.writeFileSync(path.join(folder, 'sheet.html'), html)
      const seen = { network: f.network.length, errors: f.errors.length }
      await cdp('Page.navigate', { url: pathToFileURL(path.join(folder, 'sheet.html')).href })
      for (let i = 0; i < 100 && !(await js('document.readyState === "complete" && [...document.images].every((i) => i.complete)').catch(() => false)); i++) await sleep(60)
      const size = await js<{ w: number; h: number }>('({ w: document.body.scrollWidth, h: document.body.scrollHeight })')
      fs.writeFileSync(f.sheet, await shoot({ x: 0, y: 0, width: size.w, height: size.h }, 0.5))
      f.network.length = seen.network; f.errors.length = seen.errors
      fs.rmSync(path.join(folder, 'sheet.html'))
      })
    if (liveSources.size) {
      // the source's address and anything under it (a page's own ready() may ask /api/labels there)
      const asked = [...liveSources].map((u) => u.split('?')[0].slice(0, 120)), probed = f.network.filter((n) => asked.some((u) => n.url.startsWith(u)))
      if (probed.length) f.network = f.network.filter((n) => !probed.includes(n))
      f.notes.push(`kit.answers asked ${probed.length ? probed.map((n) => n.url).join(', ') : asked.join(', ')} whether its live source is running; that is the question live answers need, not a fault`)
    }
    return { path: f.sheet, report: drawingReportBlock(f) }
  }

  return { create, build, check, adopt, ...createDrawingComponentToolsBlock(find, kitSource) }
}
