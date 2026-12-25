import { useCallback, useEffect, useRef, useState } from 'react'
import { getLeafName, getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { ExplorerActionResult, ExplorerPathKind, InlineRenameState, NodeState, PendingRenameState } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { keptFileEndingBlock, shownFileNameBlock, typedFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'

/** Renaming a row of the file list in place. A row just made waits as `pendingRename` until it is drawn, then its name opens. */
export function useExplorerRenameBlock({ nodes, selectRow, loadPath, onRenamePath, hideEndings = false }: {
  nodes: Record<string, NodeState>
  selectRow: (path: string, kind: ExplorerPathKind) => void
  loadPath: (path: string, force?: boolean) => Promise<void>
  onRenamePath?: (path: string, kind: ExplorerPathKind, nextName: string) => ExplorerActionResult
  /** The rows show names without their usual ending (the iPhone and iPad): so does the field, and the ending is kept. */
  hideEndings?: boolean
}) {
  const [pendingRename, setPendingRename] = useState<PendingRenameState | null>(null)
  const [inlineRename, setInlineRename] = useState<InlineRenameState | null>(null)
  const inlineRenameSession = inlineRename ? `${inlineRename.kind}:${inlineRename.path}` : null

  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const renameSubmittingRef = useRef(false)
  // Prevents the Enter keydown that opened the rename from immediately committing it
  const renameJustOpenedRef = useRef(false)
  // Tracks the latest inlineRename state as a ref so commitInlineRename always
  // reads the current value even when called from onBlur after unmount (stale closure).
  const inlineRenameRef = useRef<InlineRenameState | null>(null)
  inlineRenameRef.current = inlineRename

  const rowRefKey = useCallback((kind: ExplorerPathKind, path: string) => `${kind}:${path}`, [])

  const bindRowRef = useCallback(
    (kind: ExplorerPathKind, path: string) => (node: HTMLButtonElement | null) => {
      const key = rowRefKey(kind, path)
      if (node) rowRefs.current.set(key, node)
      else rowRefs.current.delete(key)
    },
    [rowRefKey],
  )

  const beginInlineRename = useCallback((path: string, kind: ExplorerPathKind) => {
    setPendingRename(null)
    if (!onRenamePath) return // nothing here can be renamed (the iPhone): no field that could not keep what is typed
    preloadInlineEditorBlock()
    renameJustOpenedRef.current = true
    setInlineRename({
      path,
      kind,
      value: hideEndings && kind === 'file' ? shownFileNameBlock(getLeafName(path)) : getLeafName(path),
    })
    selectRow(path, kind)
  }, [hideEndings, onRenamePath, selectRow])

  const cancelInlineRename = useCallback(() => {
    if (!inlineRename) return
    const key = rowRefKey(inlineRename.kind, inlineRename.path)
    const row = rowRefs.current.get(key)
    setInlineRename(null)
    setPendingRename(null)
    if (row) {
      window.requestAnimationFrame(() => row.focus())
    }
  }, [inlineRename, rowRefKey])

  const commitInlineRename = useCallback(async () => {
    // Use inlineRenameRef.current (not inlineRename from closure) so that if onBlur
    // fires after a successful Enter-commit (when the input unmounts while focused),
    // we see the already-cleared null and bail out instead of double-committing.
    if (!inlineRenameRef.current || renameSubmittingRef.current) return
    const currentPath = inlineRenameRef.current.path
    const currentKind = inlineRenameRef.current.kind
    const original = getLeafName(currentPath)
    const typed = inlineRenameRef.current.value.trim()
    const trimmed = currentKind !== 'file' ? typed : hideEndings ? typedFileNameBlock(typed, original) : keptFileEndingBlock(typed, original)

    if (!trimmed || trimmed === original) {
      cancelInlineRename()
      return
    }

    if (!onRenamePath) {
      cancelInlineRename()
      return
    }

    renameSubmittingRef.current = true
    try {
      const result = await onRenamePath(currentPath, currentKind, trimmed)
      const nextPath = typeof result === 'string' ? result : currentPath
      selectRow(nextPath, currentKind)
      setInlineRename(null)
      void loadPath(getParentPath(nextPath), true)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Rename failed'
      window.alert(message)
    } finally {
      renameSubmittingRef.current = false
    }
  }, [cancelInlineRename, hideEndings, loadPath, onRenamePath, selectRow])

  useEffect(() => {
    if (!pendingRename) return
    const key = rowRefKey(pendingRename.kind, pendingRename.path)
    const node = rowRefs.current.get(key)
    if (!node) return
    // Auto-open the rename input immediately instead of just focusing the
    // button and waiting for the user to press Enter.
    const rafId = window.requestAnimationFrame(() => {
      beginInlineRename(pendingRename.path, pendingRename.kind)
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [nodes, pendingRename, rowRefKey, beginInlineRename])

  useEffect(() => {
    if (!inlineRenameSession) return
    // The editor focuses and selects itself (autoFocus + selectOnFocus); this
    // only lets Enter commit once the keystroke that opened it has passed.
    const rafId = window.requestAnimationFrame(() => {
      renameJustOpenedRef.current = false
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [inlineRenameSession])

  return { pendingRename, setPendingRename, inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, beginInlineRename, cancelInlineRename, commitInlineRename }
}
