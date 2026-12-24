// What a thumb runs into on the page as it stands (`npm run look -- PAGE --phone --audit`): controls
// smaller than 44 points, text under 13, faint text, things past the screen's edge, a page wider than the screen, one scroller in another.
// A control is measured by where a touch lands on it, so a larger invisible touch area counts.

/* global window, document, getComputedStyle, HTMLElement, NodeFilter, VisualViewport, Event, setTimeout -- runs in the browser */

/**
 * Stands in for the on-screen keyboard: while a field has the focus the visual viewport is 336 points
 * shorter, which is all the app is told on an iPhone, and a grey box is drawn there. The field is then
 * scrolled into the middle, as iOS does; one still under the box has no room to come up.
 */
export function standInKeyboard() {
  const TALL = 336
  let up = false
  const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height').get
  Object.defineProperty(VisualViewport.prototype, 'height', { configurable: true, get() { return real.call(this) - (up ? TALL : 0) } })
  const typed = (el) => !!el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable=true]')
  const follow = () => {
    up = typed(document.activeElement)
    let box = document.getElementById('look-keyboard')
    if (!box) {
      box = Object.assign(document.createElement('div'), { id: 'look-keyboard' })
      box.style.cssText = `position:fixed;inset:auto 0 0 0;height:${TALL}px;background:#8e8e93e6;z-index:99999;pointer-events:none`
      document.body.append(box)
    }
    box.style.display = up ? '' : 'none'
    window.visualViewport.dispatchEvent(new Event('resize'))
    if (up) setTimeout(() => document.activeElement?.scrollIntoView({ block: 'center' }), 500)
  }
  document.addEventListener('focusin', follow)
  document.addEventListener('focusout', () => setTimeout(follow))
}

/**
 * Runs in the page and needs nothing around it, so that the look build of the iPhone app can run it
 * too (lookAskBlock.ts). `go`: bring each control to the middle first, to try all of them; without
 * it nothing moves and only what is on the screen is judged.
 */
export function auditPage(go) {
  const width = window.innerWidth
  const height = window.innerHeight
  const label = (el) => {
    const words = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    return `${el.tagName.toLowerCase()}${el.getAttribute('type') ? `[${el.getAttribute('type')}]` : ''} "${words}"`
  }
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert],[aria-hidden="true"]')
  const typing = document.getElementById('look-keyboard')?.checkVisibility() ? document.activeElement : null
  const found = { underKeyboard: [], small: [], tinyText: [], faint: [], pastEdge: [], widerThanScreen: [], nestedScroll: [] }
  if (typing && typing.getBoundingClientRect().bottom > height - 336) found.underKeyboard.push(`${label(typing)} ends at ${Math.round(typing.getBoundingClientRect().bottom)} of ${height - 336}`)
  const add = (kind, line) => { if (!found[kind].includes(line)) found[kind].push(line) }

  // The page itself can be pushed sideways: said with the outermost pieces that make it so wide. Before anything is scrolled.
  for (const frame of [document.documentElement, document.querySelector('main.ltm-app-main')]) {
    const over = frame ? frame.scrollWidth - frame.clientWidth : 0
    if (over <= 1) continue
    const edge = frame.getBoundingClientRect().left + frame.clientWidth
    const past = [...frame.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > edge + 1 && el.getClientRects().length > 0)
    const outer = past.filter((el) => !past.includes(el.parentElement))
    add('widerThanScreen', `${over} in ${frame.tagName.toLowerCase()}: ${outer.slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').slice(0, 60)}`).join(' | ')}`)
  }

  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=option]')) {
    if (!seen(el) || el.disabled) continue
    // A link in a sentence is as tall as its line, as Apple's own are.
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue
    if (go) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    // The name in a table opens its row: the whole cell, or the whole card, answers.
    const target = el.closest(el.matches('span[role=button]') ? '[data-opens], tr' : 'label') ?? el
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const lands = (px, py) => { const hit = document.elementFromPoint(px, py); return !!hit && (target.contains(hit) || (el.labels ? [...el.labels].some((l) => l.contains(hit)) : false)) }
    if (!lands(x, y)) { if (x > 0 && x < width && y > 0 && y < height) add('small', `covered: ${label(el)} by ${document.elementFromPoint(x, y)?.className?.toString().slice(0, 80)}`); continue }
    const reach = (dx, dy) => { let n = 0; while (n < 22 && lands(x + dx * (n + 1), y + dy * (n + 1))) n++; return n }
    const tall = reach(0, -1) + reach(0, 1) + 1
    const wide = reach(-1, 0) + reach(1, 0) + 1
    if (tall < 42 || wide < 42) add('small', `${wide}x${tall} ${label(el)} .${(el.className?.toString() ?? '').slice(0, 70)}`)
  }

  const rgba = (value) => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
    const c = canvas.getContext('2d', { willReadFrequently: true }); c.fillStyle = value; c.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]
  }
  const known = new Map()
  const colour = (value) => { if (!known.has(value)) known.set(value, rgba(value)); return known.get(value) }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
  const light = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const behind = (el) => {
    const layers = []
    for (let at = el; at; at = at.parentElement) {
      const style = getComputedStyle(at)
      if (style.backgroundImage !== 'none') return null // a picture or a gradient: not judged
      const c = colour(style.backgroundColor)
      if (c[3] > 0) layers.push(c)
      if (c[3] === 1) break
    }
    return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1])
  }
  const faintBy = new Map()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement
    const words = walker.currentNode.data.trim()
    if (!words || !(el instanceof HTMLElement) || !seen(el)) continue
    const style = getComputedStyle(el)
    const size = parseFloat(style.fontSize)
    if (size < 13 && width < 768) add('tinyText', `${size}px "${words.slice(0, 40)}"`)
    const range = document.createRange(); range.selectNodeContents(walker.currentNode)
    const box = range.getBoundingClientRect()
    if (box.width > 1 && (box.right > width + 1 || box.left < -1)) {
      let scrolls = false
      for (let at = el; at && at !== document.body; at = at.parentElement) { const s = getComputedStyle(at); if (/(auto|scroll)/.test(s.overflowX) && at.scrollWidth > at.clientWidth || s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') { scrolls = true; break } }
      if (!scrolls) add('pastEdge', `${Math.round(box.left)}..${Math.round(box.right)} "${words.slice(0, 40)}"`)
    }
    const ground = behind(el)
    if (ground) {
      const ink = over(colour(style.color), ground)
      const [a, b] = [light(ink), light(ground)].sort((p, q) => q - p)
      const ratio = (a + 0.05) / (b + 0.05)
      if (ratio < 4.5 && !(size >= 24 && ratio >= 3)) {
        // One line for each style: a row of hours is one thing to mend, not twenty-four.
        const style = (el.getAttribute('class') || el.parentElement?.getAttribute('class') || el.tagName).slice(0, 90)
        const alike = faintBy.get(style)
        if (!alike) faintBy.set(style, { ratio, words: words.slice(0, 40), count: 1 })
        else { alike.count += 1; alike.ratio = Math.min(alike.ratio, ratio) }
      }
    }
  }

  for (const [style, { ratio, words, count }] of faintBy) add('faint', `${ratio.toFixed(1)} "${words}"${count > 1 ? ` and ${count - 1} more` : ''} .${style}`)

  const scrolls = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2 && seen(el)
  for (const el of document.querySelectorAll('body *')) {
    if (!scrolls(el)) continue
    for (let at = el.parentElement; at; at = at.parentElement) {
      if (scrolls(at)) { add('nestedScroll', `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)} (${el.clientHeight} of ${el.scrollHeight}) in .${at.className.toString().slice(0, 50)}`); break }
    }
  }
  return found
}

/** The audit of a page in the headless browser. */
export async function touchAudit(page) {
  return page.evaluate(auditPage, true)
}
