import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { X, FileText, BookOpenText, ListTree } from 'lucide-react'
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
import { cn } from '@/lib/utils'
import { type MarkdownMeta, type MarkdownFrontmatterMetaState } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { type MemorizedSession } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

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
  onTogglePhoneContents,
  path,
  phoneContentsOpen,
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
}: {
  headerHeight: number
  besideSidebar: boolean
  breadcrumb: string
  canRenameInHeader: boolean
  chromeContainerRef: MutableRefObject<HTMLDivElement | null>
  closeDocument: () => Promise<void>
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
  /** iPhone reading view: the Contents/Mindmap strip is folded into this header's row and opens from it. */
  onTogglePhoneContents?: () => void
  phoneContentsOpen?: boolean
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
  // Five controls leave the phone's name little room: there it goes without its icon and its .md.
  const shownName = isIosPhone ? filename.replace(/\.md$/i, '') : filename
  const canOpenAsNotebook = !isEditing && !!onOpenAsNotebook && path.toLowerCase().endsWith('.md') && !isExcalidrawDoc
  // The phone keeps one row: the name, edit (or Done) and the menu. Details and the notebook view,
  // used less, go to the top of the menu.
  const menuEntries: ContextMenuEntryBlock[] = isIosPhone
    ? [
        { key: 'phone-details', label: showMeta ? 'Hide details' : 'Details', onClick: () => setShowMeta(v => !v) },
        ...(canOpenAsNotebook ? [{ key: 'phone-notebook', label: 'Notebook view', disabled: loading || !!error, onClick: () => onOpenAsNotebook?.(path) }] : []),
        { key: 'phone-sep', kind: 'separator' as const },
        ...headerMenuEntries,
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
                className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 text-sm font-medium"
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
              <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 text-micro font-medium text-muted-foreground" title="From a linked folder. It can be read here and is never changed.">
                Read only
              </span>
            )}
            {isExternalDocument && (
              <span
                className="shrink-0 rounded-full border border-warning-vivid/40 bg-warning-vivid/10 px-1.5 py-0.5 text-micro font-medium text-warning-strong"
                title="Opened from outside your vault. Edits save to this file; it is not part of your hierarchy or search."
              >
                Outside vault
              </span>
            )}
          </div>
          {breadcrumb && (
            <div className="mt-0.5 truncate text-xs text-muted-foreground" title={isExternalDocument ? breadcrumb : undefined}>{breadcrumb}</div>
          )}
          {renameError && (
            <div className="mt-1 truncate text-xs text-destructive">{renameError}</div>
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
          {!isIosPhone && <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <InfoPanelToggleButtonBlock active={showMeta} onToggle={() => setShowMeta(v => !v)} title="Metadata" className={phoneTap} />
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom">Metadata</TooltipContent>
          </Tooltip>}

          {!isEditing && pacerScrollRef && path.toLowerCase().endsWith('.md') && !isExcalidrawDoc && (
            <ReadingPacerBlock look="header" scrollRef={pacerScrollRef} filePath={path} source="reading-md" disabled={loading || !!error} />
          )}

          {canOpenAsNotebook && !isIosPhone && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => onOpenAsNotebook?.(path)}
                  disabled={loading || !!error}
                  className={cn('ltm-touch-reach rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50', phoneTap)}
                  aria-label="Notebook view"
                >
                  <BookOpenText className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Notebook view</TooltipContent>
            </Tooltip>
          )}

          {!isEditing && !isLinkedDocument && (
            longPressToEditActive ? (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => startEditing()}
                      disabled={loading || !!error}
                      className={cn('ltm-touch-reach rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50', phoneTap)}
                      aria-label="Edit file"
                    >
                      <APP_ICONS.edit className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[15rem] text-center leading-snug">
                    Click to edit — or press &amp; hold anywhere on the page to edit right where you tap.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => startEditing()}
                    disabled={loading || !!error}
                    className={cn('ltm-touch-reach rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50', phoneTap)}
                    aria-label="Edit file"
                  >
                    <APP_ICONS.edit className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Edit file</TooltipContent>
              </Tooltip>
            )
          )}

          {isEditing && !isExcalidrawDoc && (
            <>
              <button
                type="button"
                onClick={() => { void finishEditing() }}
                disabled={saving}
                title="Back to reading (Esc)"
                className={cn(
                  'inline-flex items-center font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50',
                  isIosPhone ? 'h-11 rounded-full px-3 text-sm active:bg-muted' : 'rounded-lg px-2.5 py-1 text-xs',
                )}
              >
                Done
              </button>
            </>
          )}

          {isEditing && isExcalidrawDoc && (
            <>
              <button
                type="button"
                onClick={() => { void finishEditing() }}
                disabled={saving}
                title="Back to reading (Esc)"
                className={cn(
                  'inline-flex items-center font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50',
                  isIosPhone ? 'h-11 rounded-full px-3 text-sm active:bg-muted' : 'rounded-lg px-2.5 py-1 text-xs',
                )}
              >
                Done
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setExcalidrawImmersive(true)}
                    className={cn('ltm-touch-reach rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', phoneTap)}
                    aria-label="Focus canvas"
                  >
                    <APP_ICONS.expand className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Focus canvas</TooltipContent>
              </Tooltip>
            </>
          )}

          {isIosPhone && !isEditing && onTogglePhoneContents && (
            <button
              type="button"
              onClick={onTogglePhoneContents}
              aria-label={phoneContentsOpen ? 'Hide contents' : 'Contents'}
              aria-expanded={phoneContentsOpen}
              className={cn('text-muted-foreground', phoneTap, phoneContentsOpen && 'bg-muted text-foreground')}
            >
              <ListTree className="h-4 w-4" />
            </button>
          )}

          <OverflowMenuButtonBlock entries={menuEntries} title="More actions" className={phoneTap} />

          {showCloseButton && onClose && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => { void closeDocument() }}
                  className={cn(
                    'transition-colors hover:bg-muted',
                    isIosPhone ? cn('rounded-md p-1.5', phoneTap) : 'ltm-touch-reach rounded-lg p-1.5',
                  )}
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Close</TooltipContent>
            </Tooltip>
          )}
          </TooltipProvider>
        </div>
      </div>

      {showMeta && meta && (
        <div className={cn(
          'space-y-2 border-b border-border/30 bg-muted/30 py-4 text-xs text-muted-foreground',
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
