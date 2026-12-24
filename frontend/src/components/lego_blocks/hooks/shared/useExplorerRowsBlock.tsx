import { useCallback, type CSSProperties } from 'react'
import { ChevronRight, Info } from 'lucide-react'
import ExplorerFolderIconBlock from '@/components/lego_blocks/units/ExplorerFolderIconBlock'
import ExplorerNumberBlock from '@/components/lego_blocks/units/ExplorerNumberBlock'
import HighlightedNameBlock from '@/components/lego_blocks/units/HighlightedNameBlock'
import { getParentPath, joinPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { explorerFileIconColorBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import InlineEditorBlock from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { SELECTED_FILE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { FOLDER_MAP_FILENAME, getFileIcon, PINNED_MAP_TOOLTIP, setPathDragDataBlock, type ExplorerViewModeBlock, type NodeState, type VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import type { useExplorerDropBlock } from '@/components/lego_blocks/hooks/shared/useExplorerDropBlock'
import type { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import type { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import type { useExplorerSearchBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchBlock'
import type { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'
import { cn } from '@/lib/utils'
import { guideDepthsBlock, guidedFoldersBlock, numberedFolderBlock } from '@/services/lego_blocks/units/explorerGuidesBlock'

/** What the rows are drawn from: the folders and what is picked, and the hooks for the filter, sessions, dragging, renaming and the menu. */
type ExplorerRowsFromBlock =
  & Pick<VaultExplorerBlockProps, 'onSelectFile' | 'onOpenFile' | 'onOpenInNewTab'>
  & Pick<ReturnType<typeof useExplorerSearchBlock>, 'filterActive' | 'searchTokens' | 'searchCollapsed' | 'isInMatchedFolder' | 'searchListing'>
  & Pick<ReturnType<typeof useExplorerTelemetryBlock>, 'telemetryFilterOn' | 'activeTelemetry' | 'describeTelemetryTouch'>
  & Pick<ReturnType<typeof useExplorerDropBlock>, 'canDropOnRows' | 'dropOverPath' | 'setDropOverPath' | 'handleDragOverTarget' | 'handleDropOnTarget'>
  & Pick<ReturnType<typeof useExplorerRenameBlock>, 'inlineRename' | 'setInlineRename' | 'renameJustOpenedRef' | 'bindRowRef' | 'commitInlineRename' | 'cancelInlineRename' | 'setPendingRename'>
  & Pick<ReturnType<typeof useExplorerMenuBlock>, 'openContextMenu' | 'handleRowPointerDown' | 'handleRowPointerMove' | 'handleRowClickCapture' | 'cancelLongPress'>
  & {
    getNode: (path: string) => NodeState
    isExpanded: (path: string) => boolean
    viewMode: ExplorerViewModeBlock
    numbersShown: boolean
    folderLabel: (path: string) => string | null | undefined
    selectedFilePath: string | null
    selectedFolderPath: string | null
    /** From picking a folder until a file opens: two guides show which rows belong together. */
    pickingFolder: boolean
    canDragFiles: boolean
    canDragFolders: boolean
    toggleFolder: (path: string) => void
    setSelectedFilePath: (path: string | null) => void
    setSelectedFolderPath: (path: string | null) => void
    setPickingFolder: (picking: boolean) => void
  }

/** Gives the function that draws a folder's rows, and those of the open folders in it, as one flat list of siblings. */
export function useExplorerRowsBlock({
  getNode, isExpanded, viewMode, numbersShown, folderLabel, selectedFilePath, selectedFolderPath, pickingFolder,
  filterActive, searchTokens, searchCollapsed, isInMatchedFolder, searchListing, telemetryFilterOn, activeTelemetry, describeTelemetryTouch,
  canDragFiles, canDragFolders, canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget,
  inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, commitInlineRename, cancelInlineRename, setPendingRename,
  openContextMenu, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture, cancelLongPress,
  toggleFolder, setSelectedFilePath, setSelectedFolderPath, setPickingFolder, onSelectFile, onOpenFile, onOpenInNewTab,
}: ExplorerRowsFromBlock) {
  const renderPath = useCallback(
    (path: string, depth: number): JSX.Element[] => {
      const node = getNode(path)
      const rows: JSX.Element[] = []

      const isCompact = viewMode === 'compact'
      // The folder whose indent guide should read as "active" — the parent of
      // the currently selected file (falls back to the selected folder).
      const activeGuideFolder = selectedFilePath
        ? getParentPath(selectedFilePath)
        : (selectedFolderPath || null)
      // One vertical guide per ancestor level. `basePath` is the row's
      // containing folder (files) or the row's own path (folders); either way
      // its first `count` prefixes are the ancestor folders to draw.
      const renderGuides = (count: number, basePath: string): JSX.Element | null => {
        if (!isCompact || count <= 0) return null
        const segments = basePath ? basePath.split('/') : []
        return (
          <span aria-hidden="true">
            {Array.from({ length: count }, (_, level) => {
              const ancestor = segments.slice(0, level + 1).join('/')
              return (
                <span
                  key={level}
                  className="ltm-explorer-guide-line"
                  data-active={ancestor && ancestor === activeGuideFolder ? 'true' : undefined}
                  style={{ left: `${15 + level * 14}px` }}
                />
              )
            })}
          </span>
        )
      }

      /* The folder holding the open file is not a choice still being made, even
         when it was the last thing clicked. */
      const atOpenFile = selectedFilePath !== null && getParentPath(selectedFilePath) === selectedFolderPath
      const guided = pickingFolder && !atOpenFile && !isCompact && selectedFolderPath
        ? guidedFoldersBlock(selectedFolderPath, filterActive ? !searchCollapsed.has(selectedFolderPath) : isExpanded(selectedFolderPath))
        : []
      const renderPickingGuides = (rowPath: string) => guideDepthsBlock(guided, rowPath).map(level => (
        <span
          key={`guide-${level}`}
          aria-hidden="true"
          className="ltm-explorer-picking-guide"
          /* The picked folder's own guide has no line above it to carry on from. */
          data-start={level === depth - 1 && rows.length === 0 && path === selectedFolderPath ? 'true' : undefined}
          style={{ left: `${15 + level * 14}px` }}
        />
      ))
      /* No height: only the round end of a guide, under the last row inside. */
      const pushGuideEnd = (folderPath: string) => {
        if (!guided.includes(folderPath)) return
        rows.push(
          <div key={`guide-end-${folderPath}`} aria-hidden="true" className="ltm-explorer-picking-guide-end" style={{ marginLeft: `${14 + depth * 14}px` }} />,
        )
      }

      const isNumbered = numbersShown && !filterActive && !telemetryFilterOn && path !== '' && path === numberedFolderBlock(
        selectedFolderPath,
        folder => isExpanded(folder),
        folder => {
          const { folders, files, map } = getNode(folder)
          return { count: folders.length + files.length, hasMap: Boolean(map) }
        },
      )

      const telemetryFilterActive = telemetryFilterOn && activeTelemetry !== null

      const listing = searchListing(path) ?? node

      const visibleFolders = telemetryFilterActive
        ? listing.folders.filter(name => activeTelemetry.folders.has(joinPath(path, name)))
        : listing.folders

      const visibleFiles = telemetryFilterActive
        ? listing.files.filter(name => activeTelemetry.files.has(joinPath(path, name)))
        : listing.files

      /* One line down the way to the folder picked, an L per step: drawn by the
         lower folder, up past the rows between. */
      const renderRouteHook = (folderPath: string, goesOn: boolean) => (
        depth > 0 && (selectedFolderPath === folderPath || selectedFolderPath?.startsWith(`${folderPath}/`)) && (
          <span
            aria-hidden="true"
            className="ltm-explorer-route-hook"
            data-first={depth === 1 ? 'true' : undefined}
            data-last={!goesOn || selectedFolderPath === folderPath ? 'true' : undefined}
            style={{ left: `${15 + (depth - 1) * 14}px`, '--rows': rows.length + 1 } as CSSProperties}
          />
        )
      )

      visibleFolders.forEach((folderName, folderIndex) => {
        const folderPath = joinPath(path, folderName)
        // A search branch is drawn from the hits, so it needs no disk listing.
        const searchBranch = filterActive && !isInMatchedFolder(folderPath)
        const expanded = searchBranch ? !searchCollapsed.has(folderPath) : isExpanded(folderPath)
        const folderNode = getNode(folderPath)
        const isInlineEditing = inlineRename?.kind === 'folder' && inlineRename.path === folderPath
        const inSelectionTrail = selectedFolderPath === folderPath
          || (selectedFolderPath?.startsWith(`${folderPath}/`) ?? false)

        if (isInlineEditing) {
          rows.push(
            <div
              key={`folder-${folderPath}`}
              className={cn(
                'ltm-explorer-row ltm-explorer-folder-row ltm-touch-row relative flex w-full items-center gap-1 rounded-md bg-muted/85 px-2 ring-1 ring-inset ring-border/60 py-1.5 text-body text-foreground',
                canDropOnRows && dropOverPath === folderPath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
              )}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              data-path={folderPath}
              data-selected={inSelectionTrail ? 'true' : undefined}
            >
              {renderRouteHook(folderPath, expanded && (searchBranch || folderNode.loaded))}
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 text-muted-foreground transition-transform',
                  expanded && 'rotate-90',
                  inSelectionTrail && 'invisible',
                )}
              />
              <ExplorerFolderIconBlock open={expanded} className="text-foreground/85" />
              <InlineEditorBlock
                autoFocus
                selectOnFocus
                markdown={false}
                value={inlineRename.value}
                onChange={next => setInlineRename(prev => prev ? { ...prev, value: next } : prev)}
                onCommit={() => { if (!renameJustOpenedRef.current) void commitInlineRename() }}
                onCancel={cancelInlineRename}
                onBlur={() => { void commitInlineRename() }}
                className="-ml-1 flex h-5 min-w-0 flex-1 items-center overflow-hidden rounded px-1.5 text-body"
                ariaLabel="Rename folder"
              />
            </div>,
          )
        } else {
          rows.push(
            <button
              key={`folder-${folderPath}`}
              type="button"
              role="treeitem"
              tabIndex={-1}
              aria-level={depth + 1}
              aria-expanded={expanded}
              draggable={canDragFolders}
              onDragStart={event => {
                if (!canDragFolders) return
                setPathDragDataBlock(event, folderPath, 'folder')
              }}
              onDragOver={canDropOnRows ? (event => {
                void handleDragOverTarget(event, folderPath)
              }) : undefined}
              onDragLeave={canDropOnRows ? (() => {
                setDropOverPath(prev => prev === folderPath ? null : prev)
              }) : undefined}
              onDrop={canDropOnRows ? (event => {
                void handleDropOnTarget(event, folderPath)
              }) : undefined}
              onContextMenu={event => openContextMenu(event, folderPath, 'folder')}
              onPointerDown={event => handleRowPointerDown(event, folderPath, 'folder')}
              onPointerMove={handleRowPointerMove}
              onPointerUp={cancelLongPress}
              onPointerCancel={cancelLongPress}
              onClickCapture={handleRowClickCapture}
              onClick={() => {
                /* Closing a folder is stepping out of it, into the one around it. */
                setSelectedFolderPath(expanded ? getParentPath(folderPath) || null : folderPath)
                setPickingFolder(true)
                setPendingRename(prev => (
                  prev?.kind === 'folder' && prev.path === folderPath ? prev : null
                ))
                toggleFolder(folderPath)
              }}
              ref={bindRowRef('folder', folderPath)}
              className={cn(
                'ltm-explorer-row ltm-explorer-folder-row ltm-touch-row group relative flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-body text-foreground/90 transition-colors hover:bg-muted/70',
                /* The pill below is the fill, and takes the focus ring. */
                inSelectionTrail && 'text-foreground outline-none hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0',
                expanded && !inSelectionTrail && 'bg-muted/50',
                canDropOnRows && dropOverPath === folderPath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
              )}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              data-path={folderPath}
              data-selected={inSelectionTrail ? 'true' : undefined}
            >
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                  expanded && 'rotate-90',
                  /* The route's hook runs here; the folder icon says open or shut. */
                  inSelectionTrail && 'invisible',
                )}
              />
              {renderGuides(depth, folderPath)}
              {renderPickingGuides(folderPath)}
              {renderRouteHook(folderPath, expanded && (searchBranch || folderNode.loaded))}
              <span
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-1.5',
                  inSelectionTrail && 'ltm-explorer-route-pill bg-border/60 group-focus-visible:ring-2 group-focus-visible:ring-ring',
                )}
              >
                {isNumbered ? (
                  <ExplorerNumberBlock value={folderIndex + 1} kind={expanded ? 'folder-open' : 'folder'} />
                ) : (
                  <ExplorerFolderIconBlock open={expanded} className={inSelectionTrail ? 'text-foreground/85' : 'text-tone-blue-vivid'} />
                )}
                <HighlightedNameBlock className={folderLabel(folderPath) ? 'shrink-0' : 'truncate'} text={folderName} tokens={filterActive ? searchTokens : []} />
                {folderLabel(folderPath) && <span className="min-w-0 truncate text-muted-foreground" title={folderLabel(folderPath) ?? undefined}>{folderLabel(folderPath)}</span>}
                {activeTelemetry?.folders.has(folderPath) && (
                  <span
                    aria-hidden="true"
                    title="Contains files touched by a recent AI session"
                    className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-success-vivid/70"
                  />
                )}
                {folderNode.loading && <SpinnerBlock className="ml-auto" />}
              </span>
            </button>,
          )
        }

        if (expanded && searchBranch) {
          rows.push(...renderPath(folderPath, depth + 1))
          pushGuideEnd(folderPath)
        } else if (expanded) {
          if (folderNode.error) {
            rows.push(
              <div key={`folder-error-${folderPath}`} className="py-1 pr-2" style={{ paddingLeft: `${26 + depth * 14}px` }}>
                <StateLineBlock kind="failed" inline>{folderNode.error}</StateLineBlock>
              </div>,
            )
          }

          if (folderNode.loading && !folderNode.loaded) {
            rows.push(
              <div key={`folder-loading-${folderPath}`} className="py-1 pr-2" style={{ paddingLeft: `${26 + depth * 14}px` }}>
                <StateLineBlock kind="waiting" inline>Reading the folder</StateLineBlock>
              </div>,
            )
          }

          if (folderNode.loaded) {
            const inside = renderPath(folderPath, depth + 1)
            rows.push(...inside)
            if (inside.length > 0) pushGuideEnd(folderPath)
          }
        }
      })

      // Build a render plan that interleaves section headers, mapped files, and unmapped
      // files. When no _map.md is present, plan is a flat list of files — identical to the
      // pre-map behavior (Rule 2: degrade gracefully).
      type FilePlanRow =
        | { kind: 'header'; title: string; key: string }
        | {
            kind: 'file'
            name: string
            missing?: boolean
            unmapped?: boolean
            pinned?: boolean
            index?: number
          }

      const plan: FilePlanRow[] = []
      const map = node.map
      const visibleFileSet = new Set(visibleFiles)
      if (map) {
        // Pin _map.md at the top with a distinct visual (rule from spec: "pinning is
        // probably better than hiding — hiding things creates mystery").
        if (visibleFileSet.has(FOLDER_MAP_FILENAME)) {
          plan.push({ kind: 'file', name: FOLDER_MAP_FILENAME, pinned: true })
        }
        // Numbering restarts at 1 under each section heading.
        for (const section of map.sections) {
          const rendered = section.entries.filter(
            e => !e.missing && !e.duplicate && visibleFileSet.has(e.file),
          )
          if (rendered.length === 0) continue
          if (section.title) plan.push({ kind: 'header', title: section.title, key: `sec-${section.title}` })
          rendered.forEach((entry, idx) => {
            plan.push({
              kind: 'file',
              name: entry.file,
              index: idx + 1,
            })
          })
        }
        const unmappedVisible = map.unmapped.filter(
          f => visibleFileSet.has(f) && f !== FOLDER_MAP_FILENAME,
        )
        if (unmappedVisible.length > 0) {
          plan.push({ kind: 'header', title: 'Unmapped', key: 'sec-unmapped' })
          for (const f of unmappedVisible) plan.push({ kind: 'file', name: f, unmapped: true })
        }
      } else {
        visibleFiles.forEach((name, i) => {
          plan.push({ kind: 'file', name, index: isNumbered ? visibleFolders.length + i + 1 : undefined })
        })
      }

      plan.forEach(row => {
        if (row.kind === 'header') {
          rows.push(
            <div
              key={`hdr-${path}-${row.key}`}
              className="ltm-explorer-row ltm-explorer-map-section-header relative px-2 py-1 text-label font-semibold text-muted-foreground"
              style={{ paddingLeft: `${26 + depth * 14}px` }}
            >
              {renderPickingGuides(`${path}/`)}
              {row.title}
            </div>,
          )
          return
        }

        const fileName = row.name
        const filePath = joinPath(path, fileName)
        const Icon = row.pinned ? Info : getFileIcon(fileName)
        const isInlineEditing = inlineRename?.kind === 'file' && inlineRename.path === filePath
        const isSelected = selectedFilePath === filePath
        if (isInlineEditing) {
          rows.push(
            <div
              key={`file-${filePath}`}
              className={cn(
                'ltm-explorer-row ltm-explorer-file-row ltm-touch-row relative flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-body',
                SELECTED_FILE_CLASS_BLOCK,
                canDropOnRows && dropOverPath === filePath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/10',
              )}
              style={{ paddingLeft: `${26 + depth * 14}px` }}
              data-path={filePath}
              data-selected={isSelected ? 'true' : undefined}
            >
              <Icon className="ltm-explorer-glyph ltm-explorer-file-icon h-3.5 w-3.5 shrink-0 text-selected-accent-icon" />
              <InlineEditorBlock
                autoFocus
                selectOnFocus
                markdown={false}
                value={inlineRename.value}
                onChange={next => setInlineRename(prev => prev ? { ...prev, value: next } : prev)}
                onCommit={() => { if (!renameJustOpenedRef.current) void commitInlineRename() }}
                onCancel={cancelInlineRename}
                onBlur={() => { void commitInlineRename() }}
                className="-ml-1.5 flex h-5 min-w-0 flex-1 items-center overflow-hidden rounded px-1.5 text-body"
                ariaLabel="Rename file"
              />
            </div>,
          )
        } else {
          rows.push(
            <button
              key={`file-${filePath}`}
              title={row.pinned ? PINNED_MAP_TOOLTIP : undefined}
              type="button"
              role="treeitem"
              tabIndex={-1}
              aria-level={depth + 1}
              aria-selected={isSelected}
              draggable={canDragFiles}
              onDragStart={event => {
                if (!canDragFiles) return
                setPathDragDataBlock(event, filePath, 'file')
              }}
              onDragOver={canDropOnRows ? (event => {
                void handleDragOverTarget(event, filePath)
              }) : undefined}
              onDragLeave={canDropOnRows ? (() => {
                setDropOverPath(prev => prev === filePath ? null : prev)
              }) : undefined}
              onDrop={canDropOnRows ? (event => {
                void handleDropOnTarget(event, getParentPath(filePath), filePath)
              }) : undefined}
              onContextMenu={event => openContextMenu(event, filePath, 'file')}
              onPointerDown={event => handleRowPointerDown(event, filePath, 'file')}
              onPointerMove={handleRowPointerMove}
              onPointerUp={cancelLongPress}
              onPointerCancel={cancelLongPress}
              onClickCapture={handleRowClickCapture}
              onClick={(event) => {
                setSelectedFilePath(filePath)
                setPickingFolder(false)
                setSelectedFolderPath(getParentPath(filePath))
                setPendingRename(prev => (
                  prev?.kind === 'file' && prev.path === filePath ? prev : null
                ))
                onSelectFile?.(filePath)
                if ((event.metaKey || event.ctrlKey) && onOpenInNewTab) {
                  void onOpenInNewTab(filePath)
                  return
                }
                onOpenFile(filePath)
              }}
              ref={bindRowRef('file', filePath)}
              className={cn(
                'ltm-explorer-row ltm-explorer-file-row ltm-touch-row group relative flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-body text-foreground/80 transition-colors hover:bg-muted/70',
                isSelected && SELECTED_FILE_CLASS_BLOCK,
                canDropOnRows && dropOverPath === filePath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
                row.unmapped && !isSelected && 'opacity-60',
                row.pinned && !isSelected && 'text-foreground/95',
              )}
              style={{ paddingLeft: `${26 + depth * 14}px` }}
              data-path={filePath}
              data-selected={isSelected ? 'true' : undefined}
              data-map-unmapped={row.unmapped ? 'true' : undefined}
              data-map-pinned={row.pinned ? 'true' : undefined}
            >
              {renderGuides(depth, path)}
              {!isSelected && renderPickingGuides(filePath)}
              {row.index != null ? (
                <ExplorerNumberBlock value={row.index} kind="file" selected={isSelected} />
              ) : (
                <Icon className={cn(
                  'ltm-explorer-glyph ltm-explorer-file-icon h-3.5 w-3.5 shrink-0',
                  row.pinned && !isSelected ? 'text-warning-vivid/70' : explorerFileIconColorBlock(fileName, isSelected),
                )} />
              )}
              <HighlightedNameBlock className="truncate" text={fileName} tokens={filterActive ? searchTokens : []} />
              {(() => {
                const touch = activeTelemetry?.files.get(filePath)
                if (!touch) return null
                return (
                  <span
                    aria-hidden="true"
                    title={describeTelemetryTouch(filePath, touch)}
                    className={cn(
                      'ml-auto h-1.5 w-1.5 shrink-0 rounded-full',
                      touch === 'created' ? 'bg-success-vivid' : 'bg-warning-vivid',
                    )}
                  />
                )
              })()}
            </button>,
          )
        }
      })

      return rows
    },
    [
      getNode, isExpanded, viewMode, numbersShown, folderLabel, selectedFilePath, selectedFolderPath, pickingFolder,
      filterActive, searchTokens, searchCollapsed, isInMatchedFolder, searchListing, telemetryFilterOn, activeTelemetry, describeTelemetryTouch,
      canDragFiles, canDragFolders, canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget,
      inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, commitInlineRename, cancelInlineRename, setPendingRename,
      openContextMenu, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture, cancelLongPress,
      toggleFolder, setSelectedFilePath, setSelectedFolderPath, setPickingFolder, onSelectFile, onOpenFile, onOpenInNewTab,
    ],
  )
  return renderPath
}
