import { Captions, FilePlus, FolderPlus, Info, Link } from 'lucide-react'
import type { ExplorerHeaderPropsBlock, ExplorerViewModeBlock } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { TooltipProvider } from '@/components/lego_blocks/units/ui/tooltip'
import { cn } from '@/lib/utils'

interface ExplorerToolbarBlockProps extends ExplorerHeaderPropsBlock {
  query: string
  /** The iPhone: search is a button in every view, and there is no room for the rest. */
  collapseSearchToButton: boolean
  compactSearchOpen: boolean
  onToggleSearch: () => void
}

/** The file list's row of buttons, where it has no calm header: the iPhone, and lists inside other pages. */
export default function ExplorerToolbarBlock({
  onCreateFile, onCreateFolder, onCreateDrawing, onCreateLink, runContextAction, parentPath,
  viewMode, setViewMode, folderLabelsAvailable, hideFolderLabels, setHideFolderLabels, canShowInfo, showInfoPanel, setShowInfoPanel,
  query, collapseSearchToButton, compactSearchOpen, onToggleSearch,
}: ExplorerToolbarBlockProps) {
  return (
    <div className={cn(
      'flex items-center gap-1 px-1',
      (viewMode !== 'compact' && !collapseSearchToButton) ? 'mt-2' : (compactSearchOpen || query) ? 'mt-1' : 'mt-0',
    )}>
      <TooltipProvider delayDuration={200}>
        {(viewMode === 'compact' || collapseSearchToButton) && (
          <IconButtonBlock side="bottom"
            icon={APP_ICONS.search}
            label="Filter files"
            active={compactSearchOpen || !!query}
            onClick={onToggleSearch}
          />
        )}
        <IconButtonBlock side="bottom"
          icon={FolderPlus}
          label="New folder"
          disabled={!onCreateFolder}
          onClick={() => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) }}
        />
        <IconButtonBlock side="bottom"
          icon={FilePlus}
          label="New file"
          disabled={!onCreateFile}
          onClick={() => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) }}
        />
        <IconButtonBlock side="bottom"
          icon={Link}
          label="Add link here…"
          disabled={!onCreateLink}
          onClick={() => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) }}
        />
        <IconButtonBlock side="bottom"
          icon={APP_ICONS.drawing}
          label="New drawing"
          disabled={!onCreateDrawing}
          onClick={() => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) }}
        />
        <div className="ml-auto flex items-center gap-1">
          {/* Short names: "Tree view" overflowed the toolbar row on iPad and was cut to "Tre…".
              On the iPhone the choice is behind the three dots in the title's bar. */}
          {!collapseSearchToButton && (
            <NativeSelectBlock
              bare
              value={viewMode}
              onChange={event => setViewMode(event.target.value as ExplorerViewModeBlock)}
              className="ltm-select-pill h-8 rounded-md bg-background/80 pl-2 text-label leading-4 text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              title="Explorer view"
              aria-label="Explorer view"
            >
              <option value="tree">Tree</option>
              <option value="compact">Outline</option>
              <option value="grid">Grid</option>
            </NativeSelectBlock>
          )}
          {folderLabelsAvailable && !collapseSearchToButton && (
            <IconButtonBlock side="bottom"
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
            <IconButtonBlock side="bottom"
              icon={Info}
              label="File info"
              disabled={!canShowInfo}
              active={showInfoPanel}
              onClick={() => setShowInfoPanel(prev => !prev)}
            />
          )}
        </div>
      </TooltipProvider>
    </div>
  )
}
