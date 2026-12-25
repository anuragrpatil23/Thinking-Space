// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { BookOpen } from 'lucide-react'
import { useLayoutEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/lego_blocks/integrations/dbBlock', () => ({ onCacheTablesWrittenBlock: () => () => {} }))

import ReadingFoundViewBlock from '@/components/lego_blocks/units/ReadingFoundViewBlock'
import { readingViewsInBlock, type ReadingViewFoundBlock } from '@/components/lego_blocks/units/readingViewsFoundBlock'
import { useReadingViewCountsBlock } from '@/components/lego_blocks/hooks/shared/useReadingViewCountsBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { markHistoryArrivalBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'

const view = (id: string, more: Partial<ReadingViewFoundBlock> = {}): ReadingViewFoundBlock => ({ id, label: id, icon: BookOpen, count: async () => 3, View: () => null, ...more })

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('views of Reading found on disk', () => {
  it('are none in a build that has none', () => { expect(readingViewsInBlock({})).toEqual([]) })

  it('leaves out one that is not whole, takes a name Reading has, or comes twice', () => {
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const maps = view('maps')
    const found = readingViewsInBlock({ 'a.tsx': { default: maps }, 'b.tsx': { default: view('review') }, 'c.tsx': {}, 'd.tsx': { default: view('maps') }, 'e.tsx': { default: { ...view('half'), View: undefined } } })
    expect(found).toEqual([maps])
    expect(said).toHaveBeenCalledTimes(4)
  })

  it('are counted each by itself: one that cannot tell takes no number from another', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const views = [view('maps'), view('atlas', { count: async () => { throw new Error('no answer') } })]
    const { result } = renderHook(() => useReadingViewCountsBlock(views))
    expect(result.current).toBeNull()
    await waitFor(() => expect([...result.current!]).toEqual([['maps', 3], ['atlas', null]]))
  })
})

describe('coming back to a found view', () => {
  const View = ({ onShown }: { onShown: () => void }) => { useLayoutEffect(onShown, [onShown]); return <p>The maps</p> }
  const maps = view('maps', { View })
  const show = () => {
    const shown = render(<div data-testid="pane" style={{ overflowY: 'auto' }}><ReadingFoundViewBlock view={maps} /></div>)
    const pane = screen.getByTestId('pane')
    Object.defineProperties(pane, { clientHeight: { value: 500 }, scrollHeight: { value: 4000 } })
    return { ...shown, pane }
  }
  const leaveAt = async (top: number) => {
    const { pane, unmount } = show()
    await act(async () => { pane.scrollTop = top; pane.dispatchEvent(new Event('scroll')); await new Promise(done => requestAnimationFrame(done)) })
    unmount()
  }

  it('waits until its page is in front: behind the iPhone’s list nothing scrolls', async () => {
    await leaveAt(700)
    markHistoryArrivalBlock('/reading?view=maps')
    const drawn = (active: boolean) => <div data-testid="pane" style={{ overflowY: 'auto' }}><RouteActivityProviderBlock active={active}><ReadingFoundViewBlock view={maps} /></RouteActivityProviderBlock></div>
    const { rerender } = render(drawn(false))
    expect(screen.getByTestId('pane').scrollTop).toBe(0)
    rerender(drawn(true))
    expect(screen.getByTestId('pane').scrollTop).toBe(700)
  })

  it('by Back stands where it was left, and by its row at the top', async () => {
    await leaveAt(900)
    expect(show().pane.scrollTop).toBe(0)
    cleanup()
    markHistoryArrivalBlock('/reading?view=other')
    expect(show().pane.scrollTop).toBe(0)
    cleanup()
    markHistoryArrivalBlock('/reading?view=maps')
    expect(show().pane.scrollTop).toBe(900)
  })
})
