// What the system's larger text does to a page (`npm run look -- PAGE --phone --text accessibility-extra-large --audit`):
// words that stayed as small as ever, words cut off by the box they are in, and words that lie over other words.

/* global window, document, getComputedStyle, NodeFilter, HTMLElement */

/** Runs in the page. */
export function auditText() {
  const root = document.documentElement
  const found = { notGrown: [], cutOff: [], overEachOther: [] }
  const add = (kind, line) => { if (!found[kind].includes(line)) found[kind].push(line) }
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[aria-hidden="true"], .sr-only')
  const texts = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement
    const words = walker.currentNode.data.trim()
    if (!words || !(el instanceof HTMLElement) || ['SCRIPT', 'STYLE', 'OPTION'].includes(el.tagName) || !seen(el)) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const boxes = [...range.getClientRects()].filter((box) => box.width > 1 && box.height > 1)
    if (boxes.length) texts.push({ el, words: words.slice(0, 40), boxes, size: Number.parseFloat(getComputedStyle(el).fontSize) })
  }
  const from = (el) => `.${(el.getAttribute('class') || el.parentElement?.getAttribute('class') || el.tagName).slice(0, 90)}`

  for (const { el, words, boxes } of texts) {
    let { left, right, top, bottom } = boxes.reduce((all, box) => ({ left: Math.min(all.left, box.left), right: Math.max(all.right, box.right), top: Math.min(all.top, box.top), bottom: Math.max(all.bottom, box.bottom) }))
    // The box of a line is taller than its letters: a fifth of it may go.
    const spare = (boxes[0].bottom - boxes[0].top) * 0.2
    for (let at = el; at && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at)
      const frame = at.getBoundingClientRect()
      const [x, y] = [style.overflowX, style.overflowY]
      // What scrolls, and what says with … that there is more, is not cut off.
      if (/(auto|scroll)/.test(x + y) || style.webkitLineClamp !== 'none') break
      if (/(hidden|clip)/.test(y) && (bottom > frame.bottom + spare || top < frame.top - spare)) { add('cutOff', `${Math.round(Math.max(bottom - frame.bottom, frame.top - top))} high "${words}" ${from(at)}`); break }
      if (/(hidden|clip)/.test(x) && style.textOverflow !== 'ellipsis' && (right > frame.right + 2 || left < frame.left - 2)) { add('cutOff', `${Math.round(Math.max(right - frame.right, frame.left - left))} wide "${words}" ${from(at)}`); break }
      if (style.textOverflow === 'ellipsis') break
    }
  }

  const inView = texts.flatMap((text) => text.boxes.filter((box) => box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth).map((box) => ({ ...text, box })))
  const isOnTop = ({ el, box }) => {
    const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)
    return !!hit && (el.contains(hit) || hit.contains(el))
  }
  for (let i = 0; i < inView.length; i += 1) for (let j = i + 1; j < inView.length; j += 1) {
    const [a, b] = [inView[i], inView[j]]
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue
    const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
    const high = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
    if (wide > 2 && high > Math.min(a.box.height, b.box.height) * 0.35 && isOnTop(a) && isOnTop(b)) add('overEachOther', `"${a.words}" and "${b.words}" ${from(a.el)}`)
  }

  // Last, for it takes the larger size away and gives it back.
  if (root.dataset.ltmText) {
    const said = root.dataset.ltmText
    const own = root.style.cssText
    delete root.dataset.ltmText
    for (const name of ['read', 'text', 'small', 'title', 'ease']) root.style.removeProperty(`--grow-${name}`)
    const before = texts.map(({ el }) => Number.parseFloat(getComputedStyle(el).fontSize))
    root.dataset.ltmText = said
    root.style.cssText = own
    texts.forEach(({ el, words, size }, i) => { if (Math.abs(size - before[i]) < 0.1 && !/^[^\p{L}\p{N}]*$/u.test(words)) add('notGrown', `${size}px "${words}" ${from(el)}`) })
  }
  return found
}
