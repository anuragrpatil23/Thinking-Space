// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import * as Radix from '@radix-ui/react-tooltip'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LABEL_STAYS_MS, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'

// A label beside an icon goes when the hover is over, however it ended.

beforeEach(() => {
  vi.useFakeTimers()
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  window.matchMedia = ((query: string) => ({ matches: query.includes('hover: hover') || query.includes('pointer: fine'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const icon = () => screen.getByRole('button', { name: 'icon' })
const label = () => screen.queryByRole('tooltip')

const rail = (delay = 0) => render(
  <div data-testid="rail">
    <TooltipProvider delayDuration={delay}>
      <Tooltip><TooltipTrigger>icon</TooltipTrigger><TooltipContent>si-research</TooltipContent></Tooltip>
    </TooltipProvider>
    <iframe title="a page" />
    <div data-testid="another list" />
  </div>,
)
const point = () => { pass(1); fireEvent.pointerMove(icon()); pass(1) }

describe('why a label stayed', () => {
  const left = (disableHoverableContent: boolean) => {
    render(
      <Radix.Provider delayDuration={0} disableHoverableContent={disableHoverableContent}>
        <Radix.Root><Radix.Trigger>icon</Radix.Trigger><Radix.Portal><Radix.Content>si-research</Radix.Content></Radix.Portal></Radix.Root>
      </Radix.Provider>,
    )
    point()
    expect(label()).not.toBeNull()
    fireEvent.pointerLeave(icon()) // over the window's edge: nothing moves in the page after it
    pass(60_000)
    return label() !== null
  }
  it('Radix waits for a next move in the page, unless the label itself cannot be hovered', () => {
    expect(left(false)).toBe(true)
    cleanup()
    expect(left(true)).toBe(false)
  })
})

describe('a label goes', () => {
  it.each<[string, () => void]>([
    ['when the pointer leaves the icon', () => fireEvent.pointerLeave(icon())],
    ['when the pointer leaves the window', () => fireEvent.mouseLeave(document.documentElement)],
    ['when the window loses focus', () => fireEvent.blur(window)],
    ['when the window is hidden', () => {
      const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      fireEvent(document, new Event('visibilitychange'))
      hidden.mockRestore()
    }],
    ['when its list scrolls', () => fireEvent.scroll(screen.getByTestId('rail'))],
    ['on a key that goes elsewhere', () => fireEvent.keyDown(document.body, { key: 'j' })],
    ['when the pointer enters an embedded page', () => fireEvent.pointerOver(screen.getByTitle('a page'))],
    ['by itself where nothing tells of the pointer, as over the title bar', () => pass(LABEL_STAYS_MS)],
  ])('%s', (_, end) => {
    rail(); point()
    expect(label()).not.toBeNull()
    end(); pass(1)
    expect(label()).toBeNull()
    pass(60_000)
    expect(label()).toBeNull()
  })

  it('but not for a held modifier or another list that scrolls', () => {
    rail(); point()
    fireEvent.keyDown(document.body, { key: 'Meta' })
    fireEvent.scroll(screen.getByTestId('another list'))
    expect(label()).not.toBeNull()
  })
})

describe('a label does not open by itself', () => {
  it('after its delay, when the window was left meanwhile', () => {
    rail(400); point()
    fireEvent.blur(window)
    pass(1000)
    expect(label()).toBeNull()
  })

  it('when the window comes back, or the program gives focus back', () => {
    rail()
    act(() => icon().focus())
    pass(1000)
    expect(label()).toBeNull()
    act(() => icon().blur())
    fireEvent.focus(window)
    act(() => icon().focus())
    pass(1000)
    expect(label()).toBeNull()
  })

  it('but does for Tab, and goes when Tab moves on', () => {
    // "Focus came by Tab" allows 100 ms after the key, on the real clock; a busy machine once took
    // longer than that between two lines here. Held still at now (not at a fixed number: earlier
    // tests left "the window was left" at real times, which a fixed number may be before).
    const now = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(now)
    rail()
    fireEvent.keyDown(document.body, { key: 'Tab' })
    act(() => icon().focus())
    pass(1)
    expect(label()).not.toBeNull()
    fireEvent.keyDown(icon(), { key: 'Tab' })
    act(() => icon().blur())
    pass(1)
    expect(label()).toBeNull()
  })
})

describe('the card at the cursor', () => {
  const strip = (instant: boolean) => render(<CursorTooltipBlock content="what is here" instant={instant}><button>icon</button></CursorTooltipBlock>)
  it('goes with the window and with a key, and comes back with the pointer', () => {
    strip(true)
    fireEvent.mouseEnter(icon())
    expect(label()).not.toBeNull()
    fireEvent.blur(window)
    expect(label()).toBeNull()
    pass(5)
    fireEvent.mouseMove(icon())
    expect(label()).not.toBeNull()
    fireEvent.keyDown(document.body, { key: 'j' })
    expect(label()).toBeNull()
  })
  it('does not open after its delay when the window was left', () => {
    strip(false)
    fireEvent.mouseEnter(icon())
    fireEvent.blur(window)
    pass(2000)
    expect(label()).toBeNull()
  })
})
