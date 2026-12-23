import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ALargeSmall, ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { FoliateRelocateDetail, FoliateTocItem, View } from '@/vendor/foliate-js/view.js'
import { Button } from '@/components/lego_blocks/units/ui/button'
import PdfToolbarMenuBlock from '@/components/lego_blocks/units/PdfToolbarMenuBlock'
import PdfMarkSettingsBlock from '@/components/lego_blocks/units/PdfMarkSettingsBlock'
import {
  READING_PRESENCE_EVENT_BLOCK,
  useReadingAttentionBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { ReaderFocusButtonBlock, ReaderPaperMenuBlock, ReadingPacerBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import { epubPacerSurfaceBlock } from '@/components/lego_blocks/units/epubPacerSurfaceBlock'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { cn } from '@/lib/utils'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import {
  finishActiveEpubFlipBlock,
  flipEpubPageBlock,
  type EpubPageFlipRendererBlock,
  EPUB_SPINE_ATTR_BLOCK,
  EPUB_SPINE_BAND_PX_BLOCK,
  EPUB_TURN_HIDDEN_ATTR_BLOCK,
  epubSinglePageSideBlock,
  epubSpineGradientBlock,
} from '@/components/lego_blocks/units/epubPageFlipBlock'
import DocumentFindBlock from '@/components/lego_blocks/units/DocumentFindBlock'
import { useDocumentFindBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'
import { useEpubReadingPositionBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import { useEpubFindBlock } from '@/components/lego_blocks/hooks/shared/useEpubFindBlock'
import ReaderBackChipBlock from '@/components/lego_blocks/units/ReaderBackChipBlock'
import { readerProblemTextBlock } from '@/services/lego_blocks/units/readerProblemTextBlock'
import { epubKeyTurnBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import { readEpubDocumentOrch } from '@/services/orchestrators/epubDocumentsOrch'
import {
  useEpubReadingMarksBlock,
  type EpubMarkViewBlock,
  type EpubOverlayerBlock,
} from '@/components/lego_blocks/hooks/shared/useEpubReadingMarksBlock'
import ReadingMarkSelectionBarBlock from '@/components/lego_blocks/units/ReadingMarkSelectionBarBlock'
import ReadingMarkActionBarBlock from '@/components/lego_blocks/units/ReadingMarkActionBarBlock'
import { takeReadingJumpOrch } from '@/services/orchestrators/readingLibraryOrch'
import { useMakeReadingThoughtBlock } from '@/components/lego_blocks/hooks/shared/useMakeReadingThoughtBlock'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'
import { splitChapterTitleBlock } from '@/services/lego_blocks/units/chapterTitleBlock'
import { guardEpubMarkupBlock, isEpubMarkupTypeBlock } from '@/services/lego_blocks/units/epubContentGuardBlock'
import {
  EPUB_LINE_HEIGHTS_BLOCK,
  buildEpubReaderCssBlock,
  readEpubReaderPrefsBlock,
  formatEpubChapterLabelBlock,
  readEpubReadingPositionBlock,
  stepEpubFontScaleBlock,
  writeEpubReaderPrefsBlock,
  type EpubReaderPrefsBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
import {
  PDF_MARK_PALETTE_BLOCK,
  readPdfMarkStyleBlock,
  writePdfMarkStyleBlock,
  type PdfMarkStyleBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import {
  PDF_PAPER_THEME_BACKGROUNDS_BLOCK,
  readPdfPaperThemeBlock,
  writePdfPaperThemeBlock,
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

/* The book as an object on a desk, after the original iBooks: a warm surround,
   the pages as one physical block with stacked page edges at its sides, and a
   shadowed spine down the middle of a two-page spread. All of it is drawn
   around and over the engine's page, never inside the book's own markup. */
/* A white desk in the light tones: the book is the only object on it, and
   its shadow and page edges are what give it depth. */
const DESK_BLOCK: Record<PdfPaperThemeBlock, string> = {
  original: '#ffffff',
  warm: '#ffffff',
  sepia: '#ffffff',
  night: '#0e0f12',
}
const PAGE_EDGE_BLOCK: Record<PdfPaperThemeBlock, string> = {
  original: '#d9d5cb',
  warm: '#dcd1bc',
  sepia: '#cfbe9c',
  night: '#2b2d33',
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
/* Below this the window holds one comfortable page, not a spread. */
const SPREAD_MIN_WIDTH_PX_BLOCK = 900
const SPREAD_MAX_WIDTH_PX_BLOCK = 1280
/* A scrolled book has no page shape to hold it, so its column is capped
   here. A paged single page is not: it takes the width the window gives,
   held only by its shape (SINGLE_MAX_ASPECT_BLOCK) — capped at this it sat
   as a narrow strip down the middle of a portrait iPad (2026-11-27). */
const SCROLLED_MAX_WIDTH_PX_BLOCK = 720
/* The book's shape follows the window's. A spread only when the space is
   clearly landscape, so each of its pages stays page-shaped; otherwise one
   page. Either way the book is sized from the height too, so it never turns
   into tall slivers or a letterbox in between aspect ratios. */
const SPREAD_MIN_ASPECT_BLOCK = 1.15
const SPREAD_MAX_ASPECT_BLOCK = 1.5
const SINGLE_MAX_ASPECT_BLOCK = 0.8
/* A phone on its side: held to a page's shape, the book was a stamp of
   48 by 60 px cut into thousands of blank pages. The text takes the width. */
const SHORT_WINDOW_PX_BLOCK = 420

/* Stacked page edges: alternating paper and edge strokes off the book's
   outer sides. A spread (or a scrolled book) has two; a single page of a
   spread has one — the other side is its spine, where no pages show. */
function pageEdgesShadowBlock(paper: string, edge: string, night: boolean, outer: 'both' | 'left' | 'right' = 'both'): string {
  const strokes: string[] = []
  for (let i = 1; i <= 6; i += 1) {
    const color = i % 2 === 0 ? edge : paper
    if (outer !== 'right') strokes.push(`${-i}px 0 0 ${color}`)
    if (outer !== 'left') strokes.push(`${i}px 0 0 ${color}`)
  }
  /* On white the book needs a little more lift than on a toned desk. */
  strokes.push(night
    ? '0 18px 40px -12px rgba(0,0,0,0.7)'
    : '0 1px 3px rgba(0,0,0,0.08), 0 20px 44px -14px rgba(40,30,15,0.32)')
  return strokes.join(', ')
}

/* Two-finger swipe (or wheel) turns one page per gesture. A gesture is a run of
   wheel events with no gap longer than this; the momentum tail after a turn
   belongs to the same gesture, so a flick never turns several pages. */
/* A finger has to travel this far sideways before a swipe turns the page. */
const PAGE_TURN_SWIPE_PX_BLOCK = 36
/* The leaf's per-turn page copies are left off the phone, whose WebContent
   memory limit is the tightest (docs/contracts/IOS-MEMORY.md); an iPad has
   the room, and its pages turn like the desktop's. */
function isTouchPhoneBlock(): boolean {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  return coarse && Math.min(window.screen.width, window.screen.height) < 600
}
const PAGE_TURN_GESTURE_GAP_MS_BLOCK = 220
const PAGE_TURN_TRAVEL_PX_BLOCK = 40

interface EpubSlotBlock {
  key: string
  left: number
  top: number
  width: number
  height: number
  data: Record<string, string>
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

interface TocEntryBlock {
  label: string
  href: string
  depth: number
}

function flattenTocBlock(items: readonly FoliateTocItem[] | undefined, depth = 0, out: TocEntryBlock[] = []): TocEntryBlock[] {
  for (const item of items ?? []) {
    if (item.href) out.push({ label: (item.label ?? '').trim() || 'Untitled', href: item.href, depth })
    flattenTocBlock(item.subitems, depth + 1, out)
  }
  return out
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
  /* The slots on the page showing, in the book's coordinates. */
  const [slots, setSlots] = useState<EpubSlotBlock[]>([])
  const slotSelectorRef = useRef(slotSelector)
  slotSelectorRef.current = slotSelector
  /* Which side of its spread the page showing is; drawn only for a single
     paged page, whose spine sits on that page's inner edge. */
  const [pageSide, setPageSide] = useState<'left' | 'right' | null>(null)
  const turnRef = useRef({ travel: 0, locked: false, lastAt: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toc, setToc] = useState<TocEntryBlock[]>([])
  const [location, setLocation] = useState<{ fraction: number; chapter: string; href: string | null }>({
    fraction: readEpubReadingPositionBlock(path)?.fraction ?? 0,
    chapter: '',
    href: null,
  })
  const [prefs, setPrefs] = useState<EpubReaderPrefsBlock>(readEpubReaderPrefsBlock)
  const [paperTheme, setPaperTheme] = useState<PdfPaperThemeBlock>(readPdfPaperThemeBlock)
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
  const handleTurnWheelBlock = useCallback((event: WheelEvent) => {
    if (flowRef.current !== 'paginated' || event.ctrlKey) return
    event.preventDefault()
    const turn = turnRef.current
    const now = performance.now()
    if (now - turn.lastAt > PAGE_TURN_GESTURE_GAP_MS_BLOCK) {
      turn.travel = 0
      turn.locked = false
    }
    turn.lastAt = now
    if (turn.locked) return
    turn.travel += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (Math.abs(turn.travel) < PAGE_TURN_TRAVEL_PX_BLOCK) return
    turn.locked = true
    turnPageRef.current(turn.travel > 0 ? 1 : -1)
  }, [])
  const turnWheelRef = useRef(handleTurnWheelBlock)
  turnWheelRef.current = handleTurnWheelBlock

  /* A swipe turns one page with the leaf. foliate's own touch handling drags
     the page strip under the finger and snaps it, which is a slide, not a
     turn; where the leaf plays, the swipe is taken here first (capture) and
     foliate never sees it. Everything else stays foliate's: scrolled reading,
     right-to-left books, phones, and two fingers (pinch). */
  /* Highlights. Off for a book assembled in memory (`loadFile`): it is rebuilt
     from its sources, and a mark's address would not survive the rebuild. */
  const placeRef = useRef({ fraction: 0, chapter: '' })
  /* What the Apple Pencil does (draw, highlight, erase), shared with the PDF
     reader: one choice for both formats. */
  const [markStyle, setMarkStyle] = useState<PdfMarkStyleBlock>(readPdfMarkStyleBlock)
  const markStyleRef = useRef(markStyle)
  markStyleRef.current = markStyle
  const applyMarkStyleBlock = useCallback((next: PdfMarkStyleBlock) => {
    setMarkStyle(next)
    writePdfMarkStyleBlock(next)
  }, [])
  const marks = useEpubReadingMarksBlock({
    path,
    enabled: !loadFile,
    getPlace: () => placeRef.current,
    getPenStyle: () => markStyleRef.current,
  })
  const marksRef = useRef(marks)
  marksRef.current = marks
  const thought = useMakeReadingThoughtBlock()

  const swipeRef = useRef<{ x: number; y: number; turned: boolean } | null>(null)
  const handleSwipeBlock = useCallback((event: TouchEvent) => {
    const view = viewRef.current
    const rtl = (view?.book as { dir?: string } | undefined)?.dir === 'rtl'
    const zoomed = (window.visualViewport?.scale ?? 1) > 1
    if (flowRef.current !== 'paginated' || rtl || zoomed || isTouchPhoneBlock() || event.touches.length > 1) {
      swipeRef.current = null
      return
    }
    event.stopPropagation()
    const touch = event.changedTouches[0]
    if (event.type === 'touchstart') {
      swipeRef.current = touch ? { x: touch.screenX, y: touch.screenY, turned: false } : null
      return
    }
    const swipe = swipeRef.current
    if (event.type !== 'touchmove') {
      swipeRef.current = null
      return
    }
    if (!swipe || !touch) return
    const dx = swipe.x - touch.screenX
    const dy = swipe.y - touch.screenY
    /* A paged book does not scroll, in either direction: a drag on it must
       not pan the app page behind (foliate cancelled every move too). */
    if (event.cancelable) event.preventDefault()
    if (swipe.turned || Math.abs(dx) < PAGE_TURN_SWIPE_PX_BLOCK || Math.abs(dx) < Math.abs(dy) * 1.5) return
    swipe.turned = true
    turnPageRef.current(dx > 0 ? 1 : -1)
  }, [])
  const swipeHandlerRef = useRef(handleSwipeBlock)
  swipeHandlerRef.current = handleSwipeBlock

  useEffect(() => {
    const desk = deskRef.current
    if (!desk) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setDeskSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    })
    observer.observe(desk)
    desk.addEventListener('wheel', handleTurnWheelBlock, { passive: false })
    const touchTypes = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
    for (const type of touchTypes) desk.addEventListener(type, handleSwipeBlock, { capture: true, passive: false })
    return () => {
      observer.disconnect()
      desk.removeEventListener('wheel', handleTurnWheelBlock)
      for (const type of touchTypes) desk.removeEventListener(type, handleSwipeBlock, { capture: true })
    }
  }, [handleTurnWheelBlock, handleSwipeBlock])

  /* The latest look, read by the open effect without re-opening the book. */
  const available = Math.max(0, deskSize.width - DESK_PADDING_PX_BLOCK * 2)
  const availableHeight = Math.max(1, deskSize.height)
  const paged = prefs.flow === 'paginated'
  const spread = paged
    && available >= SPREAD_MIN_WIDTH_PX_BLOCK
    && available / availableHeight >= SPREAD_MIN_ASPECT_BLOCK
  const bookWidth = spread
    ? Math.min(available, SPREAD_MAX_WIDTH_PX_BLOCK, availableHeight * SPREAD_MAX_ASPECT_BLOCK)
    : Math.min(available, paged && availableHeight >= SHORT_WINDOW_PX_BLOCK ? availableHeight * SINGLE_MAX_ASPECT_BLOCK : SCROLLED_MAX_WIDTH_PX_BLOCK)
  /* The side a single paged page is on, where it is drawn as one side of a
     spread (spine on the inner edge, page stack on the outer); null for a
     spread, a scrolled book, and a phone, whose margins are too narrow. */
  const singleSide = !spread && paged && !isTouchPhoneBlock() ? pageSide : null
  const lookRef = useRef({ prefs, paperTheme: look, spread })
  lookRef.current = { prefs, paperTheme: look, spread }

  const measureSlotsBlock = useCallback(() => {
    const selector = slotSelectorRef.current
    const view = viewRef.current
    const stage = bookRef.current
    const next: EpubSlotBlock[] = []
    if (selector && view?.renderer && stage && flowRef.current === 'paginated') {
      const renderer = view.renderer as unknown as EpubPageFlipRendererBlock
      const stageRect = stage.getBoundingClientRect()
      /* The pages showing: foliate centres them in the renderer. A slot on
         a neighbouring page lies outside this band. */
      const rendererRect = renderer.getBoundingClientRect()
      const pagesLeft = rendererRect.left + (rendererRect.width - renderer.size) / 2
      for (const { doc, index } of renderer.getContents()) {
        const frame = doc.defaultView?.frameElement
        if (!frame) continue
        const frameRect = frame.getBoundingClientRect()
        doc.querySelectorAll<HTMLElement>(selector).forEach((element, order) => {
          const rect = element.getBoundingClientRect()
          const centre = frameRect.left + rect.left + rect.width / 2
          if (rect.width < 1 || rect.height < 1 || centre < pagesLeft || centre > pagesLeft + renderer.size) return
          next.push({
            key: `${index}:${order}`,
            left: Math.round(frameRect.left + rect.left - stageRect.left),
            top: Math.round(frameRect.top + rect.top - stageRect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            data: { ...element.dataset } as Record<string, string>,
          })
        })
      }
    }
    setSlots((prev) => (
      prev.length === next.length && prev.every((slot, i) => {
        const other = next[i]
        return slot.key === other.key && slot.left === other.left && slot.top === other.top
          && slot.width === other.width && slot.height === other.height
      }) ? prev : next
    ))
  }, [])
  const measureSlotsRef = useRef(measureSlotsBlock)
  measureSlotsRef.current = measureSlotsBlock
  /* A change of size or look lays the book out again; the slots follow once
     it has settled. */
  useEffect(() => {
    const timer = window.setTimeout(measureSlotsBlock, 400)
    return () => window.clearTimeout(timer)
  }, [measureSlotsBlock, deskSize, prefs, look, spread, slotSelector])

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
    setSlots((prev) => (prev.length > 0 ? [] : prev))
    const settle = () => { window.setTimeout(() => measureSlotsRef.current(), 60) }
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
          window.requestAnimationFrame(() => measureSlotsRef.current())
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
          doc.addEventListener('wheel', (wheelEvent) => turnWheelRef.current(wheelEvent), { passive: false })
          for (const type of ['pointerdown', 'wheel', 'keydown'] as const) {
            doc.addEventListener(type, () => { place.touch(); signalPresenceRef.current() }, { passive: true })
          }
          for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
            doc.addEventListener(type, (touchEvent) => swipeHandlerRef.current(touchEvent), { capture: true, passive: false })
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
  }, [path, leaveFocusMode, place, rememberPlaceBlock])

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

  const applyPaperThemeBlock = useCallback((next: PdfPaperThemeBlock) => {
    setPaperTheme(next)
    writePdfPaperThemeBlock(next)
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

  const tocEntries = useMemo<ContextMenuEntryBlock[]>(() => toc.map((entry, index) => {
    /* Numbers get their column at the top level; below it the indent does. */
    const { number, title } = entry.depth === 0 ? splitChapterTitleBlock(entry.label) : { number: null, title: entry.label }
    return {
      key: `${index}:${entry.href}`,
      lead: number ?? undefined,
      label: `${' '.repeat(Math.min(entry.depth, 3))}${title}`,
      checked: location.href !== null && entry.href === location.href,
      onClick: () => { rememberPlaceBlock(); void viewRef.current?.goTo(entry.href) },
    }
  }), [location.href, rememberPlaceBlock, toc])

  const typeEntries = useMemo<ContextMenuEntryBlock[]>(() => [
    { key: 'larger', label: 'Larger text', onClick: () => applyPrefsBlock({ ...prefs, fontScale: stepEpubFontScaleBlock(prefs.fontScale, 1) }) },
    { key: 'smaller', label: 'Smaller text', onClick: () => applyPrefsBlock({ ...prefs, fontScale: stepEpubFontScaleBlock(prefs.fontScale, -1) }) },
    { key: 'sep-face', kind: 'separator' },
    { key: 'publisher', label: 'Book’s font', checked: prefs.fontFace === 'publisher', onClick: () => applyPrefsBlock({ ...prefs, fontFace: 'publisher' }) },
    { key: 'serif', label: 'Serif', checked: prefs.fontFace === 'serif', onClick: () => applyPrefsBlock({ ...prefs, fontFace: 'serif' }) },
    { key: 'sans', label: 'Sans serif', checked: prefs.fontFace === 'sans', onClick: () => applyPrefsBlock({ ...prefs, fontFace: 'sans' }) },
    { key: 'sep-spacing', kind: 'separator' },
    ...EPUB_LINE_HEIGHTS_BLOCK.map((lineHeight, index) => ({
      key: `lh-${lineHeight}`,
      label: ['Compact spacing', 'Comfortable spacing', 'Airy spacing'][index] ?? `Spacing ${lineHeight}`,
      checked: prefs.lineHeight === lineHeight,
      onClick: () => applyPrefsBlock({ ...prefs, lineHeight }),
    })),
    { key: 'sep-flow', kind: 'separator' },
    { key: 'paginated', label: 'Pages', checked: prefs.flow === 'paginated', onClick: () => applyPrefsBlock({ ...prefs, flow: 'paginated' }) },
    { key: 'scrolled', label: 'Continuous scroll', checked: prefs.flow === 'scrolled', onClick: () => applyPrefsBlock({ ...prefs, flow: 'scrolled' }) },
  ], [applyPrefsBlock, prefs])

  useReadingAttentionBlock(
    countsAsReading && !loadFile ? path : null,
    surfaceVisible && active && !loading && error === null,
    {
      surfaceRef: themeScopeRef,
      positionSampler,
      inputs: { surfaceVisible, active, loading, errored: error !== null },
    },
  )

  const percent = Math.round(location.fraction * 100)

  const toolbarControls = (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-8 border border-transparent px-0"
        onClick={() => turnPageRef.current(-1)}
        title="Previous page (←)"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      </Button>
      {/* Where you are: the chapter, which is how people talk about a book,
          and how far through it. Opens the table of contents. */}
      <PdfToolbarMenuBlock
        title="Contents"
        className="px-2.5 text-body font-medium"
        label={(
          <span className="flex min-w-0 items-center gap-2">
            {/* Never cut short: "Chapter 3", or a section's own short name;
                the full title is on hover and in the contents. */}
            <span className="whitespace-nowrap" title={location.chapter || undefined}>
              {location.chapter ? formatEpubChapterLabelBlock(location.chapter) : 'Contents'}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{percent}%</span>
          </span>
        )}
        entries={tocEntries.length > 0 ? tocEntries : [{ key: 'none', label: 'No table of contents', disabled: true, onClick: () => undefined }]}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-8 border border-transparent px-0"
        onClick={() => turnPageRef.current(1)}
        title="Next page (→)"
      >
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      </Button>

      <div className="mx-1.5 h-4 w-px shrink-0 bg-border/60" />

      <PdfToolbarMenuBlock
        title="Text"
        className="px-2.5 text-body font-medium"
        label={<ALargeSmall className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        entries={typeEntries}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-8 border border-transparent px-0"
        disabled={loading || error !== null}
        onClick={find.open}
        title="Find (⌘F)"
        aria-label="Find in document"
      >
        <APP_ICONS.search className="h-4 w-4" strokeWidth={1.75} />
      </Button>
      <ReaderPaperMenuBlock value={paperTheme} shown={look} onChange={applyPaperThemeBlock} />
      {/* What the Apple Pencil does on the page: draw, highlight or erase.
          A finger still scrolls and selects. Not for a book assembled in
          memory, which keeps no marks. */}
      {!loadFile && <PdfMarkSettingsBlock style={markStyle} onChange={applyMarkStyleBlock} />}
      {!loadFile && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-8 border border-transparent px-0"
          onClick={marks.undoLastMark}
          disabled={!marks.canUndo}
          title="Undo the last mark (⌘Z)"
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.75} />
        </Button>
      )}

      <div className="mx-1.5 h-4 w-px shrink-0 bg-border/60" />

      <ReadingPacerBlock surface={pacerSurface} filePath={path} source="reading-epub" />
      <ReaderFocusButtonBlock focusMode={focusMode} onToggle={toggleFocusMode} />
    </>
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
      {docked ? createPortal(
        <div className="flex items-center gap-0.5 [&_button]:h-8 [&_button]:rounded-full">{toolbarControls}</div>,
        toolbarHost,
      ) : (
        <div
          className={cn(
            'absolute left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-full border border-border/60 bg-glass/85 px-1.5 py-1 shadow-float backdrop-blur-xl [scrollbar-width:none]',
            '[&_button]:h-8 [&_button]:rounded-full',
            electronRuntime && '[-webkit-app-region:no-drag]',
          )}
          style={{ top: `calc(${safeTop} + 0.5rem)` }}
        >
          {toolbarControls}
        </div>
      )}

      <div
        ref={deskRef}
        className="relative flex min-h-0 flex-1 justify-center"
        style={{
          paddingTop: `calc(${safeTop} + ${(docked ? topInset : 52) + DESK_PADDING_PX_BLOCK}px)`,
          paddingBottom: DESK_PADDING_PX_BLOCK,
        }}
      >
        <div
          ref={bookRef}
          className="relative h-full overflow-hidden rounded-[3px]"
          style={{
            width: bookWidth || '100%',
            visibility: error ? 'hidden' : undefined,
            background: PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look],
            boxShadow: pageEdgesShadowBlock(
              PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look],
              PAGE_EDGE_BLOCK[look],
              look === 'night',
              /* A left-hand page's stack of pages is on its left. */
              singleSide ?? 'both',
            ),
          }}
        >
          <div ref={hostRef} className="h-full w-full" />
          {renderSlot && (
            /* Live things laid over the places the book reserved for them.
               Hidden by every turn: the turning copies show the empty place. */
            <div {...{ [EPUB_TURN_HIDDEN_ATTR_BLOCK]: '' }} className="pointer-events-none absolute inset-0 z-[2]">
              {slots.map((slot) => (
                <div
                  key={slot.key}
                  className="pointer-events-auto absolute overflow-hidden rounded-md"
                  style={{ left: slot.left, top: slot.top, width: slot.width, height: slot.height, background: PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look] }}
                >
                  {renderSlot(slot.data)}
                </div>
              ))}
            </div>
          )}
          {spread && (
            /* The spine: a soft fold shadow as if the pages curve down into
               the binding. Above everything, a turning leaf included — the
               shadow belongs to the binding, so it must not change while a
               page turns; carried on the leaf it thinned as the page rotated
               and the spine went light at the start of every turn. */
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 z-[4] w-32 -translate-x-1/2"
              style={{
                background: epubSpineGradientBlock(look === 'night'),
              }}
            />
          )}
          {singleSide && (
            /* One page of a spread: its half of the same fold shadow, on the
               edge that is bound — the right of a left-hand page, the left of
               a right-hand one. A turn hides this and carries the spine
               across itself (epubPageFlipBlock). Not on a phone, whose
               margins are narrower than the shadow. */
            <div
              aria-hidden="true"
              {...{ [EPUB_SPINE_ATTR_BLOCK]: '' }}
              className="pointer-events-none absolute inset-y-0 z-[4] -translate-x-1/2"
              style={{
                left: singleSide === 'left' ? '100%' : 0,
                width: EPUB_SPINE_BAND_PX_BLOCK,
                background: epubSpineGradientBlock(look === 'night'),
              }}
            />
          )}
        </div>
        {loading && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            <APP_ICONS.refresh className="mr-2 h-4 w-4 animate-spin" />
            Opening book…
          </div>
        )}
        {error && (
          <div style={{ top: `calc(${safeTop} + ${(docked ? topInset : 52) + DESK_PADDING_PX_BLOCK}px)` }}
            className="absolute inset-x-6 rounded-lg border border-destructive-vivid/40 bg-destructive-vivid/10 p-3 text-sm text-destructive-strong">
            {error}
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

      {marks.selection && (
        <ReadingMarkSelectionBarBlock
          rect={marks.selection.rect}
          boundsTop={themeScopeRef.current?.getBoundingClientRect().top ?? 0}
          boundsRight={themeScopeRef.current?.getBoundingClientRect().right}
          colors={marks.colors}
          colorKey={marks.colorKey}
          onHighlight={marks.highlight}
          onInteract={marks.holdSelection}
          onCopy={() => {
            void navigator.clipboard?.writeText(marks.selection?.text ?? '')
            marks.clearSelection()
          }}
        />
      )}
      {marks.activeMark && marks.activeEntry && (
        <ReadingMarkActionBarBlock
          key={marks.activeMark.id}
          anchor={marks.activeMark}
          boundsTop={themeScopeRef.current?.getBoundingClientRect().top ?? 0}
          colors={marks.activeEntry.mark.kind === 'ink' ? PDF_MARK_PALETTE_BLOCK : marks.colors}
          colorKey={marks.activeEntry.mark.color}
          quote={marks.activeEntry.mark.quote}
          note={marks.activeEntry.mark.note ?? ''}
          onColor={(key) => marks.updateMark(marks.activeMark!.id, { color: key })}
          onNoteChange={(note) => marks.updateMark(marks.activeMark!.id, { note })}
          onCopy={() => { void navigator.clipboard?.writeText(marks.activeEntry?.mark.quote ?? '') }}
          onMakeThought={marks.source
            ? () => void thought.makeThought(marks.source!, marks.activeMark!.id, marks.activeEntry!.mark)
            : undefined}
          onDelete={() => marks.removeMark(marks.activeMark!.id)}
          onClose={marks.closeActiveMark}
        />
      )}
    </div>
  )
}
