// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { useReaderTapControlsBlock } from '@/components/lego_blocks/hooks/shared/useReaderTapControlsBlock'
import { useReaderPageMenuBlock } from '@/components/lego_blocks/hooks/shared/useReaderPageMenuBlock'
import { isNativeChromeImmersedBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'

// A book or PDF opened on the iPhone: the whole page, and a finger's tap for its controls.
beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame'] }) })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

const show = (isBusy = () => false) => renderHook(() => useReaderTapControlsBlock({ on: true, isBusy }))
type Hear = (event: Event) => void
const touch = (hear: Hear, { pointerType = 'touch', to = 0, after = 60, on = document.body as Element } = {}) => act(() => {
  const event = (type: string, x: number, timeStamp: number, more = {}) => ({ type, screenX: x, screenY: 0, timeStamp, target: on, ...more }) as unknown as Event
  hear(event('pointerdown', 0, 1000, { pointerType }))
  hear(event('click', to, 1000 + after))
  vi.advanceTimersByTime(20)
})

it('one tap shows the controls, the next hides them', () => {
  const { result } = show()
  expect(result.current.controlsShown).toBe(false)
  touch(result.current.hear)
  expect(result.current.controlsShown).toBe(true)
  touch(result.current.hear)
  expect(result.current.controlsShown).toBe(false)
})

it('the Pencil, a mouse, a hold, a swipe and a link are no such tap', () => {
  const { result } = show()
  const link = document.body.appendChild(document.createElement('a'))
  for (const other of [{ pointerType: 'pen' }, { pointerType: 'mouse' }, { after: 600 }, { to: 40 }, { on: link }]) touch(result.current.hear, other)
  expect(result.current.controlsShown).toBe(false)
})

it('a tap that opened a mark, or put its bar away, does not also bring the controls', () => {
  let busy = false
  const { result } = show(() => busy)
  act(() => { // it opens: free when the finger comes down, busy once drawn
    result.current.hear({ type: 'pointerdown', pointerType: 'touch', screenX: 0, screenY: 0, timeStamp: 1, target: document.body } as unknown as Event)
    result.current.hear({ type: 'click', screenX: 0, screenY: 0, timeStamp: 50, target: document.body } as unknown as Event)
    busy = true
    vi.advanceTimersByTime(20)
  })
  expect(result.current.controlsShown).toBe(false)
  touch(result.current.hear) // busy when it comes down: it puts the bar away
  expect(result.current.controlsShown).toBe(false)
})

it('opens full, and gives the app its bars back while it is behind another page', () => {
  const { result, rerender, unmount } = renderHook(({ showing }) => useReaderFocusModeBlock({ opensFull: true, showing }), { initialProps: { showing: true } })
  expect(result.current.focusMode).toBe(true)
  expect(isNativeChromeImmersedBlock()).toBe(true)
  rerender({ showing: false })
  expect(isNativeChromeImmersedBlock()).toBe(false)
  rerender({ showing: true })
  act(() => result.current.leaveFocusMode())
  expect(isNativeChromeImmersedBlock()).toBe(false)
  unmount()
})

it('only the iPhone gives the page the whole screen; on the iPad the controls stay in view, as on the Mac', () => {
  const fullPageOn = (onIos: boolean, isPhone: boolean, inSheet = false) => renderHook(() => useReaderPageMenuBlock({
    path: 'Books/a.epub', filename: 'a.epub', entries: [], onIos, isPhone, canClose: true, onClose: () => {}, inSheet, countsAsReading: true,
  })).result.current.fullPage !== undefined
  expect([fullPageOn(true, true), fullPageOn(true, true, true), fullPageOn(true, false), fullPageOn(false, false)]).toEqual([true, false, false, false])
})
