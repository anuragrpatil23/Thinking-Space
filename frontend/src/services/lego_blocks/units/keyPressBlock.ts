import type { KeyboardEvent } from 'react'

/**
 * For words that open the row or the heading they stand in, where a real button would lay them out differently:
 * a stop for Tab, and Enter or Space is the click, which goes up to whatever answers it.
 */
export const PRESS_BY_KEYS_BLOCK = {
  role: 'button',
  tabIndex: 0,
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.click()
  },
} as const

/**
 * Shift+F10 opens the menu a right-click opens, on what has the focus: a Mac has no menu key. False where nothing
 * there has one, and in a field, whose menu is the system's.
 */
export function openMenuByKeysBlock(event: Pick<globalThis.KeyboardEvent, 'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey' | 'defaultPrevented'>): boolean {
  if (event.key !== 'F10' || !event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return false
  const at = document.activeElement
  if (!at || at === document.body || at.closest('input, textarea, select, [contenteditable="true"]')) return false
  const box = at.getBoundingClientRect()
  return !at.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + Math.min(box.width / 2, 40), clientY: box.top + Math.min(box.height / 2, 40), button: 2 }))
}
