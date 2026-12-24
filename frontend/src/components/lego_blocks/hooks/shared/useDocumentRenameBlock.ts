// The name in an open document's header, and changing it there.
//
// What is typed is saved first: the file is moved, and words that are only in
// the editor would stay behind. If that save fails the name stays.

import { useCallback, useEffect, useRef, useState } from 'react'

import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { shownFileNameBlock, typedFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { holdOpenFileBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'

export function useDocumentRenameBlock({ path, filename, isEditing, canRenameInHeader, saveAll, onOpenPath, onOpenPathForEdit, what = 'note' }: {
  path: string
  filename: string
  isEditing: boolean
  canRenameInHeader: boolean
  /** False: the file does not hold everything typed. */
  saveAll: () => Promise<boolean>
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
  /** What the file is, for the person: "this note". */
  what?: string
}) {
  const onIos = useUILayoutBlock().layout.surface === 'capacitor-ios'
  const shownName = onIos ? shownFileNameBlock(filename) : filename
  const [filenameDraft, setFilenameDraft] = useState('')
  const [isHeaderRenameActive, setIsHeaderRenameActive] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)
  const headerRenameInputRef = useRef<HTMLInputElement | null>(null)
  // Enter commits and the field then goes; its blur must not commit again.
  const doneRef = useRef(false)

  useEffect(() => {
    setFilenameDraft(shownName)
    setRenameError(null)
    setRenaming(false)
    setIsHeaderRenameActive(false)
  }, [shownName])

  useEffect(() => {
    if (isEditing) return
    setIsHeaderRenameActive(false)
  }, [isEditing])

  useEffect(() => {
    if (!isHeaderRenameActive) return
    const input = headerRenameInputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [isHeaderRenameActive])

  const commitHeaderRename = useCallback(async (typed?: string) => {
    if (doneRef.current || !isEditing || !canRenameInHeader || renaming) return
    doneRef.current = true
    const said = (typed ?? filenameDraft).trim()
    const nextName = onIos ? typedFileNameBlock(said, filename) : said
    if (!nextName || nextName === filename) {
      setFilenameDraft(shownName)
      setIsHeaderRenameActive(false)
      return
    }

    setRenaming(true)
    setRenameError(null)
    // The save below may end the editing (a table's does), and it goes on at the new name.
    const stop = holdOpenFileBlock(() => ({ path, isEditing: true, saveFirst: async () => true }))
    try {
      if (!(await saveAll())) throw new Error(`Not renamed: this ${what} could not be saved first.`)
      const nextPath = await renameVaultPathOrch(path, nextName)
      setFilenameDraft(nextPath.split('/').pop() || nextPath)
      setIsHeaderRenameActive(false)
      dispatchGlobalSyncRefreshBlock({ source: 'unknown', requestedAt: Date.now(), vaultSyncAttempted: false, vaultSyncSucceeded: false })
      if (onOpenPathForEdit) onOpenPathForEdit(nextPath)
      else if (onOpenPath) onOpenPath(nextPath)
    } catch (err) {
      setFilenameDraft(shownName)
      setRenameError(err instanceof Error ? err.message : 'Failed to rename file')
      doneRef.current = false
    } finally {
      stop()
      setRenaming(false)
    }
  }, [canRenameInHeader, filename, filenameDraft, isEditing, onIos, onOpenPath, onOpenPathForEdit, path, renaming, saveAll, shownName, what])

  const startHeaderRename = useCallback(() => {
    if (!isEditing || !canRenameInHeader || renaming) return
    setFilenameDraft(filename)
    setRenameError(null)
    doneRef.current = false
    setIsHeaderRenameActive(true)
  }, [canRenameInHeader, filename, isEditing, renaming])

  const cancelHeaderRename = useCallback(() => {
    doneRef.current = true
    setFilenameDraft(filename)
    setRenameError(null)
    setIsHeaderRenameActive(false)
  }, [filename])

  return {
    filenameDraft, setFilenameDraft, isHeaderRenameActive, setIsHeaderRenameActive,
    renaming, renameError, setRenameError, headerRenameInputRef, commitHeaderRename, startHeaderRename, cancelHeaderRename,
  }
}
