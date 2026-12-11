import { describe, expect, it } from 'vitest'
import { linkPreviewExcerptBlock, plainInlineMarkdownBlock } from '../src/services/lego_blocks/units/linkPreviewExcerptBlock'

describe('linkPreviewExcerptBlock', () => {
  it('takes the first heading as title and the prose after it', () => {
    const body = '# Sub-goal\n\nIt is done when its **table** is filled.\n\n## Why\n\n- See [the experiment](../experiment.md).\n'
    expect(linkPreviewExcerptBlock('a/sub-goal.md', body)).toEqual({
      title: 'Sub-goal',
      excerpt: 'It is done when its table is filled. See the experiment.',
    })
  })

  it('falls back to the file name and skips code, tables and rules', () => {
    const body = '```py\nprint(1)\n```\n| a | b |\n|---|---|\n---\nPlain words.'
    expect(linkPreviewExcerptBlock('notes/my-note.md', body)).toEqual({ title: 'my-note', excerpt: 'Plain words.' })
  })

  it('cuts long prose at a word with an ellipsis', () => {
    const body = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
    const { excerpt } = linkPreviewExcerptBlock('x.md', body, 50)
    expect(excerpt.endsWith('…')).toBe(true)
    expect(excerpt.length).toBeLessThanOrEqual(51)
  })

  it('reduces inline markdown to its words', () => {
    expect(plainInlineMarkdownBlock('[[target|Label]] and [[plain]] `code` _em_ ~~old~~ ![img](x.png)')).toBe('Label and plain code em old')
  })
})
