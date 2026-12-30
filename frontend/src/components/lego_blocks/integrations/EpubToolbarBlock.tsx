import { useMemo, type ComponentProps } from 'react'
import { ALargeSmall, ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import PdfMarkSettingsBlock from '@/components/lego_blocks/units/PdfMarkSettingsBlock'
import PdfPageJumpBlock from '@/components/lego_blocks/units/PdfPageJumpBlock'
import PdfToolbarMenuBlock from '@/components/lego_blocks/units/PdfToolbarMenuBlock'
import {
  ReaderPaperMenuBlock,
  ReaderToolbarBreakBlock,
  ReaderToolbarDividerBlock,
  ReadingPacerBlock,
} from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { splitChapterTitleBlock } from '@/services/lego_blocks/units/chapterTitleBlock'
import type { TocEntryBlock } from '@/services/lego_blocks/units/epubContentsBlock'
import type { EpubPageBlock } from '@/services/lego_blocks/units/epubPagesBlock'
import {
  EPUB_LINE_HEIGHTS_BLOCK,
  formatEpubChapterLabelBlock,
  stepEpubFontScaleBlock,
  type EpubReaderPrefsBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
import type { PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'

/** An EPUB's controls, docked or in the pill. */
export function EpubToolbarBlock({ path, onTurn, location, toc, onGoTo, onPage, prefs, onPrefs, onFind, paper, marks, pacerSurface }: {
  path: string
  onTurn: (direction: 1 | -1) => void
  location: { fraction: number; chapter: string; href: string | null; page: EpubPageBlock }
  toc: readonly TocEntryBlock[]
  onGoTo: (href: string) => void
  onPage: (page: number) => void
  prefs: EpubReaderPrefsBlock
  onPrefs: (next: EpubReaderPrefsBlock) => void
  /** Left out while there is no book to search. */
  onFind?: () => void
  paper: ComponentProps<typeof ReaderPaperMenuBlock>
  /** Null for a book that keeps no marks. */
  marks: { style: PdfMarkStyleBlock; onStyle: (next: PdfMarkStyleBlock) => void; onUndo: () => void; canUndo: boolean } | null
  pacerSurface: ComponentProps<typeof ReadingPacerBlock>['surface']
}) {
  const tocEntries = useMemo<ContextMenuEntryBlock[]>(() => toc.map((entry, index) => {
    /* Numbers get their column at the top level; below it the indent does. */
    const { number, title } = entry.depth === 0 ? splitChapterTitleBlock(entry.label) : { number: null, title: entry.label }
    return {
      key: `${index}:${entry.href}`,
      lead: number ?? undefined,
      label: `${' '.repeat(Math.min(entry.depth, 3))}${title}`,
      checked: location.href !== null && entry.href === location.href,
      onClick: () => onGoTo(entry.href),
    }
  }), [location.href, onGoTo, toc])

  const typeEntries = useMemo<ContextMenuEntryBlock[]>(() => {
    const set = (patch: Partial<EpubReaderPrefsBlock>) => onPrefs({ ...prefs, ...patch })
    return [
      { key: 'larger', label: 'Larger text', onClick: () => set({ fontScale: stepEpubFontScaleBlock(prefs.fontScale, 1) }) },
      { key: 'smaller', label: 'Smaller text', onClick: () => set({ fontScale: stepEpubFontScaleBlock(prefs.fontScale, -1) }) },
      { key: 'sep-face', kind: 'separator' },
      { key: 'publisher', label: 'Book’s font', checked: prefs.fontFace === 'publisher', onClick: () => set({ fontFace: 'publisher' }) },
      { key: 'serif', label: 'Serif', checked: prefs.fontFace === 'serif', onClick: () => set({ fontFace: 'serif' }) },
      { key: 'sans', label: 'Sans serif', checked: prefs.fontFace === 'sans', onClick: () => set({ fontFace: 'sans' }) },
      { key: 'sep-spacing', kind: 'separator' },
      ...EPUB_LINE_HEIGHTS_BLOCK.map((lineHeight, index) => ({
        key: `lh-${lineHeight}`,
        label: ['Compact spacing', 'Comfortable spacing', 'Airy spacing'][index] ?? `Spacing ${lineHeight}`,
        checked: prefs.lineHeight === lineHeight,
        onClick: () => set({ lineHeight }),
      })),
      { key: 'sep-flow', kind: 'separator' },
      { key: 'paginated', label: 'Pages', checked: prefs.flow === 'paginated', onClick: () => set({ flow: 'paginated' }) },
      { key: 'scrolled', label: 'Continuous scroll', checked: prefs.flow === 'scrolled', onClick: () => set({ flow: 'scrolled' }) },
    ]
  }, [onPrefs, prefs])

  const percent = Math.round(location.fraction * 100)

  return (
    <>
      <Button
        type="button"
        square
        onClick={() => onTurn(-1)}
        title="Previous page (←)"
      >
        <ChevronLeft strokeWidth={1.75} />
      </Button>
      {location.page.total > 0 && (
        <PdfPageJumpBlock pageNumber={location.page.number} label={location.page.label} numPages={location.page.total} onJump={onPage} />
      )}
      {/* Where you are: the chapter, which is how people talk about a book,
          and how far through it. Opens the table of contents. */}
      <PdfToolbarMenuBlock
        title="Contents"
        label={(
          <span className="flex min-w-0 items-center gap-2">
            {/* Not cut short: "Chapter 3", or a section's own short name;
                the full title is on hover and in the contents. Only on an upright
                iPad, where the Pencil's tools need the room and are never off the edge, and on a
                phone, where the percent beside it would be. */}
            <span className="truncate whitespace-nowrap max-sm:max-w-[5rem] sm:max-lg:[html[data-ltm-ios]_&]:max-w-[6.5rem] large-text:max-w-[6.5rem] largest-text:max-w-[4rem]" title={location.chapter || undefined}>
              {location.chapter ? formatEpubChapterLabelBlock(location.chapter) : 'Contents'}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{percent}%</span>
          </span>
        )}
        entries={tocEntries.length > 0 ? tocEntries : [{ key: 'none', label: 'No table of contents', disabled: true, onClick: () => undefined }]}
      />
      <Button
        type="button"
        square
        onClick={() => onTurn(1)}
        title="Next page (→)"
      >
        <ChevronRight strokeWidth={1.75} />
      </Button>

      <ReaderToolbarDividerBlock />

      <PdfToolbarMenuBlock
        title="Text"
        label={<ALargeSmall strokeWidth={1.75} />}
        entries={typeEntries}
      />
      <Button
        type="button"
        square
        disabled={!onFind}
        onClick={onFind}
        title="Find (⌘F)"
        aria-label="Find in document"
      >
        <APP_ICONS.search strokeWidth={1.75} />
      </Button>
      <ReaderPaperMenuBlock {...paper} />
      {/* What the Apple Pencil does on the page: draw, highlight or erase.
          A finger still scrolls and selects. Not for a book assembled in
          memory, which keeps no marks. */}
      <ReaderToolbarBreakBlock />
      {marks && <PdfMarkSettingsBlock style={marks.style} onChange={marks.onStyle} />}
      {marks && (
        <Button
          type="button"
          square
          onClick={marks.onUndo}
          disabled={!marks.canUndo}
          title="Undo the last mark (⌘Z)"
        >
          <Undo2 strokeWidth={1.75} />
        </Button>
      )}

      <ReaderToolbarDividerBlock />

      <ReadingPacerBlock surface={pacerSurface} filePath={path} source="reading-epub" />
    </>
  )
}
