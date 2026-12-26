import { useMemo, type ComponentProps, type RefObject } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, Undo2 } from 'lucide-react'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import type { usePdfMarkingBlock } from '@/components/lego_blocks/hooks/shared/usePdfMarkingBlock'
import type { PdfZoomBlock } from '@/components/lego_blocks/hooks/shared/usePdfZoomBlock'
import PdfMarkSettingsBlock from '@/components/lego_blocks/units/PdfMarkSettingsBlock'
import PdfPageJumpBlock from '@/components/lego_blocks/units/PdfPageJumpBlock'
import PdfToolbarMenuBlock from '@/components/lego_blocks/units/PdfToolbarMenuBlock'
import {
  ReaderFocusButtonBlock,
  ReaderPaperMenuBlock,
  ReaderToolbarBlock,
  ReaderToolbarBreakBlock,
  ReaderToolbarDividerBlock,
  ReadingPacerBlock,
} from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { splitChapterTitleBlock } from '@/services/lego_blocks/units/chapterTitleBlock'
import {
  computePdfChapterProgressBlock,
  formatPdfChapterProgressBlock,
  type PdfChapterStartBlock,
} from '@/services/lego_blocks/units/pdfChapterProgressBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import type { PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'

const ZOOM_MODES_BLOCK = [
  { key: 'fit-width', label: 'Fit width' },
  { key: 'fit-page', label: 'Fit page  ⌘9' },
  { key: 'actual', label: 'Actual size  ⌘0' },
] as const

/* The end of the book is too far off to read toward; the end of the chapter is
   not. Shown only when the PDF's outline says where chapters start. It opens
   the chapter list, so the reader can see what comes next and how long each
   stretch is. */
function ChapterMenuBlock({ starts, pageNumber, numPages, onJump }: {
  starts: readonly PdfChapterStartBlock[]
  pageNumber: number
  numPages: number
  onJump: (page: number) => void
}) {
  const progress = useMemo(() => computePdfChapterProgressBlock(starts, pageNumber, numPages), [numPages, pageNumber, starts])
  const currentPage = progress?.startPage ?? null
  const entries = useMemo<ContextMenuEntryBlock[]>(() => starts.map((start, index) => {
    const length = (starts[index + 1]?.page ?? numPages + 1) - start.page
    const { number, title } = splitChapterTitleBlock(start.title)
    return {
      key: `${start.page}`,
      lead: number ?? undefined,
      label: title || `Page ${start.page}`,
      detail: `${length} ${length === 1 ? 'p' : 'pp'}`,
      checked: start.page === currentPage,
      onClick: () => onJump(start.page),
    }
  }), [currentPage, numPages, onJump, starts])

  if (!progress) return null
  return (
    <PdfToolbarMenuBlock
      title={progress.title ? `Chapters · in: ${progress.title}` : 'Chapters'}
      className="tabular-nums"
      label={formatPdfChapterProgressBlock(progress)}
      entries={entries}
    />
  )
}

export function PdfToolbarBlock({
  host, onNight, fullPage, focusMode, onToggleFocus, path, scrollRef, pageNumber, numPages, chapterStarts, goToPage, jumpToPage, zoom, marking, paper, onPaper, onFind,
}: {
  /** The document header to dock into; null floats the controls over the page. */
  host: HTMLElement | null
  /** They float over a dark page. */
  onNight: boolean
  fullPage: ComponentProps<typeof ReaderToolbarBlock>['fullPage']
  focusMode: boolean
  onToggleFocus: () => void
  path: string
  scrollRef: RefObject<HTMLDivElement | null>
  pageNumber: number
  numPages: number
  chapterStarts: readonly PdfChapterStartBlock[]
  /** One page on or back. */
  goToPage: (page: number) => void
  /** Further off, which leaves the way back. */
  jumpToPage: (page: number) => void
  zoom: Pick<PdfZoomBlock, 'zoomMode' | 'displayedScale' | 'stepZoom' | 'setZoomMode'>
  marking: Pick<ReturnType<typeof usePdfMarkingBlock>, 'style' | 'setStyle' | 'canUndo' | 'undoLastMark' | 'saveState'>
  paper: PdfPaperThemeBlock
  onPaper: (next: PdfPaperThemeBlock) => void
  /** Null while there is nothing to search. */
  onFind: (() => void) | null
}) {
  const { layout } = useUILayoutBlock()
  /* A finger pinches to zoom; the steps would push the phone's row past the screen, and the file's name out of a full page's bar. */
  const zoomSteps = !fullPage && !(layout.surface === 'capacitor-ios' && layout.mode === 'phone')

  return (
    <ReaderToolbarBlock
      host={host}
      safeTop={focusMode && !isElectron() ? 'var(--ltm-safe-top, 0px)' : undefined}
      dockedClassName="[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:px-1"
      onNight={onNight}
      fullPage={fullPage}
      end={<ReaderFocusButtonBlock focusMode={focusMode} onToggle={onToggleFocus} />}
    >
      <Button type="button" square disabled={pageNumber <= 1} onClick={() => goToPage(pageNumber - 1)} title="Previous page">
        <ChevronLeft strokeWidth={1.75} />
      </Button>
      <PdfPageJumpBlock pageNumber={pageNumber} numPages={numPages} onJump={jumpToPage} />
      <ChapterMenuBlock starts={chapterStarts} pageNumber={pageNumber} numPages={numPages} onJump={jumpToPage} />
      <Button type="button" square disabled={pageNumber >= numPages} onClick={() => goToPage(pageNumber + 1)} title="Next page">
        <ChevronRight strokeWidth={1.75} />
      </Button>

      <ReaderToolbarDividerBlock />

      {/* Buttons beside the menu: pinch and ⌘-scroll are imprecise on a
          trackpad, and a click that lands on a round number every time is
          what people actually reach for. */}
      {zoomSteps && (
        <Button type="button" square onClick={() => zoom.stepZoom(-1)} title="Zoom out (⌘−)">
          <Minus strokeWidth={1.75} />
        </Button>
      )}
      <PdfToolbarMenuBlock
        title="Zoom"
        className="min-w-[4.5rem] tabular-nums"
        label={`${(zoom.displayedScale * 100).toFixed(0)}%`}
        entries={ZOOM_MODES_BLOCK.map(({ key, label }) => ({
          key,
          label,
          checked: zoom.zoomMode === key,
          onClick: () => zoom.setZoomMode(key),
        }))}
      />
      {zoomSteps && (
        <Button type="button" square onClick={() => zoom.stepZoom(1)} title="Zoom in (⌘+)">
          <Plus strokeWidth={1.75} />
        </Button>
      )}

      <ReaderToolbarDividerBlock />

      <Button type="button" square disabled={!onFind} onClick={onFind ?? undefined} title="Find (⌘F)" aria-label="Find in document">
        <APP_ICONS.search strokeWidth={1.75} />
      </Button>
      <ReaderPaperMenuBlock value={paper} onChange={onPaper} />
      <ReaderToolbarBreakBlock />
      <PdfMarkSettingsBlock style={marking.style} onChange={marking.setStyle} />
      <Button type="button" square disabled={!marking.canUndo} onClick={marking.undoLastMark} title="Undo the last mark (⌘Z)">
        <Undo2 strokeWidth={1.75} />
      </Button>
      {/* A mark is journalled on this device the moment it is made, so
          "pending" is never "at risk". A failed vault write is still worth
          saying out loud: until it lands, other devices cannot see the mark. */}
      {marking.saveState === 'failed' && (
        <span
          className="shrink-0 px-1 text-caption text-destructive"
          title="Your marks are kept on this device and will be written to your folder when it can be reached."
        >
          Marks not synced
        </span>
      )}

      <ReaderToolbarDividerBlock />

      <ReadingPacerBlock scrollRef={scrollRef} filePath={path} source="reading-pdf" />
    </ReaderToolbarBlock>
  )
}
