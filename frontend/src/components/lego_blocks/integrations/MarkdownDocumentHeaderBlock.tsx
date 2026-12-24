import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import { isFocusNowhereBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { useContext, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { X, FileText, BookOpenText, Minimize2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { type SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import { type ExcalidrawSaveTriggerBlock } from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import MarkdownRichEditorBlock from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import InfoPanelToggleButtonBlock from '@/components/lego_blocks/units/InfoPanelToggleButtonBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ReadingPacerBlock } from '@/components/lego_blocks/units/ReadingPacerBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { cn } from '@/lib/utils'
import { type MarkdownMeta } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { type MarkdownFrontmatterMetaState } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { type MemorizedSession } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'

function formatMemorizedTimeRange(startedIso: string, endedIso: string): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  return `${fmt(startedIso)}–${fmt(endedIso)}`
}

/** The document's header: title, rename, path, actions and status. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export default function MarkdownDocumentHeaderBlock({
  besideSidebar,
  breadcrumb,
  canRenameInHeader,
  chromeContainerRef,
  closeDocument,
  saveBeforeLeaving,
  commitHeaderRename,
  error,
  filename,
  filenameDraft,
  finishEditing,
  frontmatterMeta,
  handleSave,
  headerMenuEntries,
  pacerScrollRef,
  headerPeek,
  headerRenameInputRef,
  hideTopBarInView,
  htmlHeaderCollapses,
  htmlRunsToEdges,
  isEditing,
  isExcalidrawDoc,
  isExternalDocument,
  isHeaderHidden,
  isHeaderRenameActive,
  isIosPhone,
  isLinkedDocument,
  lastSavedAt,
  loading,
  longPressToEditActive,
  memorizedSessions,
  meta,
  onClose,
  onOpenAsNotebook,
  path,
  mindmapOpen,
  setMindmapOpen,
  setReadingToolsHost,
  renameError,
  renaming,
  saveConfirmToken,
  saveStatus,
  saving,
  setDraftFrontmatterYaml,
  setExcalidrawImmersive,
  setFilenameDraft,
  setIsHeaderRenameActive,
  setRenameError,
  setSaveConfirmToken,
  setShowMeta,
  showCloseButton,
  showMeta,
  startEditing,
  startHeaderRename,
  headerHeight,
  isFullScreen,
  toggleFullScreen,
}: {
  headerHeight: number
  /** Reading with the whole window, as the PDF and book readers have it. */
  isFullScreen: boolean
  toggleFullScreen: () => void
  besideSidebar: boolean
  breadcrumb: string
  canRenameInHeader: boolean
  chromeContainerRef: MutableRefObject<HTMLDivElement | null>
  closeDocument: () => Promise<void>
  /** False while what was typed could not be put in the file. */
  saveBeforeLeaving: () => Promise<boolean>
  commitHeaderRename: () => Promise<void>
  error: string | null
  filename: string
  filenameDraft: string
  finishEditing: () => Promise<void>
  frontmatterMeta: MarkdownFrontmatterMetaState
  handleSave: (trigger?: ExcalidrawSaveTriggerBlock) => Promise<void>
  headerMenuEntries: ContextMenuEntryBlock[]
  /** The note's scroller, for the reading pacer. */
  pacerScrollRef?: MutableRefObject<HTMLDivElement | null>
  headerPeek: { peeking: boolean; zoneProps: { onMouseEnter: () => void; onMouseLeave: () => void; }; regionProps: { onMouseEnter: () => void; onMouseLeave: () => void; }; }
  headerRenameInputRef: MutableRefObject<HTMLInputElement | null>
  hideTopBarInView: boolean
  htmlHeaderCollapses: boolean
  htmlRunsToEdges: boolean
  isEditing: boolean
  isExcalidrawDoc: boolean
  isExternalDocument: boolean
  isHeaderHidden: boolean
  isHeaderRenameActive: boolean
  isIosPhone: boolean
  isLinkedDocument: boolean
  lastSavedAt: number | null
  loading: boolean
  longPressToEditActive: boolean
  memorizedSessions: MemorizedSession[]
  meta: MarkdownMeta | null
  onClose: (() => void) | undefined
  onOpenAsNotebook: ((path: string) => void) | undefined
  mindmapOpen: boolean
  setMindmapOpen: Dispatch<SetStateAction<boolean>>
  /** Takes the place in the row where the reading view puts Contents and Mindmap. */
  setReadingToolsHost: (host: HTMLElement | null) => void
  path: string
  renameError: string | null
  renaming: boolean
  saveConfirmToken: number
  saveStatus: SaveStatusKindBlock
  saving: boolean
  setDraftFrontmatterYaml: (nextYamlText: string) => void
  setExcalidrawImmersive: Dispatch<SetStateAction<boolean>>
  setFilenameDraft: Dispatch<SetStateAction<string>>
  setIsHeaderRenameActive: Dispatch<SetStateAction<boolean>>
  setRenameError: Dispatch<SetStateAction<string | null>>
  setSaveConfirmToken: Dispatch<SetStateAction<number>>
  setShowMeta: Dispatch<SetStateAction<boolean>>
  showCloseButton: boolean
  showMeta: boolean
  startEditing: () => void
  startHeaderRename: () => void
}) {
  // On the iPhone every header control is a 44pt square (\`.ltm-touch-target\`); the glyphs stay their size.
  const phoneTap = isIosPhone ? 'ltm-touch-target inline-flex items-center justify-center rounded-full active:bg-muted' : undefined
  // On the phone the name goes without its icon and its .md.
  const shownName = isIosPhone ? filename.replace(/\.md$/i, '') : filename
  // Left editing with the keyboard: back to the button it began with. With the mouse, Space goes on scrolling.
  const editButtonRef = useRef<HTMLButtonElement | null>(null)
  const wasEditing = useRef(isEditing)
  useEffect(() => {
    if (wasEditing.current && !isEditing && isFocusNowhereBlock() && isMovingByKeyboardBlock()) editButtonRef.current?.focus()
    wasEditing.current = isEditing
  }, [isEditing])
  const isReadingNote = !isEditing && path.toLowerCase().endsWith('.md') && !isExcalidrawDoc
  const canOpenAsNotebook = isReadingNote && !!onOpenAsNotebook
  const isReadingDrawing = !isEditing && isExcalidrawDoc
  const inSheet = useContext(DocumentInSheetContext)
  const canClose = showCloseButton && !!onClose
  // The phone keeps one row: the name, edit (or Done) and the menu, which holds the rest. Contents, the pacer
  // and the drawing's tools belong to what is read, so their buttons stay mounted out of sight and the menu presses them.
  const awayToolsRef = useRef<HTMLSpanElement | null>(null)
  const press = (label: string) => () => awayToolsRef.current?.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)?.click()
  const menuEntries: ContextMenuEntryBlock[] = isIosPhone
    ? [
        ...(isReadingNote ? [{ key: 'phone-contents', label: 'Contents', disabled: meta?.headings === 0, onClick: press('Contents') }] : []),
        ...(isReadingDrawing ? [{ key: 'phone-find', label: 'Find in the drawing', onClick: press('Find in the drawing') }] : []),
        { key: 'phone-details', label: showMeta ? 'Hide details' : 'Details', onClick: () => setShowMeta(v => !v) },
        ...(canOpenAsNotebook ? [{ key: 'phone-notebook', label: 'Notebook view', disabled: loading || !!error, onClick: () => onOpenAsNotebook?.(path) }] : []),
        ...(isReadingNote ? [{ key: 'phone-mindmap', label: mindmapOpen ? 'Hide mindmap' : 'Mindmap', onClick: () => setMindmapOpen(open => !open) }] : []),
        ...(isReadingNote && pacerScrollRef ? [{ key: 'phone-pacer', label: 'Reading pacer', disabled: loading || !!error, onClick: press('Reading pacer') }] : []),
        { key: 'phone-sep', kind: 'separator' as const },
        ...headerMenuEntries,
        ...(canClose ? [
          { key: 'phone-close-sep', kind: 'separator' as const },
          ...(inSheet && !isLinkedDocument && !isExternalDocument ? [{ key: 'phone-explorer', label: 'Open in Explorer', onClick: press('Open in Explorer') }] : []),
          { key: 'phone-close', label: 'Close', onClick: () => { void closeDocument() } },
        ] : []),
      ]
    : headerMenuEntries
  return (
    <>
    <div
      ref={chromeContainerRef}
      className={cn(
        'z-40 bg-paper',
        // An HTML page scrolls inside its own webview, so the header is
        // not in the scrolled flow: sliding it away would leave its gap
        // behind. Pull it out of the layout instead and let the page
        // take the room. It must not be sticky here — sticky pins it
        // back to the top edge, over the page, whatever its margin. And
        // it must not animate: each frame of a margin transition resizes
        // the webview and re-lays-out the whole page mid-scroll. The
        // page keeps its content still across the one resize instead
        // (htmlPageGuestBlock).
        htmlHeaderCollapses
          ? 'relative shrink-0'
          // The PDF reader's motion: iOS's sheet curve, and the title fades
          // as it slides, rather than a 200ms ease-out shove.
          : 'sticky top-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
        // Top inset only: the header's rule must span the pane like the
        // strip under it, so the side inset moves inside the header.
        htmlRunsToEdges && 'pt-2',
        isHeaderHidden && !htmlHeaderCollapses && '-translate-y-full opacity-0',
        // Hidden header: out of the layout (zero height), but still
        // mounted so a hover at the top edge can slide it back in over
        // the content — see useHeaderPeekBlock.
        hideTopBarInView && 'h-0 overflow-visible',
      )}
      style={htmlHeaderCollapses && isHeaderHidden ? { marginTop: -headerHeight } : undefined}
      {...(hideTopBarInView ? headerPeek.regionProps : {})}
    >
      <div
        className={cn(
          hideTopBarInView && 'bg-paper shadow-float transition-[transform,opacity] duration-200 ease-out',
          hideTopBarInView && !headerPeek.peeking && 'pointer-events-none -translate-y-full opacity-0',
        )}
      >
      <div
        className={cn(
          'ts-md-header ts-doc-header flex items-start justify-between gap-3 border-b border-border/50',
          isIosPhone ? 'items-center py-0 pl-4 pr-1' : 'px-6 py-5',
          htmlRunsToEdges && (isIosPhone ? 'pr-1' : 'pr-8'),
          htmlRunsToEdges && !besideSidebar && (isIosPhone ? 'pl-6' : 'pl-8'),
        )}
      >
        <div className="min-w-0 flex-1">
          <div className={cn('flex w-full min-w-0 items-center gap-2', !isIosPhone && 'min-h-9')}>
            {!isIosPhone && <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />}
            {isEditing && canRenameInHeader && isHeaderRenameActive ? (
              <InputBlock bare
                ref={headerRenameInputRef}
                type="text"
                value={filenameDraft}
                onChange={(event) => {
                  setFilenameDraft(event.target.value)
                  if (renameError) setRenameError(null)
                }}
                onBlur={() => { void commitHeaderRename() }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void commitHeaderRename()
                    return
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    setFilenameDraft(filename)
                    setRenameError(null)
                    setIsHeaderRenameActive(false)
                  }
                }}
                disabled={renaming || saving}
                className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 text-reading leading-5 font-medium"
                aria-label="File name"
              />
            ) : isEditing && canRenameInHeader ? (
              <button
                type="button"
                onClick={startHeaderRename}
                className="min-w-0 flex-1 truncate text-left font-medium"
                title="Rename file"
              >
                {filename}
              </button>
            ) : showCloseButton && onClose && !isExternalDocument ? (
              // In a sheet, the name is the way out to the vault: it opens the
              // file in Thinking Space in its own tab and closes the sheet.
              <button
                type="button"
                onClick={() => { openFileInNewTabOrch(path); onClose() }}
                className="ltm-touch-reach min-w-0 text-left font-medium underline-offset-4 hover:underline"
                title="Open in vault"
              >
                <span className="block truncate">{shownName}</span>
              </button>
            ) : (
              <span className="truncate font-medium">{shownName}</span>
            )}
            {isLinkedDocument && (
              <ChipBadgeBlock tone="neutral" size="sm" title="From a linked folder. It can be read here and is never changed.">Read only</ChipBadgeBlock>
            )}
            {isExternalDocument && (
              <ChipBadgeBlock tone="warning" size="sm" title="Opened from outside your vault. Edits save to this file; it is not part of your hierarchy or search.">Outside vault</ChipBadgeBlock>
            )}
          </div>
          {breadcrumb && (
            <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground" title={isExternalDocument ? breadcrumb : undefined}>{breadcrumb}</div>
          )}
          {renameError && (
            <div className="mt-1 truncate text-label leading-4 text-destructive">{renameError}</div>
          )}
        </div>

        <div className={cn(
          'flex shrink-0 items-center gap-1',
          // Each button keeps its 44pt square, flush with the row's right edge.
          isIosPhone && 'gap-0',
        )}>
          <TooltipProvider delayDuration={200}>
          {/* First, so its reserved width opens into the empty space on
              its left (see SaveStatusBlock) instead of between controls. */}
          {isEditing && <SaveStatusBlock status={saveStatus} savedAt={lastSavedAt} compact={isIosPhone} confirmToken={saveConfirmToken} onSaveNow={() => { void handleSave().then(() => setSaveConfirmToken(Date.now())) }} />}
          {/* First what shows the note in another way, then what acts on the file. */}
          <span ref={awayToolsRef} className={cn('flex items-center gap-1 empty:hidden', isIosPhone && 'hidden')}>
            {(isReadingNote || isReadingDrawing) && <span ref={setReadingToolsHost} className="flex items-center gap-1 empty:hidden" />}
            {isReadingNote && pacerScrollRef && (
              <ReadingPacerBlock look="header" scrollRef={pacerScrollRef} filePath={path} source="reading-md" disabled={loading || !!error} />
            )}
            {isIosPhone && canClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={saveBeforeLeaving} />}
          </span>

          {canOpenAsNotebook && !isIosPhone && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" square
                  onClick={() => onOpenAsNotebook?.(path)}
                  disabled={loading || !!error}
                  className={phoneTap}
                  aria-label="Notebook view"
                >
                  <BookOpenText />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Notebook view</TooltipContent>
            </Tooltip>
          )}

          {(isReadingNote || isFullScreen) && !isIosPhone && (
            <IconButtonBlock size="sm" side="bottom" icon={isFullScreen ? Minimize2 : APP_ICONS.expand} label={isFullScreen ? 'Leave full screen (Esc)' : 'Full screen'} onClick={toggleFullScreen} disabled={loading || !!error} />
          )}

          {isReadingNote && !isIosPhone && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />}

          {!isIosPhone && <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <InfoPanelToggleButtonBlock active={showMeta} onToggle={() => setShowMeta(v => !v)} title="Metadata" className={phoneTap} />
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom">Metadata</TooltipContent>
          </Tooltip>}

          {!isEditing && !isLinkedDocument && (
            longPressToEditActive ? (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="sm" square ref={editButtonRef}
                      onClick={() => startEditing()}
                      disabled={loading || !!error}
                      className={phoneTap}
                      aria-label="Edit file"
                    >
                      <APP_ICONS.edit />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[15rem] text-center leading-snug">
                    Click to edit — or press &amp; hold anywhere on the page to edit right where you tap.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" square ref={editButtonRef}
                    onClick={() => startEditing()}
                    disabled={loading || !!error}
                    className={phoneTap}
                    aria-label="Edit file"
                  >
                    <APP_ICONS.edit />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Edit file</TooltipContent>
              </Tooltip>
            )
          )}

          {isEditing && !isExcalidrawDoc && (
            <>
              <Button size="sm" variant="accent" className="ml-1"
                type="button"
                onClick={() => { void finishEditing() }}
                disabled={saving}
                title="Back to reading (Esc)"
              >
                Done
              </Button>
            </>
          )}

          {isEditing && isExcalidrawDoc && (
            <>
              <Button size="sm" variant="accent" className="ml-1"
                type="button"
                onClick={() => { void finishEditing() }}
                disabled={saving}
                title="Back to reading (Esc)"
              >
                Done
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" square
                    type="button"
                    onClick={() => setExcalidrawImmersive(true)}
                    className={phoneTap}
                    aria-label="Focus canvas"
                  >
                    <APP_ICONS.expand />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Focus canvas</TooltipContent>
              </Tooltip>
            </>
          )}

          <OverflowMenuButtonBlock entries={menuEntries} title="More actions" className={phoneTap} />

          {!isIosPhone && canClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={saveBeforeLeaving} />}
          {!isIosPhone && canClose && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" square
                  onClick={() => { void closeDocument() }}
                  aria-label="Close"
                >
                  <X />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Close</TooltipContent>
            </Tooltip>
          )}
          </TooltipProvider>
        </div>
      </div>

      {showMeta && meta && (
        <div className={cn(
          'space-y-2 border-b border-border/30 bg-muted/30 py-4 text-label leading-4 text-muted-foreground',
          isIosPhone ? 'px-5' : 'px-7',
        )}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span><strong className="text-foreground/70">{meta.lines ?? '…'}</strong> lines</span>
            <span><strong className="text-foreground/70">{meta.words ?? '…'}</strong> words</span>
            <span><strong className="text-foreground/70">{meta.headings ?? '…'}</strong> headings</span>
            <span>{meta.size}</span>
            <span>Created: <strong className="text-foreground/70">{meta.createdAt ?? '—'}</strong></span>
            <span>Updated: <strong className="text-foreground/70">{meta.updatedAt ?? '—'}</strong></span>
          </div>

          {memorizedSessions.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-label font-medium text-muted-foreground">
                Memorized
              </span>
              <span className="flex flex-wrap gap-x-2 gap-y-1">
                {memorizedSessions.map((session, i) => (
                  <strong key={`${session.date}-${session.startedAt ?? i}`} className="text-foreground/70">
                    {session.date}
                    {session.startedAt && session.endedAt && (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        {formatMemorizedTimeRange(session.startedAt, session.endedAt)}
                      </span>
                    )}
                  </strong>
                ))}
              </span>
            </div>
          )}

          {!isExcalidrawDoc && (
            <div className="space-y-1.5 border-t border-border/30 pt-2">
              <div className="text-caption font-medium text-muted-foreground">Properties</div>

              {isEditing ? (
                <div className="space-y-1">
                  {/* Edited as raw YAML so the file stays byte-identical (EDITOR contract), but
                      as YAML: highlighted, compact, and as tall as its lines (up to a cap). */}
                  <div style={{ height: Math.min(360, Math.max(88, frontmatterMeta.yamlText.split('\n').length * 21 + 16)) }}>
                    <MarkdownRichEditorBlock
                      value={frontmatterMeta.yamlText}
                      onChange={setDraftFrontmatterYaml}
                      currentPath={path}
                      languagePath="frontmatter.yaml"
                      enableFormattingToolbar={false}
                      className="h-full w-full"
                      editorClassName="rounded-lg border border-border/50 bg-background text-body"
                      placeholder={'title: My note\ntype: thought\nparent: project-root'}
                      compactMobile={isIosPhone}
                    />
                  </div>
                  {frontmatterMeta.parseError ? (
                    <div className="text-caption text-destructive-strong">
                      YAML parse error: {frontmatterMeta.parseError}
                    </div>
                  ) : !frontmatterMeta.hasFrontmatter && (
                    <div className="text-caption text-muted-foreground">Add YAML above to create properties.</div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {frontmatterMeta.parseError && (
                    <div className="text-caption text-destructive-strong">
                      YAML parse error: {frontmatterMeta.parseError}
                    </div>
                  )}
                  {!frontmatterMeta.hasFrontmatter && (
                    <div className="text-caption text-muted-foreground">No YAML frontmatter.</div>
                  )}
                  {frontmatterMeta.hasFrontmatter && !frontmatterMeta.parseError && frontmatterMeta.entries.length === 0 && (
                    <div className="text-caption text-muted-foreground">YAML frontmatter is empty.</div>
                  )}
                  {frontmatterMeta.entries.length > 0 && (
                    <dl className="grid grid-cols-[minmax(7rem,max-content)_1fr] gap-x-4 text-label">
                      {frontmatterMeta.entries.map((entry) => (
                        <div key={entry.key} className="contents [&>*]:border-b-[0.5px] [&>*]:border-border/40 [&>*]:py-1 last:[&>*]:border-b-0">
                          <dt className="text-muted-foreground">{entry.key}</dt>
                          <dd className="break-words text-foreground/90">{entry.value || <span className="text-muted-foreground/60">empty</span>}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
    </>
  )
}
