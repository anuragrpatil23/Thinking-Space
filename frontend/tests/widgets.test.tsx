// @vitest-environment jsdom
import { Suspense } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_WIDGETS_BLOCK, tabWidgetBlock, type WidgetBlock } from '@/components/lego_blocks/units/widgetsBlock'
import WidgetCardBlock from '@/components/lego_blocks/units/WidgetCardBlock'
import { mergeCanvasTilesBlock } from '@/services/lego_blocks/units/canvasTilesMergeBlock'
import { HOME_SEED_TILES_BLOCK, isUntouchedBoardBlock } from '@/services/lego_blocks/units/homeSeedTilesBlock'
import { isOwnNotePathBlock } from '@/services/lego_blocks/integrations/ownNoteBlock'

afterEach(cleanup)

const card = (id: string, isSeen = true) => (
  <MemoryRouter><WidgetCardBlock widgetId={id} name="Tides" width={300} height={200} isSeen={isSeen} isDark={false} /></MemoryRouter>
)

describe('a widget on the canvas', () => {
  it('that this app does not have says its name', () => {
    render(card('from-a-newer-app'))
    expect(screen.getByText('Tides is not in this app')).toBeTruthy()
  })

  it('of a kind or with fields this app does not know is written back whole', () => {
    const newer = { id: 'a', type: 'widget', widgetId: 'x', name: 'X', options: { deep: [1] }, later: true, x: 0, y: 0, w: 1, h: 1, locked: true } as never
    expect(mergeCanvasTilesBlock({ known: [newer], mine: [newer], disk: [newer] })).toEqual([newer])
  })

  it('loads once it is seen, and one that fails takes nothing with it', async () => {
    const Component = vi.fn(() => { throw new Error('broken') })
    const broken: WidgetBlock = { id: 'broken', name: 'Broken', says: '', size: { w: 1, h: 1 }, minSize: { w: 1, h: 1 }, Component }
    ;(APP_WIDGETS_BLOCK as WidgetBlock[]).push(broken)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { rerender } = render(card('broken', false))
    expect(Component).not.toHaveBeenCalled()
    await act(async () => rerender(card('broken')))
    expect(screen.getByText('Broken could not load')).toBeTruthy()
    ;(APP_WIDGETS_BLOCK as WidgetBlock[]).pop()
  })

  it('of a tab opens that tab, at a place or as it was left', async () => {
    const load = async () => ({ default: ({ openTab }: { openTab: (place?: unknown) => void }) => <><button onClick={() => openTab()}>tab</button><button onClick={() => openTab({ id: 'fern' })}>fern</button></> })
    const widget = tabWidgetBlock({ id: 'plants', label: 'Plants' }, { id: 'today', name: 'Today', says: '', size: { w: 200, h: 150 }, load })
    expect(widget.id).toBe('plants/today')
    const open = vi.fn()
    render(<Suspense><widget.Component width={200} height={150} open={open} /></Suspense>)
    fireEvent.click(await screen.findByText('tab'))
    fireEvent.click(screen.getByText('fern'))
    expect(open.mock.calls).toEqual([['/tab/plants'], [`/tab/plants?${new URLSearchParams({ place: '{"id":"fern"}' })}`]])
  })

  it('is on a new board from the start, and that board still counts as untouched', () => {
    const seeded = HOME_SEED_TILES_BLOCK.filter(tile => tile.type === 'widget')
    expect(seeded.map(tile => tile.type === 'widget' && APP_WIDGETS_BLOCK.some(widget => widget.id === tile.widgetId))).toEqual([true])
    expect(isUntouchedBoardBlock(HOME_SEED_TILES_BLOCK)).toBe(true)
    expect(isUntouchedBoardBlock([{ ...seeded[0], x: 1 }])).toBe(false)
  })
})

describe('Latest notes', () => {
  it('is what somebody writes, not what programs do', () => {
    const own = (path: string) => isOwnNotePathBlock(path, ['Daily/weather'])
    expect(['Tides.md', 'Garden/Seeds.md', 'Work/Template ideas.md', 'Daily/2026-12-24.md'].filter(path => !own(path))).toEqual([])
    expect(['a.pdf', 'Map.excalidraw.md', '.trash/a.md', 'A/.b/c.md', 'ai-activity/ranges/a.md', 'ai-raw/a.md', 'personal-tabs/plants/a.md', 'Templates/Day.md', '_templates/Day.md', 'Daily/weather-1.md'].filter(own)).toEqual([])
  })
})
