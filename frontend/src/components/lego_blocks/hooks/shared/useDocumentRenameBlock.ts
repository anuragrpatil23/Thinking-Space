// The name in an open document's header, and changing it there.
//
// What is typed is saved first: the file is moved, and words that are only in
// the editor would stay behind. If that save fails the name stays.

import { useCallback, useEffect, useRef, useState } from 'react'

import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'

export function useDocumentRenameBlock({ path, filename, isEditing, canRenameInHeader, saveAll, onOpenPath, onOpenPathForEdit }: {
  path: string
  filename: string
  isEditing: boolean
  canRenameInHeader: boolean
  /** False: the file does not hold everything typed. */
  saveAll: () => Promise<boolean>
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
}) {
  const [filenameDraft, setFilenameDraft] = useState('')
  const [isHeaderRenameActive, setIsHeaderRenameActive] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)
  const headerRenameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setFilenameDraft(filename)
    setRenameError(null)
    setRenaming(false)
    setIsHeaderRenameActive(false)
  }, [filename])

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

  const commitHeaderRename = useCallback(async () => {
    if (!isEditing || !canRenameInHeader || renaming) return
    const nextName = filenameDraft.trim()
    if (!nextName || nextName === filename) {
      setFilenameDraft(filename)
      setIsHeaderRenameActive(false)
      return
    }

    setRenaming(true)
    setRenameError(null)
    try {
      if (!(await saveAll())) throw new Error('Not renamed: this note could not be saved first.')
      const nextPath = await renameVaultPathOrch(path, nextName)
      setFilenameDraft(nextPath.split('/').pop() || nextPath)
      setIsHeaderRenameActive(false)
      dispatchGlobalSyncRefreshBlock({ source: 'unknown', requestedAt: Date.now(), vaultSyncAttempted: false, vaultSyncSucceeded: false })
      if (onOpenPathForEdit) onOpenPathForEdit(nextPath)
      else if (onOpenPath) onOpenPath(nextPath)
    } catch (err) {
      setFilenameDraft(filename)
      setRenameError(err instanceof Error ? err.message : 'Failed to rename file')
    } finally {
      setRenaming(false)
    }
  }, [canRenameInHeader, filename, filenameDraft, isEditing, onOpenPath, onOpenPathForEdit, path, renaming, saveAll])

  const startHeaderRename = useCallback(() => {
    if (!isEditing || !canRenameInHeader || renaming) return
    setFilenameDraft(filename)
    setRenameError(null)
    setIsHeaderRenameActive(true)
  }, [canRenameInHeader, filename, isEditing, renaming])

  return {
    filenameDraft, setFilenameDraft, isHeaderRenameActive, setIsHeaderRenameActive,
    renaming, renameError, setRenameError, headerRenameInputRef, commitHeaderRename, startHeaderRename,
  }
}
