import { useReaderTapControlsBlock } from '@/components/lego_blocks/hooks/shared/useReaderTapControlsBlock'
import type { ReaderFullPageBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { EpubToolbarBlock } from '@/components/lego_blocks/integrations/EpubToolbarBlock'
import { ReaderMarkBarsBlock } from '@/components/lego_blocks/integrations/ReaderMarkBarsBlock'
import { useDocumentFindBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'
import { useElementSizeBlock } from '@/components/lego_blocks/hooks/shared/useElementSizeBlock'
import { useEpubAttentionBlock } from '@/components/lego_blocks/hooks/shared/useEpubAttentionBlock'
import { useEpubBackPlacesBlock } from '@/components/lego_blocks/hooks/shared/useEpubBackPlacesBlock'
import { useEpubFindBlock } from '@/components/lego_blocks/hooks/shared/useEpubFindBlock'
import { useEpubKeysBlock } from '@/components/lego_blocks/hooks/shared/useEpubKeysBlock'
import { useEpubLocationBlock } from '@/components/lego_blocks/hooks/shared/useEpubLocationBlock'
import { useEpubLookBlock } from '@/components/lego_blocks/hooks/shared/useEpubLookBlock'
import { useEpubPageTurnBlock } from '@/components/lego_blocks/hooks/shared/useEpubPageTurnBlock'
import { useEpubReadingMarksBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingMarksBlock'
import { useEpubReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import { useEpubSlotsBlock } from '@/components/lego_blocks/hooks/shared/useEpubSlotsBlock'
import { EPUB_TOUCH_EVENTS_BLOCK, useEpubTurnGesturesBlock } from '@/components/lego_blocks/hooks/shared/useEpubTurnGesturesBlock'
import { useOpenEpubBlock } from '@/components/lego_blocks/hooks/shared/useOpenEpubBlock'
import { useReaderMarkStyleBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { READING_PRESENCE_EVENT_BLOCK } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import DocumentFindBlock from '@/components/lego_blocks/units/DocumentFindBlock'
import { EpubBookFrameBlock } from '@/components/lego_blocks/units/EpubBookFrameBlock'
import { EpubOpeningBlock } from '@/components/lego_blocks/units/EpubOpeningBlock'
import ReaderBackChipBlock from '@/components/lego_blocks/units/ReaderBackChipBlock'
import { ReaderFocusButtonBlock, ReaderToolbarBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import { isTouchPhoneBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { epubPacerSurfaceBlock } from '@/components/lego_blocks/units/epubPacerSurfaceBlock'
import { cn } from '@/lib/utils'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { epubBookShapeBlock } from '@/services/lego_blocks/units/epubBookShapeBlock'
import { guardEpubMarkupBlock, isEpubMarkupTypeBlock } from '@/services/lego_blocks/units/epubContentGuardBlock'
import type { PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'
import type { FoliateBook, View } from '@/vendor/foliate-js/view.js'

/* The EPUB reader: foliate-js for layout, the PDF reader's chrome around it.

   foliate-js does the hard parts — unzipping, pagination into CSS columns,
   CFI addresses, the table of contents. This block puts the rest together:

   - Safety: guardEpubBookBlock, here. A book that cannot be made inert is not
     opened. Opening and restyling: useOpenEpubBlock.
   - Chrome: EpubToolbarBlock, the same toolbar row (docked under the header) or
     floating pill as the PDF reader, with the same paper tones, so the two
     formats are one reader to the person using it.
   - The book on its desk: epubBookShapeBlock (how wide, one page or two),
     EpubBookFrameBlock (paper, edges, spine), useEpubSlotsBlock (live things).
   - Turning: useEpubPageTurnBlock (the turn), useEpubTurnGesturesBlock
     (trackpad, finger), useEpubKeysBlock.
   - Memory of place: useEpubLocationBlock. The CFI is saved on every move, so
     a book reopens where it was left whatever the window size or type settings
     are now. */

/* A white desk in the light tones: the book is the only object on it, and
   its shadow and page edges are what give it depth. */
const DESK_BLOCK: Record<PdfPaperThemeBlock, string> = {
  original: '#ffffff',
  warm: '#ffffff',
  sepia: '#ffffff',
  night: 'var(--ltm-night-desk)',
}
const DESK_PADDING_PX_BLOCK = 20

/** Makes everything a book loads inert (docs/contracts/SECURITY.md): every
    section passes through guardEpubMarkupBlock before it becomes a blob: URL,
    and script resources are refused outright. Called before anything renders;
    a book whose loader exposes no hook to do that throws, and is not opened. */
function guardEpubBookBlock(book: FoliateBook): void {
  const transform = book.transformTarget
  if (!transform) throw new Error('This book format cannot be opened safely.')
  transform.addEventListener('load', (event) => {
    const detail = (event as CustomEvent<{ isScript: boolean; allow: boolean }>).detail
    if (detail.isScript) detail.allow = false
  })
  transform.addEventListener('data', (event) => {
    const detail = (event as CustomEvent<{ data: unknown; type: string }>).detail
    if (!isEpubMarkupTypeBlock(detail.type)) return
    detail.data = Promise.resolve(detail.data).then((data) =>
      typeof data === 'string' ? guardEpubMarkupBlock(data, detail.type) : data)
  })
}

interface EpubDocumentBlockProps {
  /** The book's vault path; also the key its reading position is kept under. */
  path: string
  /** A book that is not a vault file (one assembled in memory): supplies its
   *  bytes in place of reading `path`, which then only names it. Read when
   *  `path` changes. */
  loadFile?: () => Promise<File>
  /** First refusal on a link that leaves the book (any href with a scheme).
   *  Return true when handled; otherwise it goes out the external-URL gate. */
  onExternalLink?: (href: string) => boolean
  /** Places in the book's text that the caller fills with something live.
   *  Book content never runs script (SECURITY.md), so a live thing cannot be
   *  inside the book; the book reserves an element for it (matched by
   *  `slotSelector`) and the reader lays `renderSlot`'s output over that
   *  element while its page is showing. Paged reading only. */
  slotSelector?: string
  renderSlot?: (data: Record<string, string>) => ReactNode
  active?: boolean
  /** Measure reading attention on this book (the workspace reader, not a
   *  preview). Never for a book assembled in memory (`loadFile`). */
  countsAsReading?: boolean
  /** Where the document header wants the toolbar docked; null floats it. */
  toolbarHost?: HTMLElement | null
  /** The header is away and the docked row floats over the page as a pill. */
  toolbarIsPill?: boolean
  /** Height of header chrome laid over the top of this area, in px. */
  topInset?: number
  className?: string
  /** On the iPhone and iPad it opens as a full page, with one bar a finger's tap brings. */
  fullPage?: ReaderFullPageBlock
}

export default function EpubDocumentBlock({
  path, loadFile, onExternalLink, slotSelector, renderSlot, active = true, countsAsReading = false,
  toolbarHost = null, toolbarIsPill = false, topInset = 0, className, fullPage,
}: EpubDocumentBlockProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const deskRef = useRef<HTMLDivElement | null>(null)
  const bookRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<View | null>(null)
  const place = useEpubReadingPositionBlock(path, !loadFile)
  const { location, pageSide, arrive, getHere, getFraction } = useEpubLocationBlock(path, place)
  const { backPercent, rememberPlace, forgetPlaces, goBack } = useEpubBackPlacesBlock({ viewRef, place, getFraction })
  const { prefs, applyPrefs, paperTheme, setPaperTheme, look, isDark, themeScopeRef } = useEpubLookBlock()
  const surfaceVisible = useRouteActivityBlock()
  const { focusMode, toggleFocusMode, leaveFocusMode } = useReaderFocusModeBlock({ paper: look, opensFull: !!fullPage, showing: active && surfaceVisible })

  /* What the Apple Pencil does (draw, highlight, erase), shared with the PDF
     reader: one choice for both formats. */
  const [markStyle, setMarkStyle] = useReaderMarkStyleBlock()
  /* Off for a book assembled in memory (`loadFile`): it is rebuilt from its
     sources, and a mark's address would not survive the rebuild. */
  const marks = useEpubReadingMarksBlock({ path, enabled: !loadFile, getPlace: getHere, getPenStyle: () => markStyle })

  const isFull = focusMode && !!fullPage
  const marksRef = useRef(marks)
  marksRef.current = marks
  const { controlsShown, hear } = useReaderTapControlsBlock({ on: isFull, isBusy: () => Boolean(marksRef.current.selection || marksRef.current.activeMark) })
  useEffect(() => {
    const desk = deskRef.current
    desk?.addEventListener('pointerdown', hear)
    desk?.addEventListener('click', hear)
    return () => { desk?.removeEventListener('pointerdown', hear); desk?.removeEventListener('click', hear) }
  }, [hear])

  const deskSize = useElementSizeBlock(deskRef)
  const paged = prefs.flow === 'paginated'
  const { spread, bookWidth } = epubBookShapeBlock({
    width: Math.max(0, deskSize.width - DESK_PADDING_PX_BLOCK * 2),
    height: Math.max(1, deskSize.height),
    paged,
  })
  const flowRef = useRef(prefs.flow)
  flowRef.current = prefs.flow
  const isPaged = useCallback(() => flowRef.current === 'paginated', [])
  const setting = { prefs, look, spread }
  /* Null for a spread, a scrolled book, and a phone, whose margins are too
     narrow to draw the page as one side of a spread. */
  const singleSide = !spread && paged && !isTouchPhoneBlock() ? pageSide : null

  /* What is laid over a page leaves with it; the next page's slots are measured
     when the book reports where it landed, and once more when the turn has
     settled, for one that went nowhere. */
  const { slots, measureSlots, clearSlots } = useEpubSlotsBlock({ viewRef, bookRef, flowRef, slotSelector, deskSize, setting })
  const turnPage = useEpubPageTurnBlock({ viewRef, bookRef, place, setting, onLeave: clearSlots, onSettled: measureSlots })
  const { onWheel, onSwipe } = useEpubTurnGesturesBlock({ deskRef, viewRef, flowRef, turnPage })
  /* The reading pacer reads the pages showing and turns with the reader's own turn. */
  const pacerSurface = useMemo(() => epubPacerSurfaceBlock(() => viewRef.current, isPaged, () => turnPage(1)), [isPaged, turnPage])

  /* The book's pages are iframes, whose input never reaches this document, so
     it is forwarded to the reader's root as a presence event; a page turn counts
     too. */
  const signalPresence = () => { themeScopeRef.current?.dispatchEvent(new Event(READING_PRESENCE_EVENT_BLOCK)) }
  const sectionKeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined)
  const { loading, error, toc } = useOpenEpubBlock({
    path, loadFile, guardBook: guardEpubBookBlock, hostRef, viewRef, place, marks, setting,
    events: {
      onOpening: forgetPlaces,
      onRelocate: (detail, view) => {
        arrive(detail, view)
        marks.dismiss()
        signalPresence()
        window.requestAnimationFrame(measureSlots)
      },
      onLink: rememberPlace,
      /* Links out of the book leave through the same gate as every other
         external URL (http/https only), never window.open. */
      onExternalLink: (href) => {
        if (!onExternalLink?.(href)) void openExternalUrlOrch(href).catch(() => undefined)
      },
      onSection: (doc) => {
        doc.addEventListener('wheel', onWheel, { passive: false })
        for (const type of EPUB_TOUCH_EVENTS_BLOCK) doc.addEventListener(type, onSwipe, { capture: true, passive: false })
        for (const type of ['pointerdown', 'wheel', 'keydown'] as const) {
          doc.addEventListener(type, () => { place.touch(); signalPresence() }, { passive: true })
        }
        for (const type of ['pointerdown', 'click'] as const) doc.addEventListener(type, hear)
        doc.addEventListener('keydown', (event) => sectionKeyRef.current(event))
      },
    },
  })

  /* Not while another place in the app is showing: the book stays open behind it. */
  const hearsKeys = active && surfaceVisible
  const find = useDocumentFindBlock(hearsKeys && !loading && !error, path)
  const findSource = useEpubFindBlock({ viewRef, open: find.asked > 0, paged: isPaged, rememberPlace })
  const handleKey = useEpubKeysBlock(hearsKeys, { paged, turnPage, undoLastMark: marks.undoLastMark })
  /* Keys pressed while the page iframe has focus never reach the window. */
  sectionKeyRef.current = (event) => {
    if (find.onKey(event)) return
    handleKey(event)
    if (event.key === 'Escape') leaveFocusMode()
  }

  useEpubAttentionBlock({
    path: countsAsReading && !loadFile ? path : null,
    surfaceRef: themeScopeRef, getFraction, surfaceVisible, active, loading, errored: error !== null,
  })

  const goToChapter = useCallback((href: string) => { rememberPlace(); void viewRef.current?.goTo(href) }, [rememberPlace])
  const docked = toolbarHost !== null && !focusMode
  /* Full screen on iOS runs under the status bar; the pill and page clear it. */
  const safeTop = focusMode && !isElectron() ? 'var(--ltm-safe-top, 0px)' : '0px'
  const below = (floating: number, gap = 0) => `calc(${safeTop} + ${docked ? topInset + gap : floating}px)`

  return (
    <div
      ref={themeScopeRef}
      onPointerDownCapture={place.touch}
      onWheelCapture={place.touch}
      className={cn('flex min-h-0 flex-col overflow-hidden', focusMode ? 'fixed inset-0 z-[70]' : 'relative h-full', className)}
      /* On an iPhone or iPad the desk is what stands behind the clock: never white in a dark app. */
      style={{ background: DESK_BLOCK[isDark && !isElectron() ? 'night' : look] }}
    >
      {/* The window still needs a handle while the book owns all of it. */}
      {focusMode && isElectron() && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-9 [-webkit-app-region:drag]" />
      )}
      <ReaderToolbarBlock
        host={docked ? toolbarHost : null} safeTop={safeTop} onNight={look === 'night' && (!docked || toolbarIsPill)}
        fullPage={isFull ? { ...fullPage, shown: controlsShown || loading || error !== null, onLeave: leaveFocusMode } : null}
        end={<ReaderFocusButtonBlock focusMode={focusMode} onToggle={toggleFocusMode} />}
      >
        <EpubToolbarBlock
          path={path}
          onTurn={turnPage}
          location={location}
          toc={toc}
          onGoTo={goToChapter}
          prefs={prefs}
          onPrefs={applyPrefs}
          onFind={loading || error !== null ? undefined : find.open}
          paper={{ value: paperTheme, shown: look, onChange: setPaperTheme }}
          marks={loadFile ? null : { style: markStyle, onStyle: setMarkStyle, onUndo: marks.undoLastMark, canUndo: marks.canUndo }}
          pacerSurface={pacerSurface}
        />
      </ReaderToolbarBlock>

      <div
        ref={deskRef}
        className="relative flex min-h-0 flex-1 justify-center"
        style={{ paddingTop: isFull ? `max(${safeTop}, ${DESK_PADDING_PX_BLOCK}px)` : below(52 + DESK_PADDING_PX_BLOCK, DESK_PADDING_PX_BLOCK), paddingBottom: DESK_PADDING_PX_BLOCK }}
      >
        <EpubBookFrameBlock {...{ bookRef, hostRef, look, spread, singleSide, slots, renderSlot }} width={bookWidth} hidden={error !== null} />
        <EpubOpeningBlock loading={loading} error={error} top={below(52)} />
      </div>

      {find.asked > 0 && !loading && <DocumentFindBlock control={find} source={findSource} top={below(60, 8)} />}
      {backPercent !== null && (
        <ReaderBackChipBlock label={`Back to ${backPercent}%`} onBack={goBack} onDismiss={forgetPlaces} />
      )}
      <ReaderMarkBarsBlock marks={marks} boundsRef={themeScopeRef} />
    </div>
  )
}
