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

  it('waits for the note to be read and for the editor, whichever is last', () => {
    const { rerender } = render(at({ ready: false }))
    act(() => page.onEditorReady())
    expect(focus).not.toHaveBeenCalled()
    rerender(at())
    expect(focus).toHaveBeenCalledTimes(1)
    cleanup(); focus.mockClear()
    render(at())
    expect(focus).not.toHaveBeenCalled()
    act(() => page.onEditorReady())
    expect(focus).toHaveBeenCalledTimes(1)
  })

  it('takes it once a visit, again on the way back, and when asked', () => {
    const { rerender } = render(at())
    act(() => page.onEditorReady())
    rerender(at({ ready: false }))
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
})
