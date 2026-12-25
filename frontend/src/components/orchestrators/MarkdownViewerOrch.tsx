import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { cn } from '@/lib/utils'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { onFileDeletedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { isSameOrChildPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { PageTopicContext } from '@/components/lego_blocks/units/pageTopicContextBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import { MarkdownViewerContext, type MarkdownSavedCallback, type OpenMarkdownOptions } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import MarkdownDocumentBlock, {
  type MarkdownViewerMode,
} from '@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock'

// The sheet is resizable like every slide-over (useResizableSheetBlock); it
// keeps the width key it has always had.
const SIDE_SHEET_DEFAULT_WIDTH_BLOCK = 896
const SIDE_SHEET_MIN_WIDTH_BLOCK = 420
const SIDE_SHEET_WRITING_FRACTION_BLOCK = 0.7

function MarkdownSideSheet({
  path,
  initialMode,
  writing = false,
  onSaved,
  onOpenPath,
  onOpenPathForEdit,
  onClose,
}: {
  path: string
  initialMode: MarkdownViewerMode
  writing?: boolean
  onSaved?: MarkdownSavedCallback
  onOpenPath: (path: string) => void
  onOpenPathForEdit: (path: string) => void
  onClose: () => void
}) {
  // A writing sheet keeps its own width, and opens wide: about 70% of the window.
  const { width, resizing, handle } = useResizableSheetBlock(
    writing ? 'markdown-writing' : 'markdown',
    writing ? Math.round(window.innerWidth * SIDE_SHEET_WRITING_FRACTION_BLOCK) : SIDE_SHEET_DEFAULT_WIDTH_BLOCK,
    writing ? { minWidth: SIDE_SHEET_MIN_WIDTH_BLOCK } : { storageKey: STORAGE_KEYS.markdownSideSheetWidth, minWidth: SIDE_SHEET_MIN_WIDTH_BLOCK },
  )

  return (
    <OverlaySurfaceBlock layer={50} onClose={onClose} inPlace>
      <div
        className="fixed inset-0 z-50 ltm-scrim"
        onClick={onClose}
      />

      <div
        role="dialog" aria-modal="true" aria-label={path.split('/').pop()} tabIndex={-1}
        className={cn('fixed inset-y-0 right-0 z-50 w-full outline-none border-l border-border shadow-2xl animate-slide-in', resizing && 'select-none')}
        data-ltm-sheet="" style={{ maxWidth: width }}
      >
        <MarkdownDocumentBlock
          key={path}
          path={path}
          countsAsReading
          initialMode={initialMode}
          typographyProfile={writing ? 'focus' : undefined}
          onSaved={onSaved}
          onOpenPath={onOpenPath}
          onOpenPathForEdit={onOpenPathForEdit}
          onClose={onClose}
          showCloseButton
          className="h-full"
        />
        <SheetResizeHandleBlock {...handle} />
      </div>
    </OverlaySurfaceBlock>
  )
}

export function MarkdownViewerProvider({ children }: { children: ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string | null>(null)
  const [currentMode, setCurrentMode] = useState<MarkdownViewerMode>('view')
  const [onSaved, setOnSaved] = useState<MarkdownSavedCallback | undefined>(undefined)
  const [writing, setWriting] = useState(false)
  const [onOpenTopic, setOnOpenTopic] = useState<((name: string) => void) | undefined>(undefined)

  const openFile = useCallback((path: string, options?: OpenMarkdownOptions) => {
    setCurrentPath(path)
    setCurrentMode(options?.mode ?? 'view')
    setOnSaved(() => options?.onSaved)
    setWriting(Boolean(options?.writing))
    setOnOpenTopic(() => options?.onOpenTopic)
  }, [])

  const openFileForEdit = useCallback((path: string, options?: Omit<OpenMarkdownOptions, 'mode'>) => {
    setCurrentPath(path)
    setCurrentMode('edit')
    setOnSaved(() => options?.onSaved)
    setWriting(Boolean(options?.writing))
    setOnOpenTopic(() => options?.onOpenTopic)
  }, [])

  const closeFile = useCallback(() => {
    setCurrentPath(null)
    setCurrentMode('view')
    setOnSaved(undefined)
    setWriting(false)
    setOnOpenTopic(undefined)
  }, [])

  // Deleted from its own menu, or from elsewhere: there is nothing left to show.
  useEffect(() => onFileDeletedBlock((path) => {
    if (currentPath && isSameOrChildPathBlock(currentPath, path)) closeFile()
  }), [closeFile, currentPath])

  useEffect(() => {
    if (!currentPath) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [currentPath])

  return (
    <MarkdownViewerContext.Provider value={{ openFile, openFileForEdit, closeFile, currentPath, currentMode }}>
      {children}
      {currentPath && (
        <DocumentInSheetContext.Provider value>
        <PageTopicContext.Provider value={onOpenTopic}>
          <MarkdownSideSheet
            // Writing and reading sheets size themselves differently: remount on a switch.
            key={writing ? 'writing' : 'reading'}
            path={currentPath}
            initialMode={currentMode}
            writing={writing}
            onSaved={onSaved}
            onOpenPath={openFile}
            onOpenPathForEdit={openFileForEdit}
            onClose={closeFile}
          />
        </PageTopicContext.Provider>
        </DocumentInSheetContext.Provider>
      )}
    </MarkdownViewerContext.Provider>
  )
}
