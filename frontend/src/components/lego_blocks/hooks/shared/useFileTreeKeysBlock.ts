import { isValidElement, useCallback, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { isMovingByKeyboardBlock, showKeyboardFocusBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'

interface TreeRow { path: string; isOpen?: boolean }

/**
 * The file list by keys, as in Finder's list: up and down, right to open and go in, left to close
 * and go out, Home and End. A row is `role="treeitem"` with its `data-path`, a folder's with
 * `aria-expanded`, and `tabIndex` -1: the list is one Tab stop. The rows know nothing else of it,
 * and an arrow draws nothing again: the focus moves by itself. Only a row that is not drawn yet
 * (WindowedRowsBlock) is asked for first: give `wantedPath` to its `keepPaths`.
 */
export function useFileTreeKeysBlock({ rows, selectedPaths, onToggle, onRename }: {
  rows: ReactNode
  /** The file and the folder that are selected: where the focus goes first, and what Enter renames. */
  selectedPaths: ReadonlyArray<string | null>
  onToggle: (folderPath: string) => void
  onRename: (path: string, kind: 'file' | 'folder') => void
}) {
  const treeRef = useRef<HTMLDivElement | null>(null)
  const lastPath = useRef<string | null>(null)
  const [wantedPath, setWantedPath] = useState<string | null>(null)

  const focusRow = useCallback((path: string): boolean => {
    const row = treeRef.current?.querySelector<HTMLElement>(`[role="treeitem"][data-path="${CSS.escape(path)}"]`)
    if (!row) return false
    row.focus({ preventScroll: true })
    row.scrollIntoView?.({ block: 'nearest' })
    return true
  }, [])

  useLayoutEffect(() => {
    if (wantedPath === null) return
    focusRow(wantedPath)
    setWantedPath(null)
  }, [focusRow, wantedPath])

  const latest = useRef({ rows, selectedPaths, onToggle, onRename })
  latest.current = { rows, selectedPaths, onToggle, onRename }

  const treeProps = useMemo(() => {
    const list = (): TreeRow[] => (Array.isArray(latest.current.rows) ? latest.current.rows : []).flatMap((row: ReactNode) => {
      const props = isValidElement<Record<string, unknown>>(row) ? row.props : null
      return props?.role === 'treeitem' ? [{ path: props['data-path'] as string, isOpen: props['aria-expanded'] as boolean | undefined }] : []
    })
    const go = (row: TreeRow | undefined) => { if (row && !focusRow(row.path)) setWantedPath(row.path) }
    const goIn = () => {
      const all = list()
      go(all.find((row) => row.path === lastPath.current) ?? latest.current.selectedPaths.map((path) => all.find((row) => row.path === path)).find(Boolean) ?? all[0])
    }
    return {
      ref: treeRef,
      role: 'tree',
      'aria-label': 'Files',
      tabIndex: 0,
      onFocus: (event: FocusEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) {
          lastPath.current = event.target.dataset.path ?? lastPath.current
          return
        }
        // Pressed with the mouse between two rows: going to a row would scroll the list under the pointer
        if (isMovingByKeyboardBlock()) goIn()
      },
      onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
        const at = event.target
        if (!(at instanceof HTMLElement) || event.metaKey || event.ctrlKey || event.altKey) return
        const isMove = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)
        if (at === event.currentTarget && isMove) {
          event.preventDefault()
          showKeyboardFocusBlock()
          goIn()
          return
        }
        if (at.getAttribute('role') !== 'treeitem') return
        if (event.key === 'Tab') {
          // Back out of the list, not to the list itself, which would send the focus in again
          const tree = event.currentTarget
          if (event.shiftKey) { tree.tabIndex = -1; window.setTimeout(() => { tree.tabIndex = 0 }) }
          return
        }
        const path = at.dataset.path ?? ''
        if (event.key === 'Enter') {
          if (!latest.current.selectedPaths.includes(path)) return
          event.preventDefault()
          event.stopPropagation()
          latest.current.onRename(path, at.hasAttribute('aria-expanded') ? 'folder' : 'file')
          return
        }
        if (!isMove) return
        event.preventDefault()
        showKeyboardFocusBlock()
        const all = list()
        const index = all.findIndex((row) => row.path === path)
        const isOpen = all[index]?.isOpen
        if (event.key === 'ArrowDown') go(all[index + 1])
        else if (event.key === 'ArrowUp') go(all[index - 1])
        else if (event.key === 'Home') go(all[0])
        else if (event.key === 'End') go(all[all.length - 1])
        else if (event.key === 'ArrowRight') {
          if (isOpen === false) latest.current.onToggle(path)
          else if (isOpen && all[index + 1]?.path.startsWith(`${path}/`)) go(all[index + 1])
        } else if (isOpen) latest.current.onToggle(path)
        else go(all.find((row) => row.path === getParentPath(path)))
      },
    } as const
  }, [focusRow])

  return { treeProps, wantedPath }
}
