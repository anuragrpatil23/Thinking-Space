import { type ComponentType, forwardRef, type Ref, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useFileTreeKeysBlock } from '@/components/lego_blocks/hooks/shared/useFileTreeKeysBlock'
import { useRevealOpenedFileBlock } from '@/components/lego_blocks/hooks/shared/useRevealOpenedFileBlock'
import { useExplorerSearchBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchBlock'
import { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'
import { useExplorerFoldersBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFoldersBlock'
import { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import { useExplorerDropBlock } from '@/components/lego_blocks/hooks/shared/useExplorerDropBlock'
import { useExplorerRowsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRowsBlock'
import { useExplorerNumbersShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerNumbersShownBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import {
  Captions,
  FilePlus,
  FolderPlus,
  Info,
  Link,
  Plus,
} from 'lucide-react'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import ExplorerFileInfoBlock from '@/components/lego_blocks/units/ExplorerFileInfoBlock'
import ExplorerPathBarBlock from '@/components/lego_blocks/units/ExplorerPathBarBlock'
import ExplorerGridBlock from '@/components/lego_blocks/integrations/ExplorerGridBlock'
import { UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK } from '@/components/lego_blocks/integrations/universalSearchPresetBlock'
import { useExplorerFolderLabelsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFolderLabelsBlock'
import SearchResultSummaryBlock from '@/components/lego_blocks/units/SearchResultSummaryBlock'
import { WindowedRowsBlock } from '@/components/lego_blocks/units/WindowedRowsBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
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
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { TooltipProvider } from '@/components/lego_blocks/units/ui/tooltip'
import SessionTelemetryStripBlock from '@/components/lego_blocks/units/SessionTelemetryStripBlock'
import ExplorerGreetingBlock from '@/components/lego_blocks/units/ExplorerGreetingBlock'
import { createTopNudgeCounterBlock } from '@/services/lego_blocks/units/topNudgeCounterBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { useShownUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useShownUserProfileBlock'
import { useTimeOfDayBlock } from '@/components/lego_blocks/hooks/shared/useTimeOfDayBlock'
import { sessionProjectsBlock, sessionProjectsLabelBlock } from '@/services/lego_blocks/units/sessionProjectsBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'

function VaultExplorerBlockInner({
  loadEntries,
  onOpenFile,
  onOpenFileAsRuledNotebook,
  onCreateFolder,
  onCreateFile,
  onCreateCsvFile,
  onCreateDrawing,
  onCreateLink,
  onCopyAbsolutePath,
  onOpenInNewTab,
  onOpenInNewWindow,
  onDuplicateFile,
  onRenamePath,
  onDeleteFile,
  onDeleteFolder,
  onOpenInFinder,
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
  onOpenFolderAsNotebook,
  onShowInGraph,
  className,
  belowToolbarSlot = null,
  collapseSearchToButton = false,
  calmHeader: calmHeaderProp = false,
  phoneLargeTitle = '',
  sessionTelemetry = null,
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
  const showAsPicked = (path: string) => { setSelectedFilePath(path); setSelectedFolderPath(getParentPath(path)) }
  useRevealOpenedFileBlock({ openedPath: selectedPath, selectedFilePath, onOpened: showAsPicked, nodes, expandedPaths, setExpandedPaths, treeRef: treeScrollRef })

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
  const profile = useShownUserProfileBlock(useUserProfileBlock().profile)
  /* Re-renders the greeting as the day moves on (visibility-aware, 60s). */
  useTimeOfDayBlock()
  /* Easter egg: already at the top of the tree, keep scrolling up — three
     separate scrolls, each within 2s of the last — and Clawd comes back to
     the greeting row to say hello (ExplorerGreetingBlock draws it). The
     scroll that brings you to the top doesn't count, scrolling down starts
     over, and the explorer itself never moves: a visible pull (the whole
     explorer sliding with the fingers) was here before, and plain scrolling
     felt smoother without it. Telling one scroll from the next is
     topNudgeCounterBlock's job. */
  const [helloNonce, setHelloNonce] = useState(0)
  /* iOS-style large title: big at rest at the top, small once the tree
     scrolls. Once small it stays small for the session — coming back up
     never grows it again. */
  const [largeGreeting, setLargeGreeting] = useState(true)
  const largeGreetingRef = useRef(true)
  largeGreetingRef.current = largeGreeting
  const topNudgeRef = useRef(createTopNudgeCounterBlock())
  const topTouchRef = useRef({ y: null as number | null, counted: false })
  const sayTopHelloBlock = useCallback(() => setHelloNonce((count) => count + 1), [])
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
        <div className="px-3 py-4 text-sm text-muted-foreground">{filterActive ? 'No matching files or folders.' : 'Nothing here yet. Press + above to write your first note.'}
        </div>
      )
    }

    return rows
  }, [filterActive, loadPath, renderPath, rootNode.error, rootNode.loaded, rootNode.loading, searchRanking])
  const { treeProps, wantedPath } = useFileTreeKeysBlock({ rows: treeContent, selectedPaths: [selectedFilePath, selectedFolderPath], onToggle: toggleFolder, onRename: beginInlineRename })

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
            <div className="text-xs font-semibold text-muted-foreground">
              {title}
            </div>
          </div>
        )}

        {calmHeader && (() => {
          const parentPath = selectedFolderPath ?? (selectedFilePath ? getParentPath(selectedFilePath) : '')
          /* ＋ creates where you are working — the selected folder, or the
             open file's folder — and says so, so it never needs scrolling
             back to a folder row and never surprises. */
          const where = parentPath ? parentPath.split('/').pop() : 'the vault'
          const createEntries: ContextMenuEntryBlock[] = [
            {
              key: 'note',
              label: `New note in ${where}`,
              disabled: !onCreateFile,
              onClick: () => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) },
            },
            {
              key: 'folder',
              label: `New folder in ${where}`,
              disabled: !onCreateFolder,
              onClick: () => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) },
            },
            {
              key: 'drawing',
              label: `New drawing in ${where}`,
              disabled: !onCreateDrawing,
              onClick: () => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) },
            },
            {
              key: 'link',
              label: `Add link in ${where}`,
              disabled: !onCreateLink,
              onClick: () => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) },
            },
          ]
          const optionEntries: ContextMenuEntryBlock[] = [
            { key: 'tree', label: 'Tree view', checked: viewMode === 'tree', onClick: () => setViewMode('tree') },
            /* Labelled by what it shows — indent guides and the path bar —
               not by density: with search always visible in the calm header
               it is no longer compact. The stored value stays 'compact'. */
            { key: 'compact', label: 'Outline view', checked: viewMode === 'compact', onClick: () => setViewMode('compact') },
            { key: 'grid', label: 'Grid view', checked: viewMode === 'grid', onClick: () => setViewMode('grid') },
            { key: 'sep', kind: 'separator' },
            ...(folderLabelsAvailable ? [{ key: 'folder-titles', label: 'Show folder titles', checked: !hideFolderLabels, onClick: () => setHideFolderLabels(prev => !prev) }] : []),
            {
              key: 'info',
              label: showInfoPanel ? 'Hide file info' : 'Show file info',
              disabled: !loadFileTags || !activeFilePath,
              onClick: () => setShowInfoPanel((prev) => !prev),
            },
          ]
          return (
            <>
              <div className={cn(
                'mb-2 mt-1 flex items-center gap-0.5 transition-[height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                largeGreeting ? 'h-12' : 'h-9',
              )}>
                <ExplorerGreetingBlock
                  name={profile.name}
                  large={largeGreeting}
                  helloNonce={helloNonce}
                  className="flex-1 pl-1"
                />
                {calmSessionLine && (
                  /* Stays while search is open (highlighted), so there is
                     always a way to see and close it. Pressing it must not
                     blur the field first — the blur would fold search away
                     and this click would reopen it. */
                  <Button
                    type="button"
                    title={calmSearchFolded ? 'Search files' : 'Close search'}
                    aria-label={calmSearchFolded ? 'Search files' : 'Close search'}
                    square
                    on={!calmSearchFolded}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (!calmSearchFolded) {
                        setQuery('')
                        setCompactSearchOpen(false)
                        return
                      }
                      setCompactSearchOpen(true)
                      window.requestAnimationFrame(() => calmSearchInputRef.current?.focus())
                    }}
                                      >
                    <APP_ICONS.search />
                  </Button>
                )}
                <OverflowMenuButtonBlock icon={Plus} title="New…" entries={createEntries} />
                <OverflowMenuButtonBlock title="Explorer options" entries={optionEntries} />
              </div>
              {sessionTelemetry && sessionTelemetry.all.files.size > 0 && (() => {
                const touched = sessionProjectsBlock(
                  (telemetrySession ? [telemetrySession] : sessionTelemetry.sessions)
                    .map((session) => ({ project: session.project, fileCount: session.files.size })),
                )
                return (
                <div className="mb-2">
                  <SessionTelemetryStripBlock
                    projectLabel={sessionProjectsLabelBlock(touched)}
                    /* The AI Activity panel's colour for the project, so the
                       same project reads the same everywhere. */
                    projectColor={touched[0]
                      ? getProjectColor(touched[0].name, document.documentElement.classList.contains('dark')).stroke
                      : null}
                    projectDetail={touched.length > 0 ? touched.map((p) => `${p.name} (${p.count})`).join(', ') : null}
                    telemetry={sessionTelemetry}
                    selected={telemetrySession}
                    filterOn={telemetryFilterOn}
                    listOpen={telemetryListOpen}
                    onToggleFilter={toggleTelemetryFilter}
                    onToggleList={toggleTelemetryList}
                    onSelectSession={selectTelemetrySession}
                  />
                </div>
                )
              })()}
            </>
          )
        })()}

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

        {!calmHeader && <div className={cn(
          'flex items-center gap-1 px-1',
          (viewMode !== 'compact' && !collapseSearchToButton) ? 'mt-2' : (compactSearchOpen || query) ? 'mt-1' : 'mt-0',
        )}>
          {(() => {
            const parentPath = selectedFolderPath ?? (selectedFilePath ? getParentPath(selectedFilePath) : '')
            const ToolbarBtn = ({
              icon: Icon,
              label,
              onClick,
              disabled = false,
              active = false,
            }: {
              icon: ComponentType<{ className?: string }>
              label: string
              onClick: () => void
              disabled?: boolean
              active?: boolean
            }) => (
              <IconButtonBlock icon={Icon} label={label} side="bottom" disabled={disabled} active={active} onClick={onClick} />
            )
            return (
              <TooltipProvider delayDuration={200}>
                {(viewMode === 'compact' || collapseSearchToButton) && (
                  <ToolbarBtn
                    icon={APP_ICONS.search}
                    label="Filter files"
                    active={compactSearchOpen || !!query}
                    onClick={() => setCompactSearchOpen(prev => {
                      const next = !prev
                      if (!next) setQuery('')
                      return next
                    })}
                  />
                )}
                <ToolbarBtn
                  icon={FolderPlus}
                  label="New folder"
                  disabled={!onCreateFolder}
                  onClick={() => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) }}
                />
                <ToolbarBtn
                  icon={FilePlus}
                  label="New file"
                  disabled={!onCreateFile}
                  onClick={() => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) }}
                />
                <ToolbarBtn
                  icon={Link}
                  label="Add link here…"
                  disabled={!onCreateLink}
                  onClick={() => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) }}
                />
                <ToolbarBtn
                  icon={APP_ICONS.drawing}
                  label="New drawing"
                  disabled={!onCreateDrawing}
                  onClick={() => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) }}
                />
                <div className="ml-auto flex items-center gap-1">
                  {/* Short names: "Tree view" overflowed the toolbar row on iPad and was cut to "Tre…". */}
                  <NativeSelectBlock
                    bare
                    value={viewMode}
                    onChange={event => setViewMode(event.target.value as ExplorerViewModeBlock)}
                    className="ltm-select-pill h-8 rounded-md bg-background/80 pl-2 text-xs text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
                    title="Explorer view"
                    aria-label="Explorer view"
                  >
                    <option value="tree">Tree</option>
                    <option value="compact">Outline</option>
                    <option value="grid">Grid</option>
                  </NativeSelectBlock>
                  {folderLabelsAvailable && !collapseSearchToButton && (
                    <ToolbarBtn
                      icon={Captions}
                      label={hideFolderLabels ? 'Show folder titles' : 'Hide folder titles'}
                      active={!hideFolderLabels}
                      onClick={() => setHideFolderLabels(prev => !prev)}
                    />
                  )}
                  {/* File-info panel is desktop-only chrome: on iPhone the
                      toolbar is already full-width (this button overflowed
                      off-screen) and the hover-style info panel isn't a
                      touch pattern. collapseSearchToButton doubles as the
                      phone-surface flag here. */}
                  {!collapseSearchToButton && (
                    <ToolbarBtn
                      icon={Info}
                      label="File info"
                      disabled={!loadFileTags || !activeFilePath}
                      active={showInfoPanel}
                      onClick={() => setShowInfoPanel(prev => !prev)}
                    />
                  )}
                </div>
              </TooltipProvider>
            )
          })()}
        </div>}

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
        onScroll={calmHeader ? (event) => {
          if (event.currentTarget.scrollTop > 8 && largeGreetingRef.current) {
            largeGreetingRef.current = false
            setLargeGreeting(false)
          }
        } : undefined}
        onWheel={calmHeader ? (event) => {
          const tree = event.currentTarget
          if (topNudgeRef.current.wheel(event.deltaY, tree.scrollTop <= 0, performance.now())) sayTopHelloBlock()
        } : undefined}
        onTouchStart={calmHeader ? (event) => {
          topTouchRef.current = { y: event.touches[0]?.clientY ?? null, counted: false }
        } : undefined}
        onTouchMove={calmHeader ? (event) => {
          const state = topTouchRef.current
          const y = event.touches[0]?.clientY
          if (state.y === null || y === undefined || state.counted) return
          /* A finger moving down is a scroll up; 24px so a tap isn't one. */
          const moved = y - state.y
          if (Math.abs(moved) < 24) return
          state.counted = true
          const tree = event.currentTarget
          if (topNudgeRef.current.touch(moved > 0, tree.scrollTop <= 0, performance.now())) sayTopHelloBlock()
        } : undefined}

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
      {contextMenu && (() => {
        const parentPath = contextMenu.kind === 'folder' ? contextMenu.path : getParentPath(contextMenu.path)
        const filePath = contextMenu.path
        const showFileActions = contextMenu.kind === 'file'
        const onDelete = showFileActions ? onDeleteFile : onDeleteFolder
        const canOpenFileAsRuledNotebook = filePath.toLowerCase().endsWith('.md') && !isExcalidrawPathBlock(filePath)
        const entries: ContextMenuEntryBlock[] = [
          { key: 'new-folder', label: 'New folder', disabled: !onCreateFolder, onClick: () => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) } },
          { key: 'new-file', label: 'New file', disabled: !onCreateFile, onClick: () => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
          { key: 'new-csv', label: 'New CSV file', disabled: !onCreateCsvFile, onClick: () => { void runContextAction(onCreateCsvFile ? () => onCreateCsvFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
          { key: 'new-drawing', label: 'New drawing', disabled: !onCreateDrawing, onClick: () => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
          { key: 'add-link', label: 'Add link here…', disabled: !onCreateLink, onClick: () => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) } },
          { key: 'copy-path', label: 'Copy path', disabled: !onCopyAbsolutePath, onClick: () => { void runContextAction(onCopyAbsolutePath ? () => onCopyAbsolutePath(filePath) : undefined) } },
          { key: 'rename', label: 'Rename', disabled: !onRenamePath, onClick: () => { beginInlineRename(filePath, contextMenu.kind) } },
          { key: 'sep1', kind: 'separator' },
          ...(showFileActions ? [
            { key: 'open-tab', label: 'Open in new tab', disabled: !onOpenInNewTab, onClick: () => { void runContextAction(onOpenInNewTab ? () => onOpenInNewTab(filePath) : undefined) } },
            ...(onOpenInNewWindow ? [{ key: 'open-win', label: 'Open in new window', onClick: () => { void runContextAction(() => onOpenInNewWindow(filePath)) } }] : []),
            { key: 'open-ruled-notebook', label: 'Notebook view', disabled: !onOpenFileAsRuledNotebook || !canOpenFileAsRuledNotebook, onClick: () => { if (onOpenFileAsRuledNotebook && canOpenFileAsRuledNotebook) onOpenFileAsRuledNotebook(filePath) } },
            { key: 'duplicate', label: 'Duplicate', disabled: !onDuplicateFile, onClick: () => { void runContextAction(onDuplicateFile ? () => onDuplicateFile(filePath) : undefined, { refreshPath: parentPath }) } },
          ] : [
            { key: 'open-notebook', label: 'Open as notebook', disabled: !onOpenFolderAsNotebook, onClick: () => { if (onOpenFolderAsNotebook) onOpenFolderAsNotebook(filePath) } },
          ]),
          { key: 'show-in-graph', label: 'Show in graph', disabled: !onShowInGraph, onClick: () => { if (onShowInGraph) onShowInGraph(filePath, contextMenu.kind) } },
          { key: 'finder', label: 'Open in Finder', disabled: !onOpenInFinder, onClick: () => { void runContextAction(onOpenInFinder ? () => onOpenInFinder(filePath) : undefined) } },
          { key: 'sep2', kind: 'separator' },
          { key: 'delete', label: 'Delete', disabled: !onDelete, destructive: true, onClick: () => { void runContextAction(onDelete ? () => onDelete(filePath) : undefined, { refreshPath: getParentPath(filePath) }) } },
        ]
        return (
          <ContextMenuBlock
            entries={entries}
            position={{ x: contextMenu.x, y: contextMenu.y }}
            onClose={() => setContextMenu(null)}
          />
        )
      })()}
    </div>
  )
}

export type { VaultExplorerHandle }
const VaultExplorerBlock = forwardRef(VaultExplorerBlockInner)
export default VaultExplorerBlock
