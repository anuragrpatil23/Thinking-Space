// @vitest-environment jsdom
// A note opened from the search on an iPhone: its title begins under the find bar, and a scrolled note stands still.
import { cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it } from 'vitest'
import FindBarRoomBlock from '@/components/lego_blocks/units/FindBarRoomBlock'

function Note({ find }: { find: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  return <div ref={scroller} data-testid="scroller">{find && <FindBarRoomBlock scrollRef={scroller} />}<h1>Title</h1></div>
}
afterEach(cleanup)

it('takes room above the title while the bar is there', () => {
  const { container, getByTestId, rerender } = render(<Note find />)
  const room = container.querySelector<HTMLElement>('[data-find-room]')
  expect(room?.nextElementSibling?.textContent).toBe('Title')
  expect(getByTestId('scroller').scrollTop).toBe(0)
  rerender(<Note find={false} />)
  expect(container.querySelector('[data-find-room]')).toBeNull()
})

it('a note that is scrolled stays where it is as the bar comes and goes', () => {
  const { getByTestId, container, rerender } = render(<Note find={false} />)
  const scroller = getByTestId('scroller')
  scroller.scrollTop = 500
  rerender(<Note find />)
  expect(scroller.scrollTop).toBe(500 + parseInt(container.querySelector<HTMLElement>('[data-find-room]')!.style.height))
  rerender(<Note find={false} />)
  expect(scroller.scrollTop).toBe(500)
})
