// @vitest-environment jsdom
// A note opened from the iPhone's Home: Back leads to Home, though the note stands in Files, which has steps of its own.
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({ stack: [] as string[], push: null as null | ((path: string) => void) }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async load => ({
  ...await load<object>(),
  setNativeNavigationStackBlock: async (stack: string[]) => { shell.stack = stack },
  pushNativeNavigationBlock: async (path: string) => { shell.push?.(path) },
}))
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { invokeNativeBackHandlerBlock, useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useWaysFromHomeBlock } from '@/components/lego_blocks/hooks/shared/useWaysFromHomeBlock'
import { nativeStackBlock, setNativeFrontBlock } from '@/services/lego_blocks/units/nativeStepsBlock'

const FILES = '/thinking-space'
const at = (path: string) => `${FILES}?file=${encodeURIComponent(path)}`
const filesBack = vi.fn()
let ways: ReturnType<typeof useWaysFromHomeBlock>
let go: (address: string) => void
let address = ''
function Home() { ways = useWaysFromHomeBlock(true); return null }
/** Files, two folders in, with the note of its address open: three steps. */
function Files() {
  const isOpen = useLocation().search !== ''
  useNativeBackHandlerBlock({ active: isOpen, route: FILES, steps: () => 3, onBack: filesBack })
  return null
}
function App() {
  const { pathname, search } = useLocation()
  go = useNavigate()
  shell.push = go
  address = pathname + search
  setNativeFrontBlock(pathname)
  return <>
    <RouteActivityProviderBlock active={pathname === '/'}><Home /></RouteActivityProviderBlock>
    <RouteActivityProviderBlock active={pathname === FILES}><Files /></RouteActivityProviderBlock>
  </>
}
const back = () => act(async () => { await invokeNativeBackHandlerBlock() })

beforeEach(async () => {
  filesBack.mockClear()
  await act(async () => { render(<MemoryRouter><App /></MemoryRouter>) })
})
afterEach(cleanup)

it('Back leads to Home in one step, a second time too', async () => {
  for (const note of ['Areas/Garden, this year.md', 'thoughts/2026-12-25.md']) {
    await act(async () => { ways.openNote(at(note)) })
    expect(address).toBe(at(note))
    expect(nativeStackBlock(FILES)).toEqual(['/', FILES])
    await back()
    expect(address).toBe('/')
  }
  expect(filesBack).not.toHaveBeenCalled()
})

it('after a link in the note, and for a note opened in Files, Back is that of Files', async () => {
  await act(async () => { ways.openNote(at('a.md')) })
  await act(async () => { go(at('b.md')) })
  expect(nativeStackBlock(FILES)).toEqual([FILES, FILES, FILES, FILES])
  await act(async () => { go(at('a.md')) })
  await back()
  expect(filesBack).toHaveBeenCalledTimes(1)
})
