// Moving between the parts of the window with the keyboard (docs/contracts/APPLE-HIG.md, "Focus"):
// the top bar, the rail, a page's own side menu, and the page. F6 goes to the next, Shift-F6 back.
// A page that opens takes the focus itself, unseen, so that Tab starts in it and a screen reader
// says where it is.
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import { overlayStopsBlock } from '@/services/lego_blocks/units/overlayStackBlock'

/** What lies on the window around the page carries this class already (themes.md). */
const PART = '.ltm-window-part'
const RAIL = '[data-ltm-nav-region="rail"]'
/** Where a page with a side menu begins beside it. */
const BESIDE_THE_MENU = '[data-workspace-pane], .ltm-thinking-space-document-stage'
/** On what has the focus only as a place to start from: no ring, and to everything else it is as if nothing had it. */
const START = 'data-focus-start'

const lastIn = new WeakMap<Element, HTMLElement>()

const isShown = (element: Element): boolean =>
  !element.closest('[inert]') && (element.checkVisibility?.({ visibilityProperty: true }) ?? true) && element.getBoundingClientRect().width > 1

const pageOf = (): HTMLElement | null => document.querySelector<HTMLElement>('main.ltm-app-main')

/** Nothing a person chose has the focus: a page just opened, or what had it is gone. */
export function isFocusNowhereBlock(): boolean {
  const at = document.activeElement
  return !at || at === document.body || at.hasAttribute(START)
}

/** The app's own name, from index.html. */
const APP_NAME = typeof document === 'undefined' ? '' : document.title
let pageName = APP_NAME

/** What is open, as the window's title: the Window menu and Mission Control show it, and a screen reader says it first. */
export function nameWindowBlock(name: string): void {
  pageName = name
  document.title = name === APP_NAME ? name : `${name} — ${APP_NAME}`
  document.querySelector(`[${START}]`)?.setAttribute('aria-label', name)
}

function clearStarts(except?: HTMLElement): void {
  for (const element of document.querySelectorAll<HTMLElement>(`[${START}]`)) {
    if (element === except) continue
    element.blur()
    for (const name of [START, 'tabindex', 'aria-label']) element.removeAttribute(name)
  }
}

/** One place to start from at a time: an older one would keep the name of what was open then. */
function startAt(element: HTMLElement): void {
  clearStarts(element)
  element.setAttribute(START, '')
  element.tabIndex = -1
  element.setAttribute('aria-label', pageName)
  element.focus({ preventScroll: true })
}

// Only until the mouse is used: a press in a page must land where it always did, since the arrow
// keys scroll what was pressed last.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => clearStarts(), { capture: true, passive: true })
}

/** Fingers only: an iPad with a keyboard is not, once its Tab is used. */
const isTouch = (): boolean => !isMovingByKeyboardBlock() && (window.matchMedia?.('(pointer: coarse)').matches ?? false)

/** A page has opened. It takes the focus from the rail or from what is gone, never from a field of its own, the tab strip or a sheet. */
export function startAtPageBlock(): void {
  const page = pageOf()
  const at = document.activeElement
  if (!page || isTouch()) return
  if (isFocusNowhereBlock() || at?.closest(`[inert], ${RAIL}`)) startAt(page)
}

/** Something was asked for by name and opens in the page: the focus goes to it, past the side menu. It may take a moment to come. */
export function startAtContentBlock(tries = 30): void {
  const page = pageOf()
  if (!page || isTouch()) return
  const content = [...page.querySelectorAll<HTMLElement>(BESIDE_THE_MENU)].find(isShown)
  startAt(content ?? page)
  if (!content && tries > 0) window.setTimeout(() => { if (document.activeElement === page) startAtContentBlock(tries - 1) }, 100)
}

/** To the next part, or the one before. False when there is nowhere to go: a dialog keeps the focus. */
export function moveToPartBlock(step: 1 | -1): boolean {
  const page = pageOf()
  if (!page || [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(isShown)) return false
  const parts = [...[...document.querySelectorAll(PART)].filter(isShown), page]
  const at = document.activeElement
  const stopsOf = (part: Element) => overlayStopsBlock(part).filter((stop) =>
    part !== page || (!stop.closest(PART) && stop.getAttribute('role') !== 'separator'))
  const isNowhere = isFocusNowhereBlock()
  const found = isNowhere ? -1 : parts.findIndex((part) => part.contains(at))
  const from = found < 0 ? parts.length - 1 : found
  if (!isNowhere && at instanceof HTMLElement) lastIn.set(parts[from], at)
  // From the start of a page, F6 goes into it
  for (let i = isNowhere && step === 1 ? 0 : 1; i <= parts.length; i++) {
    const part = parts[(from + i * step + parts.length * 2) % parts.length]
    const stops = stopsOf(part)
    const last = lastIn.get(part)
    const current = part === page ? undefined : stops.find((stop) => stop.matches('[aria-current="page"], [role="tree"]'))
    const target = last && stops.includes(last) ? last : current ?? stops[0]
    if (!target) continue
    target.focus()
    return true
  }
  return false
}
