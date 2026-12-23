// Two keys a Mac user presses without thinking, for every page at once: ⌘F goes to the page's own
// search field, ⌘Z takes back what a notice still offers to undo. An open document has its own find
// and its own undo, which are asked first (useDocumentFindBlock, usePdfKeysBlock, the editor).
import { dismissTabNoticeBlock, getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const isWriting = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') !== null

const isShown = (element: HTMLElement): boolean =>
  !element.closest('[inert], [aria-hidden="true"]') && (element.checkVisibility?.({ visibilityProperty: true }) ?? true)

/** Put the cursor in the search field of what is open: the dialog on top, else the page. False when it has none. */
export function focusPageSearchBlock(): boolean {
  const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')].filter(isShown)
  const inside: ParentNode = dialogs[dialogs.length - 1] ?? document
  const field = [...inside.querySelectorAll<HTMLInputElement>('input[type="search"], [data-ltm-page-search] input')].find(isShown)
  if (!field) return false
  field.focus()
  field.select()
  return true
}

/** Do what "Undo" in the latest notice does. False when nothing is offered, or while something is being written. */
export function undoFromNoticeBlock(target: EventTarget | null): boolean {
  if (isWriting(target)) return false
  const notice = [...getTabNoticesBlock()].reverse().find(({ action }) => action?.label === 'Undo')
  if (!notice?.action) return false
  dismissTabNoticeBlock(notice.id)
  void notice.action.run()
  return true
}
