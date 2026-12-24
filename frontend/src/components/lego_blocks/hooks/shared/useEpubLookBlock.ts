import { useCallback, useState } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useReaderPaperBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import {
  readEpubReaderPrefsBlock,
  writeEpubReaderPrefsBlock,
  type EpubReaderPrefsBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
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
  return { prefs, applyPrefs, paperTheme, setPaperTheme, look, isDark, themeScopeRef }
}
