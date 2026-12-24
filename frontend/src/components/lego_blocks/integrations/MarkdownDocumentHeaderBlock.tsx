import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import type { SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import type { ExcalidrawSaveTriggerBlock } from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { cn } from '@/lib/utils'
import type { MarkdownMeta } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import type { MarkdownFrontmatterMetaState } from '@/services/lego_blocks/units/frontmatterTextBlock'
import type { MemorizedSession } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import MarkdownDocumentActionsBlock from './MarkdownDocumentActionsBlock'
import MarkdownDocumentDetailsBlock from './MarkdownDocumentDetailsBlock'
import MarkdownDocumentNameBlock from './MarkdownDocumentNameBlock'

export interface MarkdownDocumentHeaderProps {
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
}

/** The document's header: the frame that hides, peeks and sticks. What stands in it is three parts, each handed these props and naming the ones it uses. */
export default function MarkdownDocumentHeaderBlock(props: MarkdownDocumentHeaderProps) {
  const { besideSidebar, chromeContainerRef, headerHeight, headerPeek, hideTopBarInView, htmlHeaderCollapses, htmlRunsToEdges, isHeaderHidden, isIosPhone, meta, showMeta } = props
  return (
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
          // Under a finger the buttons are 44pt high, and the name stands level with them.
          isIosPhone ? 'items-center py-0 pl-4 pr-1' : 'px-6 py-5 [@media(pointer:coarse)]:items-center',
          htmlRunsToEdges && (isIosPhone ? 'pr-1' : 'pr-8'),
          htmlRunsToEdges && !besideSidebar && (isIosPhone ? 'pl-6' : 'pl-8'),
        )}
      >
        <MarkdownDocumentNameBlock {...props} />

        <MarkdownDocumentActionsBlock {...props} />
      </div>

      {showMeta && meta && <MarkdownDocumentDetailsBlock {...props} meta={meta} />}
      </div>
    </div>
  )
}
