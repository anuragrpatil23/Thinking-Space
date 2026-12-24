// @vitest-environment jsdom
// The iPhone's Back after going to another place by a tab's card, the search or a link: no slide, so nothing was counted.
import { act, cleanup, render } from '@testing-library/react'
import { useState } from 'react'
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
  act(() => { invokeNativeBackHandlerBlock() })
  expect(closed.mock.calls).toEqual([['/tab/a']])
  await to('/')
  expect(invokeNativeBackHandlerBlock()).toBe(false)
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
  act(() => { invokeNativeBackHandlerBlock() })
  expect(closed.mock.calls).toEqual([['/tab/f article']])
})
