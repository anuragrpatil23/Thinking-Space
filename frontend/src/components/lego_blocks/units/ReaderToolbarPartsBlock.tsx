import { Minimize2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import PdfToolbarMenuBlock from '@/components/lego_blocks/units/PdfToolbarMenuBlock'
import {
  PDF_PAPER_THEME_LABELS_BLOCK,
  PDF_PAPER_THEMES_BLOCK,
  type PdfPaperThemeBlock,
} from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/* The controls the PDF and EPUB toolbars have in common. */

export { ReadingPacerBlock } from '@/components/lego_blocks/units/ReadingPacerBlock'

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
      className="px-2.5 text-body font-medium"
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
      variant="ghost"
      size="sm"
      className="w-8 border border-transparent px-0"
      onClick={onToggle}
      title={focusMode ? 'Leave full screen (Esc)' : 'Full screen reading'}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} />
    </Button>
  )
}
