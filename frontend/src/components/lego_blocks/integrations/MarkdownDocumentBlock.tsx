import { memo, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  ensureMarkdownFenceRenderersBlock,
} from '@/services/lego_blocks/units/markdownFenceRendererBlock'
import { isUnsupportedFilePathBlock } from '@/services/lego_blocks/units/supportedTextFileBlock'
import { useOpenNoteDraftsBlock } from '@/components/lego_blocks/hooks/shared/useOpenNoteDraftsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useMarkdownHeaderMenuEntriesBlock } from '@/components/lego_blocks/hooks/useMarkdownHeaderMenuEntriesBlock'
import type { EditorTypographyProfileBlock } from '@/components/lego_blocks/units/iaTypographyProfileBlock'
import { useDocumentRenameBlock } from '@/components/lego_blocks/hooks/shared/useDocumentRenameBlock'
import FindBarRoomBlock from '@/components/lego_blocks/units/FindBarRoomBlock'
import UrlDocumentBlock from '@/components/lego_blocks/integrations/UrlDocumentBlock'
import { isUrlShortcutPathBlock } from '@/services/lego_blocks/units/urlShortcutBlock'
import { canChangeVaultPathsOrch } from '@/services/orchestrators/fileSystemOrch'
import { useDocumentHeaderHidingBlock } from '@/components/lego_blocks/hooks/shared/useDocumentHeaderHidingBlock'
import { useHoldToEditBlock } from '@/components/lego_blocks/hooks/shared/useHoldToEditBlock'
import { useDocumentMetaBlock } from '@/components/lego_blocks/hooks/shared/useDocumentMetaBlock'
import { useDocumentReadingTextBlock } from '@/components/lego_blocks/hooks/shared/useDocumentReadingTextBlock'
import { useDocumentPropertiesBlock } from '@/components/lego_blocks/hooks/shared/useDocumentPropertiesBlock'
import { useHeaderPeekBlock } from '@/components/lego_blocks/hooks/shared/useHeaderPeekBlock'
import { isEpubDocumentPathBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import GoogleDocDocumentBlock from '@/components/lego_blocks/integrations/GoogleDocDocumentBlock'
import HtmlDocumentBlock from '@/components/lego_blocks/integrations/HtmlDocumentBlock'
import MarkdownMiniNavBlock from '@/components/lego_blocks/integrations/MarkdownMiniNavBlock'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { DocumentFailedBlock, DocumentOpeningBlock, DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { returnsToPlaceBlock, useScrollMemoryBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'
import { parseTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import {
  readMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { useNoteFindBarBlock } from '@/components/lego_blocks/hooks/shared/useNoteFindBarBlock'
import { isTableDocumentPathBlock } from '@/services/lego_blocks/units/tableDocumentPathBlock'
import { isPdfDocumentPathBlock } from '@/services/lego_blocks/units/pdfDocumentPathBlock'
import { isGoogleDocDocumentPathBlock } from '@/services/lego_blocks/units/googleDocDocumentPathBlock'
import { isImageDocumentPathBlock } from '@/services/lego_blocks/units/imageDocumentPathBlock'
import { usePaperTopInsetBlock } from '@/components/lego_blocks/hooks/shared/usePaperTopInsetBlock'
import { UnsupportedFileDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/UnsupportedFileDocumentRuntimeBlock'
import { ImageDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/ImageDocumentRuntimeBlock'
import { ReaderDocumentRuntimeBlock } from '@/components/lego_blocks/integrations/ReaderDocumentRuntimeBlock'
import MarkdownDocumentEditPaneBlock from '@/components/lego_blocks/integrations/MarkdownDocumentEditPaneBlock'
import MarkdownDocumentHeaderBlock from '@/components/lego_blocks/integrations/MarkdownDocumentHeaderBlock'
import MarkdownDocumentViewPaneBlock from '@/components/lego_blocks/integrations/MarkdownDocumentViewPaneBlock'
import { useMarkdownViewRenderingBlock } from '@/components/lego_blocks/hooks/shared/useMarkdownViewRenderingBlock'
import { useDocumentAttentionBlock } from '@/components/lego_blocks/hooks/shared/useDocumentAttentionBlock'
import { useDocumentEditingBlock } from '@/components/lego_blocks/hooks/shared/useDocumentEditingBlock'
import { useNoteAiTouchBlock } from '@/components/lego_blocks/hooks/shared/useNoteAiTouchBlock'
import CodeDocumentBodyBlock from '@/components/lego_blocks/integrations/CodeDocumentBodyBlock'
import { CodeDocumentViewLazyBlock } from '@/components/lego_blocks/integrations/CodeDocumentViewLazyBlock'
import { ExcalidrawDocumentLazyBlock } from '@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock'
import { preloadMarkdownRichEditorBlock } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import DocumentPaneFrameBlock from '@/components/lego_blocks/integrations/DocumentPaneFrameBlock'
import DrawingDocumentBodyBlock from '@/components/lego_blocks/integrations/DrawingDocumentBodyBlock'
import { scheduleDeferredWork } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { documentKindBlock, type DocumentKindBlock } from '@/components/lego_blocks/units/documentKindBlock'

/* Opening a note must not load the machinery of every other kind of file
   (docs/reference/blocks/document-viewer-and-saving.md): each kind arrives when a file of
   that kind is opened, and the rich editor once the first note has settled. */
const TableDocumentBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/TableDocumentBlock'))

export type MarkdownViewerMode = 'view' | 'edit'

export interface MarkdownDocumentBlockProps {
  path: string
  /** 'focus' edits with New Note's writing surface: its typography, and the
   *  phone keyboard inset. Used when a sheet is opened for writing. */
  typographyProfile?: EditorTypographyProfileBlock
  active?: boolean
  /** Whether time on this document counts as reading. Opt-in, because this
   *  block also renders inside canvas tiles, memory-file lists and previews —
   *  all of which mount with `active` and would each accrue attention in
   *  parallel for documents nobody is reading. Only real reading surfaces
   *  (the workspace, the slide-over viewer) pass true. */
  countsAsReading?: boolean
  initialMode?: MarkdownViewerMode
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
  onOpenAsNotebook?: (path: string) => void
  onClose?: () => void
  showCloseButton?: boolean
  /** An open sidebar sits directly to the left. An HTML page, which otherwise
   *  runs to the pane's edges, then keeps its left gutter so the two surfaces
   *  don't touch. */
  besideSidebar?: boolean
  className?: string
  topBarHidden?: boolean
}

/** Fetches the code an open file is about to need while the file is still being read. The editor waits until the
 *  note is on screen: it costs the first paint nothing, and is there before anyone reaches the pencil. */
function useDocumentPreloadBlock({ kind: { isExcalidrawDoc, isCodeDoc, isLinkedDocument }, isEditing, noteSettled }: {
  kind: DocumentKindBlock
  isEditing: boolean
  /** The whole note is on screen. */
  noteSettled: boolean
}): void {
  useEffect(() => {
    if (isExcalidrawDoc) {
      ExcalidrawDocumentLazyBlock.preload()
      return
    }
    if (isCodeDoc) CodeDocumentViewLazyBlock.preload()
    if (isLinkedDocument) return
    if (isEditing) {
      preloadMarkdownRichEditorBlock()
      return
    }
    if (noteSettled) return scheduleDeferredWork(preloadMarkdownRichEditorBlock)
  }, [isCodeDoc, isEditing, isExcalidrawDoc, isLinkedDocument, noteSettled])
}

function MarkdownTextDocumentRuntimeBlock({
  path,
  typographyProfile,
  active = true,
  countsAsReading = false,
  initialMode = 'view',
  onSaved,
  onOpenPath,
  onOpenPathForEdit,
  onOpenAsNotebook,
  onClose,
  showCloseButton = false,
  besideSidebar = false,
  className,
  topBarHidden = false,
}: MarkdownDocumentBlockProps) {
  const { layout } = useUILayoutBlock()
  const { resolvedColorMode } = useUIThemeBlock()
  const isIosSurface = layout.surface === 'capacitor-ios'
  const isElectronSurface = layout.surface === 'electron'
  const isIosPhone = isIosSurface && layout.mode === 'phone'
  const kind = documentKindBlock(path)
  const { isExcalidrawDoc, isHtmlDoc, isCodeDoc, isProse, isLinkedDocument } = kind
  const [viewMindmapPanelOpen, setViewMindmapPanelOpen] = useState(false)
  const [readingToolsHost, setReadingToolsHost] = useState<HTMLElement | null>(null) // the header's place for Contents and Mindmap
  const [editorSettings] = useState<MarkdownEditorSettingsBlock>(() => readMarkdownEditorSettingsBlock())
  const [saveConfirmToken, setSaveConfirmToken] = useState(0)
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const contentScrollRef = useRef<HTMLDivElement | null>(null)
  usePaperTopInsetBlock(isIosPhone && active)

  const editing = useDocumentEditingBlock({
    path, kind, active, initialMode, isIosSurface, onSaved, onClose,
    onStartEditing: () => setViewMindmapPanelOpen(false),
  })
  const { file, isEditing, navigationError, setNavigationError } = editing
  const { content, draft, loading, error } = file
  const details = useDocumentMetaBlock(file)

  // Back / Forward return to where you were in this note (useScrollMemoryBlock).
  const isThisNoteRoute = useCallback(
    (route: string) => parseTabRoute(route).search.get('file')?.trim() === path,
    [path],
  )
  const text = useDocumentReadingTextBlock({
    path, content, active, returnsToPlace: () => returnsToPlaceBlock(path, isThisNoteRoute), isProse, isEditing, isHtmlDoc,
    preserveNewlines: editorSettings.preserveNewlinesInViewMode, contentScrollRef,
  })
  const { displayContent, pendingFullRender } = text
  useScrollMemoryBlock(path, contentScrollRef, active && !loading && !pendingFullRender && content !== null && error === null, isThisNoteRoute)
  const { readingTextSource, handleCanvasViewportSampler } = useDocumentAttentionBlock({
    path, kind, content, loading, errored: error !== null, active, isEditing, countsAsReading, surfaceRef, scrollRef: contentScrollRef,
  })

  // Holding goes into the editor at the place held, on every device; a finger's tap under the last line, at the end. A click stays reading.
  const longPressToEditActive = editorSettings.livePreviewSyntaxHiding && kind.canHoldToEdit
  const wholeTextIsRead = active && isProse && !isLinkedDocument && !isEditing && !loading && !error && content !== null && !pendingFullRender
  const hold = useHoldToEditBlock({ enabled: longPressToEditActive && !loading && !error, startEditing: editing.startEditing, isEditing, tapBelow: wholeTextIsRead, scrollRef: contentScrollRef })
  useDocumentPreloadBlock({ kind, isEditing, noteSettled: content !== null && !pendingFullRender })

  const hideTopBarInView = !isEditing && topBarHidden
  const fullScreen = useReaderFocusModeBlock({ escapeIsTaken: isEditing })
  const headerPeek = useHeaderPeekBlock(hideTopBarInView)
  const { hideHeaderOnScroll, setIsHeaderHidden, ...header } = useDocumentHeaderHidingBlock({
    hideTopBarInView, showMeta: details.showMeta, isEditing, isIosPhone,
  })
  const find = useNoteFindBarBlock({ active, findCapable: isProse, isEditing, loading, headerRoom: header.isHeaderHidden ? 0 : header.headerHeight })

  // By the surface, not by isNativePlatform(), which is true on Electron too.
  const showMiniNavRail = layout.mode === 'desktop' && !isIosSurface && layout.surface !== 'capacitor-android' && !isHtmlDoc
  const miniNavAiTouch = useNoteAiTouchBlock(path, showMiniNavRail)
  const properties = useDocumentPropertiesBlock({ content, draft, isEditing, setDraft: file.setDraft })
  const canRenameInHeader = canChangeVaultPathsOrch() && kind.isOwnFile && !!(onOpenPathForEdit || onOpenPath)
  const rename = useDocumentRenameBlock({ path, filename: kind.filename, isEditing, canRenameInHeader, saveAll: editing.saveAll, onOpenPath, onOpenPathForEdit })
  // Fences an optional module draws (markdownFenceRendererBlock); a module loading redraws them.
  useEffect(() => { ensureMarkdownFenceRenderersBlock() }, [])
  const openLinkedPath = onOpenPath ?? onOpenPathForEdit
  const { linkPreview, ...rendering } = useMarkdownViewRenderingBlock({ openLinkedPath, path, setNavigationError, renderedViewMarkdown: text.renderedViewMarkdown })

  const unsavedWords = useOpenNoteDraftsBlock({
    path, phone: isIosPhone, content, ownDraftId: editing.ownDraftId, saveAll: editing.saveAll,
    offers: countsAsReading && isProse && !isLinkedDocument,
    text: isEditing ? draft : (content ?? ''),
    readText: () => (isEditing ? file.typedRef.current : (content ?? '')),
    showText: file.showTyped,
    busy: loading || file.saving || file.autoSaving,
    canSave: file.conflict === null, saveFailed: file.saveError !== null,
    onStopped: setNavigationError,
    onRestored: editing.restoreDraft,
  })
  const { headerMenuEntries, confirmDialog } = useMarkdownHeaderMenuEntriesBlock({ path, isOwnFile: kind.isOwnFile, startRename: canRenameInHeader ? rename.startHeaderRename : null, isIosPhone, setNavigationError })

  if (!active) return <div className={cn('h-full min-h-0 bg-paper', className)} aria-hidden="true" />

  const stateRoom = cn(!isEditing && !isExcalidrawDoc && !isHtmlDoc && 'px-6 py-5')
  const isReady = !loading && !error && content !== null
  const htmlHeaderCollapses = isHtmlDoc && !isEditing
  const htmlRunsToEdges = htmlHeaderCollapses && isReady

  return (
    <DocumentPaneFrameBlock
      surfaceRef={surfaceRef} scrollRef={contentScrollRef} onScroll={hideHeaderOnScroll}
      find={find} pendingFullRender={pendingFullRender} headerPeek={headerPeek} peeks={hideTopBarInView}
      isEditing={isEditing} isFullScreen={fullScreen.focusMode} isElectronSurface={isElectronSurface} isIosPhone={isIosPhone}
      runsToEdges={htmlRunsToEdges} besideSidebar={besideSidebar} className={className}
      ownScroller={(isExcalidrawDoc || isHtmlDoc) && !isEditing} isCanvas={isExcalidrawDoc}
      beside={isReady && !isExcalidrawDoc && !pendingFullRender && showMiniNavRail && (
        <MarkdownMiniNavBlock
          content={isEditing ? properties.displayDraft : displayContent}
          container={contentScrollRef.current}
          useRenderedHeadings={!isEditing}
          renderRootSelector="[data-markdown-nav-root]"
          aiTouch={miniNavAiTouch}
          className="fixed right-4 top-1/2 z-30 h-[42vh] max-h-[480px] min-h-[180px] -translate-y-1/2"
        />
      )}
    >
      <MarkdownDocumentHeaderBlock
        {...kind} {...file} {...editing} {...details} {...header} {...properties} {...rename}
        path={path} canRenameInHeader={canRenameInHeader} headerMenuEntries={headerMenuEntries}
        pacerScrollRef={contentScrollRef} headerPeek={headerPeek} hideTopBarInView={hideTopBarInView}
        isFullScreen={fullScreen.focusMode} toggleFullScreen={fullScreen.toggleFocusMode}
        besideSidebar={besideSidebar} isIosPhone={isIosPhone} htmlHeaderCollapses={htmlHeaderCollapses} htmlRunsToEdges={htmlRunsToEdges}
        longPressToEditActive={longPressToEditActive} saveConfirmToken={saveConfirmToken} setSaveConfirmToken={setSaveConfirmToken}
        setReadingToolsHost={setReadingToolsHost} mindmapOpen={viewMindmapPanelOpen} setMindmapOpen={setViewMindmapPanelOpen}
        onClose={onClose} showCloseButton={showCloseButton} onOpenAsNotebook={onOpenAsNotebook}
      />
      {isIosSurface && find.findBarOpen && <FindBarRoomBlock scrollRef={contentScrollRef} />}
      {loading && <div className={stateRoom}><LoadingStateBlock shape="text" label="Opening the note" /></div>}
      {error && <div className={stateRoom}><DocumentFailedBlock message={error} /></div>}
      {linkPreview.card}{confirmDialog}
      {isReady && unsavedWords}
      {!loading && !error && <DocumentProblemBlock message={navigationError} className={isIosPhone ? 'px-3 pt-2.5' : 'px-6 pt-4'} />}

      {isReady && isExcalidrawDoc && (
        <DrawingDocumentBodyBlock
          path={path} filename={kind.filename} content={content} editing={editing} handleCanvasViewportSampler={handleCanvasViewportSampler}
          openLinkedPath={openLinkedPath} toolsHost={readingToolsHost} isElectronSurface={isElectronSurface} isIosSurface={isIosSurface}
        />
      )}
      {isReady && !isEditing && isHtmlDoc && (
        <HtmlDocumentBlock html={displayContent} path={path} active={active} onChromeHiddenChange={setIsHeaderHidden} className="min-h-0 flex-1" />
      )}
      {isReady && !isEditing && isCodeDoc && (
        <CodeDocumentBodyBlock content={content} path={path} colorMode={resolvedColorMode === 'dark' ? 'dark' : 'light'} isIosPhone={isIosPhone} hold={hold} />
      )}
      {isReady && !isEditing && isProse && (
        <MarkdownDocumentViewPaneBlock
          {...text} {...rendering} {...hold} {...find} {...header}
          path={path} editorSettings={editorSettings} contentScrollRef={contentScrollRef}
          countsAsReading={countsAsReading} readingTextSource={readingTextSource} readingToolsHost={readingToolsHost}
          hideTopBarInView={hideTopBarInView} isIosPhone={isIosPhone} isLinkedDocument={isLinkedDocument}
          supportsMindmap={kind.supportsMindmap} viewMindmapPanelOpen={viewMindmapPanelOpen} setViewMindmapPanelOpen={setViewMindmapPanelOpen}
        />
      )}
      {isReady && isEditing && !isExcalidrawDoc && (
        <MarkdownDocumentEditPaneBlock
          {...file} {...editing} {...properties} {...find}
          path={path} isExcalidrawDoc={isExcalidrawDoc} findCapable={isProse} pendingEditCaretHintRef={hold.pendingEditCaretHintRef}
          isIosPhone={isIosPhone} layout={layout} typographyProfile={typographyProfile} setSaveConfirmToken={setSaveConfirmToken}
          openLinkedPath={openLinkedPath} openRelatedThoughtPath={onOpenPathForEdit ?? onOpenPath}
        />
      )}
    </DocumentPaneFrameBlock>
  )
}

function MarkdownDocumentBlock(props: MarkdownDocumentBlockProps) {
  if (isUrlShortcutPathBlock(props.path)) {
    return (
      <UrlDocumentBlock
        path={props.path}
        suspended={props.active === false}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isTableDocumentPathBlock(props.path)) {
    return (
      <Suspense fallback={<DocumentOpeningBlock label="Opening the table" className={props.className} />}>
        <TableDocumentBlock
          key={props.path}
          path={props.path}
          initialMode={props.initialMode}
          onSaved={props.onSaved}
          onOpenPath={props.onOpenPath}
          onOpenPathForEdit={props.onOpenPathForEdit}
          onClose={props.onClose}
          showCloseButton={props.showCloseButton}
          className={props.className}
        />
      </Suspense>
    )
  }
  if (isGoogleDocDocumentPathBlock(props.path)) {
    return (
      <GoogleDocDocumentBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isImageDocumentPathBlock(props.path)) {
    return (
      <ImageDocumentRuntimeBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onOpenPath={props.onOpenPath}
        onOpenPathForEdit={props.onOpenPathForEdit}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  if (isPdfDocumentPathBlock(props.path) || isEpubDocumentPathBlock(props.path)) {
    return (
      <Suspense fallback={<DocumentOpeningBlock label={isEpubDocumentPathBlock(props.path) ? 'Opening the book' : 'Opening the PDF'} className={props.className} />}>
        <ReaderDocumentRuntimeBlock
          path={props.path}
          format={isEpubDocumentPathBlock(props.path) ? 'epub' : 'pdf'}
          active={props.active}
          countsAsReading={props.countsAsReading}
          topBarHidden={props.topBarHidden}
          initialMode={props.initialMode}
          onSaved={props.onSaved}
          onOpenPath={props.onOpenPath}
          onOpenPathForEdit={props.onOpenPathForEdit}
          onClose={props.onClose}
          showCloseButton={props.showCloseButton}
          className={props.className}
        />
      </Suspense>
    )
  }
  if (isUnsupportedFilePathBlock(props.path)) {
    return (
      <UnsupportedFileDocumentRuntimeBlock
        path={props.path}
        initialMode={props.initialMode}
        onSaved={props.onSaved}
        onOpenPath={props.onOpenPath}
        onOpenPathForEdit={props.onOpenPathForEdit}
        onClose={props.onClose}
        showCloseButton={props.showCloseButton}
        className={props.className}
      />
    )
  }
  return <MarkdownTextDocumentRuntimeBlock key={props.path} {...props} />
}

export default memo(MarkdownDocumentBlock)
