// @vitest-environment jsdom
// A notebook that stays open behind another tab of the app leaves the keys and the clock alone, and
// writing by hand goes on with a palm on the glass.
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMemorizingTimeBlock } from '@/components/lego_blocks/hooks/shared/useMemorizingTimeBlock'
import { useNotebookPagesBlock } from '@/components/lego_blocks/hooks/shared/useNotebookPagesBlock'
import { usePageTurnBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookPagesBlock'
import InkOverlayBlock from '@/components/lego_blocks/integrations/InkOverlayBlock'

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.replaceChildren() })

it('the arrows move the cursor in a field, and turn no page of a notebook nobody sees', () => {
  const { result, rerender } = renderHook(({ showing }) => usePageTurnBlock('a.md', 3, showing), { initialProps: { showing: true } })
  const field = document.body.appendChild(document.createElement('input'))
  const press = (on: Element) => { let went = true; act(() => { went = fireEvent.keyDown(on, { key: 'ArrowRight' }) }); return went }
  expect([press(field), result.current.pageIndex]).toEqual([true, 0])
  expect([press(document.body), result.current.pageIndex]).toEqual([false, 1])
  rerender({ showing: false })
  expect([press(document.body), result.current.pageIndex]).toEqual([true, 1])
})

it('the time behind another tab is not written down as memorizing', async () => {
  vi.useFakeTimers()
  const change = vi.fn(async () => {})
  const open = (showing: boolean) => renderHook((props) => useMemorizingTimeBlock({ path: 'a.md', content: 'x', change: change as never, ...props }), { initialProps: { showing } })
  const minutes = (n: number) => act(() => { vi.advanceTimersByTime(n * 60_000) })
  const first = open(true)
  minutes(4)
  first.rerender({ showing: false })
  minutes(60)
  first.rerender({ showing: true })
  minutes(4)
  first.unmount()
  await act(async () => {})
  expect(change).not.toHaveBeenCalled()
  const second = open(true)
  minutes(11)
  second.unmount()
  await act(async () => {})
  expect(change).toHaveBeenCalledTimes(1)
})

it('a link from the notebook "Course" to a note in "Course 2" opens that note, not a page', () => {
  const onOpenFile = vi.fn()
  const { result } = renderHook(() => useNotebookPagesBlock({ folderPath: 'Course', entries: [], fileEntries: [], onOpenFile }))
  act(() => result.current.handleDocumentOpenPath('Course 2/a.md'))
  expect(onOpenFile).toHaveBeenCalledWith('Course 2/a.md')
  act(() => result.current.handleDocumentOpenPath('Course/a.md'))
  expect(result.current.displayPath).toBe('Course/a.md')
})

it.each([['after', ['pen', 'touch']], ['before', ['touch', 'pen']]])('a stroke of the Pencil is kept when the palm comes down %s it', (_when, order) => {
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  HTMLElement.prototype.setPointerCapture = () => {}
  const commit = vi.fn()
  const { container } = render(<InkOverlayBlock enabled renderableStrokes={[]} onStrokeCommit={commit}
    hitTestBlock={() => ({ blockIndex: 0, blockRect: { left: 0, top: 0, width: 500, height: 500 } })} />)
  const sheet = container.firstElementChild!
  const at = (type: string, pointerType: string, x: number) => act(() => {
    const event = Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10 }), { pointerType, pointerId: pointerType === 'pen' ? 1 : 2, pressure: 0.5 })
    sheet.dispatchEvent(event)
  })
  for (const each of order) at('pointerdown', each, each === 'pen' ? 10 : 400)
  at('pointermove', 'touch', 401)
  for (const x of [20, 30, 40]) at('pointermove', 'pen', x)
  at('pointerup', 'pen', 40)
  at('pointerup', 'touch', 401)
  expect(commit).toHaveBeenCalledTimes(1)
  expect(commit.mock.calls[0][0]).toMatchObject({ x: 10, width: 30 })
})
