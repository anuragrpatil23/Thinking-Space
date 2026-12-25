import remarkMath from 'remark-math'
import type { Options as ReactMarkdownOptions } from 'react-markdown'
import { isSingleDollarFormulaBlock, remarkSingleDollarMathBlock } from '@/services/lego_blocks/units/singleDollarMathBlock'

type RemarkPlugins = NonNullable<ReactMarkdownOptions['remarkPlugins']>
type RehypePlugins = NonNullable<ReactMarkdownOptions['rehypePlugins']>

// `$$…$$` always; `$…$` only where it cannot be money (singleDollarMathBlock).
export const markdownMathRemarkPluginsBlock: RemarkPlugins = [[remarkMath, { singleDollarTextMath: false }], remarkSingleDollarMathBlock]

// What sets a formula (KaTeX and its styles, 280 KB) is loaded for the first note that has one: most have none, and
// every start read it (2026-12-25). A note is shown once it is here (`formulasReadyBlock`), so none is seen as raw TeX.
const NONE: RehypePlugins = []
let loaded: RehypePlugins | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

/** Whether a formula would be set in this text. It may say yes for one inside code, never no for one that is set. */
export function hasFormulaBlock(text: string): boolean {
  if (!text.includes('$')) return /(```|~~~)\s*math\b/.test(text)
  return text.includes('$$') || /(```|~~~)\s*math\b/.test(text)
    || text.split('\n').some(line => line.split('$').slice(1, -1).some(isSingleDollarFormulaBlock))
}

/** Resolves when this text can be shown with its formulas set: at once when it has none, or when they cannot be loaded. */
export async function formulasReadyBlock(text: string): Promise<void> {
  if (loaded || !hasFormulaBlock(text)) return
  loading ??= import('@/services/lego_blocks/integrations/markdownMathPluginsBlock').then(
    (math) => { loaded = math.markdownMathRehypePluginsBlock; listeners.forEach(tell => tell()) },
    () => { loading = null }, // the next note with one tries again
  )
  await loading
}

/** The plugins that set formulas, none before they are here; for `useSyncExternalStore`. */
export const formulaPluginsBlock = (): RehypePlugins => loaded ?? NONE
export function onFormulaPluginsBlock(tell: () => void): () => void {
  listeners.add(tell)
  return () => { listeners.delete(tell) }
}
