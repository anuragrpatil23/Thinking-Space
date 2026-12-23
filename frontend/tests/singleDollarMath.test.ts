import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it, vi } from 'vitest'

vi.mock('katex/dist/katex.min.css', () => ({}))
import { markdownMathRehypePluginsBlock, markdownMathRemarkPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathPluginsBlock'

const html = (text: string) => renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, ...markdownMathRemarkPluginsBlock], rehypePlugins: markdownMathRehypePluginsBlock }, text))
const formulas = (text: string) => html(text).split('class="katex"').length - 1

describe('formulas between single dollars', () => {
  it('sets what is certainly a formula', () => {
    for (const text of ['where $k_B = 1.38 \\times 10^{-23}$ J/K', '$T$ is in Kelvin', 'So $E = mc^2$.', '**$x_1$**', '($2^n$)', '$PE = mgh$', '$\\{a, b\\}_1$']) {
      expect(formulas(text), text).toBe(1)
      expect(html(text).replace(/<annotation[\s\S]*?<\/annotation>/g, ''), text).not.toContain('$')
    }
    expect(formulas('$a_1$ and $b_1$')).toBe(2)
    expect(formulas('| a | b |\n|---|---|\n| $x^2$ | $5 |')).toBe(1)
  })

  it('leaves money and everything uncertain as written', () => {
    for (const text of ['from $5 to $10', '$500M-$1B', '$4.6B (+14% YoY), EPS $3', 'pay $5 for snake_case and more$', '$ x_1 $', '$x_1 $', 'US$x_1$', '$x_1$2', '$5^', 'cost \\$x_1$', '`$x_1$`', '$ab$', '$5 = the price$', 'set $HOME=$PATH', '$x_1\ny$']) {
      expect(formulas(text), text).toBe(0)
    }
    expect(html('from $5 to **$10**')).toBe('<p>from $5 to <strong>$10</strong></p>')
  })

  it('still sets double dollars, alone and in a line', () => {
    expect(formulas('so $$x + 1$$ holds')).toBe(1)
    expect(formulas('$$\nx + 1\n$$')).toBe(1)
  })
})
