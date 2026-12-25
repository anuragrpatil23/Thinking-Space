// @vitest-environment jsdom
// The iPhone's Back after going to another place by a tab's card, the search or a link: no slide, so nothing was counted.
import { act, cleanup, render } from '@testing-library/react'
import { useRef, useState } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({ stack: [] as string[], said: {} as Record<string, (payload: object) => void> }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async load => ({
  ...await load<object>(),
  setNativeNavigationStackBlock: async (stack: string[]) => { shell.stack = stack },
  commitNativeNavigationBlock: async () => {},
  addTopChromeListenerBlock: async (name: string, listener: (payload: object) => void) => { shell.said[name] = listener; return { remove: async () => {} } },
}))
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { invokeNativeBackHandlerBlock, useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useDocumentStageBlock } from '@/components/lego_blocks/hooks/shared/useDocumentStageBlock'
import { useWorkspaceTabHistoryBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { useNewNoteTabBlock } from '@/components/lego_blocks/hooks/shared/useNewNoteTabBlock'
import { answerNewNoteBlock, TODAYS_NOTE_BLOCK } from '@/services/lego_blocks/units/newNoteRequestBlock'
import { openOverlayBlock } from '@/services/lego_blocks/units/overlayStackBlock'
import { useNativePushNavigationBlock } from '@/components/lego_blocks/hooks/shared/useNativePushNavigationBlock'

const closed = vi.fn()
/** A place that stays loaded with a page open in it, and perhaps an article over that. */
function Place({ route, article = false }: { route: string; article?: boolean }) {
  const [open, setOpen] = useState(true)
  useNativeBackHandlerBlock({ active: open, route, onBack: () => { closed(route); setOpen(false) } })
  return article ? <Article route={route} /> : null
}
function Article({ route }: { route: string }) {
  useNativeBackHandlerBlock({ active: true, route, onBack: () => closed(`${route} article`) })
  return null
}
let go: (path: string | null) => void
function App() {
  const [at, setAt] = useState<string | null>('/tab/a')
  go = setAt
  useNativePushNavigationBlock({ pathname: at, onRequestRender: path => setAt(path) })
  return <>
    <RouteActivityProviderBlock active={at === '/tab/a'}><Place route="/tab/a" /></RouteActivityProviderBlock>
    <RouteActivityProviderBlock active={at === '/tab/b'}><Place route="/tab/b" /></RouteActivityProviderBlock>
  </>
}
const to = (path: string | null) => act(async () => { go(path) })
const says = (name: string, payload: object) => act(async () => { shell.said[name](payload) })

beforeEach(() => { closed.mockClear(); shell.stack = [] })
afterEach(cleanup)

it('a page left open is still a step when one comes back to it, and none in another place', async () => {
  await act(async () => { render(<App />) })
  expect(shell.stack).toEqual(['/tab/a', '/tab/a'])
  await to('/')
  expect(shell.stack).toEqual(['/'])
  await to('/tab/a')
  expect(shell.stack).toEqual(['/tab/a', '/tab/a'])
})

it('Back closes the page on screen, not the one opened last in a place behind it', async () => {
  await act(async () => { render(<App />) })
  await act(async () => { await invokeNativeBackHandlerBlock() })
  expect(closed.mock.calls).toEqual([['/tab/a']])
  await to('/')
  expect(await invokeNativeBackHandlerBlock()).toBe(false)
  expect(closed).toHaveBeenCalledTimes(1)
})

it('the phone counts a slide by itself; gone elsewhere meanwhile, the list is made again', async () => {
  await act(async () => { render(<App />) })
  shell.stack = ['the phone’s own']
  await says('topChromeNavRequestRender', { path: '/tab/a', direction: 'back' })
  expect(shell.stack).toEqual(['the phone’s own'])
  await says('topChromeNavDidFinish', { path: '/tab/a' })
  expect(shell.stack).toEqual(['the phone’s own'])
  await says('topChromeNavRequestRender', { path: '/tab/a', direction: 'back' })
  await to('/tab/b')
  await says('topChromeNavDidFinish', { path: '/tab/a' })
  expect(shell.stack).toEqual(['/tab/b', '/tab/b'])
})

it('an iPad’s window made wide has no steps', async () => {
  await act(async () => { render(<App />) })
  await to(null)
  expect(shell.stack).toHaveLength(1)
})

it('an article stays above its page after both were behind', async () => {
  const place = (active: boolean, article: boolean) => <RouteActivityProviderBlock active={active}><Place route="/tab/f" article={article} /></RouteActivityProviderBlock>
  const { rerender } = render(place(true, false))
  rerender(place(true, true)) // opened over the page
  rerender(place(false, true))
  rerender(place(true, true))
  await act(async () => { await invokeNativeBackHandlerBlock() })
  expect(closed.mock.calls).toEqual([['/tab/f article']])
})

it.each([['+', 'openNewNote', null], ['today’s note, from its card', 'openTodaysNote', TODAYS_NOTE_BLOCK]] as const)('%s on the phone: Back leads to the tab it was asked for in, and its steps are there again', async (_name, which, asked) => {
  const select = vi.fn((id: string) => { if (id === 'one') go('/tab/a') })
  let plus = () => {}
  let first: ReturnType<typeof useNewNoteTabBlock> | null = null
  function Tabs() {
    const [at, setAt] = useState<string>('/tab/a')
    go = path => setAt(path ?? '/')
    useNativePushNavigationBlock({ pathname: at, onRequestRender: path => setAt(path) })
    const notes = useNewNoteTabBlock({ openPlaceInTab: setAt, selectTab: select, tabs: [{ id: 'one' }, { id: 'two' }], activeTabId: at === '/new-thought' ? 'two' : 'one', currentRoute: at, onPhone: true })
    if (first) expect(notes).toBe(first)
    first = notes
    plus = notes[which]
    return <RouteActivityProviderBlock active={at === '/tab/a'}><Place route="/tab/a" /></RouteActivityProviderBlock>
  }
  await act(async () => { render(<Tabs />) })
  await act(async () => { plus() })
  const start = vi.fn()
  answerNewNoteBlock(start)()
  expect(start.mock.calls).toEqual([[asked]])
  expect(shell.stack).toEqual(['/new-thought', '/new-thought'])
  await act(async () => { plus() }) // one more, on the page itself: Back leads where it did
  await says('topChromeNavRequestRender', { path: '/new-thought', direction: 'back' })
  expect(select.mock.calls).toEqual([['one']])
  await says('topChromeNavDidFinish', { path: '/new-thought' })
  expect(shell.stack).toEqual(['/tab/a', '/tab/a'])
  expect(closed).not.toHaveBeenCalled()
  // Come to by its card in the tabs, there is nothing to go back to
  await to('/new-thought')
  expect(shell.stack).toEqual(['/new-thought'])
})

it('Back closes the sheet over a page, and not the page; the address stays', async () => {
  await act(async () => { render(<App />) })
  const closeSheet = vi.fn()
  const gone = openOverlayBlock({ scope: () => null, layer: 100, modal: true, onEscape: closeSheet })
  await says('topChromeNavRequestRender', { path: '/tab/a', direction: 'back' })
  gone()
  await says('topChromeNavDidFinish', { path: '/tab/a' })
  expect(closeSheet).toHaveBeenCalledTimes(1)
  expect(closed).not.toHaveBeenCalled()
  expect(shell.stack).toEqual(['/tab/a', '/tab/a'])
})

it('a sheet over a page with no way back is one step, a menu none', async () => {
  await act(async () => { render(<App />) })
  await to('/')
  const over = (modal: boolean) => openOverlayBlock({ scope: () => null, layer: 100, modal, onEscape: () => {} })
  let gone = () => {}
  await act(async () => { gone = over(true) })
  expect(shell.stack).toEqual(['/', '/'])
  await act(async () => { gone(); gone = over(false) })
  expect(shell.stack).toEqual(['/'])
  gone()
})

it('Back out of a file leads to the page it was opened from, and to the list when the list came first', async () => {
  let at = ''
  let navigate: ReturnType<typeof useNavigate> = () => {}
  const Files = () => { useDocumentStageBlock({ onPhone: true }); return null }
  function Shell() {
    const { pathname, search } = useLocation()
    navigate = useNavigate()
    at = pathname + search
    useWorkspaceTabHistoryBlock({ activeTabId: 'one', currentRoute: at, tabIds: ['one'], pendingNavigationRef: useRef(null) })
    useNativePushNavigationBlock({ pathname, onRequestRender: path => navigate(path) })
    return <RouteActivityProviderBlock active={pathname === '/thinking-space'}><Files /></RouteActivityProviderBlock>
  }
  await act(async () => { render(<MemoryRouter initialEntries={['/reading']}><Shell /></MemoryRouter>) })
  const visit = (to: string) => act(async () => { navigate(to) })
  const back = async () => {
    await says('topChromeNavRequestRender', { path: '/thinking-space', direction: 'back' })
    await says('topChromeNavDidFinish', { path: '/thinking-space' })
  }
  await visit('/thinking-space?file=Books%2Fa.pdf')
  await visit('/thinking-space?file=b.md') // a link in it
  await back()
  expect(at).toBe('/reading')
  expect(shell.stack).toEqual(['/reading'])
  await visit('/thinking-space') // and the file is not open there still
  expect(shell.stack).toEqual(['/thinking-space'])
  await visit('/thinking-space?file=b.md')
  await back()
  expect(at).toBe('/thinking-space')
})
