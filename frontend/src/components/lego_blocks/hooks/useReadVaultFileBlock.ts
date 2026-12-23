import { useCallback } from 'react'
import { useMarkdownViewer } from '@/components/orchestrators/MarkdownViewerOrch'

/**
 * Returns a function that opens a vault file over the page, in the app's sheet
 * at the right. It is read and written there as anywhere, and closing it leaves
 * the person where they were. `useOpenVaultFileBlock` goes to the file instead.
 */
export function useReadVaultFileBlock(): (path: string) => void {
  const { openFile } = useMarkdownViewer()
  return useCallback((path: string) => openFile(path), [openFile])
}
