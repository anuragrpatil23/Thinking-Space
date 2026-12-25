// The page's half of `npm run look:ios` (VITE_LTM_LOOK_START=1, which no ship sets). The other half
// is a finger from outside the app (scripts/look-ios/LookUITests.swift). Between them lie two small
// files in the app's own Documents: `look/ask.json`, what is wanted, and `look/answer.json`, what
// the page looks like now. Five things only the page can do or say:
//   { id, set: { key: value | null }, route, fresh }  put settings in place and load the app again there
//                   (fresh: with nothing remembered from the page before)
//   { id, go }        change the address as a link does
//   { id, weigh }     what the page asked for and did since the last one (scripts/look-ios/weigh.js)
//   { id, settle }    answer once nothing on the page says it is loading, with what a thumb and an eye run into
// From the moment it loads it also writes down every time the page's title moved though nobody
// scrolled and it is the same page: that is a page that shifts. Each answer carries them.
import { auditPage } from '../../../../scripts/look/touchAudit.mjs'
import { readVaultFileNativeBlock, writeVaultFileNativeBlock } from '@/services/lego_blocks/integrations/vaultWalkPluginBlock'

interface LookAskBlock {
  id: string
  set?: Record<string, string | null>
  route?: string
  fresh?: boolean
  go?: string
  settle?: boolean
  weigh?: boolean
}


const DONE_KEY = 'ltm-look-done'
const EVERY_MS = 150
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const onScreen = (el: Element) => !el.closest("[aria-hidden='true']") && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'

/** The big name at the top of the page that is on screen. */
function titleBlock(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('main h1, main [data-ltm-large-title]')].find(el => onScreen(el) && el.getBoundingClientRect().height > 4) ?? null
}

const main = () => document.querySelector<HTMLElement>('main.ltm-app-main')
const rootVar = (name: string) => getComputedStyle(document.querySelector('.ltm-app-shell') ?? document.documentElement).getPropertyValue(name).trim()

/** How far everything around the title is scrolled, added up. */
function scrolledAboveBlock(title: Element | null): number {
  let sum = 0
  for (let at = title?.parentElement; at; at = at.parentElement) sum += at.scrollTop
  return sum
}

function placeBlock() {
  const title = titleBlock()
  const box = title?.getBoundingClientRect()
  return {
    title: title?.textContent?.trim().slice(0, 60) ?? null,
    titleTop: box ? Math.round(box.top) : null,
    titleLeft: box ? Math.round(box.left) : null,
    scrolledAbove: scrolledAboveBlock(title),
    width: window.innerWidth,
    windowTop: Math.round(window.scrollY),
    windowLeft: Math.round(window.scrollX),
    viewTop: Math.round(window.visualViewport?.offsetTop ?? 0),
    safeTop: rootVar('--ltm-safe-top'),
    systemTop: rootVar('--safe-area-inset-top'),
  }
}

/** Everything that is scrolled, or could be sideways, by the name a person looking for it would use. */
function scrollersBlock() {
  const nameOf = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].filter(c => c.startsWith('ltm-')).join('.') || [...el.classList].slice(0, 3).join('.')}`
  return [document.documentElement, document.body, ...document.querySelectorAll('body *')]
    .filter(el => (el.scrollTop !== 0 || el.scrollLeft !== 0) && (el === document.documentElement || onScreen(el)))
    .map(el => ({ name: nameOf(el), top: Math.round(el.scrollTop), left: Math.round(el.scrollLeft) }))
}

/** The keys the page was given since the last answer: a key that never came is not the page's fault. */
const heard: string[] = []
window.addEventListener('keydown', event => { heard.push(event.key) }, { capture: true })

function focusedBlock(): string | null {
  const at = document.activeElement
  if (!at || at === document.body) return null
  const ring = getComputedStyle(at)
  return `${at.tagName.toLowerCase()} "${(at.getAttribute('aria-label') ?? at.textContent ?? '').trim().slice(0, 40)}"${ring.outlineStyle !== 'none' && ring.outlineColor !== 'rgba(0, 0, 0, 0)' || ring.boxShadow !== 'none' ? ' ringed' : ''}`
}

function stateBlock() {
  const shell = document.querySelector<HTMLElement>('.ltm-app-shell')
  const stage = main()
  return {
    route: window.location.hash,
    ...placeBlock(),
    scrolled: scrollersBlock(),
    // Wider than the screen: the page can then be pushed sideways.
    wide: stage ? Math.max(0, stage.scrollWidth - stage.clientWidth) : null,
    height: window.innerHeight,
    heard: heard.splice(0),
    focused: focusedBlock(),
    mode: shell?.dataset.ltmMode ?? null,
    dark: document.documentElement.classList.contains('dark'),
  }
}

async function settledBlock() {
  // An unsigned build in the Simulator has no Keychain: that one message is not the page's.
  for (const close of document.querySelectorAll<HTMLElement>('button[aria-label]')) {
    const said = close.parentElement?.textContent ?? ''
    // Not in the closed debug console, whose Copy put the message on the clipboard at each launch
    if (said.includes('-34018') && said.length < 200 && !close.closest('[aria-hidden="true"]')) close.click()
  }
  const loading = () => [...document.querySelectorAll('[role="status"][aria-label]')].some(el => el.getClientRects().length > 0)
  for (let waited = 0; waited < 20_000 && loading(); waited += EVERY_MS) await pause(EVERY_MS)
  await frame()
  await frame()
}

const shifts: object[] = []
async function watchBlock(): Promise<void> {
  let last: (ReturnType<typeof placeBlock> & { route: string }) | null = null
  for (;;) {
    await frame()
    const now = { ...placeBlock(), route: window.location.hash }
    if (last && now.width === last.width && now.route === last.route && now.title === last.title && now.titleTop !== null && last.titleTop !== null
      && Math.abs(now.titleTop - last.titleTop + now.scrolledAbove - last.scrolledAbove) > 1 && shifts.length < 200) {
      shifts.push({ at: Math.round(performance.now()), title: now.title, from: last.titleTop, to: now.titleTop, safe: `${last.safeTop}>${now.safeTop}`, system: `${last.systemTop}>${now.systemTop}`, window: now.windowTop, view: now.viewTop })
    }
    last = now
  }
}

async function answerBlock(ask: LookAskBlock): Promise<void> {
  if (ask.set || ask.route) {
    if (ask.fresh) localStorage.clear()
    localStorage.setItem(DONE_KEY, ask.id)
    for (const [key, value] of Object.entries(ask.set ?? {})) {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    }
    window.history.replaceState(null, '', `#${ask.route ?? '/'}`)
    window.location.reload()
    return // the page that comes up next answers
  }
  if (ask.go) window.location.hash = `#${ask.go}`
  if (ask.settle) await settledBlock()
  const audit = ask.settle ? auditPage(false) : undefined
  const weighed = ask.weigh ? (window as { __ltmWeigh?: () => object }).__ltmWeigh?.() : undefined
  await sayBlock(ask.id, { audit, weighed })
}

async function sayBlock(id: string, more: object = {}) {
  await writeVaultFileNativeBlock('look', 'answer.json', JSON.stringify({ id, ...stateBlock(), shifts: shifts.splice(0), ...more }))
}

export async function listenForLookBlock(): Promise<void> {
  void watchBlock()
  // The page that was loaded for an ask answers it once it is up.
  const loadedFor = localStorage.getItem(DONE_KEY)
  let done = loadedFor ?? ''
  if (loadedFor) {
    await settledBlock()
    await sayBlock(loadedFor)
  }
  for (;;) {
    await pause(EVERY_MS)
    try {
      const ask = JSON.parse(await readVaultFileNativeBlock('look', 'ask.json')) as LookAskBlock
      if (ask.id === done) continue
      done = ask.id
      localStorage.setItem(DONE_KEY, ask.id)
      await answerBlock(ask)
    } catch { /* nothing asked yet, or half written */ }
  }
}
