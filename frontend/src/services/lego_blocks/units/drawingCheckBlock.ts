// `thinkspc drawing check`, the half with no browser in it: reading a picture,
// deciding what counts as a fault, and saying it briefly. The scripts below
// run inside the page under check and must suit any page, not only one made
// with the kit.

import { crc32, deflateSync, inflateSync } from 'node:zlib'

export interface DrawingTextLineBlock { x0: number; y0: number; x1: number; y1: number }
export interface DrawingTextBlock { text: string; lines: DrawingTextLineBlock[]; cut: boolean }

export interface DrawingShotBlock {
  /** "step 4", "Structure", "as it opens". */
  at: string
  theme: 'light' | 'dark'
  file: string
  overlaps: string[]
  cut: string[]
  blank: boolean
}
export interface DrawingCheckFindings {
  name: string
  size: string
  folder: string
  sheet: string
  moments: number
  handshake: boolean
  /** A step was asked for (by --steps, the address or --cover), so the page's moments matter to the report. */
  stepsAsked?: boolean
  shots: DrawingShotBlock[]
  errors: { text: string; at: string; times: number }[]
  /** Addresses asked for, with how often. */
  network: { url: string; times: number; own: boolean }[]
  /** Scripts that never arrived: what the page draws with them is missing. */
  missing?: string[]
  /** On a page that names no moments: its buttons, when none was pressed. Views behind them were not looked at. */
  unseen?: string[]
  slow: { at: string; ms: number }[]
  speed: { ms: number } | null
  notes: string[]
  gpu: string
}

/** Everything in view that is text and stands over the drawing, line by line. */
export const DRAWING_TEXT_SCRIPT_BLOCK = `(() => {
  const big = [...document.querySelectorAll('canvas,svg')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width * r.height > innerWidth * innerHeight * .15 && e.checkVisibility()).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)[0]
  const s = big ? big[1] : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), found = new Map()
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim()) continue
    let e = n.parentElement
    if (!e || e.closest('script,style,noscript,option,title,textarea') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) continue
    while (e.parentElement && /^inline$|^contents$/.test(getComputedStyle(e).display) && !(e instanceof SVGElement)) e = e.parentElement
    const range = document.createRange(); range.selectNodeContents(n)
    let clip = { x0: s.left, y0: s.top, x1: s.right, y1: s.bottom }, scrolls = false
    for (let p = e; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/hidden|clip|auto|scroll/.test(o.overflow)) { const r = p.getBoundingClientRect(); if (/auto|scroll/.test(o.overflow) || o.textOverflow === 'ellipsis') scrolls = true; clip = { x0: Math.max(clip.x0, r.left), y0: Math.max(clip.y0, r.top), x1: Math.min(clip.x1, r.right), y1: Math.min(clip.y1, r.bottom) } } }
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue
      const x0 = Math.max(r.left, clip.x0), y0 = Math.max(r.top, clip.y0), x1 = Math.min(r.right, clip.x1), y1 = Math.min(r.bottom, clip.y1)
      if (x1 - x0 < 1 || y1 - y0 < 1) continue
      const cut = !scrolls && (r.left < s.left - 3 || r.right > s.right + 3) && getComputedStyle(e).position === 'absolute'
      const t = found.get(e) ?? found.set(e, { text: '', lines: [], cut: false }).get(e)
      t.lines.push({ x0, y0, x1, y1 }); t.cut ||= cut
      if (!t.text.includes(n.data.trim())) t.text = (t.text + ' ' + n.data.trim()).trim()
    }
  }
  const list = [...found], inside = []
  list.forEach(([a], i) => list.forEach(([b], j) => { if (i < j && (a.contains(b) || b.contains(a))) inside.push(i + ',' + j) }))
  // words under another thing's box: a label's own ground hides its neighbour although their letters never meet
  const solid = (e) => { const c = getComputedStyle(e).backgroundColor, m = /[\\d.]+(?=\\)$)/.exec(c), slash = /[,/]/.test(c) && (c.split(',').length === 4 || c.includes('/')); return slash ? +m[0] > .3 : c !== 'transparent' }
  const grounds = new Set()
  for (const [e] of list) for (let p = e; p && p !== document.body; p = p.parentElement) if (solid(p) && /absolute|fixed/.test(getComputedStyle(p).position)) grounds.add(p)
  const above = (g, e) => {
    let top = g, low = e
    while (top.parentElement && !top.parentElement.contains(e)) top = top.parentElement
    while (low.parentElement && !low.parentElement.contains(g)) low = low.parentElement
    const z = (x) => parseInt(getComputedStyle(x).zIndex) || 0
    return z(top) !== z(low) ? z(top) > z(low) : !!(low.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING)
  }
  const under = []
  for (const g of grounds) { const b = g.getBoundingClientRect(); for (const [e, t] of list) {
    if (g.contains(e) || !t.lines.some((l) => Math.min(l.x1, b.right) - Math.max(l.x0, b.left) > 3 && Math.min(l.y1, b.bottom) - Math.max(l.y0, b.top) > (l.y1 - l.y0) * .3) || !above(g, e)) continue
    under.push('"' + t.text.slice(0, 40) + '" is partly under "' + g.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + '"')
  } }
  return { under, texts: list.map(([, t]) => ({ ...t, text: t.text.replace(/\\s+/g, ' ').slice(0, 40) })), inside }
})()`

/** The words of the page's buttons that --press could press, each once; none when there is only one. */
export const DRAWING_BUTTONS_SCRIPT_BLOCK = `(() => {
  const all = [...document.querySelectorAll('button,[role=button],[role=tab]')].filter((e) => !e.disabled && !e.closest('.kit-bar') && e.checkVisibility())
  const words = [...new Set(all.map((e) => ((e.innerText || '').trim() || e.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim()).filter((t) => t && t.length < 60 && !t.includes(',')))]
  return words.length > 1 ? words : []
})()`

/** Before the page's own scripts: remember a canvas asked for WebGPU. Asking a canvas afterwards would give it one. */
export const DRAWING_WATCH_GPU_SCRIPT_BLOCK = `(() => {
  const own = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { if (kind === 'webgpu') window.__checkWebGPU = true; return own.call(this, kind, ...rest) }
})()`

/** Where the drawing itself is: the stage the kit marks, else the largest canvas or svg, else the window. */
export const DRAWING_STAGE_SCRIPT_BLOCK = `(() => {
  const kit = document.querySelector('[data-drawing-stage]'), k = kit && kit.getBoundingClientRect()
  if (k && k.width * k.height > 0 && kit.checkVisibility()) return { x: k.left + scrollX, y: k.top + scrollY, width: k.width, height: k.height, top: k.top }
  const all = [...document.querySelectorAll('canvas,svg')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width * r.height > innerWidth * innerHeight * .05 && e.checkVisibility()).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)
  if (!all.length) return null
  const r = all[0][1]
  return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height, top: r.top }
})()`

/**
 * Pairs of texts drawn on each other. A line's box is taller than its letters,
 * so boxes that only touch are not a fault.
 */
export function overlappingDrawingTextsBlock(texts: DrawingTextBlock[], inside: string[] = []): string[] {
  const out: string[] = [], skip = new Set(inside)
  const meets = (a: DrawingTextLineBlock, b: DrawingTextLineBlock) => {
    const low = Math.min(a.y1 - a.y0, b.y1 - b.y0)
    return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > Math.max(2, low * 0.3)
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    if (skip.has(`${i},${j}`)) continue
    if (texts[i].lines.some((a) => texts[j].lines.some((b) => meets(a, b)))) out.push(`"${texts[i].text}" and "${texts[j].text}"`)
  }
  return out
}

export interface DrawingPixelsBlock { width: number; height: number; channels: number; data: Uint8Array }

/** A PNG as Chrome writes it: 8 bits a channel, RGB or RGBA, not interlaced. */
export function readPngBlock(png: Uint8Array): DrawingPixelsBlock {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = v.getUint32(16), height = v.getUint32(20), depth = png[24], kind = png[25]
  if (depth !== 8 || (kind !== 2 && kind !== 6) || png[28]) throw new Error('Not a picture this can read.')
  const parts: Uint8Array[] = []
  for (let at = 8; at < png.length;) { const n = v.getUint32(at); if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + n)); at += n + 12 }
  const raw = inflateSync(Buffer.concat(parts)), channels = kind === 6 ? 4 : 3, row = width * channels, data = new Uint8Array(row * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)], from = y * (row + 1) + 1, to = y * row
    for (let x = 0; x < row; x++) {
      const a = x >= channels ? data[to + x - channels] : 0, b = y ? data[to + x - row] : 0, c = x >= channels && y ? data[to + x - row - channels] : 0
      let add = 0
      if (filter === 1) add = a; else if (filter === 2) add = b; else if (filter === 3) add = (a + b) >> 1
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      data[to + x] = raw[from + x] + add
    }
  }
  return { width, height, channels, data }
}

/** Pictures one above another, as one PNG. */
export function stackPngsBlock(parts: DrawingPixelsBlock[]): Uint8Array {
  const { width, channels } = parts[0], height = parts.reduce((a, p) => a + p.height, 0), row = width * channels
  const raw = Buffer.alloc((row + 1) * height)
  let y = 0
  for (const p of parts) for (let r = 0; r < p.height; r++, y++) raw.set(p.data.subarray(r * row, (r + 1) * row), y * (row + 1) + 1)
  const chunk = (kind: string, body: Buffer) => { const b = Buffer.concat([Buffer.from(kind), body]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(body.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]) }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = channels === 4 ? 6 : 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))])
}

/** The share of a picture that is not its commonest colour. A dark picture with a few faint lights is not empty. */
export function drawnShareBlock(p: DrawingPixelsBlock): number {
  // the outermost pixels are half the page's own border, which is not something drawn
  const edge = Math.min(p.width, p.height) > 40 ? 2 : 0, n = (p.width - 2 * edge) * (p.height - 2 * edge)
  const seen = new Map<number, number>()
  for (let y = edge; y < p.height - edge; y++) for (let x = edge; x < p.width - edge; x++) { const k = (y * p.width + x) * p.channels, c = (p.data[k] << 16) | (p.data[k + 1] << 8) | p.data[k + 2]; seen.set(c, (seen.get(c) ?? 0) + 1) }
  let ground = 0, most = 0
  for (const [c, k] of seen) if (k > most) { most = k; ground = c }
  const r = ground >> 16, g = (ground >> 8) & 255, b = ground & 255
  let off = 0
  for (const [c, k] of seen) if (Math.max(Math.abs((c >> 16) - r), Math.abs(((c >> 8) & 255) - g), Math.abs((c & 255) - b)) > 3) off += k
  return n ? off / n : 0
}
export const DRAWING_BLANK_BELOW_BLOCK = 0.0002
/** Slower than this a frame, and turning the drawing feels heavy. */
export const DRAWING_SLOW_MS_BLOCK = 34

const some = (list: string[], n: number) => (list.length > n ? `${list.slice(0, n).join('; ')}; and ${list.length - n} more` : list.join('; '))

/** The printed report. Short, because a model reads it: one line a fault, the same fault said once. */
export function drawingReportBlock(f: DrawingCheckFindings): string {
  const faults: string[] = [], facts: string[] = []
  const byFault = (pick: (s: DrawingShotBlock) => string[], say: (what: string, where: string) => string) => {
    const at = new Map<string, Set<string>>()
    for (const s of f.shots) for (const x of pick(s)) (at.get(x) ?? at.set(x, new Set()).get(x)!).add(s.at)
    const places = new Map<string, string[]>()
    for (const [x, where] of at) { const k = some([...where], 6); places.set(k, [...(places.get(k) ?? []), x]) }
    for (const [where, what] of places) faults.push(say(some(what, 4), where))
  }
  for (const e of f.errors.slice(0, 6)) faults.push(`script error at ${e.at}${e.times > 1 ? `, ${e.times} times` : ''}: ${e.text}`)
  if (f.errors.length > 6) faults.push(`and ${f.errors.length - 6} other script errors`)
  if (f.missing?.length) faults.push(`the drawing is missing or part missing: with no network, ${f.missing.length > 1 ? 'these scripts' : 'this script'} did not load: ${some(f.missing, 3)}. thinkspc drawing adopt packs them in`)
  byFault((s) => (s.blank ? ['x'] : []), (_, where) => `nothing is drawn on the stage: ${where}`)
  byFault((s) => s.overlaps, (what, where) => `words on each other at ${where}: ${what}`)
  byFault((s) => s.cut, (what, where) => `text cut off by the edge at ${where}: ${what}`)
  for (const s of f.slow) faults.push(`slow at ${s.at}: ${s.ms} ms a frame, about ${Math.round(1000 / s.ms)} a second`)
  const out = f.network.filter((n) => !n.own), own = f.network.filter((n) => n.own)
  // many files from one place are one fact: say the place
  const hosts = new Map<string, number>()
  for (const n of out) { const h = /^[a-z]+:\/\/[^/]+/i.exec(n.url)?.[0] ?? n.url; hosts.set(h, (hosts.get(h) ?? 0) + 1) }
  const asks = [...hosts].map(([h, k]) => (k > 1 ? `${h} (${k} addresses)` : out.find((n) => n.url.startsWith(h))!.url))
  if (out.length) faults.push(`asks the network for ${some(asks, 4)}`)
  if (own.length) facts.push(`asked its own server ${own.reduce((a, n) => a + n.times, 0)} times: ${some(own.map((n) => n.url), 4)}`)
  if (f.speed) facts.push(`speed: ${f.speed.ms} ms a frame at its slowest place`)
  if (!f.handshake && f.stepsAsked) facts.push('the page names no moments (window.drawing), so steps were reached by #step= in its address')
  if (f.gpu) facts.push(f.gpu)
  if (f.unseen?.length) facts.push(`the page names no steps, so only what it opens on was looked at. Its buttons: ${f.unseen.slice(0, 12).join(', ')}${f.unseen.length > 12 ? `, and ${f.unseen.length - 12} more` : ''}. See what they do with --press ${JSON.stringify(f.unseen.slice(0, 3).join(','))}`)
  const themes = [...new Set(f.shots.map((s) => s.theme))]
  return [
    `${f.name}: ${f.moments ? `${f.moments} moments, ` : ''}${f.shots.length} pictures, ${themes.join(' and ')}, ${f.size}`,
    `Look at: ${f.sheet}`,
    `One picture each in ${f.folder}`,
    faults.length ? `Found ${faults.length}:` : 'No faults found.',
    ...faults.map((x) => `- ${x}`),
    ...[...facts, ...f.notes].map((x) => `  ${x}`),
  ].join('\n')
}

export type DrawingCoverItem = { kind: 'step'; step: string } | { kind: 'wait'; ms: number } | { kind: 'press'; label: string; times: number }
/**
 * Where `check --cover` takes its picture, read in order: a step ("4", "Assembly"),
 * a time after opening ("3s", "3 seconds on"), or buttons ("press Next", "press Next x15"),
 * one after another: "press Run, 4s".
 */
export function drawingCoverPlanBlock(said: string): DrawingCoverItem[] {
  return said.split(',').map((x) => x.trim()).filter(Boolean).map((x): DrawingCoverItem => {
    const t = /^(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)(?:\s+on)?$/i.exec(x)
    if (t) return { kind: 'wait', ms: Math.round(Number(t[1]) * 1000) }
    const p = /^press\s+(.+?)(?:\s+x\s*(\d+))?$/i.exec(x)
    if (p) return { kind: 'press', label: p[1], times: Math.max(1, Number(p[2] ?? 1)) }
    return { kind: 'step', step: x }
  })
}

/**
 * The steps `--steps` (or an address's #step=) asks for: "3", "2-5,9", "0" for
 * the page as it opens, before any step; "all" for every step. Null for none given.
 */
export function drawingStepsBlock(said: string | null | undefined): number[] | 'all' | null {
  if (said === null || said === undefined || !said.trim()) return null
  if (said.trim() === 'all') return 'all'
  return said.split(',').flatMap((s) => {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(s)
    if (!m) return []
    const a = Number(m[1]), b = m[2] === undefined ? a : Number(m[2])
    return b >= a ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]
  })
}

/** "0" or "as it opens": the page before any step. */
export const isDrawingOpeningBlock = (step: string) => /^(0|as it opens|opening)$/i.test(step.trim())

export interface DrawingButtonBlock { text: string; aria: string; words: string }
/**
 * Which button `--press "<label>"` means. Its whole text or aria-label first;
 * then its words with a leading or trailing number or badge left off ("2 Set it
 * moving" is "Set it moving"); then the one whose words contain it. Two at the
 * same stage are not guessed between: `many` names them and none is pressed.
 * Self-contained, because check runs it inside the page.
 */
// Written as text, not as a function of this file: the bundler wraps named functions
// (keepNames), and the wrapper does not exist inside the page it runs in.
const PICK_BUTTON_SOURCE = `(label, buttons) => {
  const norm = (t) => (t || '').replace(/\\s+/g, ' ').trim().toLowerCase()
  const bare = (t) => norm(t).replace(/^(\\d+|[•·#]\\S*)[.):]?\\s+/, '').replace(/\\s+(\\d+|\\(\\d+\\))$/, '')
  const want = norm(label)
  if (!want) return null
  const stages = [
    (b) => norm(b.text) === want || norm(b.aria) === want || norm(b.words) === want,
    (b) => bare(b.words) === want || bare(b.aria) === want,
    (b) => norm(b.words).includes(want) || norm(b.aria).includes(want),
  ]
  for (const stage of stages) {
    const hits = []
    buttons.forEach((b, i) => { if (stage(b)) hits.push(i) })
    if (hits.length === 1) return { at: hits[0] }
    if (hits.length > 1) return { many: hits.map((i) => norm(buttons[i].words) || norm(buttons[i].aria)) }
  }
  return null
}`
type Pick = (label: string, buttons: DrawingButtonBlock[]) => { at: number } | { many: string[] } | null
let pick: Pick | null = null
/** The same text, run here (check is Node only; nothing in the app imports this file). */
export function drawingPickButtonBlock(label: string, buttons: DrawingButtonBlock[]): ReturnType<Pick> {
  pick ??= new Function(`return ${PICK_BUTTON_SOURCE}`)() as Pick
  return pick(label, buttons)
}

/** Run in the page: press the button `label` means. Returns what happened. */
export function drawingPressScriptBlock(label: string): string {
  return `(() => { const pick = ${PICK_BUTTON_SOURCE}
  const all = [...document.querySelectorAll('button,a,[role=button],[role=tab],summary')].filter((e) => e.checkVisibility ? e.checkVisibility() : true)
  const words = (e) => { const out = []; const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = walk.nextNode())) out.push(n.data); return out.join(' ') }
  const got = pick(${JSON.stringify(label)}, all.map((e) => ({ text: e.textContent || '', aria: e.getAttribute('aria-label') || '', words: words(e) })))
  if (got && 'at' in got) { all[got.at].click(); return { pressed: true } }
  return { pressed: false, many: got ? got.many : [] } })()`
}

/**
 * The style `--hide` puts on the cover. "all": only canvas and svg stay;
 * "stage": only the drawing's own stage (the kit's, or the largest canvas or
 * svg), which check marks with data-check-keep; else CSS selectors to hide.
 */
export function drawingHideCssBlock(hide: string): string {
  const h = hide.trim()
  if (h === 'all') return '*{visibility:hidden!important}canvas,svg,svg *{visibility:visible!important}'
  if (h === 'stage') return '*{visibility:hidden!important}[data-check-keep],[data-check-keep] *{visibility:visible!important}'
  return `${h}{visibility:hidden!important}`
}

/** Run in the page: mark the stage --hide stage keeps. */
export const DRAWING_KEEP_STAGE_SCRIPT_BLOCK = `(() => {
  const kit = document.querySelector('[data-drawing-stage]')
  const el = kit && kit.checkVisibility() ? (kit.querySelector('canvas') || kit) : [...document.querySelectorAll('canvas,svg')].filter((e) => e.checkVisibility()).map((e) => [e, e.getBoundingClientRect()]).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height).map(([e]) => e)[0]
  if (el) el.setAttribute('data-check-keep', '')
  return !!el
})()`
