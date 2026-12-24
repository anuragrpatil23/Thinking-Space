// @vitest-environment jsdom
// New note touched in the iPad's rail or drawer: the keyboard comes over an empty note only.
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTypeIfEmptyBlock } from '@/components/lego_blocks/hooks/shared/useTypeIfEmptyBlock'
import { askForTypingBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

const takeTyping = vi.fn()
const page = (props: { enabled?: boolean; ready?: boolean; empty?: boolean } = {}) =>
  renderHook(over => useTypeIfEmptyBlock({ enabled: true, ready: true, empty: true, takeTyping, ...props, ...over }), { initialProps: {} as { ready?: boolean; empty?: boolean } })

describe('New note touched', () => {
  afterEach(() => { cleanup(); takeTyping.mockClear() })

  it('an empty note takes typing, each time it is touched, and not when it only opens', () => {
    page()
    expect(takeTyping).not.toHaveBeenCalled()
    askForTypingBlock()
    askForTypingBlock()
    expect(takeTyping).toHaveBeenCalledTimes(2)
  })

  it('a note with something in it is only shown', () => {
    const { rerender } = page({})
    rerender({ empty: false })
    askForTypingBlock()
    rerender({ empty: true })
    expect(takeTyping).not.toHaveBeenCalled()
  })

  it('touched before the page was there, it waits until the note has been read', () => {
    askForTypingBlock()
    const { rerender } = page()
    rerender({ ready: false })
    expect(takeTyping).toHaveBeenCalledTimes(1)
    askForTypingBlock()
    expect(takeTyping).toHaveBeenCalledTimes(1)
    rerender({ ready: true, empty: false })
    expect(takeTyping).toHaveBeenCalledTimes(1)
  })

  it('not on the Mac or the iPhone, which have their own ways', () => {
    page({ enabled: false })
    askForTypingBlock()
    expect(takeTyping).not.toHaveBeenCalled()
  })
})
