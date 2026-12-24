import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Minimize2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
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

/** Where the controls are: docked into the document header (`host`), or a pill
 *  floating over the page when there is none. Floating under a visible header
 *  read as a second bar of chrome stacked on the first. The pill never hides. */
export function ReaderToolbarBlock({ host, safeTop = '0px', dockedClassName, onNight = false, end, children }: {
  host: HTMLElement | null
  /** The status bar the pill has to clear. */
  safeTop?: string
  dockedClassName?: string
  /** A pill over a dark page in a light app: it goes dark with the page. Not for a docked row. */
  onNight?: boolean
  /** Always in view at the end, however far the other controls are scrolled. */
  end: ReactNode
  children: ReactNode
}) {
  const controls = (
    <>
      <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0">{children}</div>
      {end}
    </>
  )
  const night = onNight && 'dark text-foreground'
  if (host) {
    return createPortal(<div className={cn('flex items-center gap-0.5 [&_button]:h-8', dockedClassName, night)}>{controls}</div>, host)
  }
  return (
    <div
      className={cn(
        'absolute left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-border/60 bg-glass px-1.5 py-1 shadow-float',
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
  return <div className="mx-1.5 h-4 w-px shrink-0 bg-border/60 max-sm:hidden" />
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
      label={PDF_PAPER_THEME_LABELS_BLOCK[shown]}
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
