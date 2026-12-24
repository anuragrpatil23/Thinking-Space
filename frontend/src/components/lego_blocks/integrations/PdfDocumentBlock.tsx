import { useReaderTapControlsBlock } from '@/components/lego_blocks/hooks/shared/useReaderTapControlsBlock'
import type { ReaderFullPageBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Document } from 'react-pdf'
import { useDocumentFindBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'
import { usePdfChapterStartsBlock } from '@/components/lego_blocks/hooks/shared/usePdfChapterStartsBlock'
import { usePdfFileBlock } from '@/components/lego_blocks/hooks/shared/usePdfFileBlock'
import { usePdfFindBlock } from '@/components/lego_blocks/hooks/shared/usePdfFindBlock'
import { usePdfKeysBlock } from '@/components/lego_blocks/hooks/shared/usePdfKeysBlock'
import { usePdfLinkPeekBlock } from '@/components/lego_blocks/hooks/shared/usePdfLinkPeekBlock'
import { usePdfMarkingBlock } from '@/components/lego_blocks/hooks/shared/usePdfMarkingBlock'
import { usePdfPageJumpsBlock } from '@/components/lego_blocks/hooks/shared/usePdfPageJumpsBlock'
import { usePdfPageLayoutBlock } from '@/components/lego_blocks/hooks/shared/usePdfPageLayoutBlock'
import { usePdfPageMetricsBlock } from '@/components/lego_blocks/hooks/shared/usePdfPageMetricsBlock'
import { usePdfPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePdfPlaceBlock'
import { usePdfReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/usePdfReadingPositionBlock'
import { usePdfZoomBlock } from '@/components/lego_blocks/hooks/shared/usePdfZoomBlock'
import { useReaderChromeVisibilityBlock } from '@/components/lego_blocks/hooks/shared/useReaderChromeVisibilityBlock'
import { useReaderPaperBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { useReadingAttentionBlock } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useScrollHidesTitleBlock } from '@/components/lego_blocks/hooks/shared/useScrollHidesTitleBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { PdfToolbarBlock } from '@/components/lego_blocks/integrations/PdfToolbarBlock'
import { ReaderMarkBarsBlock } from '@/components/lego_blocks/integrations/ReaderMarkBarsBlock'
import DocumentFindBlock from '@/components/lego_blocks/units/DocumentFindBlock'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import PdfLinkPeekBlock from '@/components/lego_blocks/units/PdfLinkPeekBlock'
import PdfPageCanvasBlock from '@/components/lego_blocks/units/PdfPageCanvasBlock'
import PdfPageScrubberBlock from '@/components/lego_blocks/units/PdfPageScrubberBlock'
import ReaderBackChipBlock from '@/components/lego_blocks/units/ReaderBackChipBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { configurePdfWorkerBlock } from '@/services/lego_blocks/integrations/pdfWorkerBlock'
import { readPdfReadingPositionBlock } from '@/services/lego_blocks/units/pdfReadingPositionBlock'
import { DEFAULT_PDF_NATURAL_PAGE_METRICS_BLOCK } from '@/services/lego_blocks/units/pdfViewportBlock'

const PDFJS_DOCUMENT_OPTIONS_BLOCK = {
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
} as const
/* The room the floating pill takes at the top, in px. */
const PILL_CLEARANCE_PX_BLOCK = 56

// Runs when this file loads, which is when the first PDF opens. It must come
// after react-pdf's own load, which points pdf.js at a worker path we do not ship.
configurePdfWorkerBlock()

interface PdfDocumentBlockProps {
  path: string
  className?: string
  /** Whether this mount is a real reading surface (see MarkdownDocumentBlock's
   *  `countsAsReading` — previews and tiles must not accrue attention). */
  countsAsReading?: boolean
  /** The page to show first, from 1; given another, it goes there. Left out, the document opens
   *  where it always does. */
  page?: number
  active?: boolean
  /** Where the document header wants the toolbar docked; null floats it. */
  toolbarHost?: HTMLElement | null
  /** The header is away and the docked row floats over the page as a pill. */
  toolbarIsPill?: boolean
  /** Height of header chrome laid over the top of this viewport, in px. The
   *  first page starts below it; later pages scroll under it. */
  topInset?: number
  /** Scroll direction as a reader chrome signal: true once the reader scrolls
   *  down, false on scroll-up or back at the top — the markdown header rule. */
  onChromeHiddenChange?: (hidden: boolean) => void
  /** On the iPhone and iPad it opens as a full page, with one bar a finger's tap brings. */
  fullPage?: ReaderFullPageBlock
}

/* The PDF reader: the pages, and what each part of reading them is told.
   docs/reference/blocks/pdf-reader.md says which part is where. */
export default function PdfDocumentBlock({
  path,
  className,
  countsAsReading = false,
  page: askedPage,
  active = true,
  toolbarHost = null, toolbarIsPill = false,
  topInset = 0,
  onChromeHiddenChange,
  fullPage,
}: PdfDocumentBlockProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const columnRef = useRef<HTMLDivElement | null>(null)
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const { layout: { surface } } = useUILayoutBlock()

  const pdf = usePdfFileBlock(path)
  const { doc } = pdf
  const numPages = doc?.numPages ?? 0
  const readable = !pdf.loading && pdf.error === null

  /* Start on the bookmarked page, so the pages drawn first are the ones the
     restore is about to scroll to rather than 1-3. */
  const [pageNumber, setPageNumber] = useState(1)
  useEffect(() => {
    setPageNumber(askedPage ?? (countsAsReading ? readPdfReadingPositionBlock(path)?.page : undefined) ?? 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file; a page asked for later is usePdfPageJumpsBlock's
  }, [path])

  const [viewportSize, setViewportSize] = useState({ viewportWidth: 0, viewportHeight: 0 })
  const { viewportWidth, viewportHeight } = viewportSize
  useEffect(() => {
    const target = viewportRef.current
    if (!target) return
    const observer = new ResizeObserver(([entry]) => {
      const next = { viewportWidth: Math.floor(entry.contentRect.width), viewportHeight: Math.floor(entry.contentRect.height) }
      setViewportSize((prev) => (prev.viewportWidth === next.viewportWidth && prev.viewportHeight === next.viewportHeight ? prev : next))
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  const metrics = usePdfPageMetricsBlock(doc)
  const chapterStarts = usePdfChapterStartsBlock(doc)
  /* Before the hooks that keep the reading place: a zoom puts its own point
     back first, and theirs is read from where that leaves the page. */
  const zoom = usePdfZoomBlock({
    viewportRef, columnRef, pageRefs, viewportWidth, viewportHeight,
    pageMetrics: metrics.fallbackMetrics ?? DEFAULT_PDF_NATURAL_PAGE_METRICS_BLOCK,
  })
  const { displayedScale } = zoom
  const pages = usePdfPageLayoutBlock({
    metrics, zoom, viewportWidth, viewportHeight, pageNumber, numPages, isIos: surface === 'capacitor-ios',
  })

  /* A page is the cleanest address of the reading surfaces: discrete, stable
     for the life of the file, and what a person would say out loud. */
  const pageNumberRef = useRef(pageNumber)
  pageNumberRef.current = pageNumber
  const pageSampler = useCallback(() => (numPages > 0 ? pageNumberRef.current : null), [numPages])
  // See MarkdownDocumentBlock: `active` is pane selection, not visibility, and
  // every workspace tab stays mounted when you navigate away from it.
  const surfaceVisible = useRouteActivityBlock()
  const showing = surfaceVisible && active
  useReadingAttentionBlock(countsAsReading ? path : null, showing && readable, {
    pageSampler,
    surfaceRef,
    inputs: { surfaceVisible, active, loading: pdf.loading, errored: pdf.error !== null },
  })

  usePdfReadingPositionBlock({
    path, enabled: countsAsReading, numPages, viewportRef, surfaceRef, pageRefs, metricsByPage: metrics.metricsByPage, displayedScale,
  })
  const { travelTo, rememberPlace, backPage, goBack, forgetBack } = usePdfPlaceBlock({
    path, numPages, viewportRef, pageRefs, setPageNumber, viewportWidth, viewportHeight, displayedScale,
  })
  const goToPage = usePdfPageJumpsBlock({ path, numPages, pageRefs, setPageNumber, askedPage, travelTo })
  /* A jump the reader asked for by number or chapter: one wrong tap in a long
     book must not cost the place, so it leaves the way back. */
  const jumpToPage = useCallback((page: number) => {
    if (page !== pageNumberRef.current) rememberPlace()
    goToPage(page)
  }, [goToPage, rememberPlace])

  const marking = usePdfMarkingBlock({
    doc, path, enabled: countsAsReading, readable, fileSizeBytes: pdf.sizeBytes, numPages, viewportRef, pageRefs, geometryOf: pages.geometryOf,
  })

  /* Focus mode: the reader takes the whole window, the native iOS chrome
     leaves, and the toolbar floats over the page as a pill. The pill stays put
     while you scroll: it is the only chrome left, and reaching for it should
     never first require a scroll-up. Only the page scrubber along the bottom
     comes and goes. */
  const [paper, setPaper] = useReaderPaperBlock()
  const { focusMode, toggleFocusMode, leaveFocusMode } = useReaderFocusModeBlock({ paper, opensFull: !!fullPage, showing })
  const isFull = focusMode && !!fullPage
  const barsRef = useRef(marking.bars)
  barsRef.current = marking.bars
  const { controlsShown, hear } = useReaderTapControlsBlock({ on: isFull, isBusy: () => Boolean(barsRef.current.selection || barsRef.current.activeMark) })
  const docked = toolbarHost !== null && !focusMode
  const { chromeVisible: scrubberVisible, toggleChrome: toggleScrubber } = useReaderChromeVisibilityBlock({
    scrollRef: viewportRef,
    enabled: focusMode && readable && !isFull,
  })

  const find = useDocumentFindBlock(showing && doc !== null && pdf.error === null, path)
  const findSource = usePdfFindBlock({
    doc, open: find.asked > 0, viewportRef, pageRefs, pageNumber, scaleOf: (page) => pages.boxOf(page).scale, travelTo, rememberPlace,
  })

  usePdfKeysBlock(showing, {
    zoomIn: () => zoom.stepZoom(1),
    zoomOut: () => zoom.stepZoom(-1),
    actualSize: () => zoom.setZoomMode('actual'),
    fitPage: () => zoom.setZoomMode('fit-page'),
    firstPage: () => jumpToPage(1),
    lastPage: () => { if (numPages > 0) jumpToPage(numPages) },
    screen: (direction) => {
      const viewport = viewportRef.current
      if (viewport) travelTo(viewport.scrollTop + direction * (viewport.clientHeight - (docked ? topInset : PILL_CLEARANCE_PX_BLOCK)) * 0.9)
    },
    undoMark: () => { if (marking.canUndo) marking.undoLastMark(); return marking.canUndo },
  })

  const goToPlaceOnPage = (page: number, destTop: number | null) => {
    const viewport = viewportRef.current
    const element = pageRefs.current.get(page)
    if (!viewport || !element) return
    rememberPlace()
    const pageTop = element.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop
    const within = Math.max(0, destTop ?? 0) * pages.boxOf(page).scale
    const clearance = (docked ? topInset + 12 : PILL_CLEARANCE_PX_BLOCK) + 12
    travelTo(pageTop + within - clearance, page)
  }
  const { peek, holdPeek, leavePeek, goToPeeked, linkHandlers } = usePdfLinkPeekBlock({ doc, viewportRef, goTo: goToPlaceOnPage })

  useScrollHidesTitleBlock({
    viewportRef, gestureActiveRef: zoom.gestureActiveRef, ownScrollUntilRef: zoom.ownScrollUntilRef, onChromeHiddenChange,
  })

  return (
    <div
      ref={surfaceRef}
      className={cn(
        'relative flex min-h-0 flex-col overflow-hidden',
        /* The desk around the pages, painted here because the scroller below
           moves with a zoom. White rather than `bg-background`, a light grey
           in this theme: as in Preview, the page stands out by its shadow
           alone. In dark mode a near-black desk with the sheets left white; a
           dark *page* is the Night paper tone's job. */
        paper === 'night' && !isElectron() ? 'bg-[var(--ltm-night-desk)]' : 'bg-white dark:bg-paper', // the desk stands behind an iPad's clock
        focusMode ? cn('fixed inset-0 z-[70]', !isElectron() && 'pt-[var(--ltm-safe-top,0px)]') : 'h-full', // below the clock: iOS smears what is behind it
        className,
      )}
    >
      {/* The window still needs a handle while the reader owns the whole
          window, and the pill is too small to be one. A transparent strip
          along the top edge takes that job — the same 2.25rem the traffic
          lights sit in. */}
      {focusMode && isElectron() && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-9 [-webkit-app-region:drag]" />
      )}

      <PdfToolbarBlock
        host={docked ? toolbarHost : null} onNight={paper === 'night' && (!docked || toolbarIsPill)}
        fullPage={isFull ? { ...fullPage, shown: controlsShown || !readable, onLeave: leaveFocusMode } : null}
        focusMode={focusMode}
        onToggleFocus={toggleFocusMode}
        path={path}
        scrollRef={viewportRef}
        pageNumber={pageNumber}
        numPages={numPages}
        chapterStarts={chapterStarts}
        goToPage={goToPage}
        jumpToPage={jumpToPage}
        zoom={zoom}
        marking={marking}
        paper={paper}
        onPaper={setPaper}
        onFind={doc && pdf.error === null ? find.open : null}
      />

      <div
        ref={viewportRef}
        className={cn(
          'min-h-0 flex-1 overflow-auto bg-transparent p-3',
          /* A scrollbar that comes and goes changes the width fit-width is
             computed from: the page refits, the scrollbar toggles back, and a
             page that just fits flickers between the two. Reserving the
             gutter keeps the width the same either way. */
          '[scrollbar-gutter:stable]',
          /* Clears the floating pill at the top of the scroll; after the first
             screen the pages run under it. The scroll padding does the same
             for page jumps. */
          !docked && !isFull && 'pt-14 scroll-pt-14',
        )}
        style={{
          touchAction: 'pan-x pan-y',
          ...(docked ? { paddingTop: topInset + 12, scrollPaddingTop: topInset + 12 } : null),
        }}
        /* A tap on the page brings the scrubber back, the way every native
           reader behaves. Only while immersive — on desktop a click in the
           page is a selection gesture, not a chrome gesture. */
        onPointerDownCapture={(event) => hear(event.nativeEvent)}
        onClick={isFull ? (event) => hear(event.nativeEvent) : focusMode ? toggleScrubber : undefined}
      >
        {pdf.loading && <LoadingStateBlock shape="pane" label="Opening the PDF" />}
        {!pdf.loading && pdf.error && <DocumentFailedBlock what="This PDF" message={pdf.error} />}

        {readable && pdf.file && (
          /* Clips sideways only. A page displaced by a pull or a settling
             spring otherwise counts as scrollable width, and a horizontal
             scrollbar flashed in for the length of every spring. As wide as
             the page or the window, whichever is larger, so a zoomed-in page
             still scrolls sideways normally. The side padding is room for the
             pages' shadows: a sheet's edge is drawn by its shadow alone, and
             a zoomed-in page fills this box, so without it the edges were
             clipped away. */
          <div className="w-max min-w-full overflow-x-clip px-2">
            <div ref={columnRef} className="mx-auto w-fit origin-top">
              <Document
                key={pdf.openKey}
                file={pdf.file}
                options={PDFJS_DOCUMENT_OPTIONS_BLOCK}
                onLoadSuccess={(opened) => {
                  pdf.onOpened(opened)
                  setPageNumber((prev) => Math.max(1, Math.min(prev, opened.numPages)))
                }}
                onLoadError={pdf.onOpenFailed}
                loading={(
                  <div className="flex min-h-[160px] items-center justify-center text-reading leading-5 text-muted-foreground">
                    Rendering PDF…
                  </div>
                )}
                className="flex w-fit flex-col gap-3"
              >
                {Array.from({ length: numPages }, (_, i) => i + 1).map((page) => {
                  const box = pages.boxOf(page)
                  return (
                    <div
                      key={page}
                      ref={(el) => { if (el) pageRefs.current.set(page, el); else pageRefs.current.delete(page) }}
                      data-page={page}
                      style={{ minHeight: `${box.height}px` }}
                    >
                      {doc && pages.isKept(page) ? (
                        <PdfPageCanvasBlock
                          doc={doc}
                          pageNumber={page}
                          displayedWidth={box.width}
                          displayedHeight={box.height}
                          displayedScale={box.scale}
                          plan={pages.rasterPlanOf(page)}
                          paperTheme={paper}
                          deferRaster={zoom.gestureActive || !pages.isDrawn(page)}
                          isPrimary={page === pageNumber}
                          geometry={pages.geometryOf(page)}
                          linkHandlers={linkHandlers}
                          {...marking.pageProps}
                        />
                      ) : (
                        /* Blank paper, not a labelled placeholder. A grey box
                           with "Page 11" printed in the middle reads as a page
                           that failed rather than one not drawn yet, and while
                           scrolling that is most of what you see. */
                        <div aria-hidden="true" style={{ minHeight: `${box.height}px` }} className="bg-white shadow-page dark:bg-paper" />
                      )}
                    </div>
                  )
                })}
              </Document>
            </div>
          </div>
        )}
        {readable && pdf.unlockedWith && (
          <p className="mx-auto mt-2 max-w-[40rem] text-center text-caption text-muted-foreground">Opened with the saved password {pdf.unlockedWith}.</p>
        )}
        {readable && pdf.large && (
          <p className="mx-auto mt-2 max-w-[40rem] text-center text-caption text-muted-foreground">
            Large PDF safety mode is active for Electron to reduce crash risk.
          </p>
        )}
      </div>

      <ReaderMarkBarsBlock marks={marking.bars} boundsRef={viewportRef} />

      {peek && doc && (
        <PdfLinkPeekBlock
          doc={doc}
          target={peek.target}
          anchor={peek.anchor}
          paperTheme={paper}
          touch={peek.touch}
          onGo={goToPeeked}
          onPointerEnter={holdPeek}
          onPointerLeave={() => { if (!peek.touch) leavePeek() }}
        />
      )}

      {find.asked > 0 && doc && (
        <DocumentFindBlock control={find} source={findSource} top={docked ? `${topInset + 8}px` : 'calc(var(--ltm-safe-top, 0px) + 3.75rem)'} />
      )}

      {backPage !== null && (
        <ReaderBackChipBlock label={`Back to page ${backPage}`} onBack={goBack} onDismiss={forgetBack} raised={focusMode} />
      )}

      {focusMode && readable && (
        <PdfPageScrubberBlock pageNumber={pageNumber} numPages={numPages} visible={isFull ? controlsShown : scrubberVisible} onSeek={goToPage} />
      )}
    </div>
  )
}
