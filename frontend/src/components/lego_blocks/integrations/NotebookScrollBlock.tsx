import { useCallback, useMemo, type MutableRefObject } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  countNotebookPages,
  notebookPageNumbersBlock,
  type NotebookEntry,
} from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'
import NotebookPageBlock from '@/components/lego_blocks/integrations/NotebookPageBlock'

const WINDOW_SIZE = 5

/** Every page of a notebook under one another, its folders as headings that fold. */
export default function NotebookScrollBlock({
  entries, fileEntries, activePagePath, pageRefsMap, collapsedFolders, onToggleFolder, onOpenFile, topBarHidden,
}: {
  entries: NotebookEntry[]
  fileEntries: NotebookEntry[]
  activePagePath: string | null
  /** The element of each page, for scrolling to it and seeing which one shows. */
  pageRefsMap: MutableRefObject<Map<string, HTMLDivElement>>
  collapsedFolders: ReadonlySet<string>
  onToggleFolder: (path: string) => void
  onOpenFile: (path: string) => void
  topBarHidden: boolean
}) {
  // Compute a window of pages to force-mount around the active page (for instant TOC click)
  const forceMountPaths = useMemo(() => {
    const set = new Set<string>()
    if (!activePagePath) return set
    const idx = fileEntries.findIndex((e) => e.path === activePagePath)
    if (idx === -1) return set
    const start = Math.max(0, idx - WINDOW_SIZE)
    const end = Math.min(fileEntries.length, idx + WINDOW_SIZE + 1)
    for (let i = start; i < end; i++) set.add(fileEntries[i].path)
    return set
  }, [activePagePath, fileEntries])

  const bindPageRef = useCallback((path: string) => (el: HTMLDivElement | null) => {
    if (el) pageRefsMap.current.set(path, el)
    else pageRefsMap.current.delete(path)
  }, [pageRefsMap])

  const pageNumbers = useMemo(() => notebookPageNumbersBlock(entries), [entries])

  function renderEntries(items: NotebookEntry[]) {
    return items.map((entry) => {
      if (entry.kind === 'folder') {
        const isCollapsed = collapsedFolders.has(entry.path)
        const childFileCount = entry.children ? countNotebookPages(entry.children) : 0
        return (
          <div key={entry.path} className="mt-8 first:mt-0">
            <button
              type="button"
              className="mb-4 flex w-full items-center gap-2 border-b border-border/40 pb-2 text-left"
              onClick={() => onToggleFolder(entry.path)}
            >
              {isCollapsed
                ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                : <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              }
              <span className="text-reading leading-5 font-semibold text-foreground">{entry.name}</span>
              <span className="text-label leading-4 text-muted-foreground">
                {childFileCount} {childFileCount === 1 ? 'page' : 'pages'}
              </span>
            </button>
            {!isCollapsed && entry.children && entry.children.length > 0 && (
              <div className="space-y-6 pl-0">
                {renderEntries(entry.children)}
              </div>
            )}
          </div>
        )
      }

      return (
        <div
          key={entry.path}
          ref={bindPageRef(entry.path)}
          data-notebook-path={entry.path}
          className="scroll-mt-4"
        >
          <NotebookPageBlock
            entry={entry}
            pageNumber={pageNumbers.get(entry.path) ?? 0}
            onOpenFile={onOpenFile}
            topBarHidden={topBarHidden}
            forceMount={forceMountPaths.has(entry.path)}
          />
        </div>
      )
    })
  }

  return <div className="mx-auto max-w-3xl space-y-6 p-6">{renderEntries(entries)}</div>
}
