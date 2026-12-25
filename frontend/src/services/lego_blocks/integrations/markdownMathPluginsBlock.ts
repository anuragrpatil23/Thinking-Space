import rehypeKatex from 'rehype-katex'
import type { Options as ReactMarkdownOptions } from 'react-markdown'
import 'katex/dist/katex.min.css'

export { markdownMathRemarkPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'

type RehypePlugins = NonNullable<ReactMarkdownOptions['rehypePlugins']>

/** Brings KaTeX with it. For notes: `markdownMathOnDemandBlock`. */
export const markdownMathRehypePluginsBlock: RehypePlugins = [[rehypeKatex, { strict: false, output: 'html' }]]
