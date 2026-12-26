import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Contrast, Minimize2, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import PdfToolbarMenuBlock from '@/components/lego_blocks/units/PdfToolbarMenuBlock'
import { cn } from '@/lib/utils'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import {
  PDF_PAPER_THEME_LABELS_BLOCK,
  PDF_PAPER_THEMES_BLOCK,
  type PdfPaperThemeBlock,
} from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/* The controls the PDF and EPUB toolbars have in common. */

export { ReadingPacerBlock } from '@/components/lego_blocks/units/ReadingPacerBlock'

/** The Mac's window still needs a handle while the reader owns all of it, and the pill is too small to be one:
 *  a clear strip along the top, the same 2.25rem the traffic lights sit in. */
export function FullPageWindowHandleBlock() {
  return isElectron() ? <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-9 [-webkit-app-region:drag]" /> : null
}

/** A file opened as a full page on the iPhone: what its header would say and offer, for the one bar there is. */
export interface ReaderFullPageBlock {
  name: string
  menu: ContextMenuEntryBlock[]
  /** Back to the list, which is another screen. Without it, the way out only leaves the full page. */
  onClose?: () => void
}

/** The controls, scrolling sideways where there are too many. With the system's larger text that would put half of them
 *  out of sight, so they take a second row instead. */
const ROW_CLASS = 'ltm-more-beside flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] large-text:flex-wrap large-text:overflow-visible [&>*]:shrink-0'

/** Where the controls are: docked into the document header (`host`), or a pill
 *  floating over the page when there is none. Floating under a visible header
 *  read as a second bar of chrome stacked on the first. The pill never hides. */
export function ReaderToolbarBlock({ host, safeTop = '0px', dockedClassName, onNight = false, end, fullPage = null, children }: {
  host: HTMLElement | null
  /** The status bar the pill has to clear. */
  safeTop?: string
  dockedClassName?: string
  /** A pill over a dark page in a light app: it goes dark with the page. Not for a docked row. */
  onNight?: boolean
  /** Always in view at the end, however far the other controls are scrolled. */
  end: ReactNode
  /** The full page's one bar, over the page, there while `shown`. */
  fullPage?: (ReaderFullPageBlock & { shown: boolean; onLeave: () => void }) | null
  children: ReactNode
}) {
  const controls = (
    <>
      <div data-one-line className={ROW_CLASS}>{children}</div>
      {end}
    </>
  )
  const night = onNight && 'dark text-foreground'
  if (host) {
    return createPortal(<div className={cn('flex items-center gap-0.5 [&_button]:h-8', dockedClassName, night)}>{controls}</div>, host)
  }
  if (fullPage) {
    const { shown, name, menu, onClose, onLeave } = fullPage
    return (
      <div
        role="toolbar"
        aria-label="Reading controls"
        aria-hidden={!shown}
        {...(shown ? null : { inert: '' })}
        className={cn(
          'absolute inset-x-0 top-0 z-20 flex items-center gap-2 large-text:items-start border-b border-border/60 bg-glass px-2 pb-1 transition-opacity duration-200 ease-out motion-reduce:transition-none',
          '[&_button]:min-h-11',
          !shown && 'pointer-events-none opacity-0',
          night,
        )}
        style={{ paddingTop: safeTop }}
      >
        <Button type="button" square className="shrink-0" onClick={onClose ?? onLeave} title={onClose ? 'Close' : 'Leave full screen'} aria-label={onClose ? 'Close' : 'Leave full screen'}>
          {onClose ? <X strokeWidth={1.75} /> : <Minimize2 strokeWidth={1.75} />}
        </Button>
        <span className="min-w-0 flex-1 truncate text-body font-medium max-lg:hidden">{name}</span>
        <div data-one-line className={cn(ROW_CLASS, 'max-lg:flex-1')}>{children}</div>
        <OverflowMenuButtonBlock entries={menu} title="File actions" className="shrink-0" />
      </div>
    )
  }
  return (
    <div
      className={cn(
        'absolute left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 rounded-full large-text:rounded-2xl border border-border/60 bg-glass px-1.5 py-1 shadow-float',
        '[&_button]:h-8',
        night,
        isElectron() && '[-webkit-app-region:no-drag]',
      )}
      style={{ top: `calc(${safeTop} + 0.5rem)` }}
    >
      {controls}
    </div>
  )
}

export function ReaderToolbarDividerBlock() {
  return <div data-reader-part="line" className="mx-1.5 h-4 w-px shrink-0 bg-border/60 max-sm:hidden" />
}

/** Before the Pencil's tools: where the bar beside an iPad's list is too narrow for one row, they begin the second (themes/touch.css). */
export function ReaderToolbarBreakBlock() {
  return <div aria-hidden="true" data-reader-part="break" className="hidden" />
}

/** Paper tone, by name alone. A sheet in the tone read as an empty box on
 *  white, and a palette icon said nothing the word does not. */
export function ReaderPaperMenuBlock({
  value,
  shown = value,
  onChange,
}: {
  value: PdfPaperThemeBlock
  /** The tone named, where dark mode makes it differ from the one chosen. */
  shown?: PdfPaperThemeBlock
  onChange: (next: PdfPaperThemeBlock) => void
}) {
  return (
    <PdfToolbarMenuBlock
      title="Paper tone"
      label={(
        <>
          <span data-reader-part="word">{PDF_PAPER_THEME_LABELS_BLOCK[shown]}</span>
          {/* An upright iPad mini has no room for the word beside the Pencil's tools (themes/touch.css). */}
          <Contrast data-reader-part="mark" className="hidden" strokeWidth={1.75} />
        </>
      )}
      entries={PDF_PAPER_THEMES_BLOCK.map((theme) => ({
        key: theme,
        label: PDF_PAPER_THEME_LABELS_BLOCK[theme],
        checked: value === theme,
        onClick: () => onChange(theme),
      }))}
    />
  )
}

export function ReaderFocusButtonBlock({ focusMode, onToggle }: { focusMode: boolean; onToggle: () => void }) {
  const Icon = focusMode ? Minimize2 : APP_ICONS.expand
  return (
    <Button
      type="button"
      square
      className="shrink-0"
      onClick={onToggle}
      title={focusMode ? 'Leave full screen (Esc)' : 'Full screen reading'}
    >
      <Icon strokeWidth={1.75} />
    </Button>
  )
}
