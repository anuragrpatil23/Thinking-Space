// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConversationBlock, type ConversationItemBlock } from '@/components/kit/UIKit'
import { conversationFlowBlock } from '@/services/lego_blocks/units/conversationFlowBlock'

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
afterEach(cleanup)

const on = (day: number, minute: number) => new Date(2026, 4, day, 10, minute).toISOString()
const ada = { name: 'Ada', place: 0 }
const me = { name: 'You', isSelf: true }
const post = (id: string, minute: number, who: typeof ada | typeof me = ada, more: object = {}): ConversationItemBlock => ({ kind: 'post', id, at: on(4, minute), who, text: `Words of ${id}`, ...more })

describe('how the things in a conversation stand to each other', () => {
  const said = (by: string | null, day: number, minute: number, more: object = {}) => ({ by, at: on(day, minute), ...more })

  it('runs one person together for five minutes, unless it was said elsewhere or starts anew', () => {
    const flow = conversationFlowBlock([said('ada', 4, 0), said('ada', 4, 4), said('ada', 4, 9), said('bo', 4, 10), said('bo', 4, 11, { place: 'by mail' }), said('bo', 4, 12, { place: 'by mail', startsAnew: true })], false)
    expect(flow.map(entry => entry.isFollowUp)).toEqual([false, true, false, false, false, false])
    expect(flow.every(entry => entry.newDay === null)).toBe(true)
  })

  it('has a line between messages and around a run of what is none, not inside it', () => {
    const flow = conversationFlowBlock([said('ada', 4, 0), said(null, 4, 1), said(null, 4, 2), said('ada', 4, 3)], false)
    expect(flow.map(entry => entry.hasLine)).toEqual([false, true, false, true])
    expect(flow[3].isFollowUp).toBe(false)
  })

  it('says each day once, in place of a line, and begins a run anew under it', () => {
    const flow = conversationFlowBlock([said('ada', 4, 0), said('ada', 4, 1), said('ada', 5, 1)], true)
    expect(flow.map(entry => entry.newDay)).toEqual(['2026-05-04', null, '2026-05-05'])
    expect(flow.map(entry => entry.hasLine)).toEqual([false, true, false])
    expect(flow.map(entry => entry.isFollowUp)).toEqual([false, true, false])
  })
})

describe('ConversationBlock', () => {
  /** jsdom lays nothing out: a height of 100 for every message. */
  const tall = (container: HTMLElement) => {
    const scroller = container.querySelector<HTMLElement>('.overflow-y-auto')!
    Object.defineProperties(scroller, { scrollHeight: { get: () => scroller.querySelectorAll('article').length * 100 }, clientHeight: { value: 200 } })
    for (const entry of scroller.querySelectorAll('article')) place(scroller, entry)
    return scroller
  }
  const place = (scroller: HTMLElement, entry: HTMLElement) => {
    entry.getBoundingClientRect = () => ({ top: [...scroller.querySelectorAll('article')].indexOf(entry) * 100 - scroller.scrollTop }) as DOMRect
  }
  const five = [0, 10, 20, 30, 40].map(minute => post(`p${minute}`, minute))

  it('draws markdown, what came with it, a quiet line with its time, and a thing of the page', () => {
    const openLink = vi.fn()
    const { container } = render(<ConversationBlock openLink={openLink} items={[
      post('a', 0, ada, { text: 'See **this** and [the plan](garden/plan.md)', under: <p>plan.png</p>, label: <i>Asks you</i> }),
      { kind: 'quiet', id: 'q', at: on(4, 5), text: 'Bo joined' },
      { kind: 'own', id: 'o', at: on(4, 6), content: <p>A card</p> },
    ]} />)
    expect(container.querySelector('strong')?.textContent).toBe('this')
    fireEvent.click(screen.getByRole('button', { name: 'the plan' }))
    expect(openLink).toHaveBeenCalledWith('garden/plan.md')
    expect(screen.getByText(/Bo joined/).textContent).toMatch(/^Bo joined, May 4.*10:05/)
    for (const words of ['plan.png', 'Asks you', 'A card']) expect(screen.getByText(words)).toBeTruthy()
  })

  it('stays at the newest, leaves the person where they read, and shows what they just wrote', () => {
    const { container, rerender } = render(<ConversationBlock items={five} />)
    const scroller = tall(container)
    rerender(<ConversationBlock items={[...five, post('n1', 50)]} />)
    expect(scroller.scrollTop).toBe(600)
    scroller.scrollTop = 100
    fireEvent.scroll(scroller)
    rerender(<ConversationBlock items={[...five, post('n1', 50), post('n2', 51)]} />)
    expect(scroller.scrollTop).toBe(100)
    rerender(<ConversationBlock items={[...five, post('n1', 50), post('n2', 51), post('mine', 52, me)]} />)
    expect(scroller.scrollTop).toBe(800)
  })

  it('keeps the message being read in its place when earlier ones come in before it, the person’s own among them', () => {
    const onShow = vi.fn()
    const { container, rerender } = render(<ConversationBlock items={five} earlier={{ label: 'Show earlier', onShow }} />)
    const scroller = tall(container)
    scroller.scrollTop = 0
    fireEvent.click(screen.getByRole('button', { name: 'Show earlier' }))
    expect(onShow).toHaveBeenCalledOnce()
    rerender(<ConversationBlock items={[post('e1', -20, me), post('e2', -10), ...five]} />)
    expect(scroller.scrollTop).toBe(200)
  })

  it('says that there is more without a button where it cannot be shown', () => {
    render(<ConversationBlock items={five} earlier={{ label: '4 older ones are not here' }} />)
    expect(screen.getByText('4 older ones are not here').tagName).toBe('P')
  })

  it('goes from “10:00” to “Yesterday” at midnight with the page left open', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: new Date(2026, 4, 4, 23, 58) })
    try {
      const { container } = render(<ConversationBlock items={five} />)
      expect(container.textContent).not.toContain('Yesterday')
      act(() => { vi.advanceTimersByTime(3 * 60_000) })
      expect(container.textContent).toContain('Yesterday')
    } finally { vi.useRealTimers() }
  })
})
