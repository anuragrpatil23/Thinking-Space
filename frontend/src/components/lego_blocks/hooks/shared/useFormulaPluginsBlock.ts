import { useEffect, useSyncExternalStore } from 'react'
import { formulaPluginsBlock, formulasReadyBlock, onFormulaPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'

/** The rehype plugins that set the formulas of `text`, a new array only when they have come. */
export function useFormulaPluginsBlock(text: string) {
  // For a formula written while the note is open; its opening waited for the rest.
  useEffect(() => { void formulasReadyBlock(text) }, [text])
  return useSyncExternalStore(onFormulaPluginsBlock, formulaPluginsBlock)
}
