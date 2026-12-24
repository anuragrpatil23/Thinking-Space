// @vitest-environment jsdom
// New Note takes typing the moment it opens, and never takes it from somewhere else.
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { useTypingOnOpenBlock } from '@/components/lego_blocks/hooks/shared/useTypingOnOpenBlock'

const focus = vi.fn()
let page: ReturnType<typeof useTypingOnOpenBlock<{ focus: typeof focus }>>

function Page({ ready, enabled }: { ready: boolean; enabled: boolean }) {
  page = useTypingOnOpenBlock({ ready, enabled })
  ;(page.editorRef as { current: unknown }).current = { focus }
  return null
}
const at = (over: { active?: boolean; ready?: boolean; enabled?: boolean } = {}) => (
  <RouteActivityProviderBlock active={over.active ?? true}>
    <Page ready={over.ready ?? true} enabled={over.enabled ?? true} />
  </RouteActivityProviderBlock>
)

describe('useTypingOnOpenBlock', () => {
  beforeEach(() => { focus.mockClear(); vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 0 }) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.body.replaceChildren() })

  it('takes it as soon as the editor is there, and puts the caret after the note once that is read', () => {
    const { rerender } = render(at({ ready: false }))
    expect(focus).not.toHaveBeenCalled()
    act(() => page.onEditorReady())
    expect(focus).toHaveBeenCalledTimes(1)
    rerender(at())
    expect(focus).toHaveBeenCalledTimes(2)
  })

  it('takes it once a visit, again on the way back, and when asked', () => {
    const { rerender } = render(at())
    act(() => page.onEditorReady())
    rerender(at())
    expect(focus).toHaveBeenCalledTimes(1)
    rerender(at({ active: false }))
    expect(focus).toHaveBeenCalledTimes(1)
    rerender(at())
    expect(focus).toHaveBeenCalledTimes(2)
    act(() => page.takeTyping())
    expect(focus).toHaveBeenCalledTimes(3)
  })

  it('leaves the focus with a field someone went to meanwhile, and does nothing on a phone', () => {
    const field = document.body.appendChild(document.createElement('input'))
    field.focus()
    render(at())
    act(() => page.onEditorReady())
    cleanup()
    field.remove()
    render(at({ enabled: false }))
    act(() => page.onEditorReady())
    expect(focus).not.toHaveBeenCalled()
  })

  it('gives it on a phone when a note was asked for, once the page is shown', () => {
    const { rerender } = render(at({ active: false, enabled: false }))
    act(() => page.onEditorReady())
    act(() => page.takeTyping())
    expect(focus).not.toHaveBeenCalled()
    rerender(at({ enabled: false }))
    expect(focus).toHaveBeenCalledTimes(1)
    rerender(at({ active: false, enabled: false }))
    rerender(at({ enabled: false }))
    expect(focus).toHaveBeenCalledTimes(1)
  })

  it('asked again while the editor still has the focus, it lets go and takes it anew: that raises the keyboard', () => {
    const editor = document.body.appendChild(document.createElement('div'))
    editor.setAttribute('contenteditable', 'true')
    editor.tabIndex = 0
    focus.mockImplementation(() => editor.focus())
    const blurred = vi.fn()
    editor.addEventListener('blur', blurred)
    render(at({ enabled: false }))
    act(() => page.onEditorReady())
    act(() => page.takeTyping())
    expect([focus.mock.calls.length, blurred.mock.calls.length]).toEqual([1, 0])
    act(() => page.takeTyping())
    expect([focus.mock.calls.length, blurred.mock.calls.length]).toEqual([2, 1])
    expect(document.activeElement).toBe(editor)
    focus.mockReset()
  })
})
