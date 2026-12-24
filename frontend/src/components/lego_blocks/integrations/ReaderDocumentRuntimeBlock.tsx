import { usePaperTopInsetBlock } from '@/components/lego_blocks/hooks/shared/usePaperTopInsetBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { lazy, Suspense, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { X, FileText, BookOpenText } from 'lucide-react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import { getAbsolutePathForClipboardOrch, getOpenInSystemLabelOrch, openVaultPathWithDefaultAppOrch, openVaultPathInSystemOrch } from '@/services/orchestrators/fileSystemOrch'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { useHeaderPeekBlock } from '@/components/lego_blocks/hooks/shared/useHeaderPeekBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { cn } from '@/lib/utils'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedDocumentPathBlock, linkedDocumentBreadcrumbBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'

import type { MarkdownDocumentBlockProps } from '@/components/lego_blocks/integrations/MarkdownDocumentBlock'

const PdfDocumentBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/PdfDocumentBlock'))
/* The EPUB reader and foliate-js load only when a book is opened. */
const EpubDocumentBlock = lazy(() => import('@/components/lego_blocks/integrations/EpubDocumentBlock'))

/* Below this a pane has no room for a title over a paged book. */
const SHORT_PANE_PX_BLOCK = 440

/* PDF and EPUB share one reader shell: the header, its hover peek, the
   docked/floating controls and the overlay that lets the title slide away.
   Only the body differs. */
export function ReaderDocumentRuntimeBlock({
  path,
  format,
  active = true,
  countsAsReading = false,
  topBarHidden = false,
  onOpenPath,
  onClose,
  showCloseButton = false,
  className,
}: MarkdownDocumentBlockProps & { format: 'pdf' | 'epub' }) {
  const inSheet = useContext(DocumentInSheetContext)
  const filename = path.split('/').pop() || path
  const breadcrumb = isLinkedDocumentPathBlock(path) ? linkedDocumentBreadcrumbBlock(path) : path.split('/').slice(0, -1).join(' / ')
  const openInSystemLabel = getOpenInSystemLabelOrch()
  const canOpenInSystem = openInSystemLabel !== null && !isLinkedDocumentPathBlock(path)
  const openInSystemButtonLabel = openInSystemLabel ?? 'System'
  const [openInSystemError, setOpenInSystemError] = useState<string | null>(null)

  const handleOpenInSystem = useCallback(() => {
    if (!canOpenInSystem) return
    setOpenInSystemError(null)
    void openVaultPathInSystemOrch(path).catch((err) => {
      setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open file in system file manager')
    })
  }, [canOpenInSystem, path])

  const pdfHeaderMenuEntries = useMemo<ContextMenuEntryBlock[]>(() => [
    {
      key: 'open-system',
      label: `Open in ${openInSystemButtonLabel}`,
      disabled: !canOpenInSystem,
      onClick: handleOpenInSystem,
    },
    {
      key: 'open-default-app',
      label: 'Open with default app',
      disabled: !canOpenInSystem,
      onClick: () => {
        setOpenInSystemError(null)
        void openVaultPathWithDefaultAppOrch(path).catch((err) => {
          setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open file in default app')
        })
      },
    },
    ...(onOpenPath && !inSheet ? [{ key: 'sep-open', kind: 'separator' as const }, {
      key: 'reveal',
      label: 'Show in explorer',
      onClick: () => { onOpenPath(path) },
    }] : []),
    { key: 'sep-copy', kind: 'separator' },
    {
      key: 'copy-abs',
      label: 'Copy absolute path',
      disabled: getAbsolutePathForClipboardOrch(path) === null,
      onClick: () => {
        const absolute = getAbsolutePathForClipboardOrch(path)
        if (absolute) void navigator.clipboard.writeText(absolute)
      },
    },
    {
      key: 'copy-rel',
      label: 'Copy relative path',
      onClick: () => { void navigator.clipboard.writeText(normalizeVaultRelPathBlock(path)) },
    },
  ], [inSheet, canOpenInSystem, handleOpenInSystem, onOpenPath, openInSystemButtonLabel, path])

  /* A hidden header leaves the layout entirely, so the page gets the pixels;
     hovering the top edge slides it back in over the page. */
  const { peeking, zoneProps, regionProps } = useHeaderPeekBlock(topBarHidden)
  /* The header hosts the PDF toolbar as its second row while it is on
     screen. Hidden header: the toolbar floats as a pill instead. */
  const [toolbarHost, setToolbarHost] = useState<HTMLElement | null>(null)

  /* Title and controls sit over the page rather than above it, like the
     markdown header sitting sticky inside its scroller: scrolling down slides
     the title away and leaves the controls row at the top edge; scrolling up
     brings it back. Being an overlay is what lets this be a transform — taking
     the title out of the flow instead would resize the page viewport on every
     toggle and jump the text under the reader's eyes. */
  const [scrolledAway, setScrolledAway] = useState(false)
  const chromeRef = useRef<HTMLDivElement | null>(null)
  const titleRef = useRef<HTMLDivElement | null>(null)
  const [chromeHeight, setChromeHeight] = useState(0)
  const [titleHeight, setTitleHeight] = useState(0)

  useLayoutEffect(() => {
    const chrome = chromeRef.current
    const title = titleRef.current
    if (!chrome || !title) return
    const measure = () => {
      setChromeHeight(chrome.offsetHeight)
      setTitleHeight(title.offsetHeight)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(chrome)
    ro.observe(title)
    return () => ro.disconnect()
  }, [topBarHidden])

  /* The extra 0.5rem is the pane's own inset, so no sliver of the title
     shows above the controls row once it has slid away. */
  /* A paged book never scrolls its title away, and on a phone held sideways
     the title and the controls left it no room: there the title stays away. */
  const [paneHeight, setPaneHeight] = useState(0)
  const paneRef = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const pane = paneRef.current
    if (!pane) return
    const ro = new ResizeObserver(() => setPaneHeight(pane.offsetHeight))
    ro.observe(pane)
    return () => ro.disconnect()
  }, [])
  const shortBook = format === 'epub' && paneHeight > 0 && paneHeight < SHORT_PANE_PX_BLOCK
  const titleAway = !topBarHidden && (scrolledAway || shortBook)

  const { layout } = useUILayoutBlock()
  const isIosPhone = layout.surface === 'capacitor-ios' && layout.mode === 'phone' // 44pt controls, inset as a note's header is
  usePaperTopInsetBlock(isIosPhone && active)
  const phoneTap = isIosPhone ? 'ltm-touch-target inline-flex items-center justify-center rounded-full active:bg-muted' : undefined
  const canClose = showCloseButton && !!onClose
  const onIos = layout.surface === 'capacitor-ios'
  const shownName = onIos ? shownFileNameBlock(filename) : filename
  const explorerRef = useRef<HTMLSpanElement | null>(null)
  const menuEntries: ContextMenuEntryBlock[] = isIosPhone && canClose
    ? [
        ...pdfHeaderMenuEntries,
        { key: 'phone-close-sep', kind: 'separator' },
        ...(inSheet && !isLinkedDocumentPathBlock(path) && !isExternalDocumentPathBlock(path) ? [{ key: 'phone-explorer', label: 'Open in Explorer', onClick: () => explorerRef.current?.querySelector('button')?.click() }] : []),
        { key: 'phone-close', label: 'Close', onClick: onClose },
      ]
    : pdfHeaderMenuEntries
  /* On the iPhone and iPad a book or PDF opened to be read has the whole screen, and what this header holds is in the reader's own bar. */
  const fullPage = onIos && countsAsReading && !inSheet
    ? { name: shownName, menu: menuEntries, onClose: isIosPhone ? onClose : undefined }
    : undefined
  return (
    <div ref={paneRef} className={cn('relative flex h-full min-h-0 flex-col overflow-hidden bg-paper p-2', className)}>
      {topBarHidden && !peeking && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 z-40 h-2" {...zoneProps} />
      )}
      <div
        ref={chromeRef}
        /* iOS's sheet curve: quick off the mark, soft landing. The stock
           ease-out over 200ms read as a block being shoved. */
        className="pointer-events-none absolute inset-x-2 top-2 z-30 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        style={titleAway ? { transform: `translateY(-${titleHeight + 8}px)` } : undefined}
      >
        <div
          ref={titleRef}
          {...(topBarHidden ? regionProps : {})}
          className={cn(
            'ts-doc-header border-b border-border/50 bg-paper',
            isIosPhone ? 'py-0 pl-4 pr-1' : 'px-6 py-5',
            !(topBarHidden && !peeking) && !titleAway && 'pointer-events-auto',
            !topBarHidden && 'transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
            titleAway && 'opacity-0',
            topBarHidden && 'rounded-t-lg shadow-float transition-[transform,opacity] duration-200 ease-out',
            topBarHidden && !peeking && 'pointer-events-none -translate-y-[calc(100%+0.5rem)] opacity-0',
          )}
        >
          <div className={cn('flex justify-between gap-3', isIosPhone ? 'items-center' : 'items-start')}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {isIosPhone ? null : format === 'epub'
                  ? <BookOpenText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  : <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />}
                <span className="truncate font-medium">{shownName}</span>
              </div>
              {breadcrumb && <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground">{breadcrumb}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {/* One overflow menu, exactly as the markdown header does it. A row
                  of individually surfaced file actions is a different vocabulary
                  from every other document surface in the app, and none of these
                  is used often enough to earn a permanent button. */}
              <OverflowMenuButtonBlock entries={menuEntries} title="File actions" className={phoneTap} />
              {/* On the phone both are in the menu, which presses the first where it stands out of sight. */}
              {canClose && <span ref={explorerRef} className={isIosPhone ? 'hidden' : 'contents'}><DocumentExplorerButtonBlock path={path} onClose={onClose} /></span>}
              {canClose && !isIosPhone && <IconButtonBlock icon={X} label="Close" size="sm" onClick={onClose} />}
            </div>
          </div>
        </div>
        {/* The reader's controls get a row of their own under the header, with
            its own rule, centred over the page. */}
        {!topBarHidden && (
          /* Once the title has slid away the row becomes the floating pill in
             place: the full-width strip and its rule fade out, and the
             controls take on the pill surface. Their box never changes, so
             nothing moves sideways — only the surface around them does. The
             empty strip stops catching clicks meant for the page, and stops
             clipping: an overflow box would cut the pill's shadow into a
             visible rectangle. */
          <div
            ref={setToolbarHost}
            data-pill={titleAway ? 'true' : 'false'}
            className={cn(
              /* Centred by margins, not justify-center, which in a narrow pane
                 pushes the first controls out past the edge it scrolls from.
                 The controls themselves scroll (ReaderToolbarBlock), not this strip: as the pill
                 the strip lets clicks through and must not clip its shadow,
                 and the controls past the edge were then out of reach. */
              'flex border-b [&>div]:mx-auto [&>div]:max-w-full',
              isIosPhone ? 'px-1 py-0 [&>div]:py-0' : 'px-6 py-2',
              'transition-[background-color,border-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
              '[&>div]:pointer-events-auto [&>div]:rounded-full [&>div]:border [&>div]:px-1.5 [&>div]:py-1',
              '[&>div]:transition-[background-color,border-color,box-shadow] [&>div]:duration-300 [&>div]:ease-[cubic-bezier(0.32,0.72,0,1)]',
              titleAway
                ? 'pointer-events-none overflow-visible border-transparent bg-transparent [&>div]:border-border/60 [&>div]:bg-glass [&>div]:shadow-float'
                : 'pointer-events-auto border-border/50 bg-paper [&>div]:border-transparent [&>div]:bg-transparent [&>div]:shadow-none',
            )}
          />
        )}
        <DocumentProblemBlock message={openInSystemError} className="pointer-events-auto mx-6 mt-3 rounded-panel bg-paper" />
      </div>

      <div className="min-h-0 flex-1">
        {format === 'epub' ? (
          <Suspense fallback={null}>
            <EpubDocumentBlock fullPage={fullPage}
              path={path}
              active={active}
              countsAsReading={countsAsReading && !isLinkedDocumentPathBlock(path)}
              toolbarHost={topBarHidden ? null : toolbarHost} toolbarIsPill={titleAway}
              topInset={topBarHidden ? 0 : shortBook ? chromeHeight - titleHeight : chromeHeight}
              className="h-full"
            />
          </Suspense>
        ) : (
          <PdfDocumentBlock fullPage={fullPage}
            path={path}
            active={active}
            countsAsReading={countsAsReading && !isLinkedDocumentPathBlock(path)}
            toolbarHost={topBarHidden ? null : toolbarHost} toolbarIsPill={titleAway}
            topInset={topBarHidden ? 0 : chromeHeight}
            onChromeHiddenChange={setScrolledAway}
            className="h-full"
          />
        )}
      </div>
    </div>
  )
}
