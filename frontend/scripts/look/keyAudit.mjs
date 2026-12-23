// What someone meets who uses the page with the keyboard only (`npm run look -- PAGE --keys`): Tab goes through
// it as it stands, and this lists stops with no visible mark or no name, stops that cannot be seen, controls Tab
// never comes to, and things that answer a click but no key.

/* global window, document, getComputedStyle, requestAnimationFrame -- runs in the browser */

const CONTROLS = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [contenteditable=true], [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=option], [role=treeitem]'

function install(controls) {
  const kit = (window.__keys = { stops: [], reached: new Set() })
  // The names a screen reader would say, closely enough: a label, the words, a picture's own name, a title.
  kit.nameOf = (el) => {
    const by = (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
    const words = (el.getAttribute('aria-label') || by.trim() || [...(el.labels ?? [])].map((l) => l.textContent).join(' ') || el.innerText || el.querySelector('img[alt], [aria-label]')?.getAttribute('aria-label') || el.querySelector('img[alt]')?.alt || el.getAttribute('title') || el.getAttribute('placeholder') || '')
    return words.trim().replace(/\s+/g, ' ').slice(0, 50)
  }
  kit.say = (el) => `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${kit.nameOf(el)}" .${(el.getAttribute('class') ?? '').slice(0, 70)}`
  kit.seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert],[aria-hidden="true"]') && el.getBoundingClientRect().width > 1
  kit.controls = controls
  // What a focus mark can be drawn with, on the control or on the frame around it.
  kit.look = (el) => {
    const out = []
    for (let at = el, i = 0; at && i < 4; at = at.parentElement, i++) { const s = getComputedStyle(at); out.push([s.outlineStyle === 'none' ? '' : `${s.outlineWidth} ${s.outlineColor}`, s.boxShadow, s.borderColor, s.backgroundColor, s.opacity].join('|')) }
    return out.join('\n')
  }
}

/** Presses Tab until it comes round again, or `most` times. */
export async function keyAudit(page, most = 160) {
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' })
  await page.evaluate(install, CONTROLS)
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab')
    const round = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
      const kit = window.__keys
      const el = document.activeElement
      if (!el || el === document.body) return done(kit.stops.length > 0)
      if (kit.reached.has(el)) return done(true)
      kit.reached.add(el)
      const box = el.getBoundingClientRect()
      const x = Math.min(Math.max(box.left + box.width / 2, 0), window.innerWidth - 1)
      const y = Math.min(Math.max(box.top + box.height / 2, 0), window.innerHeight - 1)
      const hit = document.elementFromPoint(x, y)
      const inView = box.width > 1 && box.height > 1 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth
      kit.stops.push({ el, focused: kit.look(el), hidden: !kit.seen(el) || !inView, covered: !!hit && !el.contains(hit) && !hit.contains(el) })
      done(false)
    })))
    if (round) break
  }
  return page.evaluate(() => {
    const kit = window.__keys
    document.activeElement?.blur()
    const found = { stops: kit.stops.length, noMark: [], noName: [], notSeen: [], neverReached: [], clickOnly: [] }
    const add = (kind, line) => { if (!found[kind].includes(line)) found[kind].push(line) }
    for (const { el, focused, hidden, covered } of kit.stops) {
      if (!el.isConnected) continue
      if (kit.look(el) === focused && !el.matches('[contenteditable=true]')) add('noMark', kit.say(el))
      // A handle between two panes has no width of its own; its grip shows
      if ((hidden || covered) && !el.matches('[role=separator]')) add('notSeen', `${hidden ? 'hidden' : 'covered'}: ${kit.say(el)}`)
    }
    for (const el of document.querySelectorAll(kit.controls)) {
      if (!kit.seen(el) || el.disabled) continue
      if (!kit.nameOf(el)) add('noName', kit.say(el))
      // One stop for a group whose arrows do the rest (a segmented control, a tree, tabs, a grid) is right.
      const group = el.closest('[role=radiogroup], [role=tablist], [role=tree], [role=menu], [role=listbox], [role=grid], [role=toolbar]') ?? (el.tabIndex < 0 ? el.closest('[role=group]') : null)
      if (!kit.reached.has(el) && !(group && [...kit.reached].some((r) => group.contains(r)))) add('neverReached', kit.say(el))
    }
    for (const el of document.querySelectorAll('body *')) {
      const props = el[Object.keys(el).find((key) => key.startsWith('__reactProps$'))]
      if (!props?.onClick || el.matches(kit.controls) || el.matches('label') || el.tabIndex >= 0 || !kit.seen(el)) continue
      if (el.closest(kit.controls) || el.querySelector(kit.controls)) continue
      add('clickOnly', kit.say(el))
    }
    return found
  })
}
