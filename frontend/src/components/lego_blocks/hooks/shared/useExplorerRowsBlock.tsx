import { useCallback, useMemo } from 'react'
import { useExplorerWayShownBlock } from '@/components/lego_blocks/hooks/shared/useExplorerWayShownBlock'
import { explorerFileRowBlock } from '@/components/lego_blocks/units/explorerFileRowBlock'
import { explorerFolderRowBlock } from '@/components/lego_blocks/units/explorerFolderRowBlock'
import { ExplorerPickingGuidesBlock, ExplorerRouteHookBlock } from '@/components/lego_blocks/units/ExplorerRowGuidesBlock'
import type { ExplorerRowsFromBlock } from '@/components/lego_blocks/units/explorerRowPartsBlock'
import { getParentPath, joinPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { explorerFilePlanBlock } from '@/components/lego_blocks/units/explorerFilePlanBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { guidedFoldersBlock, numberedFolderBlock } from '@/services/lego_blocks/units/explorerGuidesBlock'

/** Gives the function that draws a folder's rows, and those of the open folders in it, as one flat list of siblings. */
export function useExplorerRowsBlock(given: Omit<ExplorerRowsFromBlock, 'wayShown'>) {
  const wayShown = useExplorerWayShownBlock()
  // The caller's object is new on every render; the rows are only drawn again when something in it changed
  const from = useMemo(() => ({ ...given, wayShown }), [...Object.values(given), wayShown]) // eslint-disable-line react-hooks/exhaustive-deps
  return useCallback(function renderPath(path: string, depth: number): JSX.Element[] {
    const {
      getNode, isExpanded, viewMode, numbersShown, selectedFilePath, selectedFolderPath, pickingFolder,
      filterActive, searchCollapsed, isInMatchedFolder, searchListing, telemetryFilterOn, activeTelemetry,
    } = from
    const node = getNode(path)
    const rows: JSX.Element[] = []

    // The folder whose indent guide should read as "active" — the parent of
    // the currently selected file (falls back to the selected folder).
    const activeGuideFolder = selectedFilePath
      ? getParentPath(selectedFilePath)
      : (selectedFolderPath || null)

    /* The folder holding the open file is not a choice still being made, even
       when it was the last thing clicked. */
    const atOpenFile = selectedFilePath !== null && getParentPath(selectedFilePath) === selectedFolderPath
    const guided = wayShown && pickingFolder && !atOpenFile && viewMode !== 'compact' && selectedFolderPath
      ? guidedFoldersBlock(selectedFolderPath, filterActive ? !searchCollapsed.has(selectedFolderPath) : isExpanded(selectedFolderPath))
      : []
    const pickingGuides = (rowPath: string) => guided.length > 0 && (
      <ExplorerPickingGuidesBlock guided={guided} rowPath={rowPath} startsAt={rows.length === 0 && path === selectedFolderPath ? depth - 1 : null} />
    )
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

    visibleFolders.forEach((folderName, folderIndex) => {
      const folderPath = joinPath(path, folderName)
      // A search branch is drawn from the hits, so it needs no disk listing.
      const searchBranch = filterActive && !isInMatchedFolder(folderPath)
      const expanded = searchBranch ? !searchCollapsed.has(folderPath) : isExpanded(folderPath)
      const folderNode = getNode(folderPath)
      rows.push(explorerFolderRowBlock({
        from, folderPath, folderName, depth, expanded, activeGuideFolder,
        isLoading: folderNode.loading,
        number: isNumbered ? folderIndex + 1 : null,
        pickingGuides: pickingGuides(folderPath),
        routeHook: wayShown && <ExplorerRouteHookBlock folderPath={folderPath} pickedFolder={selectedFolderPath} depth={depth} rowsAbove={rows.length} goesOn={expanded && (searchBranch || folderNode.loaded)} />,
      }))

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

    for (const row of explorerFilePlanBlock(visibleFiles, node.map, isNumbered ? visibleFolders.length + 1 : null)) {
      if (row.kind === 'header') {
        rows.push(
          <div
            key={`hdr-${path}-${row.key}`}
            className="ltm-explorer-row ltm-explorer-map-section-header relative px-2 py-1 text-label font-semibold text-muted-foreground"
            style={{ paddingLeft: `${26 + depth * 14}px` }}
          >
            {pickingGuides(`${path}/`)}
            {row.title}
          </div>,
        )
        continue
      }
      rows.push(explorerFileRowBlock({ from, folder: path, row, depth, activeGuideFolder, pickingGuides: pickingGuides(joinPath(path, row.name)) }))
    }

    return rows
  }, [from, wayShown])
}
