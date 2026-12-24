// @vitest-environment jsdom
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import NavigationHistoryButtonsBlock from '@/components/lego_blocks/units/ui/NavigationHistoryButtonsBlock'
import { PageBarBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { useBackMenuBlock } from '@/components/lego_blocks/hooks/shared/useBackMenuBlock'
import { useTabPlaceBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'
import { useWorkspaceTabHistoryBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { isAtTabStartBlock } from '@/services/lego_blocks/units/tabStartBlock'

type Place = { view: string; id?: number | null }
const LABELS = new Map([['/', 'Home'], ['/reading', 'Reading'], ['/settings', 'Settings'], ['/tab/plants', 'Plants']])
let place: Place
let setPlace: (next: Place) => void
let navigate: NavigateFunction
let address: string

function TabPage() {
  [place, setPlace] = useTabPlaceBlock<Place>('plants', { view: 'today' })
  return <PageBarBlock title={place.id ? `Plant ${place.id}` : place.view}>page</PageBarBlock>
}

function Shell() {
  const location = useLocation()
  navigate = useNavigate()
  address = `${location.pathname}${location.search}`
  const history = useWorkspaceTabHistoryBlock({ activeTabId: 'one', currentRoute: address, tabIds: ['one'], pendingNavigationRef: useRef(null) })
  const getBackMenu = useBackMenuBlock(history, LABELS)
  return (
    <>
      <NavigationHistoryButtonsBlock canGoBack={history.canGoBack} canGoForward={history.canGoForward} onBack={history.goBack} onForward={history.goForward} getBackMenu={getBackMenu} isMac={false} />
      {location.pathname === '/tab/plants' && <TabPage />}
    </>
  )
}

const open = (at: string) => render(<MemoryRouter initialEntries={[at]}><Shell /></MemoryRouter>)
const go = (to: string) => act(() => { void navigate(to) })
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const rows = () => screen.queryAllByRole('menuitem').map(row => row.dataset.label)
const openMenu = () => fireEvent.contextMenu(button('Back').parentElement as HTMLElement)
const pick = (label: string) => act(() => screen.getAllByRole('menuitem').find(row => row.dataset.label === label)?.click())

describe('the menu on Back', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('lists the places before this one, the nearest first, each by its own name', () => {
    open('/')
    go('/thinking-space?file=Areas%2FGarden%20plan.md')
    go('/tab/plants')
    act(() => setPlace({ view: 'plant', id: 3 }))
    go('/settings')
    openMenu()
    expect(rows()).toEqual(['Plant 3', 'today', 'Garden plan', 'Home'])
    expect(screen.getAllByRole('menuitem')[0].textContent).toBe('Plant 3Plants')
  })

  it('goes back that many steps, with the way forward kept', () => {
    open('/')
    go('/reading')
    go('/settings')
    openMenu()
    pick('Home')
    expect(address).toBe('/')
    act(() => button('Forward').click())
    expect(address).toBe('/reading')
    act(() => button('Forward').click())
    expect(address).toBe('/settings')
  })

  it("goes to the open tab's start as a new step, which Back undoes", () => {
    open('/tab/plants')
    act(() => setPlace({ view: 'list' }))
    act(() => setPlace({ view: 'plant', id: 3 }))
    openMenu()
    expect(rows()).toEqual(['Start of Plants', 'list', 'today'])
    pick('Start of Plants')
    expect(place).toEqual({ view: 'today' })
    act(() => button('Back').click())
    expect(place).toEqual({ view: 'plant', id: 3 })
  })

  it('has the start of a tab opened deep inside, though Back itself is off', () => {
    open(`/tab/plants?${new URLSearchParams({ place: '{"view":"plant","id":3}' })}`)
    expect(button('Back').disabled).toBe(true)
    openMenu()
    expect(rows()).toEqual(['Start of Plants'])
  })

  it('leaves the start out at the start and on other pages, and does not open empty', () => {
    open('/tab/plants')
    openMenu()
    expect(screen.queryByRole('menu')).toBeNull()
    go('/reading')
    openMenu()
    expect(rows()).toEqual(['today'])
  })

  it('stops at ten places', () => {
    open('/')
    for (let at = 1; at <= 14; at++) go(`/thinking-space?file=${at}.md`)
    openMenu()
    expect(rows()).toEqual(['13', '12', '11', '10', '9', '8', '7', '6', '5', '4'])
  })
})

describe("whether an address is the tab's start", () => {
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
