/* A 3D page turn for the EPUB reader: the real leaf, with its text, lifts and
   turns over the spine.

   foliate-js pages by scrolling one wide, column-laid-out section document.
   There is no page to rotate — so the turn is staged with copies:

   1. The section document is serialized once (it already carries foliate's
      column layout as inline styles, the reader's <style> elements, the
      content guard's CSP, and blob: URLs for its images and fonts) and loaded
      into a few iframes. They are sandboxed with no scripts at all; each is
      clipped to show one page.
   2. The real view turns instantly underneath.
   3. The copy of the outgoing page (front) and the incoming page (back) rotate
      as one leaf around the spine; a copy of the page that stays put covers
      the side the live view has already changed.
   4. The copies are removed. What remains is the live view, already on the
      new page.

   Only a turn within one section is staged; at a chapter boundary the next
   page is a different document that is not loaded yet, so foliate's own turn
   plays. Copies are made per turn and dropped after, so no extra document
   stays in memory between turns (docs/contracts/IOS-MEMORY.md).

   The copies are epubPageCopiesBlock; what is built of them, and how it moves,
   epubSpreadTurnBlock for two pages and epubSinglePageTurnBlock for one. This
   file decides whether a leaf turns at all, and keeps turns in order. */

import { buildEpubSinglePageTurnBlock } from '@/components/lego_blocks/units/epubSinglePageTurnBlock'
import { buildEpubSpreadTurnBlock } from '@/components/lego_blocks/units/epubSpreadTurnBlock'
import { createEpubPageCopiesBlock } from '@/components/lego_blocks/units/epubPageCopiesBlock'
import { EPUB_SPINE_ATTR_BLOCK, EPUB_TURN_HIDDEN_ATTR_BLOCK } from '@/components/lego_blocks/units/epubSpineBlock'

export interface EpubPageFlipRendererBlock extends HTMLElement {
  readonly start: number
  readonly size: number
  readonly page: number
  readonly pages: number
  getContents(): Array<{ doc: Document; index: number }>
}

const GHOST_LOAD_TIMEOUT_MS_BLOCK = 400

let activeFlipCleanupBlock: (() => void) | null = null
/* Runs the newest turn asked for if it has not begun; nothing once it has. */
let owedTurnBlock: (() => void) | null = null
/* foliate drops a turn asked for during another, so they go one at a time. */
let turnsBlock: Promise<void> = Promise.resolve()

/** Ends any running flip at once; the live view is already on its page. */
export function finishActiveEpubFlipBlock(): void {
  activeFlipCleanupBlock?.()
  activeFlipCleanupBlock = null
  owedTurnBlock = null
}

export async function flipEpubPageBlock(params: {
  renderer: EpubPageFlipRendererBlock
  /** Positioned element the staged layers go into (the book). */
  stage: HTMLElement
  direction: 1 | -1
  spread: boolean
  paper: string
  night: boolean
  /** Turns the live view without animation. */
  turn: () => Promise<void>
}): Promise<void> {
  const { renderer, stage, direction, spread, paper, night } = params
  /* A key pressed again before the last turn had begun: that turn still
     happens, at once and without its leaf, and this one starts from the page
     it lands on. Cutting it short lost the turn, so five quick presses
     moved one page (2026-12-23). */
  owedTurnBlock?.()
  finishActiveEpubFlipBlock()
  let begun = false
  const turn = () => {
    if (!begun) {
      begun = true
      turnsBlock = turnsBlock.then(params.turn).catch(() => undefined)
    }
    return turnsBlock
  }
  const owed = () => { void turn() }
  owedTurnBlock = owed
  await turnsBlock
  if (owedTurnBlock !== owed) return

  const doc = renderer.getContents()[0]?.doc
  const frame = doc?.defaultView?.frameElement as HTMLElement | null | undefined
  /* foliate leaves a blank page before and after each section's content;
     a turn into either is a chapter change. */
  const withinSection = direction > 0 ? renderer.page + 1 <= renderer.pages - 2 : renderer.page - 1 >= 1
  if (!doc || !frame || !withinSection) {
    await turn()
    return
  }

  const hiddenLayers: HTMLElement[] = [...stage.querySelectorAll<HTMLElement>(`[${EPUB_TURN_HIDDEN_ATTR_BLOCK}]`)]

  const copies = createEpubPageCopiesBlock({ doc, frame, renderer, stage, spread, paper })
  const { play, movesSpine, fadesSpineIn } = spread
    ? buildEpubSpreadTurnBlock({ copies, stage, direction, paper, night })
    : buildEpubSinglePageTurnBlock({ copies, stage, direction, page: renderer.page, night })
  /* A single page's turn carries the spine itself. */
  if (movesSpine) hiddenLayers.push(...stage.querySelectorAll<HTMLElement>(`[${EPUB_SPINE_ATTR_BLOCK}]`))

  const cleanupBlock = () => {
    for (const element of copies.created) element.remove()
    for (const element of hiddenLayers) {
      element.style.visibility = ''
      /* The book's spine comes back on the edge the new page binds at. */
      if (fadesSpineIn && element.hasAttribute(EPUB_SPINE_ATTR_BLOCK)) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
    }
    copies.release()
    stage.style.perspective = ''
  }
  activeFlipCleanupBlock = cleanupBlock

  const loaded = await Promise.race([
    Promise.all(copies.loads).then(() => true),
    new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), GHOST_LOAD_TIMEOUT_MS_BLOCK)),
  ])
  if (activeFlipCleanupBlock !== cleanupBlock) return
  if (!loaded) {
    finishActiveEpubFlipBlock()
    await turn()
    return
  }
  /* Reveal every copy in one frame — over the live page they are
     indistinguishable from it — and only then turn the live view beneath. */
  for (const element of copies.created) element.style.visibility = ''
  for (const element of hiddenLayers) element.style.visibility = 'hidden'
  await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)))
  if (activeFlipCleanupBlock !== cleanupBlock) return

  const startBefore = renderer.start
  await turn()
  if (activeFlipCleanupBlock !== cleanupBlock) return
  /* foliate ignores a turn while it is still settling (just after a chapter
     loads); animating a leaf then shows a turn that did not happen. */
  if (Math.abs(renderer.start - startBefore) < 1) {
    finishActiveEpubFlipBlock()
    return
  }

  await play().finished.catch(() => undefined)
  if (activeFlipCleanupBlock === cleanupBlock) finishActiveEpubFlipBlock()
}

/* The leaf's per-turn page copies are left off the phone, whose WebContent
   memory limit is the tightest (docs/contracts/IOS-MEMORY.md); an iPad has
   the room, and its pages turn like the desktop's. */
export function isTouchPhoneBlock(): boolean {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  return coarse && Math.min(window.screen.width, window.screen.height) < 600
}
