// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useHoldForMenuBlock } from '../src/components/lego_blocks/hooks/units/useHoldForMenuBlock'

const menu = vi.fn()
const click = vi.fn()
function Inner() {
  return createElement('div', useHoldForMenuBlock(), createElement('button', { id: 'row', onClick: click, onContextMenu: (event: React.MouseEvent) => { event.preventDefault(); menu(event.clientX, event.clientY) } }))
}
function Outer() { return createElement('div', useHoldForMenuBlock(), createElement(Inner)) }

let root: Root
const row = () => document.getElementById('row')!
const send = (type: string, pointerType = 'touch', x = 5) => act(() => {
  row().dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 5 }), { pointerType, isPrimary: true }))
})
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers(); menu.mockClear(); click.mockClear()
  const host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(createElement(Outer)))
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; vi.useRealTimers() })

describe('press and hold opens the menu a right-click does', () => {
  it('opens it once, even inside another such area, and drops the tap that follows', () => {
    send('pointerdown'); wait(600); send('pointerup'); send('click')
    expect(menu).toHaveBeenCalledTimes(1)
    expect(menu).toHaveBeenCalledWith(5, 5)
    expect(click).not.toHaveBeenCalled()
    send('pointerdown'); send('pointerup'); send('click')
    expect(click).toHaveBeenCalledTimes(1)
  })
  it('does nothing for a scroll, a short tap or a mouse', () => {
    send('pointerdown'); send('pointermove', 'touch', 40); wait(600); send('pointerup')
    send('pointerdown'); wait(200); send('pointerup'); wait(600)
    send('pointerdown', 'mouse'); wait(600)
    expect(menu).not.toHaveBeenCalled()
  })
})
