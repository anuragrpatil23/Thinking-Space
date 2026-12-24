// The ways to every step of a mounted diagram: the strip of named steps, and, inside the app, the navigator over
// the drawing, with a dot for each step.
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el } from './modelDiagramDomBlock'
import type { ModelDiagramSceneBlock } from './modelDiagramSceneBlock'

interface StepListPropsBlock {
  /** The scene as first laid out: its steps and their groups do not change. */
  scene: ModelDiagramSceneBlock
  wholeName: string
  /** Go to a step, or (null) to the whole drawing. */
  focus: (id: string | null) => void
}

export function createModelDiagramStripBlock({ scene, wholeName, focus }: StepListPropsBlock) {
  const strip = el('nav', 'strip'); strip.setAttribute('aria-label', 'Steps')
  const chip = new Map<string, HTMLButtonElement>()
  const allChip = button(wholeName, () => focus(null))
  {
    const g = el('div', 'grp'); g.appendChild(el('span', 'gl', 'Overview'))
    const c = el('div', 'chips'); c.appendChild(allChip); g.appendChild(c); strip.appendChild(g)
    for (const part of scene.strip) {
      if ('note' in part) { strip.appendChild(el('div', 'grp stack', part.note)); continue }
      const grp = el('div', 'grp'); grp.appendChild(el('span', 'gl', part.label))
      const chips = el('div', 'chips')
      for (const id of part.stops) {
        const s = scene.stops.find((x) => x.id === id)!
        const b = button(s.label ?? `${s.n}. ${s.chip}`, () => focus(id)); chip.set(id, b); chips.appendChild(b)
      }
      grp.appendChild(chips); strip.appendChild(grp)
    }
  }
  return {
    element: strip,
    update(focused: string | null) {
      for (const [id, b] of chip) { if (id === focused) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') }
      // a strip that scrolls sideways keeps the step in focus in sight
      const cur = focused ? chip.get(focused) : allChip
      if (cur && strip.scrollWidth > strip.clientWidth + 4) {
        const c = cur.getBoundingClientRect(), r = strip.getBoundingClientRect()
        strip.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2)
      }
      if (!focused) allChip.setAttribute('aria-current', 'step'); else allChip.removeAttribute('aria-current')
    },
  }
}

/** The step in focus, named above a track of every step, to click or scrub along. */
export function createModelDiagramNavigatorBlock({ scene, wholeName, homeName, focus, stops, stepBy, doc }: StepListPropsBlock & {
  homeName: string
  stops: { id: string }[]
  stepBy: (d: number) => void
  doc: Document
}) {
  const nav = el('div', 'nav'), row = el('div', 'navrow'), track = el('div', 'track'), list = el('div', 'navlist'), bubble = el('div', 'bubble')
  list.hidden = true; bubble.hidden = true
  const home = button(homeName, () => focus(null)); home.className = 'navhome'
  const pv = button('‹', () => stepBy(-1)), nx = button('›', () => stepBy(1))
  pv.className = nx.className = 'navarrow'; pv.setAttribute('aria-label', 'Previous step'); nx.setAttribute('aria-label', 'Next step')
  const cur = button('', () => { list.hidden = !list.hidden; cur.setAttribute('aria-expanded', list.hidden ? 'false' : 'true') }); cur.className = 'navcur'
  const count = el('span', 'navcount'), name = el('span', 'navname'), sec = el('span', 'navsec')
  cur.append(count, name, el('span', 'navcaret', '▾'))
  row.append(home, pv, cur, nx, track, sec, el('div', 'navtools'))
  const dots = new Map<string, HTMLButtonElement>(), items = new Map<string, HTMLButtonElement>(), segs: { seg: HTMLElement; ids: string[] }[] = []
  let laneWas = ''
  for (const part of scene.strip) {
    if ('note' in part) continue
    const seg = el('div', 'seg'), dd = el('div', 'dots'), col = el('div', 'lsec')
    col.appendChild(el('div', 'lhead', part.label))
    for (const id of part.stops) {
      const st = scene.stops.find((x) => x.id === id)!, text = st.label ?? `${st.n}. ${st.chip}`
      const d = button('', () => focus(id)); d.className = 'dot'; d.setAttribute('aria-label', text)
      d.addEventListener('pointerenter', () => {
        const r = d.getBoundingClientRect(), t = track.getBoundingClientRect()
        bubble.textContent = text; bubble.style.left = `${r.left - t.left + r.width / 2}px`; bubble.style.top = `${r.top - t.top - 30}px`; bubble.hidden = false
      })
      d.addEventListener('pointerleave', () => { bubble.hidden = true })
      dots.set(id, d); dd.appendChild(d)
      const li = button(text, () => { list.hidden = true; focus(id) }); li.className = 'litem'; items.set(id, li); col.appendChild(li)
    }
    // under the dots, the section's own name without the block it belongs to ("Attention"); the full name is beside the step's title
    // a tower or a block names itself once, ahead of its sections
    const cut = part.label.indexOf(': '), lane = cut > 0 ? part.label.slice(0, cut) : ''
    if (lane !== laneWas) { laneWas = lane; if (lane) track.appendChild(el('span', 'lane', lane)) }
    seg.append(dd, el('span', 'seglabel', cut > 0 ? part.label.slice(cut + 2) : part.label)); track.appendChild(seg); segs.push({ seg, ids: part.stops }); list.appendChild(col)
  }
  track.appendChild(bubble)
  nav.append(row, list)
  const onOutside = (e: Event) => { if (!list.hidden && !nav.contains(e.target as Node)) list.hidden = true }
  doc.addEventListener('pointerdown', onOutside)
  const update = (scene: ModelDiagramSceneBlock, focused: string | null) => {
    const n = focused ? stops.findIndex((x) => x.id === focused) : -1, at = n >= 0 ? scene.stops.find((x) => x.id === focused) ?? null : null
    // a drawing with steps inside a part counts the part's steps apart from its own
    const level = scene.stops.filter((x) => Boolean(x.sub) === Boolean(at?.sub)), tops = scene.stops.filter((x) => !x.sub).length
    count.textContent = at ? (at.sub ? (at.label ?? '').split(' ')[0] : `${level.indexOf(at) + 1} / ${level.length}`) : `${tops} steps`
    name.textContent = at ? at.chip : wholeName
    sec.textContent = at ? at.group : ''
    pv.disabled = !at || level.indexOf(at) <= 0; nx.disabled = Boolean(at) && level.indexOf(at!) === level.length - 1
    home.setAttribute('aria-pressed', at ? 'false' : 'true')
    stops.forEach((x, k) => {
      dots.get(x.id)?.setAttribute('class', k === n ? 'dot cur' : n >= 0 && k < n ? 'dot done' : 'dot')
      const li = items.get(x.id)
      if (li) { if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current') }
    })
    for (const g of segs) g.seg.classList.toggle('cur', Boolean(focused && g.ids.includes(focused)))
  }
  return { element: nav, update, dispose: () => doc.removeEventListener('pointerdown', onOutside) }
}
