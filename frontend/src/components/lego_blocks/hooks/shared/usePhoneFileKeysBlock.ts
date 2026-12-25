import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { fileRowMoveBlock, isFileRowKeyBlock } from '@/components/lego_blocks/units/fileRowMoveBlock'
import { isMovingByKeyboardBlock, showKeyboardFocusBlock } from '@/services/lego_blocks/units/keyboardNavBlock'

const rowsIn = (list: HTMLElement | null) => [...(list?.querySelectorAll<HTMLElement>('button[data-path]') ?? [])]
function focusRow(row: HTMLElement | undefined) {
  row?.focus({ preventScroll: true })
  row?.scrollIntoView?.({ block: 'nearest' })
}

/**
 * The iPhone's files (and an iPad's narrow window) by keys, with the wide list's moves (fileRowMoveBlock). The rows
 * stay buttons, so Return opens one and Tab goes from one to the next. They are read from the page: the same note can
 * stand in Lately and in its folder. A folder gone into or out of by a key keeps the focus in the list.
 */
export function usePhoneFileKeysBlock({ listRef, folder, isListed, onFold, onOut, onShowAll }: {
  listRef: RefObject<HTMLElement | null>
  folder: string
  /** The folder's rows are drawn. */
  isListed: boolean
  onFold: (folderPath: string) => void
  /** Out of the folder; null at the top. */
  onOut: (() => void) | null
  /** A long folder draws its first rows only: End asks for the rest. Null when all are drawn. */
  onShowAll: (() => void) | null
}): (event: KeyboardEvent<HTMLElement>) => void {
  const wantsLast = useRef(false)
  useLayoutEffect(() => {
    if (!wantsLast.current || onShowAll !== null) return
    wantsLast.current = false
    focusRow(rowsIn(listRef.current).pop())
  }, [listRef, onShowAll])

  const shown = useRef(folder)
  useLayoutEffect(() => {
    if (shown.current === folder || !isListed) return
    const left = shown.current
    shown.current = folder
    // The row that had the focus is gone with its folder; a place somebody went to meanwhile stays
    if (!isMovingByKeyboardBlock() || (document.activeElement && document.activeElement !== document.body)) return
    const rows = rowsIn(listRef.current)
    focusRow(rows.find(row => row.dataset.path === left) ?? rows[0])
  }, [folder, isListed, listRef])

  return (event) => {
    const at = event.target
    if (!(at instanceof HTMLElement) || !at.matches('button[data-path]') || !isFileRowKeyBlock(event.key)) return
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    showKeyboardFocusBlock()
    if (event.key === 'End' && onShowAll) {
      wantsLast.current = true
      onShowAll()
      return
    }
    const rows = rowsIn(listRef.current)
    const told = rows.map(row => ({ path: row.dataset.path ?? '', isOpen: row.dataset.open === undefined ? undefined : row.dataset.open === 'true' }))
    const move = fileRowMoveBlock(event.key, told, rows.indexOf(at))
    if (move === 'fold') onFold(at.dataset.path ?? '')
    else if (move === 'out') onOut?.()
    else if (move !== null) focusRow(rows[move.to])
  }
}
