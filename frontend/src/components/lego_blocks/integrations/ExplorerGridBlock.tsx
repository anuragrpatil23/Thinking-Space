import { useCallback, useMemo, type MouseEvent } from 'react'
import NotebookTocBlock from '@/components/lego_blocks/integrations/NotebookTocBlock'
import { countNotebookPages, type NotebookEntry } from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { buildNotebookEntriesFromLoadedNodes, type ExplorerMenuAtBlock, type NodeState } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { writeSortOrdersBlock } from '@/services/lego_blocks/integrations/notebookOrderBlock'
import { writeNotebookSidecarBlock } from '@/services/lego_blocks/integrations/notebookSidecarBlock'

interface ExplorerGridBlockProps {
  nodes: Record<string, NodeState>
  expandedPaths: string[]
  normalizedQuery: string
  pathMatchesSearch: (path: string) => boolean
  selectedFilePath: string | null
  selectedFolderPath: string | null
  activeFilePath: string | null
  setSelectedFilePath: (path: string | null) => void
  setSelectedFolderPath: (path: string | null) => void
  setContextMenu: (at: ExplorerMenuAtBlock) => void
  loadPath: (path: string, force?: boolean) => Promise<void>
  onSelectFile?: (path: string) => void
  onOpenFile: (path: string) => void
  onToggleFolder: (path: string) => void
}

/** The file list's grid view: the files of the open folders as pages. */
export default function ExplorerGridBlock({
  nodes, expandedPaths, normalizedQuery, pathMatchesSearch, selectedFilePath, selectedFolderPath, activeFilePath,
  setSelectedFilePath, setSelectedFolderPath, setContextMenu, loadPath, onSelectFile, onOpenFile, onToggleFolder,
}: ExplorerGridBlockProps) {
  const filteredNotebookEntries = useMemo(() => {
    const notebookEntries = buildNotebookEntriesFromLoadedNodes(nodes, expandedPaths)
    if (!normalizedQuery) return notebookEntries

    function filterEntries(items: NotebookEntry[]): NotebookEntry[] {
      const next: NotebookEntry[] = []

      for (const item of items) {
        if (item.kind === 'file') {
          if (pathMatchesSearch(item.path)) next.push(item)
          continue
        }

        const children = item.children ? filterEntries(item.children) : []
        if (pathMatchesSearch(item.path) || children.length > 0) {
          next.push({ ...item, children })
        }
      }

      return next
    }

    return filterEntries(notebookEntries)
  }, [expandedPaths, nodes, normalizedQuery, pathMatchesSearch])

  const handleNotebookReorderFiles = useCallback(async (folderPath: string, orderedPaths: string[]) => {
    try {
      await writeSortOrdersBlock(orderedPaths)
      await writeNotebookSidecarBlock(folderPath, orderedPaths)
      void loadPath(folderPath, true)
    } catch (err) {
      console.error('Failed to persist explorer notebook reorder:', err)
    }
  }, [loadPath])

  const handleNotebookSelectPage = useCallback((path: string) => {
    setSelectedFilePath(path)
    setSelectedFolderPath(getParentPath(path))
    onSelectFile?.(path)
    onOpenFile(path)
  }, [onOpenFile, onSelectFile, setSelectedFilePath, setSelectedFolderPath])

  const handleNotebookSelectFolder = useCallback((path: string) => {
    setSelectedFilePath(null)
    setSelectedFolderPath(path)
  }, [setSelectedFilePath, setSelectedFolderPath])

  const handleNotebookEntryContextMenu = useCallback((entry: NotebookEntry, event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (entry.kind === 'file') {
      setSelectedFilePath(entry.path)
      setSelectedFolderPath(getParentPath(entry.path))
    } else {
      setSelectedFolderPath(entry.path)
    }
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      path: entry.path,
      kind: entry.kind,
    })
  }, [setContextMenu, setSelectedFilePath, setSelectedFolderPath])

  const handleNotebookEntryContextMenuRequest = useCallback((entry: NotebookEntry, anchorRect: DOMRect) => {
    if (entry.kind === 'file') {
      setSelectedFilePath(entry.path)
      setSelectedFolderPath(getParentPath(entry.path))
    } else {
      setSelectedFilePath(null)
      setSelectedFolderPath(entry.path)
    }
    setContextMenu({
      x: anchorRect.left + Math.min(anchorRect.width / 2, 24),
      y: anchorRect.top + Math.min(anchorRect.height / 2, 16),
      path: entry.path,
      kind: entry.kind,
    })
  }, [setContextMenu, setSelectedFilePath, setSelectedFolderPath])

  if (filteredNotebookEntries.length === 0) {
    return (
      <div className="px-3 py-4 text-reading leading-5 text-muted-foreground">
        {normalizedQuery
          ? 'No matching files in the expanded folders.'
          : 'Expand one or more folders to use grid view.'}
      </div>
    )
  }

  return (
    <NotebookTocBlock
      entries={filteredNotebookEntries}
      activeEntryPath={selectedFilePath ?? selectedFolderPath}
      activePagePath={activeFilePath}
      onScrollToPage={() => {}}
      onSelectPage={handleNotebookSelectPage}
      onSelectFolder={handleNotebookSelectFolder}
      onToggleFolder={onToggleFolder}
      onOpenFile={onOpenFile}
      onReorderFiles={handleNotebookReorderFiles}
      viewMode="grid"
      onViewModeChange={() => {}}
      totalPages={countNotebookPages(filteredNotebookEntries)}
      showHeader={false}
      onEntryContextMenu={handleNotebookEntryContextMenu}
      onEntryContextMenuRequest={handleNotebookEntryContextMenuRequest}
    />
  )
}
