import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'
import { isFocusNowhereBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { useContext, useEffect, useRef, type RefObject } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { X, BookOpenText, Minimize2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import InfoPanelToggleButtonBlock from '@/components/lego_blocks/units/InfoPanelToggleButtonBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ReadingPacerBlock } from '@/components/lego_blocks/units/ReadingPacerBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import type { MarkdownDocumentHeaderProps } from './MarkdownDocumentHeaderBlock'
import { OPEN_IN_FILES_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

/** Into editing. Where a long press on the page does it too, the button says so. */
function EditButton({ buttonRef, onEdit, disabled, canHold, className }: {
  buttonRef: RefObject<HTMLButtonElement>
  onEdit: () => void
  disabled: boolean
  canHold: boolean
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="sm" square ref={buttonRef} onClick={() => onEdit()} disabled={disabled} className={className} aria-label="Edit file">
          <APP_ICONS.edit />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className={canHold ? 'max-w-[15rem] text-center leading-snug' : undefined}>
        {canHold ? <>Click to edit — or press &amp; hold anywhere on the page to edit right where you tap.</> : 'Edit file'}
      </TooltipContent>
    </Tooltip>
  )
}

/** The phone's menu: what has no button of its own there, then the document's own entries, then closing. */
function phoneMenuEntries(
  { meta, showMeta, setShowMeta, loading, error, path, onOpenAsNotebook, mindmapOpen, setMindmapOpen, pacerScrollRef, headerMenuEntries, closeDocument, isLinkedDocument, isExternalDocument }: MarkdownDocumentHeaderProps,
  { isReadingNote, isReadingDrawing, canOpenAsNotebook, canClose, inSheet, press }: { isReadingNote: boolean; isReadingDrawing: boolean; canOpenAsNotebook: boolean; canClose: boolean; inSheet: boolean; press: (label: string) => () => void },
): ContextMenuEntryBlock[] {
  return [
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
      ...(inSheet && !isLinkedDocument && !isExternalDocument ? [{ key: 'phone-explorer', label: OPEN_IN_FILES_BLOCK, onClick: press(OPEN_IN_FILES_BLOCK) }] : []),
      { key: 'phone-close', label: 'Close', onClick: () => { void closeDocument() } },
    ] : []),
  ]
}

/** The right side of the header: the save status, other ways to see the document, editing, and the menu. */
export default function MarkdownDocumentActionsBlock(props: MarkdownDocumentHeaderProps) {
  const {
    isFullScreen, toggleFullScreen, closeDocument, saveBeforeLeaving, error,
    finishEditing, handleSave, headerMenuEntries, pacerScrollRef, isEditing,
    isExcalidrawDoc, isIosPhone, isLinkedDocument, lastSavedAt, loading,
    longPressToEditActive, onClose, onOpenAsNotebook, setReadingToolsHost, path,
    saveConfirmToken, saveStatus, saving, setExcalidrawImmersive, setSaveConfirmToken,
    setShowMeta, showCloseButton, showMeta, startEditing,
  } = props
  // On the iPhone every header control is a 44pt square (\`.ltm-touch-target\`); the glyphs stay their size.
  const phoneTap = isIosPhone ? 'ltm-touch-target inline-flex items-center justify-center rounded-full active:bg-muted' : undefined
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
  const menuEntries = isIosPhone ? phoneMenuEntries(props, { isReadingNote, isReadingDrawing, canOpenAsNotebook, canClose, inSheet, press }) : headerMenuEntries
  return (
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

      {!isEditing && !isLinkedDocument && <EditButton buttonRef={editButtonRef} onEdit={startEditing} disabled={loading || !!error} canHold={longPressToEditActive} className={phoneTap} />}

      {isEditing && (
        <Button size="sm" variant="accent" className="ml-1"
          type="button"
          onClick={() => { void finishEditing() }}
          disabled={saving}
          title="Back to reading (Esc)"
        >
          Done
        </Button>
      )}

      {isEditing && isExcalidrawDoc && (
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
  )
}
