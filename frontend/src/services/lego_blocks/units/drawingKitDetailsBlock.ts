// The kit's own details panel: a drawing's details (drawingDetailsBlock) drawn
// inside the page, for when nothing else shows them (the page opened as a file,
// or in the web app's frame). In the desktop app the app shows them in its own
// side panel and says so through `hostDetails(true)`; then this stays away.
//
// The same data, the same rules as the app: the text is Markdown read here into
// elements with textContent (no HTML from it ever reaches the page), and the
// only live links are #step=N and #thing=id. A page not built with the kit gets
// it with `kit.panel()`, reading its own `window.drawing`.

import { drawingDetailLinkBlock, isDrawingThingIdBlock } from './drawingDetailsBlock'

export interface DrawingDetailsHandshake {
  moments?: { name: string; detail?: string }[]
  now?: number
  go?: (moment: number | string) => unknown
  details?: { things?: { id: string; title: string; text: string }[]; sections?: { title: string; text: string }[] }
  shown?: string
  show?: (id: string) => unknown
  hostDetails?: (yes: boolean) => unknown
}

const CSS = `
.kit-details-open{position:fixed;top:12px;right:12px;z-index:30;font:13px/1 system-ui,sans-serif;padding:7px 10px;border-radius:8px;border:1px solid color-mix(in srgb,CanvasText 18%,transparent);background:Canvas;color:CanvasText;cursor:pointer}
.kit-details{position:fixed;top:0;right:0;bottom:0;width:min(360px,90vw);z-index:30;overflow:auto;box-sizing:border-box;padding:16px 18px 28px;background:Canvas;color:CanvasText;border-left:1px solid color-mix(in srgb,CanvasText 14%,transparent);font:14px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
.kit-details[hidden],.kit-details-open[hidden]{display:none}
.kit-details-top{display:flex;justify-content:space-between;gap:8px;font-size:12px;opacity:.7}
.kit-details-top button{border:0;background:none;color:inherit;font-size:18px;line-height:1;cursor:pointer;padding:0 2px}
.kit-details h2{font-size:18px;line-height:1.3;margin:4px 0 8px}
.kit-details h3{font-size:14px;margin:20px 0 6px}
.kit-details p,.kit-details ul,.kit-details ol,.kit-details table{margin:0 0 8px}
.kit-details ul,.kit-details ol{padding-left:18px}
.kit-details table{border-collapse:collapse;font-size:13px;width:100%}
.kit-details td,.kit-details th{border-bottom:1px solid color-mix(in srgb,CanvasText 12%,transparent);padding:4px 6px 4px 0;text-align:left;vertical-align:top}
.kit-details code{font:12px ui-monospace,monospace;background:color-mix(in srgb,CanvasText 8%,transparent);padding:0 3px}
.kit-details a{color:LinkText;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.kit-details .kit-details-back{margin-top:6px;font:12px system-ui,sans-serif;padding:4px 8px;border-radius:6px;border:1px solid color-mix(in srgb,CanvasText 18%,transparent);background:none;color:inherit;cursor:pointer}
`

type Link = (href: string) => { click: () => void; hover?: () => void } | null

/** Inline Markdown: **bold**, *italic*, `code`, [words](#step=3). Text only, through textContent. */
function inline(into: HTMLElement, s: string, link: Link): void {
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g
  let at = 0
  for (const m of s.matchAll(re)) {
    into.append(s.slice(at, m.index)); at = m.index + m[0].length
    if (m[1] || m[2] || m[3]) { const e = document.createElement(m[1] ? 'strong' : 'em'); inline(e, m[1] ?? m[2] ?? m[3], link); into.append(e) }
    else if (m[4]) { const e = document.createElement('code'); e.textContent = m[4]; into.append(e) }
    else {
      const act = link(m[6])
      if (!act) { inline(into, m[5], link); continue }
      const a = document.createElement('a'); a.tabIndex = 0; a.setAttribute('role', 'button'); inline(a, m[5], link)
      a.onclick = (e) => { e.preventDefault(); act.click() }
      a.onkeydown = (e) => { if (e.key === 'Enter') act.click() }
      if (act.hover) { a.onmouseenter = act.hover; a.onfocus = act.hover }
      into.append(a)
    }
  }
  into.append(s.slice(at))
}

/** Block Markdown: paragraphs, # headings, - and 1. lists, | tables |. Raw HTML stays as the words it is. */
export function drawingMarkdownBlock(text: string, link: Link): DocumentFragment {
  const out = document.createDocumentFragment()
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => l.trim())
    if (!lines.length) continue
    const head = /^(#{1,4})\s+(.*)$/.exec(lines[0])
    if (head && lines.length === 1) { const h = document.createElement('h3'); inline(h, head[2], link); out.append(h); continue }
    if (lines.every((l) => /^\s*[-*]\s+/.test(l)) || lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      const list = document.createElement(/^\s*\d/.test(lines[0]) ? 'ol' : 'ul')
      for (const l of lines) { const li = document.createElement('li'); inline(li, l.replace(/^\s*([-*]|\d+[.)])\s+/, ''), link); list.append(li) }
      out.append(list); continue
    }
    if (lines.length >= 2 && lines.every((l) => l.trim().startsWith('|')) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[1])) {
      const table = document.createElement('table'), cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
      lines.forEach((l, i) => { if (i === 1) return; const tr = document.createElement('tr'); for (const c of cells(l)) { const td = document.createElement(i ? 'td' : 'th'); inline(td, c, link); tr.append(td) } table.append(tr) })
      out.append(table); continue
    }
    const p = document.createElement('p'); inline(p, lines.join(' '), link); out.append(p)
  }
  return out
}

/**
 * Draw `h`'s details in a panel at the right of the page, closed until a thing
 * is tapped or its button pressed. `onRoom(width)` is told the room it takes
 * (0 when closed), so the drawing can be fitted beside it; pages get it as the
 * CSS variable --drawing-panel too.
 */
export function createDrawingDetailsPanelBlock(h: DrawingDetailsHandshake, o: { onRoom?: (width: number) => void } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.prepend(style)
  const open = document.createElement('button'); open.type = 'button'; open.className = 'kit-details-open'; open.textContent = 'Details'
  const panel = document.createElement('aside'); panel.className = 'kit-details'; panel.hidden = true; panel.setAttribute('aria-label', 'Details of the drawing')
  document.body.append(open, panel)
  let hosted = false, thing = '', isOpen = false
  const has = () => !!(h.details?.things?.length || h.details?.sections?.length || h.moments?.some((m) => m.detail))
  const room = () => { const w = isOpen ? panel.offsetWidth : 0; document.documentElement.style.setProperty('--drawing-panel', `${w}px`); o.onRoom?.(w) }
  const link: Link = (href) => {
    const l = drawingDetailLinkBlock(href, { steps: h.moments?.length ?? 0, things: h.details?.things ?? [] })
    if (!l) return null
    return l.kind === 'step' ? { click: () => { thing = ''; void h.go?.(l.step); paint() } } : { click: () => focus(l.id), hover: () => void h.show?.(l.id) }
  }
  const paint = () => {
    open.hidden = hosted || isOpen || !has(); panel.hidden = hosted || !isOpen
    if (panel.hidden) return
    const now = Number(h.now) || 0, moments = h.moments ?? [], shown = h.details?.things?.find((t) => t.id === thing)
    const top = document.createElement('div'); top.className = 'kit-details-top'
    const meta = document.createElement('span'); meta.textContent = shown ? 'In the drawing' : now ? `Step ${now} of ${moments.length}` : 'The drawing'
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Close the details'); x.onclick = () => setOpen(false)
    top.append(meta, x)
    const title = document.createElement('h2'); title.textContent = shown ? shown.title : now ? (moments[now - 1]?.name ?? '').replace(/^\d+\.\s*/, '') : ''
    const parts: Node[] = [top]
    if (title.textContent) parts.push(title)
    const body = shown ? shown.text : now ? moments[now - 1]?.detail ?? '' : ''
    if (body) parts.push(drawingMarkdownBlock(body, link))
    if (shown && now) { const back = document.createElement('button'); back.type = 'button'; back.className = 'kit-details-back'; back.textContent = `Back to step ${now}`; back.onclick = () => focus(''); parts.push(back) }
    for (const s of h.details?.sections ?? []) { const t = document.createElement('h3'); t.textContent = s.title; parts.push(t, drawingMarkdownBlock(s.text, link)) }
    panel.replaceChildren(...parts)
  }
  const setOpen = (yes: boolean) => { isOpen = yes; paint(); room() }
  const focus = (id: string) => { thing = isDrawingThingIdBlock(id) ? id : ''; if (thing) void h.show?.(thing); setOpen(true) }
  open.onclick = () => setOpen(true)
  addEventListener('drawing-moment', () => { thing = ''; paint() })
  addEventListener('drawing-detail', () => { if (h.shown && h.shown !== thing) focus(h.shown); else paint() })
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen && !hosted) setOpen(false) })
  paint()
  return {
    /** The app shows the details itself: this panel and its button stay away. */
    host(yes: boolean) { hosted = !!yes; if (hosted) isOpen = false; paint(); room() },
    /** Open on a thing, or on the step with ''. */
    focus,
    refresh: paint,
    get open() { return isOpen && !hosted },
    el: panel,
  }
}
