// Does the cursor glide in a text box? `npm run look -- caret "route@Label" "CSS of the box" [more pairs]`
//
// Types in each box and reads, in every frame, where the drawn cursor stands: CodeMirror's own in an editor, the
// background of a plain field (nativeCaretBlock.ts). For each it says how far a letter moves it, and over how many ms and frames.
// `--throttle 4` makes the page four times slower, as with much going on beside it.
// Motion is on, for that is what is looked at. Other than a look, it needs no picture.

import { routeSteps, takeStep } from './steps.mjs'

/* global window, document, getComputedStyle, performance, requestAnimationFrame */

/** Runs in the page: from now on, the cursor's place in every frame. */
function watchCaret() {
  const seen = []
  window.__caretSeen = seen
  const drawn = () => document.querySelector('.cm-focused .cm-cursor-primary') ?? document.querySelector('[data-ltm-caret]')
  let last = null
  const step = () => {
    const one = drawn()
    const frame = one?.getBoundingClientRect()
    const style = one?.matches('[data-ltm-caret]') && getComputedStyle(one)
    const box = style ? { left: frame.left + Number.parseFloat(style.backgroundPositionX), top: frame.top + Number.parseFloat(style.backgroundPositionY), height: 0 } : frame
    if (one !== last) seen.push({ at: performance.now(), anew: true })
    last = one
    seen.push(box ? { at: performance.now(), x: box.left, y: box.top, h: box.height } : { at: performance.now(), none: true })
    if (window.__caretSeen === seen) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

/** The moves of one cursor: frames that follow one another in which it is somewhere else than in the one before. */
function movesOf(seen) {
  const moves = []
  let open = null
  let before = null
  for (const now of seen) {
    if (now.anew || now.none) { before = null; open = null; continue }
    if (before && (Math.abs(now.x - before.x) > 0.01 || Math.abs(now.y - before.y) > 0.01)) {
      if (!open) { open = { from: before, frames: 0 }; moves.push(open) }
      open.frames += 1
      open.to = now
    } else if (open && now.at - open.to.at > 20) open = null
    before = now
  }
  return moves.map(({ from, to, frames }) => ({ px: to.x - from.x, down: to.y - from.y, ms: to.at - from.at, frames }))
}

const WORDS = 'the tide turns over the grey stones and the harbour lights come on one by one before supper, and nobody goes home until it is dark'
const middle = (all) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0

export async function checkCaret(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, motion: true, realClock: true })
  try {
    for (let i = 0; i < opts.pages.length; i += 2) {
      const [route, box] = [opts.pages[i], opts.pages[i + 1]]
      const { path, steps } = routeSteps(route)
      await page.goto(`${base}/${path}`)
      await page.waitForTimeout(opts.wait * 1000)
      for (const step of steps) { await takeStep(page, step, {}); await page.waitForTimeout(opts.wait * 1000) }
      const field = page.locator(box).last()
      await field.click()
      await page.keyboard.type('one ')
      await page.waitForTimeout(400)
      if (opts.throttle) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
      await page.evaluate(watchCaret)
      // As much as a narrow field holds: once it scrolls, the caret stands at its edge and the text moves.
      const words = await field.evaluate((el) => el.localName === 'input') ? WORDS.slice(0, 16) : WORDS
      for (const key of words) {
        await page.keyboard.type(key)
        await page.waitForTimeout(160)
      }
      const seen = await page.evaluate(() => { const all = window.__caretSeen; window.__caretSeen = null; return all })
      const moves = movesOf(seen)
      const anew = seen.filter(({ anew: is }) => is).length - 1
      const style = await field.evaluate((el) => { const c = getComputedStyle(document.querySelector('.cm-focused .cm-cursor-primary') ?? el); return `${c.transitionProperty} ${c.transitionDuration}; letters ${getComputedStyle(el).fontSize}` })
      console.log(`${route || 'Home'}  ${box}\n  ${words.length} letters, ${moves.length} moves, cursor made anew ${anew} times\n  a move: ${middle(moves.map((m) => m.px)).toFixed(1)} px over ${middle(moves.map((m) => m.ms)).toFixed(0)} ms in ${middle(moves.map((m) => m.frames))} frames (fewest ${Math.min(...moves.map((m) => m.frames))})\n  ${style}`)
    }
  } finally {
    reportErrors()
    await close()
  }
}
