// @vitest-environment jsdom
// A canvas without the pointer: a card is a stop for Tab, and its keys pick, move and size it.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { canvasTileStopBlock, useCanvasKeysBlock } from '@/components/lego_blocks/hooks/shared/useCanvasKeysBlock'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

const place = { x: 100, y: 50, w: 280, h: 200, locked: false }
const tiles: CanvasTile[] = [
  { ...place, id: 'p', type: 'post-it', text: 'Water the plants\nand the plum', color: 'yellow' },
  { ...place, id: 'n', type: 'note', filePath: 'notes/The wet bed.md' },
]
const calls = { focusTile: vi.fn(), moveTile: vi.fn(), resizeTile: vi.fn() }
const centerOnWorld = vi.fn()

function Canvas({ picked = null }: { picked?: string | null }) {
  const containerRef = useRef<HTMLDivElement>(null)
  useCanvasKeysBlock({ containerRef, board: { tiles, focusedId: picked, ...calls }, screenToWorld: (x, y) => ({ x: x * 2, y: y * 2 }), centerOnWorld })
  return (
    <div ref={containerRef}>
      {tiles.map(tile => <div key={tile.id} {...canvasTileStopBlock(tile)}><textarea aria-label={`In ${tile.id}`} /></div>)}
      {picked && <div data-canvas-toolbar><button type="button" data-canvas-move>Move</button></div>}
    </div>
  )
}
const drawn = () => act(async () => { await new Promise(done => requestAnimationFrame(done)) })

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn()
  document.documentElement.setAttribute('data-keyboard-nav', '')
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); document.documentElement.removeAttribute('data-keyboard-nav') })

it('says what a card is, moves it with the arrows, and sizes it with Shift', () => {
  render(<Canvas />)
  const card = screen.getByRole('group', { name: 'Post-it: Water the plants' })
  expect(card.tabIndex).toBe(0)
  expect(screen.getByRole('group', { name: 'Note: The wet bed' })).toBeTruthy()
  fireEvent.keyDown(card, { key: 'ArrowRight' })
  expect(calls.moveTile).toHaveBeenCalledWith('p', 120, 50)
  fireEvent.keyDown(card, { key: 'ArrowDown', shiftKey: true })
  expect(calls.resizeTile).toHaveBeenCalledWith('p', 280, 220)
})

it('leaves the keys of what lies in a card alone, and those of somebody who came with the pointer', () => {
  render(<Canvas />)
  fireEvent.keyDown(screen.getByLabelText('In p'), { key: 'ArrowRight' })
  document.documentElement.removeAttribute('data-keyboard-nav')
  fireEvent.keyDown(screen.getByRole('group', { name: 'Note: The wet bed' }), { key: 'ArrowRight' })
  expect(calls.moveTile).not.toHaveBeenCalled()
})

it('Enter picks a card and goes to its toolbar, whose arrows move it; Escape comes back', async () => {
  const { rerender } = render(<Canvas />)
  const card = screen.getByRole('group', { name: 'Note: The wet bed' })
  fireEvent.keyDown(card, { key: 'Enter' })
  expect(calls.focusTile).toHaveBeenCalledWith('n')
  rerender(<Canvas picked="n" />)
  await drawn()
  const handle = screen.getByText('Move')
  expect(document.activeElement).toBe(handle)
  fireEvent.keyDown(handle, { key: 'ArrowUp' })
  expect(calls.moveTile).toHaveBeenCalledWith('n', 100, 30)
  fireEvent.keyDown(handle, { key: 'Escape' })
  rerender(<Canvas />)
  await drawn()
  expect(document.activeElement).toBe(card)
})

it('Option-F10 goes from the words of a post-it to its toolbar', () => {
  render(<Canvas picked="p" />)
  fireEvent.keyDown(screen.getByLabelText('In p'), { key: 'F10', altKey: true })
  expect(document.activeElement).toBe(screen.getByText('Move'))
})

it('brings into sight what Tab reached out of it', () => {
  render(<Canvas />)
  const card = screen.getByRole('group', { name: 'Post-it: Water the plants' })
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ left: 900, top: 0, right: 1180, bottom: 200, width: 280, height: 200 } as DOMRect)
  act(() => card.focus())
  expect(centerOnWorld).toHaveBeenCalledWith(2080, 200)
})
