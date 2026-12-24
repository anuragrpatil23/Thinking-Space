import { forwardRef, type Ref, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useFileTreeKeysBlock } from '@/components/lego_blocks/hooks/shared/useFileTreeKeysBlock'
import { useRevealOpenedFileBlock } from '@/components/lego_blocks/hooks/shared/useRevealOpenedFileBlock'
import { useExplorerSearchBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchBlock'
import { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'
import { useExplorerFoldersBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFoldersBlock'
import { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import { useExplorerDropBlock } from '@/components/lego_blocks/hooks/shared/useExplorerDropBlock'
import { useExplorerRowsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRowsBlock'
import { useExplorerGreetingBlock } from '@/components/lego_blocks/hooks/shared/useExplorerGreetingBlock'
import { explorerRowMenuEntriesBlock } from '@/components/lego_blocks/units/explorerRowMenuBlock'
import ExplorerCalmHeaderBlock from '@/components/lego_blocks/integrations/ExplorerCalmHeaderBlock'
import ExplorerToolbarBlock from '@/components/lego_blocks/integrations/ExplorerToolbarBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import ExplorerFileInfoBlock from '@/components/lego_blocks/units/ExplorerFileInfoBlock'
import ExplorerPathBarBlock from '@/components/lego_blocks/units/ExplorerPathBarBlock'
import ExplorerGridBlock from '@/components/lego_blocks/integrations/ExplorerGridBlock'
import { UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK } from '@/components/lego_blocks/integrations/universalSearchPresetBlock'
import { useExplorerFolderLabelsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFolderLabelsBlock'
import SearchResultSummaryBlock from '@/components/lego_blocks/units/SearchResultSummaryBlock'
import { WindowedRowsBlock } from '@/components/lego_blocks/units/WindowedRowsBlock'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import {
  EXPLORER_PERSISTENCE_PREFIX,
  getParentPath,
  normalizePersistedExpandedPaths,
  type PersistedExplorerState,
  readPersistedExplorerState,
} from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import {
  normalizeExplorerViewMode,
  type ExplorerPathKind,
  type ExplorerViewModeBlock,
  type VaultExplorerBlockProps,
  type VaultExplorerHandle,
} from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { ErrorStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import ContextMenuBlock, {  } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import SessionTelemetryStripBlock from '@/components/lego_blocks/units/SessionTelemetryStripBlock'

function VaultExplorerBlockInner({
  loadEntries,
  onOpenFile,
  onOpenInNewTab,
  onRenamePath,
  loadFileTags,
  selectedPath = null,
  onSelectFile,
  onDropNode,
  onMovePath,
  draggableFiles = false,
  draggableFolders = false,
  title = 'Thinking Space Explorer',
  persistenceKey = 'global',
  listenToGlobalSyncRefresh = false,
  className,
  belowToolbarSlot = null,
  collapseSearchToButton = false,
  calmHeader: calmHeaderProp = false,
  phoneLargeTitle = '',
  sessionTelemetry = null,
  ...handlers
}: VaultExplorerBlockProps, ref: Ref<VaultExplorerHandle>) {
  const { nodes, getNode, loadPath, forgetFolders, loadedPaths } = useExplorerFoldersBlock(loadEntries, listenToGlobalSyncRefresh)
  const storageKey = `${EXPLORER_PERSISTENCE_PREFIX}:${persistenceKey}`

  const initialPersistedState = useMemo(
    () => readPersistedExplorerState(storageKey),
    [storageKey],
  )
  const [expandedPaths, setExpandedPaths] = useState<string[]>(
    () => normalizePersistedExpandedPaths(initialPersistedState?.expandedPaths),
  )
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(
    () => (typeof initialPersistedState?.selectedFolderPath === 'string'
      ? initialPersistedState.selectedFolderPath
      : null),
  )
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(
    () => (typeof initialPersistedState?.selectedFilePath === 'string'
      ? initialPersistedState.selectedFilePath
      : null),
  )
  /* From clicking a folder until a file opens: two guides show which rows
     belong together (explorerGuidesBlock). */
  const [pickingFolder, setPickingFolder] = useState(false)
  useEffect(() => { setPickingFolder(false) }, [selectedFilePath])
  const [viewMode, setViewMode] = useState<ExplorerViewModeBlock>(
    () => normalizeExplorerViewMode(initialPersistedState?.viewMode),
  )
  const [hideFolderLabels, setHideFolderLabels] = useState<boolean>(
    () => initialPersistedState?.hideFolderLabels === true,
  )
  // In compact view the filter collapses to a toolbar button; this reveals it.
  const [compactSearchOpen, setCompactSearchOpen] = useState(false)
  const calmSearchInputRef = useRef<HTMLInputElement | null>(null)

  const [showInfoPanel, setShowInfoPanel] = useState(false)
  const numbersShown = useExplorerNumbersShownBlock()
  const { query, setQuery, normalizedQuery, filterActive, searchRanking, searchTokens, searchCollapsed, foldSearchBranch, isInMatchedFolder, searchListing, pathMatchesSearch } = useExplorerSearchBlock(listenToGlobalSyncRefresh)

  useEffect(() => {
    const persisted = readPersistedExplorerState(storageKey)
    setExpandedPaths(normalizePersistedExpandedPaths(persisted?.expandedPaths))
    setSelectedFolderPath(
      typeof persisted?.selectedFolderPath === 'string' ? persisted.selectedFolderPath : null,
    )
    setSelectedFilePath(
      typeof persisted?.selectedFilePath === 'string' ? persisted.selectedFilePath : null,
    )
    setViewMode(normalizeExplorerViewMode(persisted?.viewMode))
    setHideFolderLabels(persisted?.hideFolderLabels === true)
    forgetFolders()
    void loadPath('', true)
  }, [forgetFolders, loadPath, storageKey])

  const selectRow = useCallback((path: string, kind: ExplorerPathKind) => {
    if (kind === 'file') {
      setSelectedFilePath(path)
      setSelectedFolderPath(getParentPath(path))
    } else {
      setSelectedFolderPath(path)
    }
  }, [])
  const { pendingRename, setPendingRename, inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, beginInlineRename, cancelInlineRename, commitInlineRename } = useExplorerRenameBlock({ nodes, selectRow, loadPath, onRenamePath })

  const treeScrollRef = useRef<HTMLDivElement | null>(null)
  useRevealOpenedFileBlock({ openedPath: selectedPath, selectedFilePath, onOpened: path => selectRow(path, 'file'), nodes, expandedPaths, setExpandedPaths, treeRef: treeScrollRef })

  useEffect(() => {
    for (const path of expandedPaths) {
      if (!path) continue
      const node = getNode(path)
      if (!node.loaded && !node.loading) {
        void loadPath(path)
      }
    }
  }, [expandedPaths, getNode, loadPath])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const payload: PersistedExplorerState = {
        expandedPaths: normalizePersistedExpandedPaths(expandedPaths),
        selectedFolderPath,
        selectedFilePath,
        viewMode,
        hideFolderLabels,
      }
      window.localStorage.setItem(storageKey, JSON.stringify(payload))
    } catch {
      // Ignore persistence failures; explorer should still work in-memory.
    }
  }, [expandedPaths, hideFolderLabels, selectedFilePath, selectedFolderPath, storageKey, viewMode])

  const { telemetrySession, activeTelemetry, telemetryFilterOn, telemetryListOpen, toggleTelemetryFilter, toggleTelemetryList, selectTelemetrySession, describeTelemetryTouch } = useExplorerTelemetryBlock(sessionTelemetry, setExpandedPaths)

  const activeFilePath = selectedFilePath ?? selectedPath ?? null

  const hasTitle = title.trim().length > 0
  /* The calm header (desktop and iPad sidebar): a greeting (Clawd says hello
     once per session), the session line, a soft search pill — and one ＋ and
     one ⋯ instead of a row of five look-alike icons. The iPhone keeps its own
     large-title header. */
  const { largeGreeting, helloNonce, treeScrollProps } = useExplorerGreetingBlock()
  const largeTitle = phoneLargeTitle.trim()
  const hasLargeTitle = largeTitle.length > 0
  const calmHeader = calmHeaderProp && !collapseSearchToButton && !hasLargeTitle
  /* With the session line showing, the header would be three rows before the
     files; search is the one used least from here, so it folds into a ⌕ in
     the greeting row and opens in place when asked. */
  const calmSessionLine = calmHeader && !!sessionTelemetry && sessionTelemetry.all.files.size > 0
  const calmSearchFolded = calmSessionLine && !compactSearchOpen && !query

  const toggleFolder = useCallback(
    (path: string) => {
      // A search branch folds without touching the tree's real expand state.
      if (filterActive && !isInMatchedFolder(path)) {
        foldSearchBranch(path)
        return
      }
      setExpandedPaths(prev => {
        if (prev.includes(path)) return prev.filter(p => p !== path)
        return [...prev, path]
      })
      if (!getNode(path).loaded) {
        void loadPath(path)
      }
    },
    [filterActive, foldSearchBranch, getNode, isInMatchedFolder, loadPath],
  )

  const refreshRoot = useCallback(() => {
    forgetFolders()
    setExpandedPaths([''])
    setSelectedFolderPath(null)
    setSelectedFilePath(null)
    setPendingRename(null)
    void loadPath('', true)
  }, [forgetFolders, loadPath, setPendingRename])

  // Collapse every folder back to the root and clear selection. Keeps loaded
  // nodes cached (unlike refreshRoot) so re-expanding is instant — it's a view
  // reset, not a reload. Wired to the vault footer.
  const collapseAll = useCallback(() => {
    setExpandedPaths([''])
    setSelectedFolderPath(null)
    setSelectedFilePath(null)
    setPendingRename(null)
  }, [setPendingRename])

  useImperativeHandle(ref, () => ({ collapseAll }), [collapseAll])

  const { contextMenu, setContextMenu, runContextAction, openContextMenu, cancelLongPress, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture } = useExplorerMenuBlock({ selectRow, setPendingRename, setExpandedPaths, loadPath, refreshRoot })

  const canDragFiles = draggableFiles || !!onMovePath
  const canDragFolders = draggableFolders
  const { canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget } = useExplorerDropBlock({ onDropNode, onMovePath, loadPath, loadedPaths, setExpandedPaths, setSelectedFilePath, setSelectedFolderPath })

  const isExpanded = useCallback((path: string) => expandedPaths.includes(path), [expandedPaths])

  const { available: folderLabelsAvailable, folderLabel } = useExplorerFolderLabelsBlock(hideFolderLabels)
  const renderPath = useExplorerRowsBlock({
    getNode, isExpanded, viewMode, numbersShown, folderLabel, selectedFilePath, selectedFolderPath, pickingFolder,
    filterActive, searchTokens, searchCollapsed, isInMatchedFolder, searchListing, telemetryFilterOn, activeTelemetry, describeTelemetryTouch,
    canDragFiles, canDragFolders, canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget,
    inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, commitInlineRename, cancelInlineRename, setPendingRename,
    openContextMenu, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture, cancelLongPress,
    toggleFolder, setSelectedFilePath, setSelectedFolderPath, setPickingFolder, onSelectFile, onOpenFile, onOpenInNewTab,
  })

  const rootNode = getNode('')

  const treeContent = useMemo(() => {
    if (rootNode.loading && !rootNode.loaded) return <LoadingStateBlock bare rows={8} label="Reading your vault" />
    if (rootNode.error) return <ErrorStateBlock compact title="Your folder could not be read" description={rootNode.error} onRetry={() => { void loadPath('', true) }} />

    if (filterActive && !searchRanking) {
      return <StateLineBlock kind="waiting">Searching</StateLineBlock>
    }

    const rows = renderPath('', 0)
    if (rows.length === 0) {
      return (
        <div className="px-3 py-4 text-reading leading-5 text-muted-foreground">{filterActive ? 'No matching files or folders.' : 'Nothing here yet. Press + above to write your first note.'}
        </div>
      )
    }

    return rows
  }, [filterActive, loadPath, renderPath, rootNode.error, rootNode.loaded, rootNode.loading, searchRanking])
  const { treeProps, wantedPath } = useFileTreeKeysBlock({ rows: treeContent, selectedPaths: [selectedFilePath, selectedFolderPath], onToggle: toggleFolder, onRename: beginInlineRename })

  /** What the menus can do: every action the page gave. */
  const actions = { ...handlers, onOpenInNewTab, onRenamePath }
  const viewProps = {
    ...actions,
    runContextAction,
    /* New things are made where the person is: the selected folder, or the open file's folder. */
    parentPath: selectedFolderPath ?? (selectedFilePath ? getParentPath(selectedFilePath) : ''),
    viewMode, setViewMode, folderLabelsAvailable, hideFolderLabels, setHideFolderLabels,
    canShowInfo: !!loadFileTags && !!activeFilePath, showInfoPanel, setShowInfoPanel,
  }

  return (
    <div
      className={cn(
      'flex h-full min-h-0 flex-col',
      // Large-title mode makes THIS the scroller (see `phoneLargeTitle`):
      // `position: sticky` is confined to its parent's box, so the bar only
      // pins if its parent is the element that scrolls.
      hasLargeTitle && 'overflow-auto',
      className,
    )}>
      {hasLargeTitle && <PhoneLargeTitleBlock title={largeTitle} />}
      <div className={cn(
        'ltm-vault-explorer-search-wrap px-3',
        // Second sticky row, parked directly under the compact bar's 44pt, so
        // the search/new-file toolbar stays reachable after the big title has
        // scrolled off. Needs its own opaque backdrop — the tree runs beneath.
        hasLargeTitle && 'sticky top-11 z-10 shrink-0 bg-background',
        viewMode === 'compact' ? 'py-1.5' : 'py-2',
      )}>
        {hasTitle && !calmHeader && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-label leading-4 font-semibold text-muted-foreground">
              {title}
            </div>
          </div>
        )}

        {calmHeader && (
          <ExplorerCalmHeaderBlock
            {...viewProps}
            {...{ largeGreeting, helloNonce, sessionTelemetry, telemetrySession, telemetryFilterOn, telemetryListOpen, toggleTelemetryFilter, toggleTelemetryList, selectTelemetrySession, calmSessionLine, calmSearchFolded }}
            onToggleSearch={() => {
              if (!calmSearchFolded) {
                setQuery('')
                setCompactSearchOpen(false)
                return
              }
              setCompactSearchOpen(true)
              window.requestAnimationFrame(() => calmSearchInputRef.current?.focus())
            }}
          />
        )}

        {((calmHeader && !calmSearchFolded) || (!calmHeader && ((viewMode !== 'compact' && !collapseSearchToButton) || compactSearchOpen || query))) && (
          <div data-ltm-page-search
            className="flex w-full items-center"
            /* A search opened from the ⌕ folds back once it is left empty. */
            onBlur={calmSessionLine ? () => { if (!query) setCompactSearchOpen(false) } : undefined}
            onKeyDown={calmSessionLine ? (event) => {
              if (event.key === 'Escape') {
                setQuery('')
                setCompactSearchOpen(false)
              }
            } : undefined}
          >
            <UniversalSearchBlock
              inputRef={calmHeader ? calmSearchInputRef : undefined}
              {...UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK}
              {...(calmHeader ? {
                /* A soft filled pill rather than an outlined form field: it
                   reads as part of the panel until you use it. */
                inputClassName: 'h-9 rounded-lg border border-transparent bg-muted/60 pl-9 pr-3 text-body text-foreground outline-none ring-0 transition-colors placeholder:text-muted-foreground/70 hover:bg-muted focus:border-border focus:bg-background focus:ring-0 focus:ring-offset-0',
              } : {})}
              items={[]}
              query={query}
              onQueryChange={setQuery}
              onSelect={() => {}}
              getItemKey={(value) => value}
              getItemLabel={(value) => value}
              placeholder={calmHeader ? 'Search files' : 'Filter files…'}
              className="w-full"
            />
          </div>
        )}
        {filterActive && <SearchResultSummaryBlock ranking={searchRanking} />}

        {!calmHeader && (
          <ExplorerToolbarBlock
            {...viewProps}
            {...{ query, collapseSearchToButton, compactSearchOpen }}
            onToggleSearch={() => setCompactSearchOpen(prev => {
              const next = !prev
              if (!next) setQuery('')
              return next
            })}
          />
        )}

        {!calmHeader && sessionTelemetry && sessionTelemetry.all.files.size > 0 && (
          <SessionTelemetryStripBlock
            telemetry={sessionTelemetry}
            selected={telemetrySession}
            filterOn={telemetryFilterOn}
            listOpen={telemetryListOpen}
            onToggleFilter={toggleTelemetryFilter}
            onToggleList={toggleTelemetryList}
            onSelectSession={selectTelemetrySession}
          />
        )}

        {showInfoPanel && loadFileTags && activeFilePath && <ExplorerFileInfoBlock path={activeFilePath} loadFileTags={loadFileTags} />}

        {belowToolbarSlot ? (
          <div className="mt-2 px-1">
            {belowToolbarSlot}
          </div>
        ) : null}
      </div>

      {viewMode === 'compact' && activeFilePath && (
        <ExplorerPathBarBlock
          folder={getParentPath(activeFilePath)}
          onPick={(path, way) => {
            setSelectedFolderPath(path)
            setExpandedPaths(prev => [...new Set([...prev, ...way])])
          }}
        />
      )}

      <div
        ref={treeScrollRef}
        className={cn(
          'min-h-0 flex-1 overflow-auto px-1.5 py-2',
          // Just enough gutter for the thin overlay thumb (~8px from the
          // edge), so rows don't run under it — a 12px gutter plus the
          // panel's own margin read as a big empty strip. The left matches,
          // so the rows sit evenly between the rail and the panel.
          calmHeader && viewMode !== 'grid' && 'ltm-quiet-scrollbar px-2.5',
          calmHeader && viewMode === 'grid' && 'ltm-quiet-scrollbar',
          viewMode === 'grid' && 'px-0 py-0',
          // In large-title mode the outer box scrolls, so this must not be a
          // nested scroller — and it pads itself past the floating native dock.
          // Kept last so the bottom pad survives grid mode's `py-0`.
          hasLargeTitle && 'flex-none overflow-visible pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
          canDropOnRows && dropOverPath === '' && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
        )}
        {...(calmHeader && treeScrollProps)}
        onDragOver={canDropOnRows ? (event) => {
          void handleDragOverTarget(event, '')
        } : undefined}
        onDragLeave={canDropOnRows ? (() => {
          setDropOverPath(prev => prev === '' ? null : prev)
        }) : undefined}
        onDrop={canDropOnRows ? (event) => {
          void handleDropOnTarget(event, '')
        } : undefined}
      >
        {viewMode === 'grid'
          ? (
            <ExplorerGridBlock
              {...{ nodes, expandedPaths, normalizedQuery, pathMatchesSearch, selectedFilePath, selectedFolderPath, activeFilePath, setSelectedFilePath, setSelectedFolderPath, setContextMenu, loadPath, onSelectFile, onOpenFile }}
              onToggleFolder={toggleFolder}
            />
          )
          : (
            <div {...(Array.isArray(treeContent) && treeProps)} className={cn(viewMode === 'compact' && 'ltm-explorer-compact')}>
              {Array.isArray(treeContent) ? <WindowedRowsBlock rows={treeContent} keepPaths={[selectedFilePath, selectedFolderPath, inlineRename?.path, pendingRename?.path, dropOverPath, wantedPath]} /> : treeContent}
            </div>
          )}
      </div>
      {contextMenu && (
        <ContextMenuBlock
          entries={explorerRowMenuEntriesBlock(contextMenu, { ...actions, runContextAction, beginInlineRename })}
          position={{ x: contextMenu.x, y: contextMenu.y }}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}

export type { VaultExplorerHandle }
const VaultExplorerBlock = forwardRef(VaultExplorerBlockInner)
export default VaultExplorerBlock
