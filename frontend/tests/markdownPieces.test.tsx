// A long note is parsed in pieces. What is read must be what parsing it whole gives.
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { describe, expect, it } from 'vitest'

import { markdownPiecesBlock } from '@/services/lego_blocks/units/markdownPiecesBlock'

const html = (text: string) => renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]}>{text}</ReactMarkdown>)
const inPieces = (text: string) => markdownPiecesBlock(text, 1).map(html).join('\n')

const PARTS: Record<string, string> = {
  prose: '# Garden\n\nThe tide turns.\n\n## Beans\n\nSow them.\n\nThen wait.',
  'lists and tasks': '## One\n\n- a\n  - b\n\n    more of b\n\n## Two\n\n1. first\n2. second\n\n- [ ] open\n- [x] done',
  'a comment in code': '## Code\n\n```bash\nls\n\n# not a heading\n\n~~~\n\n# nor this\n```\n\n## After',
  'code in a list': '- step\n\n    ```bash\n    ls\n\n# a heading, for the list ends here\n\n    ```\n\n## After',
  'a longer fence': '````md\n```\n\n# inside\n\n```\n\n# still inside\n````\n\n## After',
  'a fence nobody closes': '## Code\n\n```\nls\n\n# inside\n\n## inside',
  'inline code that opens a line': '``` not a fence ```\n\n## After\n\ntext',
  math: '## Sum\n\n$$\na\n\n# b\n$$\n\n## After\n\n$$x$$\n\n## Last',
  'raw html': '<!-- hidden\n\n# hidden\n\n-->\n\n## After\n\n<pre>\n\n# kept\n\n</pre>\n\n## Last',
  'html that ends at a blank line': '<div>\n# in the html\n</div>\n\n## After',
  'a table and a quote': '| a | b |\n|---|---|\n| 1 | 2 |\n\n## Next\n\n> said\n>\n> # in the quote\n\n## Last',
  'a heading right under text': 'text\n## Close\nmore\n\n## Next',
  'links defined below': '## One\n\nSee [the plan][plan].\n\n## Two\n\n[plan]: https://example.com',
  footnotes: '## One\n\nA claim[^1].\n\n## Two\n\nAnother[^2].\n\n[^1]: Here.\n[^2]: There.',
}

describe('a note parsed in pieces', () => {
  it.each(Object.entries(PARTS))('reads as it does whole: %s', (_, text) => {
    expect(markdownPiecesBlock(text, 1).join('')).toBe(text)
    expect(inPieces(text)).toBe(html(text))
  })

  it('is cut where it can be, no smaller than asked, and always at the same places from the top', () => {
    const text = Array.from({ length: 40 }, (_, i) => `## Part ${i}\n\n${'words '.repeat(20)}\n\n`).join('')
    const pieces = markdownPiecesBlock(text, 500)
    expect(pieces.length).toBeGreaterThan(5)
    for (const piece of pieces.slice(0, -1)) expect(piece.length).toBeGreaterThanOrEqual(500)
    expect(markdownPiecesBlock(`${text}## More\n\nwords`, 500).slice(0, pieces.length - 1)).toEqual(pieces.slice(0, -1))
  })

  it('goes on cutting after a line that only looks like the start of a fence', () => {
    expect(markdownPiecesBlock(PARTS['inline code that opens a line'], 1)).toHaveLength(2)
  })

  it('leaves a short note whole', () => {
    expect(markdownPiecesBlock('# One\n\n# Two')).toEqual(['# One\n\n# Two'])
  })
})
