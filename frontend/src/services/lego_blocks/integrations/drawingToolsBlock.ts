// `thinkspc drawing new | build | check`. Node only; the command line registers
// it through drawingCapabilityBlock. Packing is drawingPackBlock (pure), what
// counts as a fault is drawingCheckBlock (pure); this is the disk and the
// browser around them. Guide for authors: src/skills/drawings/SKILL.md.

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import { drawingModelCallsBlock, packDrawingBlock, withDrawingAnswersBlock, withDrawingModelsBlock, type DrawingPackResult } from '../units/drawingPackBlock'
import { recordDrawingAnswersBlock } from './drawingRecordBlock'
import type { DrawingModelDataBlock } from '../units/drawingModelBlock'
import { readDiagramTextOrch, resolveDiagramFolderOrch, setDiagramCodeReposBlock } from '@/services/orchestrators/diagramDataSourceOrch'
import { loadModelDiagramOrch, resolveModelOrch } from '@/services/orchestrators/modelDiagramsOrch'
import { createDiskCodeReposBlock, drawingWeightsFromRepoBlock } from './drawingCodeReposBlock'
import type { DrawingBuildInput, DrawingCheckInput, DrawingNewInput, DrawingToolResult, DrawingToolsBlock } from '../units/drawingCapabilityBlock'
import {
  DRAWING_BLANK_BELOW_BLOCK, DRAWING_SLOW_MS_BLOCK, DRAWING_STAGE_SCRIPT_BLOCK, DRAWING_TEXT_SCRIPT_BLOCK,
  drawingReportBlock, drawnShareBlock, stackPngsBlock, overlappingDrawingTextsBlock, readPngBlock, type DrawingCheckFindings, type DrawingTextBlock,
} from '../units/drawingCheckBlock'
import { latestPackageVersionBlock, readPackageFileBlock } from './npmPackageCacheBlock'
import { ChromePictureStalledError, openHeadlessChromeBlock, type HeadlessChromeBlock } from './headlessChromeBlock'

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
    if (html.includes(KIT_FILE) && (newKit || !isFile(kitFile))) { fs.writeFileSync(kitFile, kitSource()); notes.push(`the kit of this thinkspc was put in as ${KIT_FILE}; rebuilds keep it`) }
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
      fs.mkdirSync(away, { recursive: true })
      const file = path.join(away, `${d.name}.html`), part = path.join(away, `.${d.name}.${process.pid}.part`)
      fs.writeFileSync(part, got.html); fs.renameSync(part, file)
      return { path: file, report: [`Built ${file}, with the model inside, outside the vault (a page that carries weights never goes in it)`,
        `${kb(bytes)}: ${got.parts.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((p) => `${p.name} ${kb(p.bytes)}`).join(', ')}`,
        ...got.notes.map((n) => `- ${n}`), ...notes.map((n) => `- ${n}`)].join('\n') }
    }
    got.notes.push(...notes)
    const inVault = !path.relative(vaultRoot, path.resolve(out)).startsWith('..'), over = inVault && bytes > VAULT_LIMIT
    if (over) out = path.join(os.homedir(), 'Downloads')
    const file = path.join(out, `${d.name}.html`)
    fs.mkdirSync(out, { recursive: true })
    const part = path.join(out, `.${d.name}.${process.pid}.part`)
    fs.writeFileSync(part, got.html); fs.renameSync(part, file)
    return { path: file, report: [
      over ? `The page is ${kb(bytes)}, and no file a drawing puts in the vault may be over 20 MB, because the vault syncs to every device. So it was written outside the vault: ${file}\nTo keep it in the vault, carry less: see what takes the room below.` : `Built ${file}`,
      `${kb(bytes)}: ${got.parts.sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((p) => `${p.name} ${kb(p.bytes)}`).join(', ')}`,
      ...got.notes.map((n) => `- ${n}`)].join('\n') }
  }

  const check = async (input: DrawingCheckInput): Promise<DrawingToolResult> => {
    try { return await inspect(input, false) } catch (e) {
      if (!(e instanceof ChromePictureStalledError)) throw e
      return inspect(input, true)
    }
  }

  const inspect = async (input: DrawingCheckInput, software: boolean): Promise<DrawingToolResult> => {
    // ---- what to look at: a drawing by name, a page by path, or an address
    const given = input.name, notes: string[] = software ? ['Chrome gave no pictures with the graphics chip (a sleeping display can do that), so this was drawn in software; speed was not measured'] : []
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
    const wanted = input.steps?.split(',').flatMap((s) => { const [a, b] = s.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a] }).filter((n) => n > 0) ?? null

    const f: DrawingCheckFindings = { name, size: `${W} x ${H}`, folder, sheet: path.join(folder, 'sheet.png'), moments: 0, handshake: false, shots: [], errors: [], network: [], slow: [], speed: null, notes, gpu: '' }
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
      chrome.on('Network.webSocketCreated', (p: { url: string }) => asked(p.url.replace(/^ws/, 'http')))
      await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable')
      // a finished file has to work with no network, so it is opened with none
      if (!served) await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
      await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false })
      const media = (theme: string, calm: boolean) => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] })
      const open = async (hash: string) => {
        await cdp('Page.navigate', { url: 'about:blank' })
        await cdp('Page.navigate', { url: `${page()}${hash ? `#${hash}` : ''}` })
        const t = Date.now()
        while (Date.now() - t < 30000) { if (await js('location.href !== "about:blank" && document.readyState === "complete"').catch(() => false)) break; await sleep(60) }
        await js('Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]).then(() => new Promise((r) => setTimeout(r, 300)))').catch((e: Error) => fault(e.message))
        // a page that loads its scene or starts its renderer late has not named its moments yet
        for (let i = 0; i < 12 && !(await js('!!window.drawing || !!document.querySelector("canvas,svg")')); i++) await sleep(250)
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
      const press = (label: string) => `(() => { const want = ${JSON.stringify(label.toLowerCase())}, b = [...document.querySelectorAll('button,a,[role=button],[role=tab],summary')].find((e) => [e.textContent, e.getAttribute('aria-label')].some((t) => (t ?? '').trim().toLowerCase() === want)); b?.click(); return !!b })()`
      await Promise.all(themes.map((theme) => look(async ({ js, fault, media, open, has, take, say }) => {
        say(`opening, ${theme}`)
        await media(theme, true)
        await open(`theme=${theme}`)
        if (await has('drawing.setTheme')) await js(`drawing.setTheme(${JSON.stringify(theme)})`).catch((e: Error) => fault(e.message))
        const names = (await has('drawing.go')) ? await js<string[]>('[...(drawing.moments ?? [])].map((m, i) => String(m?.name ?? m ?? i + 1))') : []
        f.moments = names.length; f.handshake = names.length > 0
        if (names.length) {
          for (const n of wanted ?? names.map((_, i) => i + 1)) {
            if (n > names.length) continue
            say(`step ${n}, ${theme}`)
            await js(`Promise.resolve(drawing.go(${n})).then(() => 1)`).catch((e: Error) => fault(e.message))
            await take(`step ${n}`, theme, n)
          }
        } else if (wanted) {
          // a page that answers to #step= without naming its steps
          await take('as it opens', theme, 0)
          for (const n of wanted) { await open(`step=${n}&theme=${theme}`); await take(`step ${n}`, theme, n) }
        } else {
          const still = await take('as it opens', theme, 0)
          if (!still) { if (!f.notes.includes('it is always moving, which is not a fault')) f.notes.push('it is always moving, which is not a fault'); await sleep(2500); await take('3 seconds on', theme, 1) }
        }
        for (const [i, label] of presses.entries()) {
          say(`${label}, ${theme}`)
          if (await js<boolean>(press(label))) { await sleep(900); await take(label, theme, 100 + i) } else if (theme === themes[0]) f.notes.push(`there is no button "${label}"`)
        }
      })))
      await look(async ({ cdp, js, media, open, stageOf, settle, shoot, speedOf, say }) => {
      // ---- speed, with motion allowed, once
      if (!input.quick && !software) {
        await media(themes[0] ?? 'light', false)
        await open(`theme=${themes[0] ?? 'light'}`)
        if (f.handshake) for (const n of wanted ?? Array.from({ length: f.moments }, (_, i) => i + 1)) await speedOf(`step ${n}`, `try { drawing.go(${n}) } catch {}`)
        else await speedOf('as it opens')
      }
      f.gpu = await js<string>(`(async () => { const c = [...document.querySelectorAll('canvas')].some((e) => { try { return !!e.getContext('webgpu') } catch { return false } }); if (!c) return ''; const a = await navigator.gpu?.requestAdapter(); return a ? 'drawn with WebGPU' : 'the page asked for WebGPU and this Chrome has none' })()`).catch(() => '')

      // ---- the cover: one moment as a person would see it, without the kit's bar
      if (input.cover) {
        await media('light', true)
        const n = Number(input.cover)
        await open(`theme=light${!f.handshake && n ? `&step=${n}` : ''}`)
        if (f.handshake) await js(`Promise.resolve(drawing.go(${n ? n : JSON.stringify(input.cover)})).then(() => 1)`)
        await js(`(() => { const s = document.createElement('style'); s.textContent = '.kit-bar{display:none!important}'; document.head.append(s) })()`)
        const stage = await stageOf()
        await settle(stage)
        let box = stage ?? { x: 0, y: 0, width: W, height: H }
        // the drawing only: the kit records which bands of its stage are covered (its bar, the page's walls)
        const free = (await js<string | null>(`document.querySelector('[data-drawing-stage]')?.dataset.drawingFree ?? null`).catch(() => null))?.split(' ').map(Number)
        if (stage && free?.length === 4 && free.every((n) => n >= 0)) {
          const [top, right, foot, left] = free, cut = { x: box.x + left, y: box.y + top, width: box.width - left - right, height: box.height - top - foot }
          if (cut.width >= box.width * 0.3 && cut.height >= box.height * 0.3) box = cut
        }
        fs.writeFileSync(path.join(coverTo, 'cover.jpg'), await shoot(box, 600 / box.width, 'jpeg'))
        fs.writeFileSync(path.join(coverTo, 'cover.json'), JSON.stringify({ title: (await js<string>('document.title').catch(() => '')).trim().slice(0, 200) }) + '\n')   // the shelf shows it over the map's line
        f.notes.push(`cover: ${path.join(coverTo, 'cover.jpg')}`)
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
    return { path: f.sheet, report: drawingReportBlock(f) }
  }

  return { create, build, check }
}
