// What VoiceOver has nothing to say about, on the page as it stands (`npm run look -- PAGE --phone --names`):
// a control without a name, a thing that is pressed and is no control, a page without a heading, a control
// in what is hidden from it, a picture without words. What it does read is written beside the picture, as a tree.

/* global document, getComputedStyle, HTMLElement -- runs in the browser */

/** Runs in the page and needs nothing around it, so that the look build of the iPhone app can run it too. */
export function auditNames() {
  const CONTROL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [contenteditable=true], [role=button], [role=link], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=treeitem], [role=slider], [role=combobox], [role=textbox], [role=gridcell]'
  const found = { noName: [], notAControl: [], heading: [], hiddenControl: [], behind: [], picture: [] }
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
  for (const el of document.querySelectorAll('img')) if (read(el) && !el.hasAttribute('alt') && !el.closest('[aria-label]')) add('picture', what(el))
  return found
}
