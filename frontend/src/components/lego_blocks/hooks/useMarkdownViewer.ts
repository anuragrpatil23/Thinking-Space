import { createContext, useContext } from 'react'
import type { MarkdownViewerMode } from '@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock'

export type MarkdownSavedCallback = (result: { output_path: string; revision_path: string | null }) => void

export interface OpenMarkdownOptions {
  mode?: MarkdownViewerMode
  onSaved?: MarkdownSavedCallback
  /** Open the sheet for writing: New Note's editor surface (focus typography,
   *  phone keyboard inset) instead of the plain editor. */
  writing?: boolean
  /** What opens a topic when this file is a live page that asks for one. For this file only: one opened from the sheet has none. */
  onOpenTopic?: (name: string) => void
}

interface MarkdownViewerCtx {
  openFile: (path: string, options?: OpenMarkdownOptions) => void
  openFileForEdit: (path: string, options?: Omit<OpenMarkdownOptions, 'mode'>) => void
  closeFile: () => void
  currentPath: string | null
  currentMode: MarkdownViewerMode
}

export const MarkdownViewerContext = createContext<MarkdownViewerCtx>({
  openFile: () => {},
  openFileForEdit: () => {},
  closeFile: () => {},
  currentPath: null,
  currentMode: 'view',
})

/** Opens a vault file in the app's sheet at the right, from anywhere. MarkdownViewerOrch draws the sheet. */
export function useMarkdownViewer() {
  return useContext(MarkdownViewerContext)
}
