import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useReaderPaperBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import {
  readEpubReaderPrefsBlock,
  writeEpubReaderPrefsBlock,
  type EpubReaderPrefsBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
import { easedLineHeightBlock, readTextGrowthBlock, subscribeTextGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import type { PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/** How a book is set and on which paper. */
export function useEpubLookBlock() {
  const [prefs, setPrefs] = useState<EpubReaderPrefsBlock>(readEpubReaderPrefsBlock)
  const applyPrefs = useCallback((next: EpubReaderPrefsBlock) => {
    setPrefs(next)
    writeEpubReaderPrefsBlock(next)
  }, [])
  const [paperTheme, setPaperTheme] = useReaderPaperBlock()
  /* Original paper follows the app: in dark mode the book reads as Night, and
     returns to white with the app. A tone picked on purpose (Warm, Sepia,
     Night) is left as chosen. `paperTheme` is the stored choice; `look` is
     what is drawn. */
  const { hostRef: themeScopeRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const look: PdfPaperThemeBlock = isDark && paperTheme === 'original' ? 'night' : paperTheme
  // The system's text size on top of the reader's own choice: drawn with, never stored.
  const growth = useSyncExternalStore(subscribeTextGrowthBlock, readTextGrowthBlock)
  const drawnPrefs = useMemo(() => ({ ...prefs, fontScale: prefs.fontScale * growth.read, lineHeight: easedLineHeightBlock(prefs.lineHeight, growth.ease) }), [prefs, growth])
  return { prefs, drawnPrefs, ease: growth.ease, applyPrefs, paperTheme, setPaperTheme, look, isDark, themeScopeRef }
}
