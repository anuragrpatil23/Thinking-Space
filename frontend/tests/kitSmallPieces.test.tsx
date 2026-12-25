// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { InitialMarkBlock, ListRowBlock, PathBlock, SliderFieldBlock, TextLinkBlock, TileBlock, openTabUndoBlock, showTabNoticeBlock } from '@/kit/UIKit'
import { dismissTabNoticeBlock, getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { TAB_UNDO_MS_BLOCK } from '@/services/lego_blocks/units/tabUndoBlock'

afterEach(cleanup)

describe('TextLinkBlock and TileBlock', () => {
  it('are buttons with the words as their name', () => {
    const opened = vi.fn()
    render(<><TextLinkBlock onClick={opened}>South bed</TextLinkBlock><TileBlock title="North bed" detail="Dry" trailing="2 days ago" onClick={opened} /></>)
    fireEvent.click(screen.getByRole('button', { name: 'South bed' }))
    fireEvent.click(screen.getByRole('button', { name: /North bed.*Dry/ }))
    expect(opened).toHaveBeenCalledTimes(2)
  })

  it('a button after the tile does not press the tile, and a right click counts on the whole of it', () => {
    const opened = vi.fn(), about = vi.fn(), menu = vi.fn()
    render(<TileBlock title="South bed" onClick={opened} onContextMenu={menu} after={<button type="button" onClick={about}>About</button>} />)
    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: 'About' }))
    expect([opened, about, menu].map(call => call.mock.calls.length)).toEqual([0, 1, 1])
  })
})

describe('PathBlock', () => {
  it('leads back up; the step you are on is only said', () => {
    const up = vi.fn()
    render(<PathBlock steps={[{ key: 1, label: 'Garden', onOpen: up }, { key: 2, label: 'Tomatoes', detail: '#12' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Garden' }))
    expect(up).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Tomatoes' })).toBeNull()
    expect(screen.getByText('Tomatoes').getAttribute('aria-current')).toBe('page')
  })
})

describe('InitialMarkBlock', () => {
  it('without the new props is the mark it always was', () => {
    const { container } = render(<><InitialMarkBlock name="Dune" /><InitialMarkBlock name=" basil" size={22} className="mt-1" /><InitialMarkBlock name="" /></>)
    // Written down from the piece as it was before it could be a speaker.
    const look = 'flex shrink-0 items-center justify-center rounded-full font-semibold leading-none'
    expect([...container.children].map(mark => [mark.className, mark.getAttribute('style'), mark.getAttribute('aria-hidden'), mark.textContent])).toEqual([
      [`${look} bg-info-vivid/15 text-link`, 'width: 16px; height: 16px; font-size: 8px;', 'true', 'D'],
      [`${look} bg-success-vivid/10 text-success-strong mt-1`, 'width: 22px; height: 22px; font-size: 11px;', 'true', 'B'],
      [`${look} bg-info-vivid/15 text-link`, 'width: 16px; height: 16px; font-size: 8px;', 'true', '?'],
    ])
  })

  it('gives who speaks two letters, one colour for a name, and different ones for the first ten', () => {
    const { container } = render(<>{Array.from({ length: 10 }, (_, place) => <InitialMarkBlock key={place} kind="speaker" name="Rose garden" place={place} />)}</>)
    const marks = [...container.querySelectorAll('span')]
    expect(marks[0].textContent).toBe('RG')
    expect(new Set(marks.map(mark => mark.className)).size).toBe(10)
    const twice = render(<><InitialMarkBlock kind="speaker" name="Compost" /><InitialMarkBlock kind="speaker" name="Compost" /></>).container.querySelectorAll('span')
    expect(twice[0].className).toBe(twice[1].className)
    expect(twice[0].textContent).toBe('CO')
  })

  it('says what its dot means', () => {
    render(<InitialMarkBlock kind="speaker" name="Compost" lamp={{ tone: 'warn', label: 'Waiting for you' }} />)
    expect(screen.getByRole('img', { name: 'Waiting for you' })).toBeTruthy()
  })
})

describe('openTabUndoBlock', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); for (const notice of getTabNoticesBlock()) dismissTabNoticeBlock(notice.id) })
  const undo = () => act(() => { void getTabNoticesBlock().slice(-1)[0].action!.run() })

  /** As a tab uses it: the words are let go of only when they are sent. */
  function send(sending: () => Promise<void>) {
    const kept = { words: 'The plan for May' }
    const { goesOn, letGo } = openTabUndoBlock('Sent')
    const done = (async () => {
      if (!await goesOn) return
      await sending()
      kept.words = ''
    })().catch(() => undefined)
    return { kept, letGo, done }
  }

  it('sends nothing until the moment is over', async () => {
    const sending = vi.fn(async () => undefined)
    const { kept, done } = send(sending)
    await vi.advanceTimersByTimeAsync(TAB_UNDO_MS_BLOCK - 1)
    expect(sending).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await done
    expect(sending).toHaveBeenCalledOnce()
    expect(kept.words).toBe('')
  })

  it('undone, it never sends, and pressing Undo too late says so', async () => {
    const sending = vi.fn(async () => undefined)
    const undone = send(sending)
    undo()
    await undone.done
    await vi.advanceTimersByTimeAsync(TAB_UNDO_MS_BLOCK)
    expect(sending).not.toHaveBeenCalled()
    expect(undone.kept.words).toBe('The plan for May')

    const late = send(sending)
    late.letGo()
    await late.done
    undo()
    expect(sending).toHaveBeenCalledOnce()
    expect(getTabNoticesBlock().slice(-1)[0].text).toBe('It was done already.')
  })

  it('when the app closes within the moment it goes on, and words that do not arrive are still kept', async () => {
    const arrives = send(async () => undefined)
    const cut = send(async () => { throw new Error('The app closed.') })
    window.dispatchEvent(new Event('pagehide'))
    await arrives.done
    await cut.done
    expect(arrives.kept.words).toBe('')
    expect(cut.kept.words).toBe('The plan for May')
  })
})

describe('SliderFieldBlock', () => {
  it('tells every move, and once more when it is let go', () => {
    const done = vi.fn()
    function Weigh() {
      const [value, setValue] = useState(30)
      return <SliderFieldBlock ariaLabel="Weight against price" value={value} onChange={setValue} onDone={done} ends={['Price', `Weight ${value}%`]} says={`Weight ${value}%`} />
    }
    render(<Weigh />)
    const slider = screen.getByRole('slider', { name: 'Weight against price' })
    fireEvent.input(slider, { target: { value: '55' } })
    expect(slider.getAttribute('aria-valuetext')).toBe('Weight 55%')
    expect(done).not.toHaveBeenCalled()
    slider.dispatchEvent(new Event('change', { bubbles: true }))
    expect(done.mock.calls).toEqual([[55]])
  })
})

describe('showTabNoticeBlock', () => {
  it('takes what its button does as onClick, and by its older name', () => {
    const undo = vi.fn()
    const ids = [showTabNoticeBlock({ text: 'Added', action: { label: 'Undo', onClick: undo } }), showTabNoticeBlock({ text: 'Added', action: { label: 'Undo', run: undo } })]
    for (const notice of getTabNoticesBlock().filter(({ id }) => ids.includes(id))) void notice.action?.run()
    expect(undo).toHaveBeenCalledTimes(2)
    ids.forEach(dismissTabNoticeBlock)
  })
})

describe('ListRowBlock', () => {
  it('has the arrow where a press opens it, and none where a press ticks it', () => {
    const arrows = (row: React.ReactElement) => { const { container } = render(row); const count = container.querySelectorAll('svg').length; cleanup(); return count }
    expect(arrows(<ListRowBlock title="Eggs" onClick={() => {}} />)).toBe(1)
    expect(arrows(<ListRowBlock title="Eggs" ticks onClick={() => {}} />)).toBe(0)
  })
})
