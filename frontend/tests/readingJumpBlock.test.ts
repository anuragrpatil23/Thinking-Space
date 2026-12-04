import { describe, expect, it } from 'vitest'
import { requestReadingJumpBlock, takeReadingJumpBlock } from '@/services/lego_blocks/units/readingJumpBlock'

describe('readingJumpBlock', () => {
  it('is taken once, and only by the document it names', () => {
    requestReadingJumpBlock({ path: 'a.pdf', page: 12 }, 1000)
    expect(takeReadingJumpBlock('b.pdf', 1500)).toBeNull()
    expect(takeReadingJumpBlock('a.pdf', 1500)).toEqual({ path: 'a.pdf', page: 12 })
    expect(takeReadingJumpBlock('a.pdf', 1600)).toBeNull()
  })

  it('goes stale rather than redirecting a reader opened much later', () => {
    requestReadingJumpBlock({ path: 'a.pdf', page: 12 }, 1000)
    expect(takeReadingJumpBlock('a.pdf', 1000 + 60_000)).toBeNull()
  })
})
