// What the iPhone's first screen has room for above today's card (styles/phone-home.css, `data-room`).

/** Clear air between the last words and the card. */
const AIR = 14

/** Each gives up more than the one before: the quote, unseen with everything else where it was; then the rest
 *  moves up into the room above the card; then the project's words go; last the card. */
const STEPS = ['all', 'no-quote', 'moved-up', 'title-only'] as const

/** Runs when a size changed, never while the page moves. */
export function fitHomeStageBlock(stage: HTMLElement, area: HTMLElement, group: HTMLElement, card: HTMLElement): void {
  stage.style.setProperty('--today-room', `${area.clientHeight - card.offsetTop}px`)
  const lines = [...group.querySelectorAll<HTMLElement>('p, h1')]
  for (const step of STEPS) {
    stage.dataset.room = step
    // Layout places, which the scroll's transforms do not touch.
    const seen = lines.filter(line => line.offsetParent !== null && getComputedStyle(line).visibility !== 'hidden')
    const last = Math.max(...seen.map(line => line.offsetTop + line.offsetHeight))
    if (group.offsetTop >= 0 && last + AIR <= card.offsetTop) return
  }
  stage.dataset.room = 'no-card'
}
