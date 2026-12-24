// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SwipeRowBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'

// The phone list's row (Mail's gestures): a finger swipes and holds, a mouse
// only clicks, and a swipe or hold is never also a tap on the row.

// jsdom lays nothing out: give the row an iPhone's width
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 390 })
afterEach(() => { cleanup(); vi.useRealTimers() })

function setup() {
  const calls: string[] = []
  render(
    <SwipeRowBlock
      leading={{ key: 'read', label: 'Read', tone: 'accent', onAction: () => calls.push('read') }}
      trailing={[
        { key: 'keep', label: 'Keep', tone: 'warning', onAction: () => calls.push('keep') },
        { key: 'more', label: 'More', tone: 'muted', onAction: () => calls.push('more') },
      ]}
      onLongPress={() => calls.push('menu')}
    >
      <button type="button" onClick={() => calls.push('tap')}>A story</button>
    </SwipeRowBlock>,
  )
  const row = screen.getByText('A story')
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y = 100) =>
    fireEvent[type](row, { pointerType: 'touch', pointerId: 1, clientX: x, clientY: y })
  return { calls, row, touch }
}

describe('SwipeRowBlock', () => {
  it('a swipe right does the leading action, and is not a tap', () => {
    const { calls, row, touch } = setup()
    touch('pointerDown', 100); touch('pointerMove', 120); touch('pointerMove', 200); touch('pointerUp', 200)
    fireEvent.click(row)
    expect(calls).toEqual(['read'])
  })

  it('a short swipe left shows the trailing actions to tap', () => {
    const { calls, touch } = setup()
    touch('pointerDown', 300); touch('pointerMove', 280); touch('pointerMove', 180); touch('pointerUp', 180)
    fireEvent.click(screen.getByText('Keep'))
    expect(calls).toEqual(['keep'])
  })

  it('a long swipe left does the first trailing action, as in Mail', () => {
    const { calls, touch } = setup()
    touch('pointerDown', 360); touch('pointerMove', 340); touch('pointerMove', 60); touch('pointerUp', 60)
    expect(calls).toEqual(['keep'])
  })

  it('a hold opens the menu; the next tap is a tap again', () => {
    vi.useFakeTimers()
    const { calls, row, touch } = setup()
    touch('pointerDown', 100)
    act(() => { vi.advanceTimersByTime(500) })
    touch('pointerUp', 100)
    touch('pointerDown', 100); touch('pointerUp', 100); fireEvent.click(row)
    expect(calls).toEqual(['menu', 'tap'])
  })

  it('VoiceOver, which cannot hold a row, has a button for the same menu', () => {
    const opened = vi.fn()
    render(<SwipeRowBlock onLongPress={opened} moreLabel="More for Garden plan"><span>Garden plan</span></SwipeRowBlock>)
    fireEvent.click(screen.getByRole('button', { name: 'More for Garden plan' }))
    expect(opened).toHaveBeenCalledOnce()
  })

  it('a mouse only clicks', () => {
    const { calls, row } = setup()
    fireEvent.pointerDown(row, { pointerType: 'mouse', pointerId: 2, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(row, { pointerType: 'mouse', pointerId: 2, clientX: 250, clientY: 100 })
    fireEvent.pointerUp(row, { pointerType: 'mouse', pointerId: 2, clientX: 250, clientY: 100 })
    fireEvent.click(row)
    expect(calls).toEqual(['tap'])
  })
})
