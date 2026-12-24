import { useCallback } from 'react'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'

export interface ReadVaultFileOptionsBlock {
  /** `edit` opens it ready to type in. Default `view`; the person can go from one to the other in the sheet. */
  mode?: 'view' | 'edit'
  /** With `edit`: on New Note's writing page instead of the plain editor. */
  writing?: boolean
  /** Told after each save of the file, so that the page can read it again. */
  onSaved?: () => void
}

/**
 * Returns a function that opens a vault file over the page, in the app's sheet
 * at the right. It is read and written there as anywhere, and closing it leaves
 * the person where they were. `useOpenVaultFileBlock` goes to the file instead.
 *
 *   const readFile = useReadVaultFileBlock()
 *   readFile(record.path)
 *   readFile(record.path, { mode: 'edit', writing: true, onSaved: reload })
 */
export function useReadVaultFileBlock(): (path: string, options?: ReadVaultFileOptionsBlock) => void {
  const { openFile } = useMarkdownViewer()
  return useCallback((path: string, options?: ReadVaultFileOptionsBlock) => openFile(path, options), [openFile])
}
