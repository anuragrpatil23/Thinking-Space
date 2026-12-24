// @vitest-environment jsdom
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import NavigationHistoryButtonsBlock from '@/components/lego_blocks/units/ui/NavigationHistoryButtonsBlock'
import { useTabPlaceBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'
import { useWorkspaceTabHistoryBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { isAtTabStartBlock } from '@/services/lego_blocks/units/tabStartBlock'

type Place = { view: string; id?: number | null }
let place: Place
let setPlace: (next: Place) => void
let navigate: NavigateFunction

function TabPage() {
  [place, setPlace] = useTabPlaceBlock<Place>('plants', { view: 'today' })
  return null
}

function Shell() {
  const location = useLocation()
  navigate = useNavigate()
  const history = useWorkspaceTabHistoryBlock({
    activeTabId: 'one',
    currentRoute: `${location.pathname}${location.search}`,
    tabIds: ['one'],
    pendingNavigationRef: useRef(null),
  })
  return (
    <>
      <NavigationHistoryButtonsBlock
        canGoBack={history.canGoBack} canGoForward={history.canGoForward} onBack={history.goBack} onForward={history.goForward}
        hasStart={history.hasStart} canGoToStart={history.canGoToStart} onStart={history.goToStart} isMac={false}
      />
      {location.pathname === '/tab/plants' && <TabPage />}
    </>
  )
}

const open = (address: string) => render(<MemoryRouter initialEntries={[address]}><Shell /></MemoryRouter>)
const start = () => screen.queryByRole<HTMLButtonElement>('button', { name: "Go to the tab's start" })
const back = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Back' })

describe("the top bar's «", () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it("goes to the tab's first place from deep inside, as a new step that Back undoes", () => {
    open('/tab/plants')
    act(() => setPlace({ view: 'list' }))
    act(() => setPlace({ view: 'plant', id: 3 }))
    act(() => start()?.click())
    expect(place).toEqual({ view: 'today' })
    act(() => back().click())
    expect(place).toEqual({ view: 'plant', id: 3 })
    act(() => back().click())
    expect(place).toEqual({ view: 'list' })
  })

  it('knows the start of a tab opened deep inside', () => {
    open(`/tab/plants?${new URLSearchParams({ place: '{"view":"plant","id":3}' })}`)
    expect(start()?.disabled).toBe(false)
    act(() => start()?.click())
    expect(place).toEqual({ view: 'today' })
  })

  it('is faded at the start, and not there on a page that keeps no place', () => {
    open('/tab/plants')
    expect(start()?.disabled).toBe(true)
    act(() => setPlace({ view: 'list' }))
    expect(start()?.disabled).toBe(false)
    act(() => { void navigate('/reading') })
    expect(start()).toBeNull()
  })

  it('answers to its key, which leaves Back alone and AltGr to the keyboard', () => {
    open('/tab/plants')
    act(() => setPlace({ view: 'list' }))
    act(() => setPlace({ view: 'plant', id: 3 }))
    const isMac = /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent)
    const key = { code: 'BracketLeft', key: '[', altKey: true, metaKey: isMac, ctrlKey: !isMac }
    fireEvent.keyDown(window, { ...key, modifierAltGraph: true })
    expect(place).toEqual({ view: 'plant', id: 3 })
    fireEvent.keyDown(window, key)
    expect(place).toEqual({ view: 'today' })
    fireEvent.keyDown(window, { ...key, altKey: false })
    expect(place).toEqual({ view: 'plant', id: 3 })
  })
})

describe('whether an address is the start', () => {
  const at = (value: unknown) => `/tab/plants?${new URLSearchParams({ place: JSON.stringify(value) })}`

  it('goes by the place, not by how it was written', () => {
    const first = at({ page: null, side: null, view: 'a' })
    expect(isAtTabStartBlock(at({ view: 'a', side: null }), first)).toBe(true)
    expect(isAtTabStartBlock(at({ view: 'a', side: 4 }), first)).toBe(false)
    expect(isAtTabStartBlock(at('files'), at('lines'))).toBe(false)
  })

  it('takes an address the tab cannot read as the start, as the tab does', () => {
    expect(isAtTabStartBlock('/tab/plants', at({ view: 'a' }))).toBe(true)
    expect(isAtTabStartBlock('/tab/plants?place=%7Bbroken', at({ view: 'a' }))).toBe(true)
  })
})
