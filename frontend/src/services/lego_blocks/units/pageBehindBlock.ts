// The page behind an open sheet or dialog, for a screen reader. `aria-modal` says that nothing outside
// can be used, but Chrome goes on listing the page, so a person using VoiceOver walks out of the
// question into buttons that do nothing. Everything outside is `aria-hidden` while it is open.
//
// Written "TRUE": to a browser that is the same as "true", but in this app `[aria-hidden='true']` means a
// place that is not in front (KeptLayerBlock), and the shell's CSS, a drawing's visibility and the checks go
// by it. The page behind a dialog is still in front and must look as it did.
const BEHIND = 'TRUE'

/** Goes on being read: a notice ("Undo") that appears while the dialog is open. */
const SAID = '[aria-live]:not([aria-live="off"])'

let hidden = new Set<Element>()

function outside(node: Element, keep: Element[], found: Set<Element>) {
  for (const child of node.children) {
    const own = hidden.has(child) ? null : child.getAttribute('aria-hidden')
    if (own === 'true' || keep.includes(child) || child.matches('script, style, link, template')) continue
    // One that says it of itself is React's to change: what is in it is hidden instead
    if (own !== null || keep.some(kept => child.contains(kept))) outside(child, keep, found)
    else found.add(child)
  }
}

/** Hides all but `open` (the top sheet or dialog, and the menus over it). With nothing open, the page is as it was. */
export function hidePageBehindBlock(open: Element[]): void {
  const next = new Set<Element>()
  if (open.length > 0) {
    const at = document.activeElement
    // Chrome does not hide what holds the focus, nor anything around it: then all beside it is hidden
    const focused = at && at !== document.body && at !== document.documentElement ? [at] : []
    outside(document.body, [...open, ...focused, ...document.querySelectorAll(SAID)], next)
  }
  for (const element of hidden) if (!next.has(element) && element.getAttribute('aria-hidden') === BEHIND) element.removeAttribute('aria-hidden')
  for (const element of next) element.setAttribute('aria-hidden', BEHIND)
  hidden = next
}
