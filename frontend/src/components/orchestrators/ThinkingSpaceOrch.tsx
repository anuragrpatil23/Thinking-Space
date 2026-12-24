import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import { usePhoneFilesStageBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesStageBlock'
import { useExplorerFileActionsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFileActionsBlock'
import { useExplorerPaneBlock } from '@/components/lego_blocks/hooks/shared/useExplorerPaneBlock'
import { useExplorerWidthBlock } from '@/components/lego_blocks/hooks/shared/useExplorerWidthBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useSessionTelemetryBlock } from '@/components/lego_blocks/hooks/units/useSessionTelemetryBlock'
import ExplorerDrawerBlock from '@/components/lego_blocks/integrations/ExplorerDrawerBlock'
import PhoneExplorerBlock from '@/components/lego_blocks/integrations/PhoneExplorerBlock'
import MarkdownDocumentBlock from '@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock'
import type { PathGraphTarget } from '@/components/lego_blocks/integrations/PathGraphSlideOverBlock'
import RuledNotebookDocumentBlock from '@/components/lego_blocks/integrations/RuledNotebookDocumentBlock'
import VaultExplorerBlock, { type VaultExplorerHandle } from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import { SIDEBAR_AWAY_CLASS_BLOCK, SIDEBAR_COMES_IN_CLASS_BLOCK } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import ExplorerResizeEdgeBlock from '@/components/lego_blocks/units/ExplorerResizeEdgeBlock'
import ExplorerVaultFooterBlock from '@/components/lego_blocks/units/ExplorerVaultFooterBlock'
import NoteColumnBlock from '@/components/lego_blocks/units/NoteColumnBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import NotebookViewOrch from '@/components/orchestrators/NotebookViewOrch'
import { cn } from '@/lib/utils'
import { getNodeByPath } from '@/services/lego_blocks/integrations/dbBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { listFolderEntries } from '@/services/orchestrators/fileSystemOrch'
import { STORAGE_KEYS, getStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Lazy — pulls VaultGraphCanvasBlock (which dynamically imports force-graph),
// so the graph never enters the eager Thinking Space chunk.
const PathGraphSlideOverBlock = lazy(() => import('@/components/lego_blocks/integrations/PathGraphSlideOverBlock'))

async function loadFileTags(path: string): Promise<string[]> {
  return (await getNodeByPath(path))?.tags ?? []
}

/** Google's own page fills the stage, and is slow to lay out again: the explorer beside it comes and goes at once. */
function isGoogleDocumentPath(path: string | null): boolean {
  return path !== null && /\.(gdoc|gsheet)(\.json)?$/i.test(path)
}

interface ThinkingSpaceOrchProps {
  routeOverride?: string
}

/** Thinking Space itself: the vault's explorer, and the document stage beside it. */
export default function ThinkingSpaceOrch({ routeOverride }: ThinkingSpaceOrchProps) {
  const { layout } = useUILayoutBlock()
  const onPhone = layout.surface === 'capacitor-ios' && layout.mode === 'phone'

  const { stage, documentOpen, phonePlace } = usePhoneFilesStageBlock({ onPhone, routeOverride })
  const { file, notebook, ruledNotebook, documents, openFile, openFileFromList, openMade, openNotebook, openRuledNotebook, closeFile, closeAll } = stage
  const stageEmpty = !ruledNotebook && !notebook && !(file && documents.length > 0)

  const { isPane, paneShown, roomBeside, drawerShown, closeDrawer, headerHidden } = useExplorerPaneBlock({ layout, documentOpen })
  const { widthPx, resizing, edge } = useExplorerWidthBlock(layout)

  // On the iPhone two screens, never beside each other; the list behind the document is `inert`, so that Tab passes it by.
  const phoneListMode = onPhone && !documentOpen
  const phoneDetailMode = onPhone && documentOpen
  const explorerAway = phoneDetailMode || (!phoneListMode && !paneShown)

  const { actions, dialogs } = useExplorerFileActionsBlock({ ...stage, openFile: openMade })
  const [graphTarget, setGraphTarget] = useState<PathGraphTarget | null>(null)
  // Latest-AI-session dots + count strip for the explorer trees.
  const sessionTelemetry = useSessionTelemetryBlock()
  const explorerRef = useRef<VaultExplorerHandle>(null)
  const explorerProps = useMemo(() => ({
    ...actions,
    loadEntries: listFolderEntries,
    sessionTelemetry,
    listenToGlobalSyncRefresh: true,
    onShowInGraph: (path: string, kind: 'file' | 'folder') => setGraphTarget({ path: normalizeVaultRelPathBlock(path), kind }),
    collapseSearchToButton: onPhone,
    draggableFiles: true,
    draggableFolders: true,
    title: '',
  }), [actions, onPhone, sessionTelemetry])

  // This window's vault root (per-profile). Read once: a profile or vault switch reloads the window.
  const [vaultRoot] = useState(() => getStorageItem(STORAGE_KEYS.vaultRoot))
  const footer = useMemo(() => (
    layout.surface === 'capacitor-ios' ? null : <ExplorerVaultFooterBlock vaultRoot={vaultRoot} onCollapse={() => explorerRef.current?.collapseAll()} />
  ), [layout.surface, vaultRoot])

  // Kept as an element, so folding or dragging the pane does not draw the tree again.
  const explorerPane = useMemo(() => {
    const list = { ...explorerProps, selectedPath: ruledNotebook ?? file, onOpenFile: openFileFromList, onOpenFileAsRuledNotebook: openRuledNotebook, onOpenFolderAsNotebook: openNotebook, loadFileTags }
    return (
      <>
        <div className="min-h-0 flex-1">
          {onPhone ? <PhoneExplorerBlock {...list} place={phonePlace} /> : <VaultExplorerBlock {...list} ref={explorerRef} calmHeader />}
        </div>
        {footer}
      </>
    )
  }, [explorerProps, file, footer, onPhone, openFileFromList, openNotebook, openRuledNotebook, phonePlace, ruledNotebook])

  const openForEdit = useCallback((path: string) => openFile(path, 'edit'), [openFile])
  const openInPlace = useCallback((path: string) => openFile(path), [openFile])
  // The same for the notes: a drag of the pane's edge leaves them alone.
  const besideSidebar = roomBeside && paneShown
  const files = useMemo(() => documents.map(({ path, initialMode }) => (
    <NoteColumnBlock onPhone={onPhone}
      key={path}
      hidden={file !== path}
      aria-hidden={file !== path}
      className="h-full min-h-0"
    >
      <MarkdownDocumentBlock
        path={path}
        active={file === path}
        countsAsReading
        initialMode={initialMode}
        onOpenPath={openInPlace}
        onOpenPathForEdit={openForEdit}
        onOpenAsNotebook={openRuledNotebook}
        onClose={closeFile}
        showCloseButton={!(isCapacitorNative() && onPhone)} // iPhone: the dock's back closes it
        className="h-full min-h-0"
        topBarHidden={headerHidden}
        besideSidebar={besideSidebar}
      />
    </NoteColumnBlock>
  )), [besideSidebar, closeFile, documents, file, headerHidden, onPhone, openForEdit, openInPlace, openRuledNotebook])

  return (
    <div
      className="ltm-thinking-space-shell flex h-full min-h-0 flex-col overflow-hidden"
      data-ltm-explorer-open={paneShown ? 'true' : 'false'}
    >
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isPane && (
          <aside
            className={cn(
              'ltm-thinking-space-explorer-surface flex min-h-0 flex-col overflow-hidden',
              // iPhone detail mode slides the list off-screen at its full width
              // instead of collapsing it to 0px. A scroller squeezed to zero
              // width has its scrollTop clamped to 0 by the engine, so the
              // explorer lost its position on every open. Off-screen keeps the layout — and the offset.
              phoneListMode ? 'flex-1' : (phoneDetailMode ? 'absolute inset-y-0 left-0 w-full -translate-x-full opacity-0' : 'ltm-window-part shrink-0'),
            )}
            style={onPhone ? undefined : { width: paneShown ? `${widthPx}px` : '0px' }}
            data-ltm-nav-region="explorer"
          >
            <div
              className={cn(
                'flex h-full min-h-0 flex-col',
                !onPhone && !(roomBeside && isGoogleDocumentPath(file)) && SIDEBAR_COMES_IN_CLASS_BLOCK,
                !onPhone && !paneShown && SIDEBAR_AWAY_CLASS_BLOCK,
                explorerAway && 'pointer-events-none',
              )}
              aria-hidden={explorerAway} {...(phoneDetailMode ? { inert: '' } : null)}
            >
              {explorerPane}
            </div>
          </aside>
        )}

        {paneShown && !onPhone && (
          <ExplorerResizeEdgeBlock handlers={edge} resizing={resizing} gripAlwaysShown={stageEmpty} />
        )}

        <section
          className={cn(
            'ltm-thinking-space-document-stage relative min-h-0 flex-1',
            phoneListMode && 'hidden',
          )}
        >
          {stageEmpty ? (
            <EmptyStateBlock fill icon={FileText} title="Open a file to start" description="Pick one from the list, or press + above the list to write a new note." />
          ) : (
            <div className="h-full min-h-0">
              {ruledNotebook ? (
                <RuledNotebookDocumentBlock
                  key={ruledNotebook} path={ruledNotebook}
                  onClose={closeAll}
                  className="h-full min-h-0"
                  topBarHidden={headerHidden}
                />
              ) : notebook ? (
                <NotebookViewOrch
                  folderPath={notebook}
                  onOpenFile={openInPlace}
                  onClose={closeAll}
                  className="h-full min-h-0"
                  topBarHidden={headerHidden}
                />
              ) : files}
            </div>
          )}
        </section>
      </div>

      {drawerShown && (
        <ExplorerDrawerBlock onClose={closeDrawer} footer={footer}>
          <VaultExplorerBlock
            {...explorerProps}
            ref={explorerRef}
            selectedPath={file}
            onOpenFile={(path) => {
              openFile(path)
              closeDrawer()
            }}
          />
        </ExplorerDrawerBlock>
      )}
      {dialogs}
      {graphTarget && (
        <Suspense fallback={null}>
          <PathGraphSlideOverBlock target={graphTarget} onClose={() => setGraphTarget(null)} />
        </Suspense>
      )}
    </div>
  )
}
