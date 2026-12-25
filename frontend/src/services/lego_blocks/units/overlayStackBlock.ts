// What floats over the page right now, lowest first: sheets, dialogs, popovers, menus.
// One list, so that Escape, a press outside and Tab mean the same in all of them:
//
// - Escape closes the top one only. A menu over a sheet closes, the sheet stays.
// - A press outside closes every popover above the thing pressed, and stops at a sheet or a
//   dialog, whose own scrim decides.
// - Tab goes round inside the top one, and comes into it from what opened it.
// - What opens later is drawn above what it was opened from, whatever its usual layer.
// - A screen reader does not hear the page behind a sheet or a dialog (pageBehindBlock).
//
// Each piece used to listen for itself on `window`. Listeners run oldest first, so Escape in a
// menu reached the sheet beneath it too, and a menu's fixed layer put it behind the sheet.

import { hidePageBehindBlock } from '@/services/lego_blocks/units/pageBehindBlock'

export interface OverlayEntryBlock {
  /** Everything that counts as inside it. */
  scope: () => Element | null
  /** The control it opened from: a press there is that control's, not one outside. */
  anchor?: () => Element | null
  layer: number
  /** Covers the page (a sheet, a dialog): the page behind takes no focus and no press. */
  modal: boolean
  onEscape: () => void
  onPressOutside?: () => void
}

const stack: OverlayEntryBlock[] = []
const listeners = new Set<() => void>()

/** Something opened over the page, or closed. */
export function onOverlaysChangedBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Whether something lies over `element`: any sheet or dialog it does not stand in itself, and a popover where they meet. */
export function isCoveredByOverlayBlock(element: Element): boolean {
  const own = stack.reduce((at, entry, index) => (entry.scope()?.contains(element) ? index : at), -1)
  const box = element.getBoundingClientRect()
  return stack.slice(own + 1).some((entry) => {
    if (entry.modal) return true
    const over = entry.scope()?.getBoundingClientRect()
    return over !== undefined && over.left < box.right && over.right > box.left && over.top < box.bottom && over.bottom > box.top
  })
}

/** The top sheet or dialog and the menus over it; nothing while none is open. */
function inFront(): Element[] {
  const from = stack.map(entry => entry.modal).lastIndexOf(true)
  const scopes = from < 0 ? [] : stack.slice(from).map(entry => entry.scope())
  return scopes[0] ? scopes.filter(scope => scope !== null) : []
}

function changed() {
  hidePageBehindBlock(inFront())
  listeners.forEach(listener => listener())
}

const STOPS = 'a[href], button, input, select, textarea, iframe, summary, [contenteditable="true"], [tabindex]'

/** The layer for something opening now: its own, or just above what is open. */
export function nextOverlayLayerBlock(usual: number): number {
  return stack.reduce((layer, entry) => Math.max(layer, entry.layer + 1), usual)
}

/** What Tab stops at inside, in order. */
export function overlayStopsBlock(scope: Element): HTMLElement[] {
  return [...scope.querySelectorAll<HTMLElement>(STOPS)].filter((element) =>
    // Chrome gives an editor no tabIndex of its own, and stops at it all the same
    (element.tabIndex >= 0 || (element.isContentEditable && !element.hasAttribute('tabindex'))) && !element.matches(':disabled, [inert] *') && (element.checkVisibility?.({ visibilityProperty: true }) ?? true))
}

export function openOverlayBlock(entry: OverlayEntryBlock): () => void {
  // By layer: of a sheet and a dialog drawn in one go, the dialog registers first but is on top
  const above = stack.findIndex((other) => other.layer > entry.layer)
  stack.splice(above < 0 ? stack.length : above, 0, entry)
  changed()
  return () => {
    const at = stack.indexOf(entry)
    if (at < 0) return
    stack.splice(at, 1)
    changed()
  }
}

function pressed(target: EventTarget | null) {
  if (!(target instanceof Element)) return
  for (const entry of [...stack].reverse()) {
    if (entry.modal || entry.scope()?.contains(target) || entry.anchor?.()?.contains(target)) return
    entry.onPressOutside?.()
  }
}

/** Whether what is on top is a menu or a small panel, which a press outside closes. */
export function isPopoverOpenBlock(): boolean {
  const top = stack[stack.length - 1]
  return top !== undefined && !top.modal
}

/** The iPhone's Back: closes what is on top, as Escape does. False when nothing lies over the page. */
export function closeTopOverlayBlock(): boolean {
  const top = stack[stack.length - 1]
  top?.onEscape()
  return top !== undefined
}

/** Whether a sheet or a dialog covers the page. */
export const isPageCoveredBlock = (): boolean => stack.some(entry => entry.modal)

/** A press the page cannot hear, on the iPhone's and iPad's own bars: outside of everything in the page. */
export function pressOutsidePageBlock(): void {
  pressed(document.documentElement)
}

function escape(event: KeyboardEvent, top: OverlayEntryBlock) {
  // An editor inside a sheet leaves editing on Escape; the sheet waits for the next one
  const held = event.target instanceof Element && event.target.closest('[data-prevent-sheet-escape="true"]')
  if (top.modal && held && held !== top.scope()) return
  event.preventDefault()
  event.stopImmediatePropagation()
  top.onEscape()
}

function tab(event: KeyboardEvent, top: OverlayEntryBlock) {
  const scope = top.scope()
  const at = document.activeElement
  if (!scope) return
  const inside = scope.contains(at)
  if (!inside && !top.modal && at !== document.body && !top.anchor?.()?.contains(at)) return
  const stops = overlayStopsBlock(scope)
  const edge = event.shiftKey ? stops[0] : stops[stops.length - 1]
  const wraps = !inside || at === edge || stops.length === 0 || (event.shiftKey && !stops.includes(at as HTMLElement))
  if (!wraps) return
  event.preventDefault()
  ;(event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
}

if (typeof document !== 'undefined') {
  window.addEventListener('pointerdown', (event) => pressed(event.target), { capture: true, passive: true })
  // A press inside an embedded page is not ours to hear, but it takes the focus
  window.addEventListener('blur', () => { if (document.activeElement instanceof HTMLIFrameElement) pressed(document.activeElement) })
  // What holds the focus cannot be hidden, so it is looked at again as the focus moves
  document.addEventListener('focusin', () => { const open = inFront(); if (open.length > 0) hidePageBehindBlock(open) })
  // On `document`: after the thing focused has had the key, before the page's own `window` shortcuts
  const onKey = (event: KeyboardEvent) => {
    const top = stack[stack.length - 1]
    if (!top || event.defaultPrevented || event.isComposing) return
    if (event.key === 'Escape') escape(event, top)
    else if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) tab(event, top)
  }
  document.addEventListener('keydown', onKey)
  // One sent to the window itself (not a key pressed: those pass `document` first)
  window.addEventListener('keydown', (event) => { if (!(event.target instanceof Node)) onKey(event) })
}
