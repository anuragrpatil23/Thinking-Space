// What the file list is made of, apart from what it draws: the shapes it works with, what a dragged row
// carries, and the small sums over folders. VaultExplorerBlock.tsx and its parts share it.
import type { Dispatch, DragEvent as ReactDragEvent, ReactNode, SetStateAction } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { explorerBaseFileIconBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import { getParentPath, joinPath, type PersistedExplorerState } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { NotebookEntry } from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { getAbsolutePathForClipboardOrch } from '@/services/orchestrators/fileSystemOrch'
import type { SessionTelemetry } from '@/services/orchestrators/sessionTelemetryOrch'

// Internal drop targets read the explicit application/x-ltm-path types; text/plain
// and text/uri-list carry the absolute path so dragging out of the app (Terminal,
// editors, chat inputs) drops the full filesystem path, like dragging from Finder.
export function setPathDragDataBlock(event: ReactDragEvent, path: string, kind: 'file' | 'folder'): void {
  event.dataTransfer.setData('application/x-ltm-path', `ltm-path:${path}`)
  event.dataTransfer.setData('application/x-ltm-path-kind', kind)
  event.dataTransfer.setData('text/ltm-file-path', path)
  const absolute = getAbsolutePathForClipboardOrch(path)
  event.dataTransfer.setData('text/plain', absolute ?? path)
  if (absolute?.startsWith('/')) {
    event.dataTransfer.setData('text/uri-list', `file://${encodeURI(absolute)}`)
  }
  event.dataTransfer.effectAllowed = 'copyMove'
}

export interface FolderMapEntryInfo {
  file: string
  missing?: boolean
  duplicate?: boolean
}

export interface FolderMapSectionInfo {
  title: string
  entries: FolderMapEntryInfo[]
}

export interface FolderMapInfo {
  sections: FolderMapSectionInfo[]
  unmapped: string[]
}

export interface FolderEntries {
  folders: string[]
  files: string[]
  map?: FolderMapInfo
}

export interface NodeState extends FolderEntries {
  loaded: boolean
  loading: boolean
  error: string | null
}

export const FOLDER_MAP_FILENAME = '_map.md'

export const PINNED_MAP_TOOLTIP = 'Reading map for this folder — controls the display order below.'

export type ExplorerPathKind = 'file' | 'folder'
export type ExplorerActionResult = void | boolean | string | Promise<void | boolean | string>

export interface PendingRenameState {
  path: string
  kind: ExplorerPathKind
}

export interface InlineRenameState {
  path: string
  kind: ExplorerPathKind
  value: string
}

/** Where a row's menu was asked for, and the row. */
export interface ExplorerMenuAtBlock { x: number; y: number; path: string; kind: ExplorerPathKind }

export type ExplorerViewModeBlock = 'tree' | 'compact' | 'grid'

// The legacy 'list' (Numbered list) view is subsumed by compact mode; migrate
// any persisted 'list' to 'compact'.
export function normalizeExplorerViewMode(value: PersistedExplorerState['viewMode']): ExplorerViewModeBlock {
  if (value === 'list' || value === 'compact') return 'compact'
  if (value === 'grid') return 'grid'
  return 'tree'
}

export interface VaultExplorerBlockProps {
  loadEntries: (path: string) => Promise<FolderEntries>
  onOpenFile: (path: string) => void
  onOpenFileAsRuledNotebook?: (path: string) => void
  onCreateFolder?: (parentPath: string) => ExplorerActionResult
  onCreateFile?: (parentPath: string) => ExplorerActionResult
  onCreateCsvFile?: (parentPath: string) => ExplorerActionResult
  onCreateDrawing?: (parentPath: string) => ExplorerActionResult
  onCreateLink?: (parentPath: string) => ExplorerActionResult
  onCopyAbsolutePath?: (path: string) => ExplorerActionResult
  onOpenInNewTab?: (path: string) => ExplorerActionResult
  onOpenInNewWindow?: (path: string) => ExplorerActionResult
  onDuplicateFile?: (path: string) => ExplorerActionResult
  onRenamePath?: (path: string, kind: ExplorerPathKind, nextName: string) => ExplorerActionResult
  /** Asks for a folder and moves it there: for a finger, which has no row to drag it to in a closed folder. */
  onMoveTo?: (path: string, kind: ExplorerPathKind) => ExplorerActionResult
  onDeleteFile?: (path: string) => ExplorerActionResult
  onDeleteFolder?: (path: string) => ExplorerActionResult
  onOpenInFinder?: (path: string) => ExplorerActionResult
  loadFileTags?: (path: string) => Promise<string[]>
  selectedPath?: string | null
  onSelectFile?: (path: string) => void
  onDropNode?: (nodeUuid: string, targetPath: string) => Promise<void>
  onMovePath?: (sourcePath: string, sourceKind: ExplorerPathKind, targetFolderPath: string) => ExplorerActionResult
  draggableFiles?: boolean
  draggableFolders?: boolean
  title?: string
  persistenceKey?: string
  listenToGlobalSyncRefresh?: boolean
  className?: string
  onOpenFolderAsNotebook?: (path: string) => void
  /** Open the vault graph lensed to a note (+ its linked neighbors) or to every
   *  note under a folder. */
  onShowInGraph?: (path: string, kind: 'file' | 'folder') => void
  /** Takes a folder out of sight, or brings it back. */
  onHideFolder?: (path: string, isHidden: boolean) => ExplorerActionResult
  belowToolbarSlot?: ReactNode
  /** Draw the calm header (moon sliver, greeting, session line, ＋ and ⋯)
   *  in place of the title and icon toolbar. */
  calmHeader?: boolean
  /**
   * Collapse the always-visible filter input into a toolbar search button in
   * EVERY view mode (compact mode already does this). Used on iPhone, where
   * a permanently-open input spends ~56px of tree height on something rarely
   * touched; tapping the button expands the input, clearing it collapses back.
   */
  collapseSearchToButton?: boolean
  /**
   * iPhone only: render an iOS large-title nav bar at the top and fold the
   * whole component into ONE scroller, so the title scrolls away and hands off
   * to a compact blurred bar (the same shape the other phone tabs got on
   * 2026-08-02). Empty/undefined keeps the desktop two-box layout, where the
   * search+toolbar strip is fixed and only the tree scrolls.
   *
   * It is also what gives the Explorer a status-bar backdrop — without it the
   * tree scrolls under the clock with nothing behind it.
   */
  phoneLargeTitle?: string
  /** The iPhone's whole tree: back to one folder at a time, a choice behind the three dots in that title's bar. */
  onByFolder?: () => void
  /**
   * Latest AI-session telemetry: dots the touched files/folders and shows a
   * count strip above the tree. Ephemeral by design — the session's trail in
   * AI Activity is the durable record. Omit/null → no telemetry chrome.
   */
  sessionTelemetry?: SessionTelemetry | null
}

/** Imperative handle so an external footer (the vault bar) can reset the tree. */
export interface VaultExplorerHandle {
  collapseAll: () => void
}

export function getFileIcon(name: string) {
  return isExcalidrawPathBlock(name.toLowerCase()) ? APP_ICONS.drawing : explorerBaseFileIconBlock(name)
}

export function collectRefreshPaths(path: string): string[] {
  const trimmed = normalizeVaultRelPathBlock(path.trim())
  const chain = new Set<string>([''])
  let current = trimmed
  while (current) {
    chain.add(current)
    current = getParentPath(current)
  }
  return [...chain]
}

export function buildNotebookEntriesFromLoadedNodes(
  nodes: Record<string, NodeState>,
  expandedPaths: string[],
): NotebookEntry[] {
  const expandedPathSet = new Set(expandedPaths.filter((path) => path.length > 0))
  let position = 0

  function buildFolderEntries(path: string, depth: number): NotebookEntry[] {
    const node = nodes[path]
    if (!node?.loaded) return []

    const result: NotebookEntry[] = []

    for (const folderName of node.folders) {
      const folderPath = joinPath(path, folderName)
      if (!expandedPathSet.has(folderPath)) continue
      position += 1
      result.push({
        path: folderPath,
        name: folderName,
        kind: 'folder',
        depth,
        sortOrder: null,
        position,
        children: buildFolderEntries(folderPath, depth + 1),
      })
    }

    for (const fileName of node.files) {
      position += 1
      result.push({
        path: joinPath(path, fileName),
        name: fileName,
        kind: 'file',
        depth,
        sortOrder: null,
        position,
      })
    }

    return result
  }

  return buildFolderEntries('', 0)
}

/** Runs one of the page's actions, then shows what it changed: folders read again, the name of a new row open. */
export type RunExplorerActionBlock = (
  handler: (() => ExplorerActionResult) | undefined,
  options?: { refresh?: boolean; refreshPath?: string; armRenameOnEnterKind?: ExplorerPathKind },
) => Promise<void>

/** What a header of the file list needs, in either of its looks: where new things go, and the view. */
export interface ExplorerHeaderPropsBlock extends Pick<VaultExplorerBlockProps, 'onCreateFile' | 'onCreateFolder' | 'onCreateDrawing' | 'onCreateLink'> {
  runContextAction: RunExplorerActionBlock
  parentPath: string
  viewMode: ExplorerViewModeBlock
  setViewMode: (mode: ExplorerViewModeBlock) => void
  folderLabelsAvailable: boolean
  hideFolderLabels: boolean
  setHideFolderLabels: Dispatch<SetStateAction<boolean>>
  canShowInfo: boolean
  showInfoPanel: boolean
  setShowInfoPanel: Dispatch<SetStateAction<boolean>>
}
