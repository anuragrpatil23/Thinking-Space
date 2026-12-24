// The room a mounted diagram takes: the width of the page area inside the app, the whole window in full screen
// (where the words wait in a side panel), and the keys that step through it.
import { modelDiagramButtonBlock as button, modelDiagramIconBlock } from './modelDiagramDomBlock'

export function createModelDiagramFullScreenBlock({ host, root, frame, side, inApp, refit, stepBy }: {
  host: HTMLElement
  root: HTMLElement
  /** The drawing's frame, and the words that stand beside it in full screen. */
  frame: HTMLElement
  side: HTMLElement
  inApp: boolean
  /** The stage has a new size: frame the same step again, once it has been measured. */
  refit: () => void
  stepBy: (d: number) => void
}) {
  const doc = host.ownerDocument
  let disposed = false
  let full = false
  // In full screen the words wait in a side panel: a click on a block or a step's title brings it up.
  const setNotes = (on: boolean) => {
    if (!full || root.classList.contains('notes') === on) return
    root.classList.toggle('notes', on); notesBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); refit()
  }
  const notesBtn = button('Notes', () => setNotes(!root.classList.contains('notes')))
  notesBtn.hidden = true
  const closeNotes = button('Close', () => setNotes(false)); closeNotes.className = 'sideclose'
  side.insertBefore(closeNotes, side.firstChild)
  const fullBtn = button('Full screen', () => setFull(!full))
  const applyFull = (on: boolean) => {
    full = on
    root.classList.toggle('full', on)
    if (!on) root.classList.remove('notes')
    notesBtn.hidden = !on
    if (inApp) { modelDiagramIconBlock(fullBtn, on ? 'Exit full screen' : 'Full screen'); fullBtn.title = on ? 'Exit full screen (Esc)' : 'Full screen (F)' } else fullBtn.textContent = on ? 'Exit full screen' : 'Full screen'
    bleed()
    // the stage has a new size: frame the same step again once it has been measured
    refit()
  }
  const overlay = (on: boolean) => {
    root.classList.toggle('overlay', on)
    if (on) doc.body.appendChild(root); else host.appendChild(root)
    applyFull(on)
  }
  // Full screen fills the window, as the app's own focus modes do; it does not take over the display.
  function setFull(on: boolean) { overlay(on) }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && root.classList.contains('overlay')) { overlay(false); return }
    // the arrow keys step through the model while the drawing has the keyboard (it was clicked, or it is full screen)
    const t = e.target as HTMLElement | null
    if (e.metaKey || e.ctrlKey || e.altKey || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || t?.isContentEditable) return
    if (!full && !(t && root.contains(t))) return
    if (e.key === 'ArrowRight') { stepBy(1); e.preventDefault() }
    else if (e.key === 'ArrowLeft') { stepBy(-1); e.preventDefault() }
    else if (e.key === 'f' || e.key === 'F') { setFull(!full); e.preventDefault() }
  }
  root.tabIndex = -1
  root.addEventListener('pointerdown', () => { if (!root.contains(doc.activeElement)) root.focus({ preventScroll: true }) })
  // Inside the app the drawing is not held to the text column: the stage runs the whole width of the page area it scrolls in,
  // or of the nearest element marked `data-diagram-bounds`, where something else stands beside the text (a contents list).
  let bleedRo: ResizeObserver | null = null
  const scroller = (() => {
    if (!inApp) return null
    for (let e = host.parentElement; e && e !== doc.body; e = e.parentElement) {
      const o = getComputedStyle(e).overflowY
      if (o === 'auto' || o === 'scroll') return e
    }
    return doc.documentElement
  })()
  const bounds = host.closest<HTMLElement>('[data-diagram-bounds]')
  const bleed = () => {
    if (!scroller || disposed) return
    if (full) { frame.style.marginLeft = ''; frame.style.width = ''; frame.style.maxWidth = ''; return }
    const edge = bounds ?? scroller
    const t = edge === doc.documentElement ? { left: 0 } : edge.getBoundingClientRect(), r = root.getBoundingClientRect()
    const left = Math.max(0, Math.round(r.left - t.left)), w = edge.clientWidth
    if (w <= 0) return
    frame.style.marginLeft = `${-left}px`; frame.style.width = `${w}px`; frame.style.maxWidth = 'none'
  }
  if (scroller && typeof ResizeObserver !== 'undefined') { bleedRo = new ResizeObserver(bleed); bleedRo.observe(bounds ?? scroller); bleedRo.observe(host) }
  bleed()
  doc.addEventListener('keydown', onKey)
  return {
    notesBtn, fullBtn, setNotes,
    /** Step back out of full screen, if it is on. */
    leave() { if (full) setFull(false) },
    dispose() {
      disposed = true
      bleedRo?.disconnect()
      doc.removeEventListener('keydown', onKey)
    },
  }
}
