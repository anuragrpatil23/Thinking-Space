// @vitest-environment jsdom
// Reviewing an AI suggestion in the note: what each decision does to the text, and
// that calling it off gives the text back. And where a click in the read page lands.

import { act, cleanup, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { useInlineDiffReviewBlock } from '@/components/lego_blocks/hooks/shared/useInlineDiffReviewBlock'
import { placeOfCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'
import type { InlineTextDiffSessionBlock } from '@/services/lego_blocks/units/inlineTextDiffBlock'

const ORIGINAL = 'one\ntwo\nthree\nfour\nfive'
const SUGGESTED = 'ONE\ntwo\nthree\nfour\nFIVE'

function review(start = ORIGINAL) {
  return renderHook(() => {
    const [value, setValue] = useState(start)
    const [session, setSession] = useState<InlineTextDiffSessionBlock | null>(null)
    return { value, review: useInlineDiffReviewBlock({ session, setSession, value, onChange: setValue, editorViewRef: { current: null } }) }
  }).result
}

/** Presses a button of the nth box in the text. */
function press(result: ReturnType<typeof review>, box: number, label: string) {
  const boxes: HTMLElement[] = []
  result.current.review.decorations!.between(0, 1e6, (_from, _to, { spec }) => {
    if (spec.widget) boxes.push(spec.widget.toDOM())
  })
  const button = [...boxes[box].querySelectorAll('button')].find(({ textContent }) => textContent === label)!
  act(() => button.click())
}

afterEach(cleanup)

describe('a suggestion reviewed in the text', () => {
  it('changes nothing until a part is accepted', () => {
    const result = review()
    act(() => result.current.review.start(ORIGINAL, SUGGESTED))
    expect(result.current.value).toBe(ORIGINAL)
    expect(result.current.review.render!.summary.pending).toBe(2)
    press(result, 0, 'Accept')
    expect(result.current.value).toBe('ONE\ntwo\nthree\nfour\nfive')
    press(result, 0, 'Reset')
    expect(result.current.value).toBe(ORIGINAL)
  })

  it('accepts all, and the rest without what was rejected', () => {
    const result = review()
    act(() => result.current.review.start(ORIGINAL, SUGGESTED))
    act(() => result.current.review.acceptAll())
    expect(result.current.value).toBe(SUGGESTED)
    press(result, 0, 'Reset')
    press(result, 0, 'Reject')
    act(() => result.current.review.acceptRest())
    expect(result.current.value).toBe('one\ntwo\nthree\nfour\nFIVE')
    expect(result.current.review.render).toBeNull()
  })

  it('gives the text back when it is called off', () => {
    const result = review()
    act(() => result.current.review.start(ORIGINAL, SUGGESTED))
    act(() => result.current.review.acceptAll())
    act(() => result.current.review.cancel())
    expect(result.current.value).toBe(ORIGINAL)
    expect(result.current.review.decorations).toBeNull()
  })

  it('does not begin when nothing differs', () => {
    const result = review()
    act(() => result.current.review.start(ORIGINAL, ORIGINAL))
    expect(result.current.review.render).toBeNull()
  })
})

describe('placeOfCursorHintBlock', () => {
  const source = '# Beans\n\nPlant them **in May**, not before.'
  it('finds the words after the click, or their beginning', () => {
    expect(placeOfCursorHintBlock(source, { before: '', after: ' not before.' })).toBe(source.indexOf('not before'))
    expect(placeOfCursorHintBlock(source, { before: '', after: 'not before. And more words' })).toBe(source.indexOf('not before'))
  })
  it('else goes behind the words before it', () => {
    expect(placeOfCursorHintBlock(source, { before: 'Plant them ', after: 'in May, not' })).toBe(source.indexOf('Plant them') + 10)
  })
  it('gives up on nothing to go by', () => {
    expect(placeOfCursorHintBlock(source, { before: 'a', after: '' })).toBeNull()
  })
})
