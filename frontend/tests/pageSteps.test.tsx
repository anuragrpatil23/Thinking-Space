// @vitest-environment jsdom
// The iPhone's Back inside a tab: a row's own page leads to the table it was opened from, where the person was in it,
// and then to the tab's list. With the real steps, the real frame and the real pages.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({ stack: [] as string[], said: {} as Record<string, (payload: object) => void> }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async load => ({
  ...await load<object>(),
  setNativeNavigationStackBlock: async (stack: string[]) => { shell.stack = stack },
  commitNativeNavigationBlock: async () => {},
  addTopChromeListenerBlock: async (name: string, listener: (payload: object) => void) => { shell.said[name] = listener; return { remove: async () => {} } },
}))
vi.mock('@/services/lego_blocks/units/inlineWebViewBlock', async load => ({
  ...await load<object>(),
  addInlineWebViewSwipeOpenListenerBlock: async () => ({ remove: async () => undefined }),
  addInlineWebViewSwipeCloseListenerBlock: async () => ({ remove: async () => undefined }),
}))
vi.mock('@/components/lego_blocks/hooks/shared/useUILayoutBlock', async load => ({
  ...await load<object>(),
  useUILayoutBlock: () => ({ layout: { surface: 'capacitor-ios', mode: 'phone', keyboardVisible: false } }),
}))
import { useNativePushNavigationBlock } from '@/components/lego_blocks/hooks/shared/useNativePushNavigationBlock'
import BoardPageBlock from '@/components/lego_blocks/units/ui/BoardPageBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { workspaceTabSidebarChromeBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { TabPageBlock, TabWorkspaceBlock, useTabPlaceBlock } from '@/kit/UIKit'

const TAB = '/tab/shelf'
type Place = { view: 'library' | 'stages'; book?: string; tag?: string; side?: string }
function Shelf({ hasList = true }: { hasList?: boolean }) {
  const [place, setPlace] = useTabPlaceBlock<Place>('shelf', { view: 'library' })
  const [board, setBoard] = useState(false)
  const show = (view: Place['view']) => ({ id: view, label: `List: ${view}`, active: place.view === view, onSelect: () => setPlace({ view }) })
  const page = place.book ? (
    <TabPageBlock key={place.book} title={place.book}>
      <button onClick={() => setPlace({ view: 'library', book: 'Emma' })}>Next in the row</button>
      <button onClick={() => setPlace({ view: 'library', tag: place.tag })}>To the library</button>
    </TabPageBlock>
  ) : (
    <TabPageBlock key={place.view} title={place.view}>
      <button onClick={() => setPlace({ ...place, tag: 'novel' })}>Only novels</button>
      <button onClick={() => setPlace({ ...place, side: 'Dune' })}>Beside</button>
      <button onClick={() => setPlace({ ...place, book: 'Dune' })}>Open Dune</button>
      <button onClick={() => setBoard(true)}>Open the board</button>
      {board && <BoardPageBlock canvas={false} title="A board" backLabel="Back" onBack={() => setBoard(false)}>On the board</BoardPageBlock>}
      <p>{place.tag ?? 'every'} book</p>
    </TabPageBlock>
  )
  return <TabWorkspaceBlock tab="shelf" title="Shelf" sections={hasList ? [{ id: 'views', label: 'Views', items: [show('library'), show('stages')] }] : []}>{page}</TabWorkspaceBlock>
}

let at = ''
let go: ReturnType<typeof useNavigate>
function App({ hasList }: { hasList?: boolean }) {
  const { pathname, search } = useLocation()
  go = useNavigate()
  at = pathname + search
  useNativePushNavigationBlock({ pathname, onRequestRender: path => go(path) })
  return (
    <>
      <button onClick={() => go(`${TAB}?place=${encodeURIComponent(JSON.stringify({ view: 'library', book: 'Found' }))}`)}>A found one</button>
      <RouteActivityProviderBlock active={pathname === TAB}><Shelf hasList={hasList} /></RouteActivityProviderBlock>
    </>
  )
}
const press = async (name: string) => {
  const button = screen.getByRole('button', { name, hidden: true })
  fireEvent.pointerDown(button)
  await act(async () => { fireEvent.click(button) })
}
/** As the shell does: the edge and the dock's Back are one, and it counts its slide by itself. */
const back = async () => {
  await act(async () => { shell.said.topChromeNavRequestRender({ path: TAB, direction: 'back' }) })
  shell.stack = shell.stack.slice(0, -1)
  await act(async () => { shell.said.topChromeNavDidFinish({ path: TAB }) })
}
const pane = () => document.querySelector<HTMLElement>('[data-workspace-pane]')!
const place = () => JSON.parse(new URLSearchParams(at.split('?')[1]).get('place') ?? '{}') as Place
const isList = () => pane().parentElement!.classList.contains('hidden')
const steps = () => shell.stack.length - 1

beforeEach(async () => {
  sessionStorage.clear()
  Element.prototype.scrollTo = vi.fn(function (this: Element, to: ScrollToOptions) { this.scrollTop = to.top ?? 0 }) as never
})
afterEach(cleanup)
const open = async (hasList = true) => {
  await act(async () => { render(<MemoryRouter initialEntries={[TAB]}><App hasList={hasList} /></MemoryRouter>) })
  pane().style.overflowY = 'auto' // as its class says
  if (hasList) await press('List: library')
}

it('in, in, back, back: the table where the person was in it, then the list', async () => {
  await open()
  expect(steps()).toBe(1)
  await press('Only novels')
  pane().scrollTop = 640
  await press('Open Dune')
  expect([steps(), pane().scrollTop]).toEqual([2, 0])
  await back()
  expect(place()).toEqual({ view: 'library', tag: 'novel' })
  expect([steps(), pane().scrollTop, isList()]).toEqual([1, 640, false])
  await back()
  expect([steps(), isList()]).toEqual([0, true])
})

it('from one row’s page to another and back, one at a time', async () => {
  await open()
  await press('Open Dune')
  await press('Next in the row')
  expect(steps()).toBe(3)
  await back()
  expect([place().book, steps()]).toEqual(['Dune', 2])
  await back()
  expect([place().book, steps(), isList()]).toEqual([undefined, 1, false])
})

it('a filter and what opens beside the page are no steps', async () => {
  await open()
  await press('Only novels')
  await press('Beside')
  expect(steps()).toBe(1)
  await back()
  expect(isList()).toBe(true)
})

it('the page’s own way back takes the step off', async () => {
  await open()
  pane().scrollTop = 300
  await press('Open Dune')
  await press('To the library')
  expect([steps(), pane().scrollTop]).toEqual([1, 300])
})

it('another view chosen in the list begins anew', async () => {
  await open()
  await press('Open Dune')
  await back()
  await back()
  await press('List: stages')
  expect([place().view, steps()]).toEqual(['stages', 1])
})

it('the search and a link from elsewhere are no steps: Back leads to the list', async () => {
  await open()
  await press('Open Dune')
  await press('A found one')
  expect([place().book, steps()]).toEqual(['Found', 1])
  await back()
  expect(isList()).toBe(true)
})

it('a tab left and come back to by its card has its steps still', async () => {
  await open()
  await press('Open Dune')
  const left = at
  await act(async () => { go('/') })
  expect(shell.stack).toEqual(['/'])
  await act(async () => { go(left) })
  expect(steps()).toBe(2)
  await back()
  expect([place().book, isList()]).toEqual([undefined, false])
})

it('a record that lies over its page and has no address leads back to it', async () => {
  await open()
  await press('Open the board')
  expect(steps()).toBe(2)
  await back()
  expect([screen.queryByText('On the board'), steps(), isList()]).toEqual([null, 1, false])
  await press('Open the board')
  await press('Back')
  expect([screen.queryByText('On the board'), steps()]).toEqual([null, 1])
})

it('a tab with no list has the steps of its pages', async () => {
  await open(false)
  expect(steps()).toBe(0)
  await press('Open Dune')
  expect(steps()).toBe(1)
  await back()
  expect([place().book, steps()]).toEqual([undefined, 0])
})

it('a page of Settings that a link in another opened leads back to that one, where it stood', async () => {
  function Pages() {
    const [page, setPage] = useState('AI')
    useNativePushNavigationBlock({ pathname: '/settings', onRequestRender: () => {} })
    const frame = useWorkspaceShellBlock({ route: '/settings', chrome: workspaceTabSidebarChromeBlock, label: 'Settings', collapsedStorageKey: 'x' })
    return (
      <WorkspaceShellBlock shell={frame} sidebar={<button onClick={() => frame.select(() => setPage('AI'), () => setPage('never'))}>List: AI</button>}>
        <p>This is {page}</p>
        <button onClick={() => frame.select(() => setPage('Accounts'), () => setPage('AI'))}>Keys are in Accounts</button>
      </WorkspaceShellBlock>
    )
  }
  await act(async () => { render(<MemoryRouter initialEntries={['/settings']}><Pages /></MemoryRouter>) })
  await press('List: AI')
  expect(steps()).toBe(1)
  pane().scrollTop = 420
  await press('Keys are in Accounts')
  expect([steps(), pane().scrollTop]).toEqual([2, 0])
  await back()
  expect([screen.queryByText('This is AI') !== null, steps(), pane().scrollTop]).toEqual([true, 1, 420])
  await back()
  expect(isList()).toBe(true)
})
