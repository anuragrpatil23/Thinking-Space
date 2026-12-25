// The gliding caret of New Note, in every plain field: a search, a filter, a table's box. The editors have
// CodeMirror's; an <input> cannot, so while one has the keyboard its own caret is see-through and this one is drawn
// in its place, with the same look and pace (editorCaretThemeBlock).
//
// It is painted as the field's own background and is no element of its own. So it is cut off, scrolled, zoomed and
// moved along with the field by the browser, in a dialog or a panel that slides, and nothing has to follow it.
//
// There is one for the app, for one field has the keyboard. Nothing runs while none has. Whatever is unsure (a
// selection, an input method, a drag, a place that is not known) gives the browser's caret back: never two, never none.
import { CARET_LOOK_BLOCK as LOOK } from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { caretIsKnownBlock, measureCaretBlock, type CaretPlaceBlock } from '@/components/lego_blocks/units/caretPlaceBlock'

const DRAWN = 'data-ltm-caret'
const OFF = 'data-ltm-caret-off'
const PROPERTIES = ['--ltm-caret-x', '--ltm-caret-y', '--ltm-caret-h', '--ltm-caret-own'] as const

const RULES = `
[${DRAWN}] {
  caret-color: transparent !important;
  background-image: linear-gradient(color-mix(in srgb, ${LOOK.color} ${LOOK.opacity * 100}%, transparent) 0 0) !important;
  background-repeat: no-repeat !important;
  background-position: var(--ltm-caret-x) var(--ltm-caret-y) !important;
  background-size: ${LOOK.widthPx}px var(--ltm-caret-h) !important;
}
textarea[${DRAWN}] { background-attachment: local !important; }
[${DRAWN}][${OFF}] { background-size: 0 0 !important; }
@media (prefers-reduced-motion: no-preference) {
  [${DRAWN}='glide'] {
    transition: var(--ltm-caret-own), background-position-x ${LOOK.acrossMs}ms ${LOOK.ease}, background-position-y ${LOOK.downMs}ms ${LOOK.ease} !important;
  }
}`

let end: (() => void) | null = null

/** Draws the caret of `field` until it loses the keyboard. Another field ends the one before. */
export function drawCaretBlock(field: Element | null): void {
  end?.()
  end = null
  if (!caretIsKnownBlock(field) || document.activeElement !== field) return
  if (!document.getElementById('ltm-caret-rules')) document.head.append(Object.assign(document.createElement('style'), { id: 'ltm-caret-rules', textContent: RULES }))
  const measure = measureCaretBlock(field)
  const gone = new AbortController()
  let blink: ReturnType<typeof setTimeout> | undefined
  let held = false
  let last: CaretPlaceBlock | null = null

  const giveBack = () => {
    clearTimeout(blink)
    last = null
    field.removeAttribute(DRAWN)
    field.removeAttribute(OFF)
  }
  const blinkOn = () => {
    clearTimeout(blink)
    field.removeAttribute(OFF)
    const turn = () => {
      // Taken off the page with the keyboard in it, a field does not always say so.
      if (document.activeElement !== field) { drawCaretBlock(null); return }
      field.toggleAttribute(OFF)
      blink = setTimeout(turn, LOOK.blinkMs / 2)
    }
    blink = setTimeout(turn, LOOK.blinkMs / 2)
  }
  const draw = (glides: boolean) => {
    const at = held ? null : measure.place()
    if (!at) { giveBack(); return }
    // At either edge of a field without a margin it stays whole.
    const x = Math.max(0, Math.min(at.x - LOOK.beforePx, at.reach - LOOK.widthPx))
    if (last && last.x === x && last.y === at.y && last.height === at.height) return
    if (!last) {
      // The field's own (its border on focus) goes on beside the glide; `none` cannot stand in a list.
      const own = getComputedStyle(field).transition
      field.style.setProperty('--ltm-caret-own', !own || own.startsWith('none') ? 'color 0s' : own)
    }
    field.style.setProperty('--ltm-caret-x', `${x}px`)
    field.style.setProperty('--ltm-caret-y', `${at.y}px`)
    field.style.setProperty('--ltm-caret-h', `${at.height}px`)
    field.setAttribute(DRAWN, glides && last ? 'glide' : 'still')
    last = { ...at, x }
    blinkOn()
  }
  const hold = () => { held = true; giveBack() }
  const letGo = () => { held = false; draw(false) }
  const anew = () => { measure.forget(); draw(false) }

  const on = (target: EventTarget, names: string[], run: () => void) => {
    for (const name of names) target.addEventListener(name, run, { signal: gone.signal, passive: true, capture: true })
  }
  on(document, ['selectionchange'], () => draw(true))
  on(field, ['input'], () => draw(true))
  on(field, ['scroll'], () => draw(false))
  on(field, ['blur'], () => drawCaretBlock(null))
  on(field, ['compositionstart'], hold)
  on(field, ['compositionend'], letGo)
  // The browser shows with its own caret where dragged text will land.
  on(document, ['dragstart', 'dragenter'], () => { if (!held) hold() })
  on(document, ['drop', 'dragend'], () => { setTimeout(() => { if (!gone.signal.aborted) letGo() }) })
  on(document.fonts ?? new EventTarget(), ['loadingdone'], anew)
  // A value the page puts in says nothing by itself; React writes it in the attribute, and in the text of a <textarea>.
  const written = new MutationObserver((all) => {
    if (!caretIsKnownBlock(field)) { drawCaretBlock(null); return }
    if (all.some(({ attributeName }) => attributeName && attributeName !== 'value')) measure.forget()
    draw(true)
  })
  written.observe(field, { attributes: true, attributeFilter: ['value', 'class', 'type', 'dir', 'readonly', 'disabled', 'wrap'], childList: true, characterData: true, subtree: true })
  const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(anew)
  sized?.observe(field)

  end = () => {
    gone.abort()
    written.disconnect()
    sized?.disconnect()
    giveBack()
    measure.end()
    for (const name of PROPERTIES) field.style.removeProperty(name)
  }
  draw(false)
}
