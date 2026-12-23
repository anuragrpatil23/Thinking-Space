// @vitest-environment jsdom
// A list and what is read beside it (ListAndReadingBlock): the line between them is the person's to drag, and the keys go through the rows.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ListAndReadingBlock, ReadingListRowBlock } from '@/components/kit/UIKit'

let host: HTMLDivElement
let root: Root
let wide = 1200

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => wide)
  // The list is as wide as it was told to be: nothing holds it narrower here.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return parseInt(this.style.width) || 0 })
  Element.prototype.setPointerCapture = () => {}
  localStorage.clear()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); wide = 1200; vi.restoreAllMocks(); vi.unstubAllGlobals() })

const show = () => act(async () => root.render(
  <ListAndReadingBlock title="Ideas" list={<p>rows</p>} isReading={false} onBack={() => {}}>words</ListAndReadingBlock>,
))
const pane = () => host.querySelector<HTMLElement>('[data-resizable-pane]')
const edge = () => host.querySelector<HTMLElement>('[role="separator"]')
const point = (type: string, clientX: number) => act(async () => { edge()!.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX })) })
const drag = async (to: number) => { await point('pointerdown', 336); await point('pointermove', to); await point('pointerup', to) }

test('dragged to the right the list grows, and it is as wide the next time', async () => {
  await show()
  expect(pane()!.style.width).toBe('336px')
  await drag(500)
  expect(pane()!.style.width).toBe('500px')
  act(() => root.unmount())
  root = createRoot(host)
  await show()
  expect(pane()!.style.width).toBe('500px')
})

test('it stays readable, and a double-click gives the usual width back', async () => {
  await show()
  await drag(20)
  expect(pane()!.style.width).toBe('240px')
  await point('dblclick', 240)
  expect(pane()!.style.width).toBe('336px')
})

test('where there is room for the list alone there is nothing to drag', async () => {
  wide = 500
  await show()
  expect(host.textContent).toContain('rows')
  expect(edge()).toBe(null)
})

test('Tab stops at the list once, at the row the keys are on', async () => {
  const names = ['one', 'two', 'three']
  const draw = (picked: string | null) => act(async () => root.render(
    <ListAndReadingBlock title="Ideas" list={names.map(name => <ReadingListRowBlock key={name} title={name} isPicked={name === picked} onClick={() => void draw(name)} />)} isReading={false} onBack={() => {}}>words</ListAndReadingBlock>,
  ))
  const rows = () => [...host.querySelectorAll<HTMLElement>('[data-reading-row]')]
  const stops = () => rows().filter(row => row.tabIndex === 0).map(row => row.textContent)
  await draw(null)
  expect(stops()).toEqual(['one'])
  await draw('two')
  expect(stops()).toEqual(['two'])
  await act(async () => { rows()[1].focus(); rows()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) })
  expect(document.activeElement).toBe(rows()[2])
  expect(rows()[2].getAttribute('aria-current')).toBe('true')
  expect(stops()).toEqual(['three'])
})
