// What VoiceOver has nothing to say about, on the page as it stands (`npm run look -- PAGE --phone --names`):
// a control without a name, a thing that is pressed and is no control, a page without a heading, a control
// in what is hidden from it, a picture without words, two words read as one, a mark that says something only to the pointer. What it does read is written beside the picture, as a tree.

/* global document, getComputedStyle, HTMLElement, NodeFilter -- runs in the browser */

/** Runs in the page and needs nothing around it, so that the look build of the iPhone app can run it too. */
export function auditNames() {
  const CONTROL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [contenteditable=true], [role=button], [role=link], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=treeitem], [role=slider], [role=combobox], [role=textbox], [role=gridcell]'
  const found = { noName: [], notAControl: [], heading: [], hiddenControl: [], behind: [], picture: [], glued: [], silent: [] }
  const add = (kind, line) => { if (!found[kind].includes(line)) found[kind].push(line) }
  const drawn = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getClientRects().length > 0
  const read = (el) => drawn(el) && !el.closest('[inert],[aria-hidden="true"]')
  const what = (el) => `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}" .${(el.className?.baseVal ?? el.className ?? '').toString().slice(0, 70)}`
  const spoken = (el) => {
    let words = ''
    for (const at of el.childNodes) {
      if (at.nodeType === 3) words += at.data
      else if (at.nodeType === 1 && at.getAttribute('aria-hidden') !== 'true') words += ` ${at.getAttribute('aria-label') ?? at.getAttribute('alt') ?? (at.tagName.toLowerCase() === 'svg' ? at.querySelector('title')?.textContent ?? '' : spoken(at))}`
    }
    return words
  }
  const nameOf = (el) => (el.getAttribute('aria-label')
    || (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim()
    || [...(el.labels ?? [])].map(spoken).join(' ').trim()
    || spoken(el).trim() || el.getAttribute('title') || el.getAttribute('placeholder') || '').trim()

  for (const el of document.querySelectorAll(CONTROL)) {
    if (!drawn(el)) continue
    if (el.closest('[aria-hidden="true"]') && !el.closest('[inert]') && el.tabIndex >= 0 && !el.disabled) add('hiddenControl', what(el))
    if (!read(el)) continue
    const name = nameOf(el)
    if (!/[\p{L}\p{N}]/u.test(name)) add('noName', `${what(el)}${name ? ` says "${name}"` : ''}`)
  }
  // What React answers a press on, and nothing says so. A scrim that closes is not one: Escape and Close do that.
  for (const el of document.querySelectorAll('main *, [role=dialog] *')) {
    const key = Object.keys(el).find((one) => one.startsWith('__reactProps$'))
    const props = key && el[key]
    if (!props || !(props.onClick || props.onDoubleClick) || !read(el)) continue
    if (el.closest(CONTROL) || el.closest('label') || el.querySelector(CONTROL) || el.getAttribute('role') === 'presentation' || !el.textContent.trim()) continue
    add('notAControl', what(el))
  }
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading]')].filter(read)
  if (!headings.length) add('heading', 'no heading on the page')
  for (const el of document.querySelectorAll('main *, [role=dialog] *')) {
    if (!(el instanceof HTMLElement) || !read(el) || el.children.length || !el.textContent.trim()) continue
    const style = getComputedStyle(el)
    if (parseFloat(style.fontSize) >= 20 && Number(style.fontWeight) >= 600 && !el.closest('h1, h2, h3, h4, h5, h6, [role=heading], button, a, input, [contenteditable=true], .cm-editor')) add('heading', `looks like one: ${what(el)}`)
  }
  const modal = [...document.querySelectorAll('[aria-modal="true"]')].filter(read).at(-1)
  if (modal) for (const el of document.querySelectorAll(CONTROL)) if (read(el) && !modal.contains(el)) add('behind', what(el))
  // "This week30h": two pieces with only a margin between them are read as one word.
  for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6, button, a[href], [role=button], [role=tab], [role=option], [role=treeitem], td, th, label')) {
    if (!read(el) || el.hasAttribute('aria-label')) continue
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (node) => (node.data.trim() && read(node.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) })
    let last = null
    for (let node = walk.nextNode(); node; last = node, node = walk.nextNode()) {
      if (!last || !/[\p{L}\p{N}%]$/u.test(last.data) || !/^[\p{L}\p{N}]/u.test(node.data)) continue
      const between = document.createRange()
      between.setStart(last, last.data.length); between.setEnd(node, 0)
      const inline = (one, top) => { for (let at = one.parentElement; at && at !== top; at = at.parentElement) if (getComputedStyle(at).display !== 'inline') return false; return true }
      const top = between.commonAncestorContainer
      // What was searched for is marked in the middle of a word: there it is one.
      if (last.parentElement.closest('mark') || node.parentElement.closest('mark')) continue
      if (between.toString() === '' && inline(last, top) && inline(node, top) && getComputedStyle(top).display.includes('flex') === false && !between.cloneContents().querySelector('br')) {
        const gap = node.parentElement.getBoundingClientRect().left - last.parentElement.getBoundingClientRect().right
        add('glued', `"${last.data.slice(-20)}|${node.data.slice(0, 20)}" in ${what(el)}${gap > 1 ? '' : ' (no gap seen)'}`)
      }
    }
  }
  // A dot or a square whose only words come under the pointer: Chrome gives VoiceOver nothing of its `title`.
  for (const el of document.querySelectorAll('span[title], div[title], i[title]')) {
    if (read(el) && !el.textContent.trim() && !el.children.length && !el.closest('[role=img], [aria-label]:not([role=dialog], [role=region], nav, section, main, aside)')) add('silent', `"${el.title.slice(0, 60)}" .${el.className.toString().slice(0, 60)}`)
  }
  for (const el of document.querySelectorAll('img')) if (read(el) && !el.hasAttribute('alt') && !el.closest('[aria-label]')) add('picture', what(el))
  return found
}
