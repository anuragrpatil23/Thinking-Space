import { describe, expect, it } from 'vitest'
import { locateReadingQuoteBlock, readingQuoteContextBlock } from '@/services/lego_blocks/units/readingTextAnchorBlock'

const text = 'The cat sat. Later the cat sat on the mat. In the end the cat sat down.'

describe('readingTextAnchorBlock', () => {
  it('uses the offsets when the words are still there', () => {
    const start = text.indexOf('the cat sat on')
    expect(locateReadingQuoteBlock(text, { quote: 'the cat sat on', start, end: start + 14 })).toEqual({ start, end: start + 14 })
  })

  it('finds the quote again after the text before it changed', () => {
    const start = text.indexOf('on the mat')
    const anchor = { quote: 'on the mat', start, end: start + 10, ...readingQuoteContextBlock(text, start, start + 10) }
    const edited = `A new opening paragraph. ${text}`
    const found = locateReadingQuoteBlock(edited, anchor)
    expect(found && edited.slice(found.start, found.end)).toBe('on the mat')
  })

  it('tells two occurrences of the same words apart by what surrounds them', () => {
    const third = text.lastIndexOf('the cat sat')
    const anchor = { quote: 'the cat sat', start: third, end: third + 11, ...readingQuoteContextBlock(text, third, third + 11) }
    const edited = `Preface. ${text}`
    const found = locateReadingQuoteBlock(edited, anchor)
    expect(found?.start).toBe(edited.lastIndexOf('the cat sat'))
  })

  it('falls back to the nearest occurrence when there is no context', () => {
    const second = text.indexOf('the cat sat')
    expect(locateReadingQuoteBlock(text, { quote: 'the cat sat', start: second + 3, end: second + 14 })?.start).toBe(second)
  })

  it('is null when the words are gone', () => {
    expect(locateReadingQuoteBlock(text, { quote: 'the dog barked', start: 4, end: 18 })).toBeNull()
    expect(locateReadingQuoteBlock(text, { quote: '' })).toBeNull()
  })
})
