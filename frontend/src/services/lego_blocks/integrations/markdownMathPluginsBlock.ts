import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import type { Options as ReactMarkdownOptions } from 'react-markdown'
import { remarkSingleDollarMathBlock } from '@/services/lego_blocks/units/singleDollarMathBlock'
import 'katex/dist/katex.min.css'

type RemarkPlugins = NonNullable<ReactMarkdownOptions['remarkPlugins']>
type RehypePlugins = NonNullable<ReactMarkdownOptions['rehypePlugins']>

// `$$…$$` always; `$…$` only where it cannot be money (singleDollarMathBlock).
export const markdownMathRemarkPluginsBlock: RemarkPlugins = [[remarkMath, { singleDollarTextMath: false }], remarkSingleDollarMathBlock]
export const markdownMathRehypePluginsBlock: RehypePlugins = [[rehypeKatex, { strict: false, output: 'html' }]]
