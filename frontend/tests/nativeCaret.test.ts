// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { caretIsKnownBlock } from '@/components/lego_blocks/units/caretPlaceBlock'
import { CARET_LOOK_BLOCK, EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK } from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { drawCaretBlock } from '@/components/lego_blocks/units/nativeCaretBlock'
import { startNativeCaretBlock } from '@/components/lego_blocks/units/nativeCaretStartBlock'

// Where the caret stands is looked at in a browser: `npm run look -- caret-place`. Here: when it is ours, and that it goes.

const DRAWN = 'data-ltm-caret'
const field = (html: string) => {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLInputElement
}
/** jsdom lays nothing out: each letter is 8 wide and 17 high. */
const letters = () => {
  Range.prototype.getClientRects = function () { return [{ left: this.startOffset * 8, top: 0, height: 17 }] as unknown as DOMRectList }
}

beforeEach(() => { vi.useFakeTimers(); letters() })
afterEach(() => {
  drawCaretBlock(null)
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const PLAIN = '<input data-caret value="tide" style="width:200px;height:20px;direction:ltr;writing-mode:horizontal-tb;background-image:none">'

describe('whose caret it is', () => {
  it('is ours only in a field of the kit that says where its caret is', () => {
    expect(caretIsKnownBlock(field('<input data-caret>'))).toBe(true)
    expect(caretIsKnownBlock(field('<input data-caret type="search">'))).toBe(true)
    expect(caretIsKnownBlock(field('<textarea data-caret></textarea>'))).toBe(true)
    for (const type of ['number', 'date', 'email', 'password', 'checkbox']) expect(caretIsKnownBlock(field(`<input data-caret type="${type}">`)), type).toBe(false)
    expect(caretIsKnownBlock(field('<input>'))).toBe(false)
  })

  it('is the browser’s on a touch screen and in another browser', async () => {
    const asked = vi.spyOn(window, 'requestAnimationFrame')
    const look = (agent: string, pointer: string) => {
      vi.stubGlobal('navigator', { userAgent: agent })
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === `(pointer: ${pointer})` }))
    }
    const stop = startNativeCaretBlock()
    for (const [agent, pointer, times] of [['Safari/605', 'fine', 0], ['Chrome/148 Safari', 'coarse', 0], ['Chrome/148 Safari', 'fine', 1]] as const) {
      asked.mockClear()
      look(agent, pointer)
      field(PLAIN).focus()
      await vi.dynamicImportSettled()
      expect(asked, `${agent} ${pointer}`).toHaveBeenCalledTimes(times)
    }
    stop()
  })
})

describe('while it is ours', () => {
  const drawn = () => {
    const input = field(PLAIN)
    input.focus()
    input.setSelectionRange(2, 2)
    drawCaretBlock(input)
    return input
  }

  it('stands still at first, then glides, and blinks', () => {
    const input = drawn()
    expect(input.getAttribute(DRAWN)).toBe('still')
    expect(input.style.getPropertyValue('--ltm-caret-x')).toBe(`${16 - CARET_LOOK_BLOCK.beforePx}px`)
    input.setSelectionRange(3, 3)
    document.dispatchEvent(new Event('selectionchange'))
    expect(input.getAttribute(DRAWN)).toBe('glide')
    vi.advanceTimersByTime(CARET_LOOK_BLOCK.blinkMs / 2)
    expect(input.hasAttribute('data-ltm-caret-off')).toBe(true)
  })

  it('gives the browser’s back for a selection and an input method', () => {
    const input = drawn()
    input.setSelectionRange(0, 3)
    document.dispatchEvent(new Event('selectionchange'))
    expect(input.hasAttribute(DRAWN)).toBe(false)
    input.setSelectionRange(3, 3)
    document.dispatchEvent(new Event('selectionchange'))
    expect(input.hasAttribute(DRAWN)).toBe(true)
    input.dispatchEvent(new Event('compositionstart'))
    document.dispatchEvent(new Event('selectionchange'))
    expect(input.hasAttribute(DRAWN)).toBe(false)
    input.dispatchEvent(new Event('compositionend'))
    expect(input.hasAttribute(DRAWN)).toBe(true)
  })

  it('leaves nothing behind, and no timer, when the keyboard goes or the field does', () => {
    vi.clearAllTimers()
    const input = drawn()
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    input.blur()
    vi.advanceTimersByTime(100)
    expect([input.hasAttribute(DRAWN), input.style.cssText.includes('--ltm-caret'), document.body.children.length, vi.getTimerCount()]).toEqual([false, false, 1, 0])
    drawn().remove()
    vi.advanceTimersByTime(CARET_LOOK_BLOCK.blinkMs)
    expect([document.body.children.length, vi.getTimerCount()]).toEqual([0, 0])
  })

  it('has the look and the pace of the editors’ caret, from one place', () => {
    drawn()
    const rules = document.getElementById('ltm-caret-rules')!.textContent!
    const editors = EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK['.cm-cursor, .cm-dropCursor']
    expect(editors.transition).toContain(`left ${CARET_LOOK_BLOCK.acrossMs}ms`)
    expect(rules).toContain(`background-position-x ${CARET_LOOK_BLOCK.acrossMs}ms ${CARET_LOOK_BLOCK.ease}`)
    expect(rules).toContain(editors.borderLeftWidth)
    expect(rules).toContain(editors.borderLeftColor)
  })
})
