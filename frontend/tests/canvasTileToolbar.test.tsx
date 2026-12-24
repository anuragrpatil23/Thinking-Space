// @vitest-environment jsdom
// The toolbar over a card on Home's canvas: which buttons each kind of card has, and what they do.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import CanvasTileToolbarBlock from '@/components/lego_blocks/units/CanvasTileToolbarBlock'

vi.mock('@/components/lego_blocks/units/UIThemeBlock', () => ({ useUIThemeBlock: () => ({ resolvedColorMode: 'dark' }) }))

afterEach(cleanup)

const place = { x: 100, y: 50, w: 280, h: 280, locked: false }
const postIt: CanvasTile = { ...place, id: 'p', type: 'post-it', text: 'Water the plants', color: 'yellow' }
const note: CanvasTile = { ...place, id: 'n', type: 'note', filePath: 'notes/plants.md' }
const web: CanvasTile = { ...place, id: 'w', type: 'web-widget', siteId: 's', region: { x: 0, y: 0, w: 9, h: 9 }, pageWidth: 900, refreshSec: 60 }
const widget: CanvasTile = { ...place, id: 'g', type: 'widget', widgetId: 'latest', name: 'Latest' }

function show(first: CanvasTile) {
  const calls = {
    onMove: vi.fn(), onSetColor: vi.fn(), onSetFontSize: vi.fn(), onSetTextColor: vi.fn(), onDuplicate: vi.fn(), onRemove: vi.fn(),
    onOpenInPage: vi.fn(), onSaveToVault: vi.fn(), onNoteAction: vi.fn(), onRefreshWidget: vi.fn(), onSetWidgetRefreshSec: vi.fn(),
  }
  const bar = (tile: CanvasTile) => (
    <CanvasTileToolbarBlock tile={tile} screenX={0} screenY={0} scale={2} noteActions={[{ key: 'task', label: 'Make a task', icon: () => null }]} {...calls} />
  )
  const { rerender } = render(bar(first))
  return { calls, choose: (tile: CanvasTile) => rerender(bar(tile)) }
}
const titles = () => screen.getAllByRole('button').map(button => button.title)
const sizeField = () => screen.getByPlaceholderText<HTMLInputElement>('px')

describe('the toolbar over a card', () => {
  it('has the buttons of the kind of card it is for', () => {
    const { choose } = show(postIt)
    const sizes = ['Text S', 'Text M', 'Text L']
    const always = ['Details', 'Duplicate', 'Delete']
    expect(titles()).toEqual(['Drag to move', 'Color', ...sizes, 'Save to your folder', 'Make a task', ...always])
    choose({ ...postIt, text: '  ' })
    expect(titles()).toEqual(['Drag to move', 'Color', ...sizes, ...always])
    choose(note)
    expect(titles()).toEqual(['Drag to move', ...sizes, 'Open in page', ...always])
    choose(web)
    expect(titles()).toEqual(['Drag to move', 'Refresh widget now', 'Auto-refresh interval', ...always])
    choose(widget)
    expect(titles()).toEqual(['Drag to move', ...always])
  })

  it('moves the card by the distance on the board, until the button is let go', () => {
    const { calls } = show(postIt)
    const handle = screen.getByTitle('Drag to move')
    fireEvent(handle, new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }))
    expect(handle.getAttribute('aria-pressed')).toBe('true')
    fireEvent(document, new MouseEvent('pointermove', { clientX: 50, clientY: 30 }))
    expect(calls.onMove).toHaveBeenLastCalledWith('p', 120, 60)
    fireEvent(document, new MouseEvent('pointerup'))
    fireEvent(document, new MouseEvent('pointermove', { clientX: 90, clientY: 90 }))
    expect(calls.onMove).toHaveBeenCalledTimes(1)
    expect(handle.getAttribute('aria-pressed')).toBe('false')
  })

  it('colours the card and its words, and stays open when another card is chosen', () => {
    const { calls, choose } = show(postIt)
    fireEvent.click(screen.getByTitle('Color'))
    fireEvent.click(screen.getByLabelText('Card color yellow'))
    fireEvent.click(screen.getByLabelText('Text color yellow'))
    fireEvent.click(screen.getByLabelText('Default text color'))
    expect(calls.onSetColor).toHaveBeenCalledWith('p', 'yellow')
    expect(calls.onSetTextColor.mock.calls).toEqual([['p', 'yellow'], ['p', undefined]])
    choose(note)
    expect(screen.queryByLabelText('Card color yellow')).toBeNull()
    choose({ ...postIt, id: 'p2' })
    fireEvent.click(screen.getByLabelText('Card color yellow'))
    expect(calls.onSetColor).toHaveBeenLastCalledWith('p2', 'yellow')
  })

  it('takes a typed size within bounds at once, and settles any other when the field is left', () => {
    const { calls, choose } = show(note)
    fireEvent.click(screen.getByTitle('Text L'))
    fireEvent.change(sizeField(), { target: { value: '20' } })
    expect(calls.onSetFontSize.mock.calls).toEqual([['n', 'l'], ['n', 20]])
    fireEvent.change(sizeField(), { target: { value: '200' } })
    expect(calls.onSetFontSize).toHaveBeenCalledTimes(2)
    fireEvent.blur(sizeField())
    expect(calls.onSetFontSize).toHaveBeenLastCalledWith('n', 96)
    expect(sizeField().value).toBe('96')
    choose({ ...note, fontSize: 15 })
    expect(sizeField().value).toBe('15')
    choose({ ...note, fontSize: 's' })
    expect(sizeField().value).toBe('')
    fireEvent.blur(sizeField())
    expect(calls.onSetFontSize).toHaveBeenCalledTimes(3)
  })

  it('sets how often a web card loads again, and closes the list', () => {
    const { calls } = show(web)
    fireEvent.click(screen.getByTitle('Refresh widget now'))
    expect(calls.onRefreshWidget).toHaveBeenCalledWith('w')
    const interval = screen.getByTitle('Auto-refresh interval')
    expect(interval.textContent).toBe('1m')
    fireEvent.click(interval)
    fireEvent.click(screen.getByText('Off'))
    expect(calls.onSetWidgetRefreshSec).toHaveBeenCalledWith('w', undefined)
    expect(screen.queryByText('15m')).toBeNull()
  })

  it('says what the card is and where it is kept, and does what each button says', () => {
    const { calls, choose } = show(postIt)
    fireEvent.click(screen.getByTitle('Details'))
    expect(screen.getByText('Post-it')).toBeTruthy()
    expect(screen.getAllByText('Unknown')).toHaveLength(2)
    for (const title of ['Save to your folder', 'Make a task', 'Duplicate', 'Delete']) fireEvent.click(screen.getByTitle(title))
    expect(calls.onSaveToVault).toHaveBeenCalledWith('p')
    expect(calls.onNoteAction).toHaveBeenCalledWith('p', 'task')
    expect(calls.onDuplicate).toHaveBeenCalledWith('p')
    expect(calls.onRemove).toHaveBeenCalledWith('p')
    choose(note)
    expect(screen.getByText('notes/plants.md')).toBeTruthy()
    fireEvent.click(screen.getByTitle('Open in page'))
    expect(calls.onOpenInPage).toHaveBeenCalledWith('notes/plants.md')
  })
})
