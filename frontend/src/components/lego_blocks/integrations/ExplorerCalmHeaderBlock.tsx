import { lazy, Suspense, useState } from 'react'
import { ChevronsDownUp, Plus } from 'lucide-react'
import ExplorerGreetingBlock from '@/components/lego_blocks/units/ExplorerGreetingBlock'
import SessionTelemetryStripBlock from '@/components/lego_blocks/units/SessionTelemetryStripBlock'
import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import { explorerViewEntriesBlock } from '@/components/lego_blocks/units/phoneFilesMenuBlock'
import type { ExplorerHeaderPropsBlock } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'
import { useShownUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useShownUserProfileBlock'
import { useTimeOfDayBlock } from '@/components/lego_blocks/hooks/shared/useTimeOfDayBlock'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { cn } from '@/lib/utils'
import { sessionProjectsBlock, sessionProjectsLabelBlock } from '@/services/lego_blocks/units/sessionProjectsBlock'
import type { SessionTelemetry } from '@/services/orchestrators/sessionTelemetryOrch'
import { configuredVaultNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'

const FoldersLeftOutDialogBlock = lazy(() => import('@/components/lego_blocks/integrations/FoldersLeftOutDialogBlock'))

interface ExplorerCalmHeaderBlockProps extends ExplorerHeaderPropsBlock,
  Pick<ReturnType<typeof useExplorerTelemetryBlock>, 'telemetrySession' | 'telemetryFilterOn' | 'telemetryListOpen' | 'toggleTelemetryFilter' | 'toggleTelemetryList' | 'selectTelemetrySession'> {
  largeGreeting: boolean
  helloNonce: number
  sessionTelemetry: SessionTelemetry | null
  /** The session line shows, so search is folded into a button. */
  calmSessionLine: boolean
  calmSearchFolded: boolean
  onToggleSearch: () => void
  onIos: boolean
  /** The iPad, while a folder is open: its list has no bar at the bottom to press for it. */
  onCollapseAll?: () => void
}

/** The file list's header on the desktop and the iPad: the greeting, one ＋, one ⋯ and the line of recent AI sessions. */
export default function ExplorerCalmHeaderBlock({
  onCreateFile, onCreateFolder, onCreateDrawing, onCreateLink, runContextAction, parentPath,
  viewMode, setViewMode, folderLabelsAvailable, hideFolderLabels, setHideFolderLabels, canShowInfo, showInfoPanel, setShowInfoPanel,
  largeGreeting, helloNonce, sessionTelemetry, telemetrySession, telemetryFilterOn, telemetryListOpen, toggleTelemetryFilter, toggleTelemetryList, selectTelemetrySession,
  calmSessionLine, calmSearchFolded, onToggleSearch, onIos, onCollapseAll,
}: ExplorerCalmHeaderBlockProps) {
  const profile = useShownUserProfileBlock(useUserProfileBlock().profile)
  const [choosingFolders, setChoosingFolders] = useState(false)
  /* Re-renders the greeting as the day moves on (visibility-aware, 60s). */
  useTimeOfDayBlock()
  /* ＋ creates where you are working — the selected folder, or the
     open file's folder — and says so, so it never needs scrolling
     back to a folder row and never surprises. */
  const where = parentPath ? parentPath.split('/').pop() : configuredVaultNameBlock() ?? 'your folder'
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
    ...explorerViewEntriesBlock(viewMode, setViewMode),
    { key: 'sep', kind: 'separator' },
    ...(folderLabelsAvailable ? [{ key: 'folder-titles', label: 'Show folder titles', checked: !hideFolderLabels, onClick: () => setHideFolderLabels(prev => !prev) }] : []),
    {
      key: 'info',
      label: showInfoPanel ? 'Hide file info' : 'Show file info',
      disabled: !canShowInfo,
      onClick: () => setShowInfoPanel((prev) => !prev),
    },
    { key: 'folders', label: 'Choose folders to show…', onClick: () => setChoosingFolders(true) },
  ]
  return (
    <>
      <div className={cn(
        'mb-2 mt-1 flex items-center gap-0.5 transition-[height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
        largeGreeting ? 'h-12' : 'h-9',
      )}>
        <ExplorerGreetingBlock
          name={profile.name}
          title={onIos ? FILES_PLACE_NAME_BLOCK : undefined}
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
            onClick={onToggleSearch}
          >
            <APP_ICONS.search />
          </Button>
        )}
        {onCollapseAll && (
          <Button type="button" square title="Collapse all folders" aria-label="Collapse all folders" onClick={onCollapseAll}>
            <ChevronsDownUp strokeWidth={1.75} />
          </Button>
        )}
        <OverflowMenuButtonBlock icon={Plus} title="New…" entries={createEntries} />
        <OverflowMenuButtonBlock title="List options" entries={optionEntries} />
      </div>
      {choosingFolders && <Suspense fallback={null}><FoldersLeftOutDialogBlock onClose={() => setChoosingFolders(false)} /></Suspense>}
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
            project={touched[0]?.name}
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
}
