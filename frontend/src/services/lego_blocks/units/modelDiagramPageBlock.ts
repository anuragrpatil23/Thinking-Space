// The model diagram's page: the frame with the drawing in it, the buttons' places, the legend and the cards. Only elements; what they say comes from the mount.
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el } from './modelDiagramDomBlock'

export type ModelDiagramPageBlock = ReturnType<typeof createModelDiagramPageBlock>

export function createModelDiagramPageBlock(host: HTMLElement, { inApp, hintText, onCloseNumbers }: { inApp: boolean; hintText: string; onCloseNumbers: () => void }) {
  const doc = host.ownerDocument
  host.classList.add('mdg-host')
  const root = el('div', inApp ? 'mdg app' : 'mdg')
  const bar = el('div', 'bar2')
  const frame = el('div', 'stageframe')
  const stage = el('div', 'mdg-stage'), labels = el('div', 'mdg-labels')
  const stepBtns = el('div', 'stepbtns'), viewBtns = el('div', 'viewbtns')
  const legend = el('p', 'legend')
  let legendOf: unknown = null
  const drawLegend = (rows: [string, string][]) => {
    if (legendOf === rows) return
    legendOf = rows; legend.textContent = ''
    // Three lines fit in the drawing's corner, as on the hand-built page; a longer legend gets its own panel under the drawing.
    const out = rows.length > 3 || inApp
    legend.className = out ? 'legend out' : 'legend'
    if (out) { if (legend.parentElement !== side) side.insertBefore(legend, hint) } else if (legend.parentElement !== frame) frame.appendChild(legend)
    for (const [k, text] of rows) {
      if (legend.childNodes.length) legend.appendChild(out ? doc.createTextNode('   ') : el('br'))
      const sp = el('span', 'li'); sp.appendChild(el('b', '', k)); sp.appendChild(doc.createTextNode(text)); legend.appendChild(sp)
    }
  }
  const hint = el('p', 'hint', hintText)
  const under = el('section', 'under'), what = el('div', 'card'), weights = el('div', 'card w')
  // In the app the numbers are not a card under the page: they open over the drawing, when asked for, and stay until closed.
  const pop = el('div', 'pop')
  if (inApp) { under.append(what); what.classList.add('what'); pop.appendChild(weights); weights.hidden = true } else under.append(what, weights)
  frame.append(stage, labels, stepBtns, viewBtns, legend)
  if (inApp) frame.appendChild(pop)
  // Everything that is words: under the drawing as a rule (the wrapper is invisible to layout), a side panel in full screen.
  const side = el('div', 'side')
  // in the app the step's words come first, straight under the drawing they describe; the general notes follow
  if (inApp) side.append(under, hint); else side.append(hint, under)
  // the saved numbers of a bar that was clicked
  const openCard = el('div', 'card open'), openBody = el('div', 'openbody')
  const closeBtn = button('Close', onCloseNumbers)
  openCard.append(closeBtn, openBody); openCard.hidden = true
  if (inApp) pop.insertBefore(openCard, pop.firstChild); else side.insertBefore(openCard, under)
  root.append(bar, frame, side)
  host.appendChild(root)
  return { root, bar, frame, stage, labels, stepBtns, viewBtns, legend, drawLegend, what, weights, pop, side, openCard, openBody }
}
