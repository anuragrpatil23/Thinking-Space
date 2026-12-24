// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEdgeSwipeOpenBlock, useSwipeAwayBlock } from '@/components/lego_blocks/hooks/shared/useDrawerSwipeBlock'

let host: HTMLDivElement
let root: Root
const onOpen = vi.fn()
const onClose = vi.fn()

function Drawer({ listening }: { listening: boolean }) {
  useEdgeSwipeOpenBlock(listening, onOpen)
  return <aside {...useSwipeAwayBlock(onClose)} />
}

function touch(target: EventTarget, type: string, x: number, y = 100) {
  const event = new Event(type, { bubbles: true })
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] })
  act(() => { target.dispatchEvent(event) })
}

function swipe(target: EventTarget, from: number, to: number, drop = 0) {
  touch(target, 'touchstart', from)
  touch(target, 'touchmove', to, 100 + drop)
  touch(target, 'touchend', to)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onOpen.mockReset()
  onClose.mockReset()
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const show = (listening: boolean) => act(() => root.render(<Drawer listening={listening} />))

describe('a drawer moved by the finger', () => {
  it('opens on a swipe from the left edge, once a swipe', () => {
    show(true)
    touch(document.body, 'touchstart', 5)
    touch(document.body, 'touchmove', 120)
    touch(document.body, 'touchmove', 200)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('stays shut for a swipe from the middle, a mostly downward one, and one begun in a text field', () => {
    show(true)
    swipe(document.body, 200, 400)
    swipe(document.body, 5, 120, 90)
    const field = host.appendChild(document.createElement('input'))
    swipe(field, 5, 120)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('does not listen while it is told not to', () => {
    show(false)
    swipe(document.body, 5, 120)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('goes away on a swipe to the left', () => {
    show(false)
    const drawer = host.querySelector('aside')!
    swipe(drawer, 200, 190)
    expect(onClose).not.toHaveBeenCalled()
    swipe(drawer, 200, 100)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
