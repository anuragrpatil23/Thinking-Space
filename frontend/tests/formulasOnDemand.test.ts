import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { expect, it, vi } from 'vitest'

vi.mock('katex/dist/katex.min.css', () => ({}))
import { formulaPluginsBlock, formulasReadyBlock, hasFormulaBlock, markdownMathRemarkPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'

const isSet = (text: string) => renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, ...markdownMathRemarkPluginsBlock], rehypePlugins: formulaPluginsBlock() }, text)).includes('class="katex')

it('a note without a formula loads nothing, and one with any kind of formula is shown with it set', async () => {
  const without = ['plain', 'from $5 to $10', '$500M-$1B', 'US$ 4', '```js\nmath\n```']
  for (const text of without) { await formulasReadyBlock(text); expect(hasFormulaBlock(text), text).toBe(false) }
  expect(formulaPluginsBlock()).toEqual([])

  const withOne = ['where $k_B$ is', 'so $$x + 1$$ holds', '$$\nx + 1\n$$', '```math\nx^2\n```', '~~~math\nx^2\n~~~', '| $x^2$ | $5 |\n|---|---|', 'costs $5, and $T$ is in Kelvin', 'a \\$ and $a_1$', '> $PE = mgh$']
  await formulasReadyBlock(withOne[0])
  for (const text of withOne) {
    expect(isSet(text), text).toBe(true)
    expect(hasFormulaBlock(text), text).toBe(true)
  }
  for (const text of without) expect(isSet(text), text).toBe(false)
})
