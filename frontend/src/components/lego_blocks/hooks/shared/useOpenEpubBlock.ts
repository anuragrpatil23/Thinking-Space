import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { useEpubReadingMarksBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingMarksBlock'
import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { applyEpubSettingBlock, type EpubSettingBlock } from '@/components/lego_blocks/units/epubSettingBlock'
import type { EpubMarkViewBlock, EpubOverlayerBlock } from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { finishActiveEpubFlipBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { flattenTocBlock, type TocEntryBlock } from '@/services/lego_blocks/units/epubContentsBlock'
import { sameBytesBlock } from '@/services/lego_blocks/units/sameBytesBlock'
import { readerProblemTextBlock } from '@/services/lego_blocks/units/readerProblemTextBlock'
import { readEpubDocumentOrch } from '@/services/orchestrators/epubDocumentsOrch'
import { howToReopenOrch } from '@/services/orchestrators/replacedDocumentOrch'
import { takeReadingJumpOrch } from '@/services/orchestrators/readingLibraryOrch'
import type { FoliateBook, FoliateRelocateDetail, View } from '@/vendor/foliate-js/view.js'

/** What the open book tells its reader. */
export interface EpubBookEventsBlock {
  /** Another book begins to open. */
  onOpening: () => void
  /** The page showing changed, or was laid out again. */
  onRelocate: (detail: FoliateRelocateDetail, view: View) => void
  /** A link inside the book is about to be followed. */
  onLink: () => void
  onExternalLink: (href: string) => void
  /** A section's document is there. Not to be kept: see IOS-MEMORY.md. */
  onSection: (doc: Document) => void
}

function createViewBlock(host: HTMLElement): View {
  const view = document.createElement('foliate-view') as View
  view.style.display = 'block'
  view.style.width = '100%'
  view.style.height = '100%'
  host.replaceChildren(view)
  return view
}

function listenToViewBlock(view: View, events: () => EpubBookEventsBlock) {
  view.addEventListener('relocate', (event) => events().onRelocate((event as CustomEvent<FoliateRelocateDetail>).detail, view))
  view.addEventListener('link', () => events().onLink())
  /* Never window.open: the reader sends these through the app's own gate. */
  view.addEventListener('external-link', (event) => {
    event.preventDefault()
    events().onExternalLink((event as CustomEvent<{ href_?: string }>).detail.href_ ?? '')
  })
  view.addEventListener('load', (event) => events().onSection((event as CustomEvent<{ doc: Document }>).detail.doc))
}

/** Opens the book at `path` in `hostRef` with foliate-js, at the place it was
    left, and keeps its look. foliate-js is imported only here, when a book
    opens, so none of it is reachable from the app's startup path
    (docs/contracts/STARTUP-PERFORMANCE.md). */
export function useOpenEpubBlock(params: {
  path: string
  /** Supplies the bytes of a book that is not a vault file. */
  loadFile: (() => Promise<File>) | undefined
  /** Makes the book inert before anything of it renders, or throws and the book
      is not opened. Passed in because the security contract names the reader,
      EpubDocumentBlock, as the place it is done. */
  guardBook: (book: FoliateBook) => void
  hostRef: RefObject<HTMLElement | null>
  /** Set while a book is open. */
  viewRef: MutableRefObject<View | null>
  place: EpubReadingPlaceBlock
  marks: Pick<ReturnType<typeof useEpubReadingMarksBlock>, 'bindView' | 'openBook'>
  setting: EpubSettingBlock
  events: EpubBookEventsBlock
}) {
  const { path, hostRef, viewRef, place, setting } = params
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toc, setToc] = useState<TocEntryBlock[]>([])
  /* Read by the open effect without re-opening the book. */
  const nowRef = useRef(params)
  nowRef.current = params

  /* Something else wrote the book. What is open stays until the new one is read, unless both are too much:
     then `file` is null, and it is read once the open one is closed. */
  const [replaced, setReplaced] = useState<{ path: string; file: File | null } | null>(null)
  const openFileRef = useRef<File | null>(null)
  const readAgain = async () => {
    const open = openFileRef.current
    const how = await howToReopenOrch(path, open)
    if (how === 'no') return
    const file = how === 'compare' ? await readEpubDocumentOrch(path) : null
    if (file && open) {
      const [before, after] = await Promise.all([open.arrayBuffer(), file.arrayBuffer()])
      if (sameBytesBlock(new Uint8Array(before), new Uint8Array(after))) return
    }
    if (nowRef.current.path !== path || openFileRef.current !== open) return
    openFileRef.current = null
    setReplaced({ path, file })
  }
  useFileChangedElsewhereBlock(path, () => { if (!nowRef.current.loadFile) void readAgain().catch(() => undefined) })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let view: View | null = null
    let unbindMarks: (() => void) | null = null
    let closeMarks: (() => void) | null = null
    setLoading(true)
    setError(null)
    nowRef.current.events.onOpening()
    const opening = place.begin()

    const goToPlace = async (opened: View) => {
      const saved = opening.best()
      /* "Open at this mark" from the Reading tab wins over the saved place. */
      const jump = nowRef.current.loadFile ? null : takeReadingJumpOrch(path)
      await opened.init({ lastLocation: jump?.cfi ?? saved?.cfi ?? null, showTextStart: !saved && !jump?.cfi })
      if (cancelled) return
      setLoading(false)
      const newer = jump?.cfi ? null : await opening.later(saved)
      if (newer && !cancelled) await opened.goTo(newer.cfi)
    }

    const showBook = async (book: FoliateBook, overlayer: EpubOverlayerBlock) => {
      view = createViewBlock(host)
      viewRef.current = view
      /* Before the book opens, so the first section's overlay is heard. */
      unbindMarks = nowRef.current.marks.bindView(view as unknown as EpubMarkViewBlock, overlayer)
      listenToViewBlock(view, () => nowRef.current.events)
      await view.open(book)
      if (cancelled) return
      closeMarks = nowRef.current.marks.openBook(
        (book as { metadata?: { identifier?: unknown } }).metadata?.identifier as string | undefined,
      )
      view.renderer.setAttribute('flow', nowRef.current.setting.prefs.flow)
      /* foliate's own page slide: a 300ms ease between pages instead of a
         jump cut. */
      view.renderer.setAttribute('animated', '')
      view.renderer.setAttribute('margin', '36px')
      applyEpubSettingBlock(view.renderer, nowRef.current.setting)
      setToc(flattenTocBlock(book.toc))
      await goToPlace(view)
    }

    void (async () => {
      try {
        const { loadFile } = nowRef.current
        const [file, foliate, overlay] = await Promise.all([
          loadFile ? loadFile() : (replaced?.path === path && replaced.file) || readEpubDocumentOrch(path),
          import('@/vendor/foliate-js/view.js'),
          import('@/vendor/foliate-js/overlayer.js'),
        ])
        if (cancelled) return
        openFileRef.current = file
        const book = await foliate.makeBook(file)
        if (cancelled) return
        /* Safety before anything renders. No hook, no book. */
        nowRef.current.guardBook(book)
        await showBook(book, overlay.Overlayer as EpubOverlayerBlock)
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
  }, [path, hostRef, place, viewRef, replaced])

  /* Look changes restyle the open book in place; no re-open, and the CFI
     keeps the reader on the same sentence through the reflow. */
  const { prefs, look, spread, ease } = setting
  useEffect(() => {
    const view = viewRef.current
    if (!view?.renderer) return
    view.renderer.setAttribute('flow', prefs.flow)
    applyEpubSettingBlock(view.renderer, { prefs, look, spread, ease })
  }, [prefs, look, spread, ease, viewRef])

  return { loading, error, toc }
}
