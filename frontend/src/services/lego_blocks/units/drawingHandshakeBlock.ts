// What the app and a drawing say to each other. A drawing is an untrusted
// vault page (SECURITY.md, "Vault HTML pages"): everything it sends is data,
// checked field by field, and only a step and short names are kept. The app
// sends a theme from a fixed list and a whole number, and nothing else. The
// page offers `window.drawing = { moments, now, go, setTheme }`; the kit
// (drawingKitBlock) fills it in, and a page may write it by hand. A page that
// offers nothing is shown as it always was.

export type DrawingThemeBlock = 'light' | 'dark'
export interface DrawingMomentReportBlock {
  /** The moment on now, from 1; 0 when between them. */
  now: number
  /** Their names, cut short, at most MAX_MOMENTS. */
  moments: string[]
}

const MAX_MOMENTS = 200
const MAX_NAME = 80
const MAX_REPORT = 32_000
const MAX_STEP = 9999

/** A page that may answer: the kit, or a handshake written by hand. Others open exactly as before. */
export function pageSpeaksDrawingBlock(html: string): boolean {
  return /\bwindow\.drawing\b|\bkit\.drawing\s*\(/.test(html)
}

export const isDrawingStepBlock = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_STEP

/** The address fragment a page opens with: `#step=3&theme=dark`, which pages without the handshake can read too. */
export function drawingStartHashBlock(o: { step?: number | null; theme?: DrawingThemeBlock }): string {
  const parts: string[] = []
  if (isDrawingStepBlock(o.step)) parts.push(`step=${o.step}`)
  if (o.theme === 'light' || o.theme === 'dark') parts.push(`theme=${o.theme}`)
  return parts.length ? `#${parts.join('&')}` : ''
}

/** Read what a page reported. Anything not exactly as expected is dropped whole. */
export function parseDrawingReportBlock(raw: unknown): DrawingMomentReportBlock | null {
  if (typeof raw !== 'string' || raw.length > MAX_REPORT) return null
  let value: unknown
  try { value = JSON.parse(raw) } catch { return null }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { now, moments } = value as { now?: unknown; moments?: unknown }
  if (!(now === 0 || isDrawingStepBlock(now))) return null
  if (!Array.isArray(moments) || moments.length > MAX_MOMENTS || !moments.every((m) => typeof m === 'string')) return null
  if ((now as number) > moments.length) return null
  // names are shown as text, never as markup; control characters go
  // eslint-disable-next-line no-control-regex
  return { now: now as number, moments: moments.map((m: string) => m.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_NAME)) }
}

/**
 * Run in the page: wait until what it reports differs from `last`, then return
 * it as one JSON string. It waits on the page's own events, with no timer:
 * the kit's `drawing-moment`, and a changed address.
 */
export function drawingWaitScriptBlock(last: string): string {
  return `new Promise((done) => {
  const read = () => { try { const d = window.drawing; if (!d) return ''; const m = Array.isArray(d.moments) ? d.moments.slice(0, ${MAX_MOMENTS}).map((x) => String((x && x.name) ?? x).slice(0, ${MAX_NAME})) : []; return JSON.stringify({ now: Number(d.now) || 0, moments: m }) } catch { return '' } }
  const check = () => { const now = read(); if (now && now !== ${JSON.stringify(last)}) { removeEventListener('drawing-moment', check); removeEventListener('hashchange', check); done(now) } }
  addEventListener('drawing-moment', check); addEventListener('hashchange', check)
  check()
})`
}

/** Run in the page: one theme and one step, both checked here, never text from elsewhere. */
export function drawingCommandScriptBlock(o: { theme?: DrawingThemeBlock; step?: number | null }): string | null {
  const calls: string[] = []
  if (o.theme === 'light' || o.theme === 'dark') calls.push(`d.setTheme?.(${JSON.stringify(o.theme)})`)
  if (isDrawingStepBlock(o.step)) calls.push(`if (Number(d.now) !== ${o.step}) d.go?.(${o.step})`)
  return calls.length ? `(() => { const d = window.drawing; if (!d) return; try { ${calls.join('; ')} } catch {} })()` : null
}

/** What a sandboxed frame posts: the same report, marked so other messages can be told apart. */
export const DRAWING_FRAME_MESSAGE_BLOCK = 'thinking-space-drawing'

/**
 * Put in a page shown in a sandboxed frame (web and iPad), where the app cannot
 * reach into it: it passes the same commands in and the same report out by
 * postMessage. The page's file is not changed; this goes into the copy shown.
 */
export function withDrawingFrameBridgeBlock(html: string): string {
  const bridge = `<script>(() => {
  const tag = ${JSON.stringify(DRAWING_FRAME_MESSAGE_BLOCK)}
  let last = ''
  const send = () => { try { const d = window.drawing; if (!d) return; const report = JSON.stringify({ now: Number(d.now) || 0, moments: Array.isArray(d.moments) ? d.moments.slice(0, ${MAX_MOMENTS}).map((x) => String((x && x.name) ?? x).slice(0, ${MAX_NAME})) : [] }); if (report !== last) { last = report; parent.postMessage({ tag, report }, '*') } } catch {} }
  addEventListener('drawing-moment', send); addEventListener('hashchange', send); addEventListener('load', () => setTimeout(send, 0))
  addEventListener('message', (e) => { if (e.source !== parent || !e.data || e.data.tag !== tag) return; const d = window.drawing; if (!d) return
    try { if (e.data.theme === 'light' || e.data.theme === 'dark') d.setTheme?.(e.data.theme); const s = e.data.step; if (Number.isInteger(s) && s >= 1 && s <= ${MAX_STEP} && Number(d.now) !== s) d.go?.(s) } catch {} send() })
})()</script>`
  const at = html.search(/<\/body\s*>/i)
  return at < 0 ? html + bridge : html.slice(0, at) + bridge + html.slice(at)
}

/** `[[<page>.html#step-<n>]]` alone on a line: a pointer to one step of a drawing. */
export function parseDrawingStepPointerBlock(line: string): { page: string; step: number } | null {
  const m = /^\s*!?\[\[([^\]|#]+?\.html?)#step-(\d{1,4})(?:\|[^\]]*)?\]\]\s*$/i.exec(line)
  return m && isDrawingStepBlock(+m[2]) ? { page: m[1].trim(), step: +m[2] } : null
}
