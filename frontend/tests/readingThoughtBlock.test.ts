import { describe, expect, it } from 'vitest'
import {
  readingThoughtBodyBlock,
  readingThoughtFilenameBlock,
  readingThoughtTitleBlock,
} from '@/services/lego_blocks/units/readingThoughtBlock'
import type { ReadingMarkBlock } from '@/services/lego_blocks/units/readingMarkBlock'

const source = { id: 'pdf-abc', kind: 'pdf' as const, path: 'Books/Franklin.pdf', title: 'Franklin' }
const mark: ReadingMarkBlock = {
  kind: 'text', at: 1, upd: 1, del: 0, color: 'yellow', loc: { page: 188 },
  quote: 'He also worked with Polly to come up with what was essentially a correspondence course.',
  note: 'Teaching by letter.',
}

describe('readingThoughtBlock', () => {
  it('titles the note with the first words of the passage', () => {
    expect(readingThoughtTitleBlock(mark, source)).toBe('He also worked with Polly to come up…')
    expect(readingThoughtTitleBlock({ ...mark, quote: 'Short one.' }, source)).toBe('Short one')
    expect(readingThoughtTitleBlock({ ...mark, quote: '', note: '' }, source)).toBe('Note on Franklin')
  })

  it('names the file by day and passage, and steps aside when taken', () => {
    const day = new Date(2026, 11, 4)
    expect(readingThoughtFilenameBlock(mark, day)).toBe('2026-12-04-he-also-worked-with-polly.md')
    expect(readingThoughtFilenameBlock(mark, day, 1)).toBe('2026-12-04-he-also-worked-with-polly-2.md')
  })

  it('quotes the passage, links the source and keeps the reader’s note', () => {
    expect(readingThoughtBodyBlock(mark, source)).toBe([
      '> He also worked with Polly to come up with what was essentially a correspondence course.',
      '',
      '— [[Books/Franklin.pdf|Franklin]], page 188',
      '',
      'Teaching by letter.',
      '',
    ].join('\n'))
  })

  it('quotes every line of a passage that runs across paragraphs', () => {
    expect(readingThoughtBodyBlock({ ...mark, quote: 'one\ntwo', note: undefined }, source).startsWith('> one\n> two\n')).toBe(true)
  })
})
