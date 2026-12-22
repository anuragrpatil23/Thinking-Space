/**
 * The element that scrolls what `element` is in: its nearest ancestor that can scroll, or null.
 * Ask for it rather than naming one (`.ltm-app-main`): a page set inside another place's frame
 * scrolls in that frame, and a listener on the shell then hears nothing.
 */
export function scrollParentBlock(element: Element | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node
  }
  return null
}
