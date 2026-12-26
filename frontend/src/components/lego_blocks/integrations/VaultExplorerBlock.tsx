import { HiddenFoldersLineBlock } from '@/components/lego_blocks/units/ui/HiddenFoldersLineBlock'
import { forwardRef, type Ref, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useFileTreeKeysBlock } from '@/components/lego_blocks/hooks/shared/useFileTreeKeysBlock'
import { useRevealOpenedFileBlock } from '@/components/lego_blocks/hooks/shared/useRevealOpenedFileBlock'
import { useExplorerSearchBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchBlock'
import { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'
import { useExplorerFoldersBlock, useReadOpenFoldersBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFoldersBlock'
import { useExplorerPlaceBlock } from '@/components/lego_blocks/hooks/shared/useExplorerPlaceBlock'
import { useExplorerSearchFoldBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchFoldBlock'
import { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import { useExplorerDropBlock } from '@/components/lego_blocks/hooks/shared/useExplorerDropBlock'
import { useExplorerRowsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRowsBlock'
import { useExplorerGreetingBlock } from '@/components/lego_blocks/hooks/shared/useExplorerGreetingBlock'
import ExplorerOpenMenuBlock from '@/components/lego_blocks/units/ExplorerOpenMenuBlock'
import ExplorerCalmHeaderBlock from '@/components/lego_blocks/integrations/ExplorerCalmHeaderBlock'
import ExplorerToolbarBlock from '@/components/lego_blocks/integrations/ExplorerToolbarBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import ExplorerSearchFieldBlock from '@/components/lego_blocks/integrations/ExplorerSearchFieldBlock'
import ExplorerFileInfoBlock from '@/components/lego_blocks/units/ExplorerFileInfoBlock'
import ExplorerPathBarBlock from '@/components/lego_blocks/units/ExplorerPathBarBlock'
import ExplorerGridBlock from '@/components/lego_blocks/integrations/ExplorerGridBlock'
import { useExplorerFolderLabelsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFolderLabelsBlock'
import SearchResultSummaryBlock from '@/components/lego_blocks/units/SearchResultSummaryBlock'
import { WindowedRowsBlock } from '@/components/lego_blocks/units/WindowedRowsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { VaultExplorerBlockProps, VaultExplorerHandle } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { phoneTreeMenuEntriesBlock } from '@/components/lego_blocks/units/phoneFilesMenuBlock'
import { ErrorStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import SessionTelemetryStripBlock from '@/components/lego_blocks/units/SessionTelemetryStripBlock'
import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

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
  title = FILES_PLACE_NAME_BLOCK,
  persistenceKey = 'global',
  listenToGlobalSyncRefresh = false,
  className,
  belowToolbarSlot = null,
  collapseSearchToButton = false,
  calmHeader: calmHeaderProp = false,
  phoneLargeTitle = '',
  onByFolder,
  sessionTelemetry = null,
  ...handlers
}: VaultExplorerBlockProps, ref: Ref<VaultExplorerHandle>) {
  const { nodes, getNode, loadPath, forgetFolders, loadedPaths } = useExplorerFoldersBlock(loadEntries, listenToGlobalSyncRefresh)
  const readRoot = useCallback(() => {
    forgetFolders()
    void loadPath('', true)
  }, [forgetFolders, loadPath])
  const {
    expandedPaths, setExpandedPaths, selectedFolderPath, setSelectedFolderPath, selectedFilePath, setSelectedFilePath,
    viewMode, setViewMode, hideFolderLabels, setHideFolderLabels, selectRow, closeAll,
  } = useExplorerPlaceBlock(persistenceKey, readRoot)
  /* From clicking a folder until a file opens: two guides show which rows
     belong together (explorerGuidesBlock). */
  const [pickingFolder, setPickingFolder] = useState(false)
  useEffect(() => { setPickingFolder(false) }, [selectedFilePath])

  const [showInfoPanel, setShowInfoPanel] = useState(false)
  const numbersShown = useExplorerNumbersShownBlock()
  const { query, setQuery, normalizedQuery, filterActive, searchRanking, searchTokens, searchCollapsed, foldSearchBranch, isInMatchedFolder, searchListing, pathMatchesSearch } = useExplorerSearchBlock(listenToGlobalSyncRefresh)

  const onIos = useUILayoutBlock().layout.surface === 'capacitor-ios'
  const { pendingRename, setPendingRename, inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, beginInlineRename, cancelInlineRename, commitInlineRename } = useExplorerRenameBlock({ nodes, selectRow, loadPath, onRenamePath, hideEndings: onIos })

  const treeScrollRef = useRef<HTMLDivElement | null>(null)
  useRevealOpenedFileBlock({ openedPath: selectedPath, selectedFilePath, onOpened: path => selectRow(path, 'file'), nodes, expandedPaths, setExpandedPaths, treeRef: treeScrollRef })

  useReadOpenFoldersBlock(expandedPaths, getNode, loadPath)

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
  const calmSessionLine = calmHeader && !!sessionTelemetry && sessionTelemetry.all.files.size > 0
  const { searchOpen, searchInputRef, toggleSearch, foldSearch } = useExplorerSearchFoldBlock({ calmHeader, query, setQuery })
  /* With the session line showing, the header would be three rows before the
     files; search is the one used least from here, so it folds into a ⌕ in
     the greeting row and opens in place when asked. */
  const calmSearchFolded = calmSessionLine && !searchOpen && !query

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
    [filterActive, foldSearchBranch, getNode, isInMatchedFolder, loadPath, setExpandedPaths],
  )

  // Collapse every folder back to the root and clear selection. Keeps loaded
  // nodes cached (unlike refreshRoot) so re-expanding is instant — it's a view
  // reset, not a reload. Wired to the vault footer.
  const collapseAll = useCallback(() => {
    closeAll()
    setPendingRename(null)
  }, [closeAll, setPendingRename])

  const refreshRoot = useCallback(() => {
    collapseAll()
    readRoot()
  }, [collapseAll, readRoot])

  useImperativeHandle(ref, () => ({ collapseAll }), [collapseAll])

  const { contextMenu, setContextMenu, runContextAction, openContextMenu, cancelLongPress, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture } = useExplorerMenuBlock({ selectRow, setPendingRename, setExpandedPaths, loadPath, refreshRoot })

  const canDragFiles = draggableFiles || !!onMovePath
  const canDragFolders = draggableFolders
  const { canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget, groundDrop } = useExplorerDropBlock({ onDropNode, onMovePath, loadPath, loadedPaths, setExpandedPaths, setSelectedFilePath, setSelectedFolderPath })

  const isExpanded = useCallback((path: string) => expandedPaths.includes(path), [expandedPaths])

  const { available: folderLabelsAvailable, folderLabel } = useExplorerFolderLabelsBlock(hideFolderLabels)
  const renderPath = useExplorerRowsBlock({
    getNode, isExpanded, viewMode, numbersShown, hideEndings: onIos, folderLabel, selectedFilePath, selectedFolderPath, pickingFolder,
    filterActive, searchTokens, searchCollapsed, isInMatchedFolder, searchListing, telemetryFilterOn, activeTelemetry, describeTelemetryTouch,
    canDragFiles, canDragFolders, canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget,
    inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, commitInlineRename, cancelInlineRename, setPendingRename,
    openContextMenu, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture, cancelLongPress,
    toggleFolder, setSelectedFilePath, setSelectedFolderPath, setPickingFolder, onSelectFile, onOpenFile, onOpenInNewTab,
  })

  const rootNode = getNode('')

  const treeContent = useMemo(() => {
    if (rootNode.loading && !rootNode.loaded) return <LoadingStateBlock bare rows={8} label="Reading your folder" />
    if (rootNode.error) return <ErrorStateBlock compact title="Your folder could not be read" description={rootNode.error} onRetry={() => { void loadPath('', true) }} />

    if (filterActive && !searchRanking) {
      return <StateLineBlock kind="waiting">Searching</StateLineBlock>
    }

    const rows = renderPath('', 0)
    if (rows.length === 0) {
      return (
        <div className="px-3 py-4 text-reading leading-5 text-muted-foreground">{filterActive ? 'No matching files or folders.' : 'Nothing here yet.'}</div>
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
      {hasLargeTitle && <PhoneLargeTitleBlock title={largeTitle} trailing={onByFolder && <OverflowMenuButtonBlock title="How the files are shown" className="ltm-touch-target" entries={phoneTreeMenuEntriesBlock(onByFolder, viewMode, setViewMode)} />} />}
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
            onToggleSearch={toggleSearch}
            onIos={onIos}
            onCollapseAll={onIos && expandedPaths.length > 1 ? collapseAll : undefined}
          />
        )}

        {((calmHeader && !calmSearchFolded) || (!calmHeader && ((viewMode !== 'compact' && !collapseSearchToButton) || searchOpen || query))) && (
          <ExplorerSearchFieldBlock
            calm={calmHeader}
            inputRef={searchInputRef}
            query={query}
            onQueryChange={setQuery}
            onFold={calmSessionLine ? foldSearch : undefined}
          />
        )}
        {filterActive && <SearchResultSummaryBlock ranking={searchRanking} />}

        {!calmHeader && (
          <ExplorerToolbarBlock
            {...viewProps}
            {...{ query, collapseSearchToButton, compactSearchOpen: searchOpen }}
            onToggleSearch={toggleSearch}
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
        {...groundDrop}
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
        {!filterActive && rootNode.loaded && <HiddenFoldersLineBlock className="mt-1" />}
      </div>
      <ExplorerOpenMenuBlock at={contextMenu} actions={{ ...actions, runContextAction, beginInlineRename }} onIos={onIos} onClose={() => setContextMenu(null)} />
    </div>
  )
}

export type { VaultExplorerHandle }
const VaultExplorerBlock = forwardRef(VaultExplorerBlockInner)
export default VaultExplorerBlock
