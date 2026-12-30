import { buildEpubReaderCssBlock, type EpubReaderPrefsBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/** How the open book is drawn now. */
export interface EpubSettingBlock {
  prefs: EpubReaderPrefsBlock
  /** The paper as drawn, not as chosen (useEpubLookBlock). */
  look: PdfPaperThemeBlock
  spread: boolean
  /** How far the system's text size has eased off (systemTextSizeBlock); 1 is the usual size. */
  ease?: number
}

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
function applyPageMarginsBlock(renderer: HTMLElement, spread: boolean, paged: boolean): void {
  if (spread) renderer.style.setProperty('--ts-outer-gap', '2%')
  else renderer.style.removeProperty('--ts-outer-gap')
  renderer.setAttribute('gap', spread ? '11%' : '8%')
  renderer.setAttribute('max-column-count', spread ? '2' : '1')
  renderer.setAttribute('max-inline-size', spread ? '640px' : paged ? '780px' : '600px')
}

/** Sets the open book's type, tones and margins. */
export function applyEpubSettingBlock(
  renderer: HTMLElement & { setStyles?: (css: string | [string, string]) => void },
  { prefs, look, spread, ease }: EpubSettingBlock,
): void {
  applyPageMarginsBlock(renderer, spread, prefs.flow === 'paginated')
  /* What decides how much fits on a page, for the page numbers (useEpubPagesBlock). */
  renderer.dataset.setting = JSON.stringify([prefs, spread, ease])
  renderer.setStyles?.(buildEpubReaderCssBlock(prefs, look, spread, ease))
}
