// `thinkspc drawing check`: opens a page in a Chrome of its own, looks at every step in light and
// dark, and writes the pictures, the cover and the report. What counts as a fault is drawingCheckBlock (pure).

import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { DrawingCheckInput, DrawingToolResult } from '../units/drawingCapabilityBlock'
import {
  DRAWING_BLANK_BELOW_BLOCK, DRAWING_SLOW_MS_BLOCK, DRAWING_STAGE_SCRIPT_BLOCK, DRAWING_TEXT_SCRIPT_BLOCK,
  DRAWING_BUTTONS_SCRIPT_BLOCK, DRAWING_WATCH_GPU_SCRIPT_BLOCK, DRAWING_KEEP_STAGE_SCRIPT_BLOCK, drawingCoverPlanBlock, drawingHideCssBlock, drawingPressScriptBlock, drawingStepsBlock, isDrawingOpeningBlock, drawingReportBlock, drawnShareBlock, stackPngsBlock, overlappingDrawingTextsBlock, readPngBlock, type DrawingCheckFindings, type DrawingTextBlock,
} from '../units/drawingCheckBlock'
import { DRAWING_PARTS_FOLDER_BLOCK, isFileBlock, isFolderBlock, type FoundDrawingBlock } from '../units/drawingFilesBlock'
import type { DrawingPackResult } from '../units/drawingPackBlock'
import { ChromePictureStalledError, openHeadlessChromeBlock, type HeadlessChromeBlock } from './headlessChromeBlock'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Theme = 'light' | 'dark'

/** Where a drawing's source is, and its packed page. */
interface DrawingSources {
  vaultRoot: string
  find: (name: string, inside?: string) => FoundDrawingBlock
  pack: (drawing: FoundDrawingBlock) => Promise<DrawingPackResult>
}

/** The page looked at, and everything found out about it so far. */
interface Look {
  url: string
  /** What goes after the # on every opening. */
  extra: string
  W: number
  H: number
  /** Where the pictures go, and where the cover does. */
  folder: string
  coverTo: string
  f: DrawingCheckFindings
  /** The steps the page names. */
  momentNames: string[]
  /** What the kit asked for live answers (kit.answers). */
  liveSources: Set<string>
}

/** What to look at: a drawing by name, a page by path, or an address. */
async function drawingToLookAt({ vaultRoot, find, pack }: DrawingSources, input: DrawingCheckInput) {
  // an address may say where to look: page.html#step=16 (and anything else after the # goes to the page on every opening)
  const cut = input.name.indexOf('#'), said = new URLSearchParams(cut >= 0 ? input.name.slice(cut + 1) : '')
  const bare = cut >= 0 ? input.name.slice(0, cut) : input.name, given = /^file:\/\//i.test(bare) ? fileURLToPath(bare) : bare
  const saidStep = said.get('step'); said.delete('step'); said.delete('theme')
  const extra = said.toString()
  const notes: string[] = []
  const asFile = [path.resolve(given), path.join(vaultRoot, given)].find((p) => /\.html?$/i.test(given) && isFileBlock(p))
  let url: string, name: string, coverTo: string
  const folderFor = (n: string) => path.resolve(input.out ?? path.join(os.tmpdir(), 'thinking-space-drawings', n))
  let folder: string
  if (/^https?:\/\//i.test(given)) { url = given; name = new URL(given).host.replace(/[^\w.-]+/g, '-'); folder = folderFor(name); coverTo = folder }
  else if (asFile) { url = pathToFileURL(asFile).href; name = path.basename(asFile).replace(/\.html?$/i, ''); folder = folderFor(name); const own = path.join(path.dirname(path.dirname(asFile)), DRAWING_PARTS_FOLDER_BLOCK, name); coverTo = isFolderBlock(own) ? own : path.dirname(asFile) }
  else {
    const d = find(given, input.in), got = await pack(d)
    name = d.name; folder = folderFor(name); coverTo = d.folder
    notes.push(...got.notes)
    fs.mkdirSync(folder, { recursive: true })
    fs.writeFileSync(path.join(folder, `${name}.html`), got.html)
    url = pathToFileURL(path.join(folder, `${name}.html`)).href
  }
  return { url, extra, saidStep, name, folder, coverTo, notes }
}

type PageSession = Awaited<ReturnType<typeof openDrawingPage>>

/** One Chrome opened on the page, and how to look at it there. */
async function openDrawingPage(chrome: HeadlessChromeBlock, { url, extra, W, H, folder, f, liveSources }: Look) {
  const served = /^https?:/.test(url), own = served ? new URL(url).origin : ''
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

/** Press the button a label means; '' when it was pressed, else why not. */
async function pressing(js: PageSession['js'], label: string): Promise<string> {
  const got = await js<{ pressed: boolean; many: string[] }>(drawingPressScriptBlock(label))
  return got.pressed ? '' : got.many.length ? `"${label}" could be any of ${got.many.slice(0, 6).map((m) => `"${m}"`).join(', ')}, so none was pressed; give more of its words` : `there is no button "${label}"`
}

/** Every step asked for, in one theme, and the page after each button in `presses`. `wanted` is null for every step the page has. */
async function lookThroughSteps({ js, fault, media, open, has, take, say }: PageSession, look: Look, { theme, isFirst, wanted, presses, coverOnly }: {
  theme: Theme
  isFirst: boolean
  wanted: number[] | null
  presses: string[]
  coverOnly: boolean
}) {
  const { f } = look
  say(`opening, ${theme}`)
  await media(theme, true)
  await open(`theme=${theme}`)
  if (await has('drawing.setTheme')) await js(`drawing.setTheme(${JSON.stringify(theme)})`).catch((e: Error) => fault(e.message))
  const names = (await has('drawing.go')) ? await js<string[]>('[...(drawing.moments ?? [])].map((m, i) => String(m?.name ?? m ?? i + 1))') : []
  f.moments = names.length; f.handshake = names.length > 0; look.momentNames = names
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
  if (!names.length && !presses.length && !coverOnly && !wanted && isFirst) f.unseen = await js<string[]>(DRAWING_BUTTONS_SCRIPT_BLOCK).catch(() => [])
  for (const [i, label] of presses.entries()) {
    say(`${label}, ${theme}`)
    const why = await pressing(js, label)
    if (!why) { await sleep(900); await take(label, theme, 100 + i) } else if (isFirst) f.notes.push(why)
  }
}

/** The cover: one moment as a person would see it, without the kit's bar. */
async function writeCover({ js, media, open, stageOf, settle, shoot, say }: PageSession, { f, W, H, coverTo, momentNames }: Look, asked: string, hideAsked: string | undefined) {
  const plan = drawingCoverPlanBlock(asked), moving = plan.some((i) => i.kind === 'wait')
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
    const hide = hideAsked?.trim()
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

/** One sheet with all the pictures. */
async function writeSheet({ cdp, js, shoot, say }: PageSession, { f, folder }: Look, themes: Theme[]) {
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
}

async function inspect(sources: DrawingSources, input: DrawingCheckInput, software: boolean): Promise<DrawingToolResult> {
  const { url, extra, saidStep, name, folder, coverTo, notes } = await drawingToLookAt(sources, input)
  if (software) notes.unshift('Chrome gave no pictures with the graphics chip (a sleeping display can do that), so this was drawn in software; speed was not measured')
  fs.mkdirSync(folder, { recursive: true })
  for (const f of fs.readdirSync(folder)) if (/^(light|dark)-.*\.png$|^sheet\.(png|html)$/.test(f)) fs.rmSync(path.join(folder, f))
  const [W, H] = (input.size ?? '1400,900').split(/[,x]/).map(Number)
  if (!(W > 100 && H > 100 && W < 6000 && H < 6000)) throw new Error('--size is width,height in pixels, like 1400,900')
  const themes = (input.themes ?? 'light,dark').split(',').map((t) => t.trim()).filter((t): t is 'light' | 'dark' => t === 'light' || t === 'dark')
  const asked = drawingStepsBlock(input.steps ?? saidStep)
  // a cover alone needs no picture of every step: one look at the page, then the cover (--steps all for the full run)
  const coverOnly = !!input.cover && asked === null && !input.press
  const wanted = coverOnly ? [] : asked === 'all' ? null : asked

  const f: DrawingCheckFindings = { name, size: `${W} x ${H}`, folder, sheet: path.join(folder, 'sheet.png'), moments: 0, handshake: false, stepsAsked: (Array.isArray(asked) && asked.some((n) => n > 0)) || (!!input.cover && !drawingCoverPlanBlock(input.cover).every((i) => i.kind !== 'step' || isDrawingOpeningBlock(i.step))), shots: [], errors: [], network: [], slow: [], speed: null, notes, gpu: '' }
  const look: Look = { url, extra, W, H, folder, coverTo, f, momentNames: [], liveSources: new Set() }
  /** Light and dark are looked at side by side, each in a Chrome of its own. */
  const inChrome = async (work: (page: PageSession) => Promise<void>) => {
    const chrome = await openHeadlessChromeBlock({ width: W, height: H, chrome: input.chrome, software, args: ['--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] })
    try { await work(await openDrawingPage(chrome, look)) } finally { await chrome.close() }
  }

  const presses = input.press?.split(',').map((s) => s.trim()).filter(Boolean) ?? []
  await Promise.all((coverOnly ? themes.slice(0, 1) : themes).map((theme) => inChrome((page) => lookThroughSteps(page, look, { theme, isFirst: theme === themes[0], wanted, presses, coverOnly }))))
  await inChrome(async (page) => {
    const { js, media, open, speedOf } = page
    // ---- speed, with motion allowed, once
    if (!input.quick && !software && !coverOnly) {
      await media(themes[0] ?? 'light', false)
      await open(`theme=${themes[0] ?? 'light'}`)
      if (f.handshake) for (const n of wanted ?? Array.from({ length: f.moments }, (_, i) => i + 1)) await speedOf(n ? `step ${n}` : 'as it opens', n ? `try { drawing.go(${n}) } catch {}` : '')
      else await speedOf('as it opens')
    }
    f.gpu = await js<string>(`(async () => { if (!window.__checkWebGPU) return ''; const a = await navigator.gpu?.requestAdapter(); return a ? 'drawn with WebGPU' : 'the page asked for WebGPU and this Chrome has none' })()`).catch(() => '')
    if (input.cover) await writeCover(page, look, input.cover, input.hide)
    await writeSheet(page, look, themes)
  })
  if (look.liveSources.size) {
    // the source's address and anything under it (a page's own ready() may ask /api/labels there)
    const asked = [...look.liveSources].map((u) => u.split('?')[0].slice(0, 120)), probed = f.network.filter((n) => asked.some((u) => n.url.startsWith(u)))
    if (probed.length) f.network = f.network.filter((n) => !probed.includes(n))
    f.notes.push(`kit.answers asked ${probed.length ? probed.map((n) => n.url).join(', ') : asked.join(', ')} whether its live source is running; that is the question live answers need, not a fault`)
  }
  return { path: f.sheet, report: drawingReportBlock(f) }
}

/** Look at a drawing and say what is wrong with it. A Chrome that gives no pictures is asked once more, drawing in software. */
export async function checkDrawingBlock(sources: DrawingSources, input: DrawingCheckInput): Promise<DrawingToolResult> {
  try { return await inspect(sources, input, false) } catch (e) {
    if (!(e instanceof ChromePictureStalledError)) throw e
    return inspect(sources, input, true)
  }
}
