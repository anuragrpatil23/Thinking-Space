import { useCallback, useState } from 'react'
import { BookOpen, X } from 'lucide-react'
import { EmptyStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import {
  useNotebookEntriesBlock,
  flattenNotebookEntries,
  countNotebookPages,
} from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'
import { useNotebookPagesBlock } from '@/components/lego_blocks/hooks/shared/useNotebookPagesBlock'
import { useNotebookTocWidthBlock } from '@/components/lego_blocks/hooks/shared/useNotebookTocWidthBlock'
import NotebookScrollBlock from '@/components/lego_blocks/integrations/NotebookScrollBlock'
import NotebookTocBlock from '@/components/lego_blocks/integrations/NotebookTocBlock'
import MarkdownDocumentBlock from '@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { writeNotebookOrderBlock } from '@/services/lego_blocks/integrations/notebookOrderBlock'

interface NotebookViewOrchProps {
  folderPath: string
  onOpenFile: (path: string) => void
  onClose: () => void
  className?: string
  topBarHidden?: boolean
}

export default function NotebookViewOrch({
  folderPath,
  onOpenFile,
  onClose,
  className,
  topBarHidden = false,
}: NotebookViewOrchProps) {
  const { entries, loading, error, reload } = useNotebookEntriesBlock(folderPath)
  const [tocOpen, setTocOpen] = useState(true)

  /* Kept here, not in the scroll view: that one leaves while a single page shows. */
  const [collapsedFolders, setCollapsedFolders] = useState<ReadonlySet<string>>(new Set())
  const toggleFolder = useCallback((path: string) => setCollapsedFolders((prev) => {
    const next = new Set(prev)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    return next
  }), [])

  const flatEntries = flattenNotebookEntries(entries)
  const fileEntries = flatEntries.filter((e) => e.kind === 'file')
  const totalPages = countNotebookPages(entries)
  const folderName = folderPath.includes('/') ? folderPath.slice(folderPath.lastIndexOf('/') + 1) : folderPath

  const {
    activePagePath, displayPath, showSinglePage, tocViewMode, scrollAreaRef, pageRefsMap,
    scrollToPage, handleSelectPage, handleViewModeChange, handleDocumentOpenPath,
  } = useNotebookPagesBlock({ folderPath, entries, fileEntries, onOpenFile })
  const { width: tocWidth, divider } = useNotebookTocWidthBlock()

  const handleReorderFiles = useCallback(async (folderPath: string, orderedPaths: string[]) => {
    try {
      await writeNotebookOrderBlock(folderPath, orderedPaths)
      await reload()
    } catch (err) {
      tellFailureBlock('The new order could not be saved.', err, 'Notebook')
    }
  }, [reload])

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <BookOpen className="h-4 w-4 text-muted-foreground" />
        <h2 className="min-w-0 truncate text-title font-semibold">{folderName}</h2>
        <span className="shrink-0 text-label leading-4 text-muted-foreground">
          {totalPages} {totalPages === 1 ? 'page' : 'pages'}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="outline" size="sm" on={tocOpen}
            onClick={() => setTocOpen((prev) => !prev)}
          >
            Pages
          </Button>
          <Button
            square size="sm"
            onClick={onClose}
            title="Close notebook view"
          >
            <X />
          </Button>
        </div>
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1">
        {/* TOC sidebar */}
        {tocOpen && (
          <>
            <div
              className="shrink-0 bg-muted/20"
              style={{ width: tocWidth }}
            >
              <NotebookTocBlock
                entries={entries}
                activeEntryPath={showSinglePage ? displayPath : activePagePath}
                activePagePath={showSinglePage ? displayPath : activePagePath}
                onScrollToPage={scrollToPage}
                onSelectPage={handleSelectPage}
                onOpenFile={onOpenFile}
                onReorderFiles={handleReorderFiles}
                viewMode={tocViewMode}
                onViewModeChange={handleViewModeChange}
                totalPages={totalPages}
              />
            </div>

            {/* Resizable divider */}
            <div
              role="separator" aria-orientation="vertical" aria-label="Resize the list of pages" tabIndex={0} {...divider}
              className="group relative w-1 shrink-0 cursor-col-resize bg-border/50 outline-none transition-colors hover:bg-primary/40 focus-visible:bg-[hsl(var(--ring))] active:bg-primary/60"
            >
              <div className="absolute inset-y-0 -left-1 -right-1" />
            </div>
          </>
        )}

        {/* Main content area */}
        <div
          ref={scrollAreaRef}
          className="min-h-0 flex-1 overflow-auto outline-none"
          tabIndex={0}
        >
          {loading && (
            <LoadingStateBlock shape="pane" label="Opening the notebook" />
          )}

          {!loading && error && (
            <DocumentFailedBlock what="This notebook" message={error} />
          )}

          {!loading && !error && fileEntries.length === 0 && (
            <EmptyStateBlock fill icon={BookOpen} title="This folder is empty" />
          )}

          {/* Single-page mode */}
          {!loading && !error && showSinglePage && displayPath && (
            <MarkdownDocumentBlock
              key={displayPath}
              path={displayPath}
              initialMode="view"
              onOpenPath={handleDocumentOpenPath}
              className="h-full min-h-0"
              topBarHidden={topBarHidden}
            />
          )}

          {/* Scroll-all mode */}
          {!loading && !error && !showSinglePage && entries.length > 0 && (
            <NotebookScrollBlock
              entries={entries}
              fileEntries={fileEntries}
              activePagePath={activePagePath}
              pageRefsMap={pageRefsMap}
              collapsedFolders={collapsedFolders}
              onToggleFolder={toggleFolder}
              onOpenFile={onOpenFile}
              topBarHidden={topBarHidden}
            />
          )}
        </div>
      </div>
    </div>
  )
}
