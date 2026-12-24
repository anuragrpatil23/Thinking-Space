// A card's items (headings, formulas, sizes, tables) made into the elements of a mounted diagram.
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el } from './modelDiagramDomBlock'
import type { ModelDiagramCardItemBlock } from './modelDiagramSceneBlock'

export interface ModelDiagramCardLookBlock {
  /** Inside the app each card says what it is (`eyebrow`) before it says anything else. */
  inApp: boolean
  eyebrow?: [string, string]
  /** The step's card in the app: the telling on the left, the formula and sizes beside it. */
  split?: boolean
  /** A card of weights, marked as one. */
  tagged?: boolean
  /** A row that stands for a neuron was clicked. */
  onPickRow?: (row: number) => void
  onOpenModel?: (model: string) => void
}

export function fillModelDiagramCardBlock(into: HTMLElement, items: ModelDiagramCardItemBlock[], look: ModelDiagramCardLookBlock) {
  const { inApp, split = false, tagged = false, eyebrow, onPickRow, onOpenModel } = look
  into.textContent = ''
  if (inApp && eyebrow) { const e = el('div', 'eyebrow'); e.append(el('b', '', eyebrow[0]), el('span', '', eyebrow[1])); into.appendChild(e) }
  let head: HTMLElement | null = null
  const main = split ? el('div', 'main') : into, aside = split ? el('div', 'aside') : into
  if (split) { const cols = el('div', 'cols'); cols.append(main, aside); into.appendChild(cols) }
  const dest = (t: string) => (t === 'h2' || t === 'p' ? main : aside)
  let skipSum = false
  if (tagged) { head = el('div', 'hd'); head.appendChild(el('span', 'tag wt', 'WEIGHTS')); into.appendChild(head) }
  for (const it of items) {
    // the sum written out already has its place in the drawing's corner
    if (split) { if (it.t === 'h3' && it.text === 'The sum, written out') { skipSum = true; continue } if (skipSum && it.t === 'formula') continue; skipSum = false }
    if (it.t === 'link') { if (onOpenModel) { const b = button(it.text, () => onOpenModel(it.model)); b.classList.add('more'); dest('p').appendChild(b) } }
    else if (it.t === 'sizes') { const d = el('div', 'sizes'); for (const l of it.lines) d.appendChild(el('span', '', l)); dest(it.t).appendChild(d) }
    else if (it.t === 'table') {
      const t = el('table', it.cls)
      it.rows.forEach((r, n) => {
        const tr = el('tr', r.on ? 'on' : '')
        const pick = n > 0 ? it.pickRows?.[n - 1] : undefined
        if (pick !== undefined && onPickRow) { tr.classList.add('pickable'); tr.title = 'Show this neuron in the drawing'; tr.addEventListener('click', () => onPickRow(pick)) }
        r.cells.forEach((c, k) => { const td = el(n === 0 ? 'th' : 'td', '', c); const sh = r.shade?.[k]; if (sh) td.style.background = `color-mix(in srgb, var(--neuron) ${Math.round(sh * 60)}%, transparent)`; if (inApp && it.pickRows && r.on && k >= 1 && k <= 8) td.style.boxShadow = `inset 0 -3px 0 var(--c${k})`; tr.appendChild(td) })
        t.appendChild(tr)
      })
      const d = el('div', 'tscroll'); d.appendChild(t); dest(it.t).appendChild(d)
    } else if (it.t === 'h3' && head && head.childNodes.length === 1) head.appendChild(el('h3', '', it.text))
    else dest(it.t).appendChild(el(it.t === 'h2' || it.t === 'h3' ? it.t : it.t === 'p' || it.t === 'note' ? 'p' : 'div', it.t === 'note' ? 'note' : it.t === 'formula' ? 'formula' : '', it.text))
  }
}
