import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FoliateRelocateDetail, View } from '@/vendor/foliate-js/view.js'
import {
  READING_PRESENCE_EVENT_BLOCK,
  useReadingAttentionBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { ReaderToolbarBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import { EpubToolbarBlock } from '@/components/lego_blocks/integrations/EpubToolbarBlock'
import { EpubBookFrameBlock } from '@/components/lego_blocks/units/EpubBookFrameBlock'
import { useEpubSlotsBlock } from '@/components/lego_blocks/hooks/shared/useEpubSlotsBlock'
import { EPUB_TOUCH_EVENTS_BLOCK, useEpubTurnGesturesBlock } from '@/components/lego_blocks/hooks/shared/useEpubTurnGesturesBlock'
import { ReaderMarkBarsBlock } from '@/components/lego_blocks/integrations/ReaderMarkBarsBlock'
import { useReaderMarkStyleBlock, useReaderPaperBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import { epubPacerSurfaceBlock } from '@/components/lego_blocks/units/epubPacerSurfaceBlock'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import {
  finishActiveEpubFlipBlock,
  flipEpubPageBlock,
  type EpubPageFlipRendererBlock,
  epubSinglePageSideBlock,
  isTouchPhoneBlock,
} from '@/components/lego_blocks/units/epubPageFlipBlock'
import DocumentFindBlock from '@/components/lego_blocks/units/DocumentFindBlock'
import { useDocumentFindBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'
import { useEpubReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import { useEpubFindBlock } from '@/components/lego_blocks/hooks/shared/useEpubFindBlock'
import ReaderBackChipBlock from '@/components/lego_blocks/units/ReaderBackChipBlock'
import { readerProblemTextBlock } from '@/services/lego_blocks/units/readerProblemTextBlock'
import { epubBookShapeBlock } from '@/services/lego_blocks/units/epubBookShapeBlock'
import { flattenTocBlock, type TocEntryBlock } from '@/services/lego_blocks/units/epubContentsBlock'
import { epubKeyTurnBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import { readEpubDocumentOrch } from '@/services/orchestrators/epubDocumentsOrch'
import { useEpubReadingMarksBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingMarksBlock'
import type { EpubMarkViewBlock, EpubOverlayerBlock } from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { takeReadingJumpOrch } from '@/services/orchestrators/readingLibraryOrch'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'
import { guardEpubMarkupBlock, isEpubMarkupTypeBlock } from '@/services/lego_blocks/units/epubContentGuardBlock'
import {
  buildEpubReaderCssBlock,
  readEpubReaderPrefsBlock,
  readEpubReadingPositionBlock,
  writeEpubReaderPrefsBlock,
  type EpubReaderPrefsBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
import {
  PDF_PAPER_THEME_BACKGROUNDS_BLOCK,
  type PdfPaperThemeBlock,
} from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/* The EPUB reader: foliate-js for layout, the PDF reader's chrome around it.

   foliate-js does the hard parts — unzipping, pagination into CSS columns,
   CFI addresses, the table of contents. This block owns three things:

   - Safety. Every section passes through guardEpubMarkupBlock before it
     becomes a blob: URL, and script resources are refused outright. A book
     whose loader exposes no hook to do that is not opened at all.
   - Chrome. The same toolbar row (docked under the header) or floating pill
     as the PDF reader, with the same paper tones, so the two formats are one
     reader to the person using it.
   - Memory of place. The CFI is saved on every move, so a book reopens where
     it was left whatever the window size or type settings are now.

   foliate-js is imported only when a book opens, so none of it is reachable
   from the app's startup path (docs/contracts/STARTUP-PERFORMANCE.md). */

/* A white desk in the light tones: the book is the only object on it, and
   its shadow and page edges are what give it depth. */
const DESK_BLOCK: Record<PdfPaperThemeBlock, string> = {
  original: '#ffffff',
  warm: '#ffffff',
  sepia: '#ffffff',
  night: '#0e0f12',
}
const DESK_PADDING_PX_BLOCK = 20

/* Side margins of the page(s). foliate's one `gap` knob gives each page an
   outer margin twice its inner one, which on a spread left the right-hand
   page's flush-left text sitting in the spine's shadow. A spread therefore
   takes a wider gap for the gutter and caps the outer margin separately
   (`--ts-outer-gap`, our patch in vendor/foliate-js/paginator.js): about 67px
   to the fold and 96px to the outer edge at full width, where it was 47 and
   102. The column limit rises with it so the wider gap, not the limit, sets
   the line length. A single page has no spine and keeps the plain gap; turned
   as pages its column may widen with the page, while a scrolled book keeps
   the narrower column its capped paper was drawn for. */
function applyPageMarginsBlock(renderer: HTMLElement, spread: boolean, paged: boolean) {
  if (spread) renderer.style.setProperty('--ts-outer-gap', '2%')
  else renderer.style.removeProperty('--ts-outer-gap')
  renderer.setAttribute('gap', spread ? '11%' : '8%')
  renderer.setAttribute('max-column-count', spread ? '2' : '1')
  renderer.setAttribute('max-inline-size', spread ? '640px' : paged ? '780px' : '600px')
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
  /** Height of header chrome laid over the top of this area, in px. */
  topInset?: number
  className?: string
}

export default function EpubDocumentBlock({
  path,
  loadFile,
  onExternalLink,
  slotSelector,
  renderSlot,
  active = true,
  countsAsReading = false,
  toolbarHost = null,
  topInset = 0,
  className,
}: EpubDocumentBlockProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const loadFileRef = useRef(loadFile)
  loadFileRef.current = loadFile
  const onExternalLinkRef = useRef(onExternalLink)
  onExternalLinkRef.current = onExternalLink
  const deskRef = useRef<HTMLDivElement | null>(null)
  const bookRef = useRef<HTMLDivElement | null>(null)
  const place = useEpubReadingPositionBlock(path, !loadFile)
  /* The ways back from links and contents jumps, newest last. */
  const [backPlaces, setBackPlaces] = useState<readonly { cfi: string; percent: number }[]>([])
  const rememberPlaceBlock = useCallback(() => {
    place.touch()
    const cfi = (viewRef.current as unknown as { lastLocation?: { cfi?: string } } | null)?.lastLocation?.cfi
    if (cfi) setBackPlaces((places) => [...places, { cfi, percent: Math.round(placeRef.current.fraction * 100) }])
  }, [place])
  const findRef = useRef<{ onKey: (event: KeyboardEvent) => boolean }>({ onKey: () => false })
  const handleKeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined)
  /* Every page turn goes through here; assigned once the look is known. */
  const turnPageRef = useRef<(direction: 1 | -1) => void>(() => undefined)
  const viewRef = useRef<View | null>(null)
  /* The desk's content box (inside its padding), where the book sits. */
  const [deskSize, setDeskSize] = useState({ width: 0, height: 0 })
  /* Which side of its spread the page showing is; drawn only for a single
     paged page, whose spine sits on that page's inner edge. */
  const [pageSide, setPageSide] = useState<'left' | 'right' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toc, setToc] = useState<TocEntryBlock[]>([])
  const [location, setLocation] = useState<{ fraction: number; chapter: string; href: string | null }>({
    fraction: readEpubReadingPositionBlock(path)?.fraction ?? 0,
    chapter: '',
    href: null,
  })
  const [prefs, setPrefs] = useState<EpubReaderPrefsBlock>(readEpubReaderPrefsBlock)
  const [paperTheme, setPaperTheme] = useReaderPaperBlock()
  /* Original paper follows the app: in dark mode the book reads as Night, and
     returns to white with the app. A tone picked on purpose (Warm, Sepia,
     Night) is left as chosen. `paperTheme` is the stored choice; `look` is
     what is drawn. */
  const { hostRef: themeScopeRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const look: PdfPaperThemeBlock = isDark && paperTheme === 'original' ? 'night' : paperTheme

  const electronRuntime = isElectron()

  /* Reading attention, as the PDF and markdown readers measure it. The book's
     pages are iframes, whose input never reaches this document, so the open
     effect forwards it to the reader's root as a presence event; a page turn
     counts too. Position is the fraction through the book, which is the only
     place a reflowing book has. */
  const surfaceVisible = useRouteActivityBlock()
  const signalPresenceBlock = useCallback(() => {
    themeScopeRef.current?.dispatchEvent(new Event(READING_PRESENCE_EVENT_BLOCK))
  }, [themeScopeRef])
  const signalPresenceRef = useRef(signalPresenceBlock)
  signalPresenceRef.current = signalPresenceBlock
  const positionSampler = useCallback(() => placeRef.current.fraction, [])
  const { focusMode, toggleFocusMode, leaveFocusMode } = useReaderFocusModeBlock({ darkPage: look === 'night' })

  const flowRef = useRef(prefs.flow)
  flowRef.current = prefs.flow
  /* The reading pacer reads the pages showing and turns with the reader's own turn. */
  const pacerSurface = useMemo(() => epubPacerSurfaceBlock(() => viewRef.current, () => flowRef.current === 'paginated', () => turnPageRef.current(1)), [])
  /* Highlights. Off for a book assembled in memory (`loadFile`): it is rebuilt
     from its sources, and a mark's address would not survive the rebuild. */
  const placeRef = useRef({ fraction: 0, chapter: '' })
  /* What the Apple Pencil does (draw, highlight, erase), shared with the PDF
     reader: one choice for both formats. */
  const [markStyle, setMarkStyle] = useReaderMarkStyleBlock()
  const markStyleRef = useRef(markStyle)
  markStyleRef.current = markStyle
  const marks = useEpubReadingMarksBlock({
    path,
    enabled: !loadFile,
    getPlace: () => placeRef.current,
    getPenStyle: () => markStyleRef.current,
  })
  const marksRef = useRef(marks)
  marksRef.current = marks

  const { onWheel, onSwipe } = useEpubTurnGesturesBlock({ deskRef, viewRef, flowRef, turnPageRef })
  useEffect(() => {
    if (!deskRef.current) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setDeskSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    })
    observer.observe(deskRef.current)
    return () => observer.disconnect()
  }, [])

  const paged = prefs.flow === 'paginated'
  const { spread, bookWidth } = epubBookShapeBlock({
    width: Math.max(0, deskSize.width - DESK_PADDING_PX_BLOCK * 2),
    height: Math.max(1, deskSize.height),
    paged,
  })
  /* The side a single paged page is on, where it is drawn as one side of a
     spread (spine on the inner edge, page stack on the outer); null for a
     spread, a scrolled book, and a phone, whose margins are too narrow. */
  const singleSide = !spread && paged && !isTouchPhoneBlock() ? pageSide : null
  /* The latest look, read by the open effect without re-opening the book. */
  const lookRef = useRef({ prefs, paperTheme: look, spread })
  lookRef.current = { prefs, paperTheme: look, spread }

  const { slots, measureSlots, clearSlots } = useEpubSlotsBlock({ slotSelector, viewRef, bookRef, flowRef })
  /* A change of size or look lays the book out again; the slots follow once
     it has settled. */
  useEffect(() => {
    const timer = window.setTimeout(measureSlots, 400)
    return () => window.clearTimeout(timer)
  }, [measureSlots, deskSize, prefs, look, spread, slotSelector])

  /* Paged reading turns with the 3D leaf (epubPageFlipBlock). Left to
     foliate's own slide: continuous scroll, right-to-left books (the leaf is
     staged left-to-right), and phones, where per-turn page copies cost
     memory the iOS budget does not have. */
  turnPageRef.current = (direction) => {
    place.touch()
    const view = viewRef.current
    if (!view?.renderer) return
    const live = () => (direction > 0 ? view.next() : view.prev())
    /* What is laid over this page leaves with it; the next page's slots are
       measured when the book reports where it landed (and once more after,
       for a turn that went nowhere). */
    clearSlots()
    const settle = () => { window.setTimeout(measureSlots, 60) }
    const stage = bookRef.current
    const rtl = (view.book as { dir?: string } | undefined)?.dir === 'rtl'
    if (!stage || prefs.flow !== 'paginated' || rtl || isTouchPhoneBlock()) {
      void Promise.resolve(live()).finally(settle)
      return
    }
    void flipEpubPageBlock({
      renderer: view.renderer as unknown as EpubPageFlipRendererBlock,
      stage,
      direction,
      spread,
      paper: PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look],
      night: look === 'night',
      turn: async () => {
        /* The leaf is the animation; the live view underneath jumps. */
        view.renderer.removeAttribute('animated')
        try {
          await live()
        } finally {
          view.renderer.setAttribute('animated', '')
        }
      },
    }).finally(settle)
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let view: View | null = null
    let unbindMarks: (() => void) | null = null
    let closeMarks: (() => void) | null = null
    setLoading(true)
    setError(null)
    setBackPlaces([])
    const opening = place.begin()

    void (async () => {
      try {
        const [file, foliate, overlay] = await Promise.all([
          loadFileRef.current ? loadFileRef.current() : readEpubDocumentOrch(path),
          import('@/vendor/foliate-js/view.js'),
          import('@/vendor/foliate-js/overlayer.js'),
        ])
        if (cancelled) return
        const book = await foliate.makeBook(file)
        if (cancelled) return

        /* Safety before anything renders. No hook, no book. */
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

        view = document.createElement('foliate-view') as View
        view.style.display = 'block'
        view.style.width = '100%'
        view.style.height = '100%'
        host.replaceChildren(view)
        viewRef.current = view
        /* Before the book opens, so the first section's overlay is heard. */
        unbindMarks = marksRef.current.bindView(
          view as unknown as EpubMarkViewBlock,
          overlay.Overlayer as EpubOverlayerBlock,
        )

        view.addEventListener('relocate', (event) => {
          const detail = (event as CustomEvent<FoliateRelocateDetail>).detail
          const fraction = detail.fraction ?? 0
          setLocation({ fraction, chapter: detail.tocItem?.label?.trim() ?? '', href: detail.tocItem?.href ?? null })
          placeRef.current = { fraction, chapter: detail.tocItem?.label?.trim() ?? '' }
          marksRef.current.dismiss()
          signalPresenceRef.current()
          if (detail.cfi) place.record(detail.cfi, fraction)
          const page = (view?.renderer as unknown as EpubPageFlipRendererBlock | undefined)?.page
          setPageSide(typeof page === 'number' ? epubSinglePageSideBlock(page) : null)
          window.requestAnimationFrame(measureSlots)
        })
        view.addEventListener('link', () => rememberPlaceBlock())
        /* Links out of the book leave through the same gate as every other
           external URL (http/https only), never window.open. */
        view.addEventListener('external-link', (event) => {
          event.preventDefault()
          const href = (event as CustomEvent<{ href_?: string }>).detail.href_ ?? ''
          if (onExternalLinkRef.current?.(href)) return
          void openExternalUrlOrch(href).catch(() => undefined)
        })
        /* Keys pressed while the page iframe has focus never reach the window. */
        view.addEventListener('load', (event) => {
          const doc = (event as CustomEvent<{ doc: Document }>).detail.doc
          doc.addEventListener('wheel', onWheel, { passive: false })
          for (const type of ['pointerdown', 'wheel', 'keydown'] as const) {
            doc.addEventListener(type, () => { place.touch(); signalPresenceRef.current() }, { passive: true })
          }
          for (const type of EPUB_TOUCH_EVENTS_BLOCK) {
            doc.addEventListener(type, onSwipe, { capture: true, passive: false })
          }
          doc.addEventListener('keydown', (keyEvent) => {
            if (findRef.current.onKey(keyEvent)) return
            handleKeyRef.current(keyEvent)
            if (keyEvent.key === 'Escape') leaveFocusMode()
          })
        })

        await view.open(book)
        if (cancelled) return
        closeMarks = marksRef.current.openBook(
          (book as { metadata?: { identifier?: unknown } }).metadata?.identifier as string | undefined,
        )
        const { prefs: currentPrefs, paperTheme: currentTheme } = lookRef.current
        view.renderer.setAttribute('flow', currentPrefs.flow)
        /* foliate's own page slide: a 300ms ease between pages instead of a
           jump cut. */
        view.renderer.setAttribute('animated', '')
        view.renderer.setAttribute('margin', '36px')
        applyPageMarginsBlock(view.renderer, lookRef.current.spread, currentPrefs.flow === 'paginated')
        view.renderer.setStyles?.(buildEpubReaderCssBlock(currentPrefs, currentTheme, lookRef.current.spread))
        setToc(flattenTocBlock(book.toc))

        const saved = opening.best()
        /* "Open at this mark" from the Reading tab wins over the saved place. */
        const jump = loadFileRef.current ? null : takeReadingJumpOrch(path)
        await view.init({ lastLocation: jump?.cfi ?? saved?.cfi ?? null, showTextStart: !saved && !jump?.cfi })
        if (cancelled) return
        setLoading(false)
        const newer = jump?.cfi ? null : await opening.later(saved)
        if (newer && !cancelled) await view.goTo(newer.cfi)
      } catch (err) {
        if (cancelled) return
        setError(readerProblemTextBlock(err, 'epub'))
        setLoading(false)
      }
    })()

    return () => {
      cancelled = true
      unbindMarks?.()
      closeMarks?.()
      finishActiveEpubFlipBlock()
      viewRef.current = null
      view?.close()
      view?.remove()
    }
  }, [path, leaveFocusMode, measureSlots, onSwipe, onWheel, place, rememberPlaceBlock])

  /* Look changes restyle the open book in place; no re-open, and the CFI
     keeps the reader on the same sentence through the reflow. */
  useEffect(() => {
    const view = viewRef.current
    if (!view?.renderer) return
    view.renderer.setAttribute('flow', prefs.flow)
    applyPageMarginsBlock(view.renderer, spread, paged)
    view.renderer.setStyles?.(buildEpubReaderCssBlock(prefs, look, spread))
  }, [prefs, look, spread, paged])

  const applyPrefsBlock = useCallback((next: EpubReaderPrefsBlock) => {
    setPrefs(next)
    writeEpubReaderPrefsBlock(next)
  }, [])

  /* The same keys whether the page or the window around it has the focus. */
  handleKeyRef.current = (event) => {
    const target = event.target as HTMLElement | null
    if (target && (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (marks.undoLastMark()) event.preventDefault()
      return
    }
    const direction = epubKeyTurnBlock(event, prefs.flow === 'paginated', !!target?.closest?.('button, a, [role="button"], [role="menuitem"]'))
    if (!direction) return
    event.preventDefault()
    turnPageRef.current(direction)
  }
  /* Not while another place in the app is showing: the book stays open behind it. */
  const hearsKeys = active && surfaceVisible
  const find = useDocumentFindBlock(hearsKeys && !loading && !error, path)
  findRef.current = find
  const findSource = useEpubFindBlock({ viewRef, open: find.asked > 0, paged: () => flowRef.current === 'paginated', rememberPlace: rememberPlaceBlock })
  useEffect(() => {
    if (!hearsKeys) return
    const onKeyDownBlock = (event: KeyboardEvent) => handleKeyRef.current(event)
    window.addEventListener('keydown', onKeyDownBlock)
    return () => window.removeEventListener('keydown', onKeyDownBlock)
  }, [hearsKeys])

  const goToHref = useCallback((href: string) => {
    rememberPlaceBlock()
    void viewRef.current?.goTo(href)
  }, [rememberPlaceBlock])

  useReadingAttentionBlock(
    countsAsReading && !loadFile ? path : null,
    surfaceVisible && active && !loading && error === null,
    {
      surfaceRef: themeScopeRef,
      positionSampler,
      inputs: { surfaceVisible, active, loading, errored: error !== null },
    },
  )

  const docked = toolbarHost !== null && !focusMode
  /* Full screen on iOS runs under the status bar; the pill and page clear it. */
  const safeTop = focusMode && !electronRuntime ? 'var(--ltm-safe-top, 0px)' : '0px'

  return (
    <div
      ref={themeScopeRef}
      onPointerDownCapture={place.touch}
      onWheelCapture={place.touch}
      className={cn(
        'flex min-h-0 flex-col overflow-hidden',
        focusMode ? 'fixed inset-0 z-[70]' : 'relative h-full',
        className,
      )}
      style={{ background: DESK_BLOCK[look] }}
    >
      {/* The window still needs a handle while the book owns all of it. */}
      {focusMode && electronRuntime && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-9 [-webkit-app-region:drag]" />
      )}
      <ReaderToolbarBlock host={docked ? toolbarHost : null} safeTop={safeTop}>
        <EpubToolbarBlock
          path={path}
          onTurn={(direction) => turnPageRef.current(direction)}
          location={location}
          toc={toc}
          onGoTo={goToHref}
          prefs={prefs}
          onPrefs={applyPrefsBlock}
          onFind={loading || error !== null ? undefined : find.open}
          paper={{ value: paperTheme, shown: look, onChange: setPaperTheme }}
          marks={loadFile ? null : { style: markStyle, onStyle: setMarkStyle, onUndo: marks.undoLastMark, canUndo: marks.canUndo }}
          pacerSurface={pacerSurface}
          focusMode={focusMode}
          onToggleFocus={toggleFocusMode}
        />
      </ReaderToolbarBlock>

      <div
        ref={deskRef}
        className="relative flex min-h-0 flex-1 justify-center"
        style={{
          paddingTop: `calc(${safeTop} + ${(docked ? topInset : 52) + DESK_PADDING_PX_BLOCK}px)`,
          paddingBottom: DESK_PADDING_PX_BLOCK,
        }}
      >
        <EpubBookFrameBlock
          bookRef={bookRef}
          hostRef={hostRef}
          width={bookWidth}
          hidden={error !== null}
          look={look}
          spread={spread}
          singleSide={singleSide}
          slots={slots}
          renderSlot={renderSlot}
        />
        {loading && !error && (
          <div className="absolute inset-0 flex">
            <LoadingStateBlock shape="pane" label="Opening the book" />
          </div>
        )}
        {error && (
          <div style={{ top: `calc(${safeTop} + ${docked ? topInset : 52}px)` }} className="absolute inset-x-0 bottom-0 flex">
            <DocumentFailedBlock what="This book" message={error} />
          </div>
        )}
      </div>

      {find.asked > 0 && !loading && (
        <DocumentFindBlock control={find} source={findSource} top={`calc(${safeTop} + ${docked ? topInset + 8 : 60}px)`} />
      )}

      {backPlaces.length > 0 && (
        <ReaderBackChipBlock
          label={`Back to ${backPlaces[backPlaces.length - 1].percent}%`}
          onBack={() => {
            void viewRef.current?.goTo(backPlaces[backPlaces.length - 1].cfi)
            setBackPlaces(backPlaces.slice(0, -1))
          }}
          onDismiss={() => setBackPlaces([])}
        />
      )}

      <ReaderMarkBarsBlock marks={marks} boundsRef={themeScopeRef} />
    </div>
  )
}
