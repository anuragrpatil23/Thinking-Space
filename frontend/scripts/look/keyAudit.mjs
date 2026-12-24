// What someone meets who uses the page with the keyboard only (`npm run look -- PAGE --keys`): Tab goes through
// it as it stands, and this lists stops with no visible mark or no name, stops that cannot be seen, controls Tab
// never comes to, and things that answer a click but no key. Then what goes wrong between stops: an order that is
// not the one on screen, a menu that does not give the focus back, what shows only under the pointer, what only a
// right-click opens, and a thing drawn as chosen that does not say so.

/* global window, document, getComputedStyle, requestAnimationFrame -- runs in the browser */

const CONTROLS = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [contenteditable=true], [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=option], [role=treeitem]'

function install(controls) {
  const kit = (window.__keys = { stops: [], reached: new Set(), ends: 0 })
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
    // The ring may lie on what shows of it, inside; in a drawing it is a line around the shape.
    for (const at of [...el.children].slice(0, 6)) { const s = getComputedStyle(at); out.push(`${s.outlineStyle} ${s.boxShadow} ${s.stroke} ${s.strokeWidth}`) }
    for (let at = el, i = 0; at && i < 4; at = at.parentElement, i++) { const s = getComputedStyle(at); out.push([s.outlineStyle === 'none' ? '' : `${s.outlineWidth} ${s.outlineColor}`, s.boxShadow, s.borderColor, s.backgroundColor, s.opacity, s.stroke, s.strokeWidth].join('|')) }
    return out.join('\n')
  }
}

/** Presses Tab until it comes round again, or `most` times. */
export async function keyAudit(page, most = 400) {
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' })
  await page.evaluate(install, CONTROLS)
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab')
    const round = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
      const kit = window.__keys
      const el = document.activeElement
      // The end of the page: once more from its top, since the first Tab may have begun in the middle of it.
      if (!el || el === document.body) return done(kit.stops.length > 0 && ++kit.ends > 1)
      // Tab stays in it (a field that uses the key itself). A date has a few stops of its own.
      kit.same = kit.stops.at(-1)?.el === el ? (kit.same ?? 0) + 1 : 0
      if (kit.same > 0 && kit.same < 8) return done(false)
      if (kit.same) kit.held = kit.say(el)
      if (kit.reached.has(el)) return done(true)
      kit.reached.add(el)
      const box = el.getBoundingClientRect()
      const x = Math.min(Math.max(box.left + box.width / 2, 0), window.innerWidth - 1)
      const y = Math.min(Math.max(box.top + box.height / 2, 0), window.innerHeight - 1)
      const hit = document.elementFromPoint(x, y)
      const inView = box.width > 1 && box.height > 1 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth
      // Where both stand now: a page that scrolled to this one has moved the one before as well.
      const last = kit.stops.at(-1)?.el.getBoundingClientRect()
      kit.stops.push({ el, box, last, focused: kit.look(el), hidden: !kit.seen(el) || !inView, covered: !!hit && !el.contains(hit) && !hit.contains(el) })
      done(false)
    })))
    if (round) break
  }
  const lost = await givesBack(page)
  return page.evaluate((lost) => {
    const kit = window.__keys
    document.activeElement?.blur()
    const found = { stops: kit.stops.length, noMark: [], noName: [], notSeen: [], neverReached: [], clickOnly: [], held: kit.held ? [kit.held] : [], jumps: [], lost, hoverOnly: [], rightClickOnly: [], unsaid: [] }
    const add = (kind, line) => { if (!found[kind].includes(line)) found[kind].push(line) }
    for (const { el, focused, hidden, covered } of kit.stops) {
      if (!el.isConnected) continue
      if (kit.look(el) === focused && !el.matches('[contenteditable=true], [role=separator]')) add('noMark', kit.say(el))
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
    kit.stops.slice(1).forEach(({ el, box, last }, at) => {
      const before = kit.stops[at]
      if (!box.width || !last?.width || before.el.closest('main') !== el.closest('main')) return
      // Up and not to the right is backwards; a new column begins at its top, to the right.
      if (box.bottom < last.top - 24 && box.left <= last.left + 8) add('jumps', `${kit.say(before.el).slice(0, 60)} → ${kit.say(el)}`)
    })
    const props = (el) => el[Object.keys(el).find((key) => key.startsWith('__reactProps$'))] ?? {}
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('[inert],[aria-hidden="true"]') || !el.getClientRects().length) continue
      // Faint until the pointer comes: the focus must bring it too.
      if (el.matches(kit.controls) && !el.disabled && Number(getComputedStyle(el).opacity) === 0) {
        el.focus({ preventScroll: true })
        if (document.activeElement !== el || Number(getComputedStyle(el).opacity) === 0) add('hoverOnly', kit.say(el))
      }
      if (props(el).onContextMenu && kit.seen(el)) {
        // Shift+F10 reaches it from any stop inside; what has none is left to the pointer alone.
        const opener = (el.tabIndex >= 0 || [...el.querySelectorAll('*')].some((one) => one.tabIndex >= 0)) || el.matches('[aria-haspopup]') || el.querySelector('[aria-haspopup]') || el.closest('[role=tree], [data-shared-table]')
        if (!opener) add('rightClickOnly', kit.say(el))
      }
      if (el.matches('.ltm-tile, .ltm-picked, .ltm-on') && kit.seen(el)) {
        const says = '[aria-pressed=true], [aria-selected=true], [aria-current]:not([aria-current=false]), [aria-checked=true], [aria-expanded=true]'
        if (!el.matches(says) && !el.closest(says) && !el.querySelector(says)) add('unsaid', kit.say(el))
      }
    }
    document.activeElement?.blur()
    return found
  }, lost)
}

/** Opens what says that it opens something, closes it with Escape, and asks where the focus is. */
async function givesBack(page) {
  const lost = []
  const count = await page.evaluate(() => { const kit = window.__keys; kit.openers = kit.stops.map(({ el }) => el).filter((el) => el.isConnected && el.matches('[aria-haspopup]:not([aria-haspopup=false])')).filter((el, at, all) => all.findIndex((one) => one.className === el.className && kit.nameOf(one) === kit.nameOf(el)) === at).slice(0, 25); return kit.openers.length })
  for (let at = 0; at < count; at++) {
    const there = await page.evaluate((i) => { const el = window.__keys.openers[i]; if (!el.isConnected) return false; el.focus(); return document.activeElement === el }, at)
    if (!there) continue
    await page.keyboard.press('Enter')
    await page.waitForTimeout(220)
    const opened = await page.evaluate((i) => ({ moved: document.activeElement !== window.__keys.openers[i], where: !!document.activeElement?.closest('[role=menu], [role=dialog], [role=listbox], .ltm-popover'), menu: [...document.querySelectorAll('[role=menu], [role=dialog], [role=listbox], .ltm-popover')].some((el) => window.__keys.seen(el)) }), at)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(220)
    const line = await page.evaluate(({ i, opened }) => {
      const kit = window.__keys
      const el = kit.openers[i]
      const now = document.activeElement
      const open = [...document.querySelectorAll('[role=menu], [role=dialog], [role=listbox], .ltm-popover')].some((one) => kit.seen(one))
      const said = []
      if (!opened.menu) said.push('Enter opened nothing')
      else if (!opened.where) said.push('the focus stayed outside')
      if (open && opened.menu) said.push('Escape left it open')
      if (now !== el && !(now && !el.isConnected && kit.nameOf(now) === kit.nameOf(el))) said.push(`afterwards the focus is on ${now && now !== document.body ? kit.say(now).slice(0, 60) : 'nothing'}`)
      return said.length ? `${kit.say(el)}: ${said.join('; ')}` : null
    }, { i: at, opened })
    if (line) lost.push(line)
  }
  return lost
}
