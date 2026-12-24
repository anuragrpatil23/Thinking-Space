// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useShellInsetsBlock } from '@/components/lego_blocks/hooks/shared/useShellInsetsBlock'
import { deriveUILayoutStateBlock } from '@/services/lego_blocks/units/uiLayoutBlock'

const phone = (keyboardInset: number) => deriveUILayoutStateBlock({
  viewportWidth: 402, viewportHeight: 874 - keyboardInset, isElectron: false, isCapacitorNative: true, platformName: 'ios', keyboardInset,
  safeAreaInsets: { top: 62, right: 0, bottom: 34, left: 0 },
})
const scrollTo = vi.fn()

beforeEach(() => { scrollTo.mockClear(); window.scrollTo = scrollTo; Element.prototype.scrollIntoView = vi.fn() })
afterEach(() => { document.body.innerHTML = '' })

it('takes back iOS’s push of the window once a dialog stands clear of the keyboard, and leaves a page’s own field alone', () => {
  document.body.innerHTML = '<input id="page"><div role="dialog"><input id="name"></div>'
  const { rerender } = renderHook(({ inset }) => useShellInsetsBlock(phone(inset), true), { initialProps: { inset: 0 } })
  document.getElementById('page')!.focus()
  rerender({ inset: 336 })
  rerender({ inset: 0 })
  expect(scrollTo).not.toHaveBeenCalled()
  document.getElementById('name')!.focus()
  rerender({ inset: 336 })
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
})

it.each(['ts-md-viewer-root', 'ltm-newthought-shell'])('does so for an open note and New note too (%s), and brings the line that is written on into view', (page) => {
  document.body.innerHTML = `<div class="${page}"><div id="text" contenteditable="true" tabindex="0"><p>one</p><p id="last">two</p></div></div>`
  const text = document.getElementById('text')!
  Object.defineProperty(text, 'isContentEditable', { value: true }) // jsdom has none
  const shown: Element[] = []
  Element.prototype.scrollIntoView = function () { shown.push(this) }
  const { rerender } = renderHook(({ inset }) => useShellInsetsBlock(phone(inset), true), { initialProps: { inset: 0 } })
  text.focus()
  document.getSelection()!.collapse(document.getElementById('last')!.firstChild, 3)
  rerender({ inset: 336 })
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
  expect(shown).toEqual([document.getElementById('last')])
})
