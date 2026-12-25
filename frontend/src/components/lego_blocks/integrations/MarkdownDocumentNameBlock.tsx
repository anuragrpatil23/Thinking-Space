import { useRef } from 'react'
import { FileText } from 'lucide-react'
import { useNameSaidBelowBlock } from '@/components/lego_blocks/hooks/shared/useNameSaidBelowBlock'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { cn } from '@/lib/utils'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import type { MarkdownDocumentHeaderProps } from './MarkdownDocumentHeaderBlock'

/** The left side of the header: the name (and its renaming), where the document comes from, its path. */
export default function MarkdownDocumentNameBlock({
  breadcrumb,
  canRenameInHeader,
  commitHeaderRename,
  filename,
  filenameDraft,
  headerRenameInputRef,
  isEditing,
  isExternalDocument,
  isHeaderRenameActive,
  isIosPhone,
  isLinkedDocument,
  onClose,
  path,
  renameError,
  renaming,
  saving,
  setFilenameDraft,
  setIsHeaderRenameActive,
  setRenameError,
  showCloseButton,
  startHeaderRename,
}: MarkdownDocumentHeaderProps) {
  // On the iPhone and iPad the name goes without its .md; on the phone without its icon too.
  const onIos = useUILayoutBlock().layout.surface === 'capacitor-ios'
  const shownName = onIos ? shownFileNameBlock(filename) : filename
  const side = useRef<HTMLDivElement>(null)
  const isSaidBelow = useNameSaidBelowBlock(side, shownName, isIosPhone && !isEditing && !isHeaderRenameActive)
  const isNameAway = isSaidBelow && !isLinkedDocument && !isExternalDocument
  return (
    <div ref={side} data-one-line className={cn('min-w-0 flex-1', isNameAway && 'grid items-center [&>*]:[grid-area:1/1]')}>
      {/* The name's line keeps its height while the name is away: at a large text size the two lines are taller than
          the buttons beside them, and the note under the header would move as the name comes and goes. */}
      {isNameAway && breadcrumb && (
        <div aria-hidden="true" data-name-room className="invisible">
          <div className="font-medium">{'\u00A0'}</div>
          <div className="mt-0.5 text-label leading-4">{'\u00A0'}</div>
        </div>
      )}
      <div className={cn('flex w-full min-w-0 items-center gap-2', !isIosPhone && 'min-h-9', isNameAway && 'sr-only')}>
        {!isIosPhone && <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />}
        {canRenameInHeader && isHeaderRenameActive ? (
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
                setFilenameDraft(shownName)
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
            {shownName}
          </button>
        ) : showCloseButton && onClose && !isExternalDocument ? (
          // In a sheet, the name is the way out to the vault: it opens the
          // file in Thinking Space in its own tab and closes the sheet.
          <button
            type="button"
            onClick={() => { openFileInNewTabOrch(path); onClose() }}
            className="ltm-touch-reach min-w-0 text-left font-medium underline-offset-4 hover:underline"
            title="Open in a new tab"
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
          <ChipBadgeBlock tone="warn" size="sm" title="Opened from outside your folder. Edits save to this file; search does not find it.">Outside your folder</ChipBadgeBlock>
        )}
      </div>
      {breadcrumb && (
        <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground" title={isExternalDocument ? breadcrumb : undefined}>{breadcrumb}</div>
      )}
      {renameError && (
        <div className="mt-1 truncate text-label leading-4 text-destructive">{renameError}</div>
      )}
    </div>
  )
}
