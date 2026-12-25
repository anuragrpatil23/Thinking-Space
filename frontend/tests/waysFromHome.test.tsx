// @vitest-environment jsdom
// A note opened from the iPhone's Home: Back leads to Home, though the note stands in Files, whose list is another place.
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const shell = vi.hoisted(() => ({ stack: [] as string[], push: null as null | ((path: string) => void) }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async load => ({
  ...await load<object>(),
  setNativeNavigationStackBlock: async (stack: string[]) => { shell.stack = stack },
  pushNativeNavigationBlock: async (path: string) => { shell.push?.(path) },
}))
import { useRef } from 'react'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { invokeNativeBackHandlerBlock, useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useDocumentStageBlock } from '@/components/lego_blocks/hooks/shared/useDocumentStageBlock'
import { useWaysFromHomeBlock } from '@/components/lego_blocks/hooks/shared/useWaysFromHomeBlock'
import { useWorkspaceTabHistoryBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { setNativeFrontBlock } from '@/services/lego_blocks/units/nativeStepsBlock'

const FILES = '/thinking-space'
const at = (path: string) => `${FILES}?file=${encodeURIComponent(path)}`
const done = vi.fn()
let ways: ReturnType<typeof useWaysFromHomeBlock>
let go: (address: string) => void
let address = ''
let isDrawing = false
function Home() { ways = useWaysFromHomeBlock(true); return null }
function Files() {
  const stage = useDocumentStageBlock({ onPhone: true })
  useNativeBackHandlerBlock({ active: isDrawing && stage.file !== null, route: FILES, onBack: () => { done(); isDrawing = false; return false } })
  return null
}
function App() {
  const { pathname, search } = useLocation()
  go = useNavigate()
  shell.push = go
  address = pathname + search
  setNativeFrontBlock(pathname)
  useWorkspaceTabHistoryBlock({ activeTabId: 'one', currentRoute: address, tabIds: ['one'], pendingNavigationRef: useRef(null) })
  return <>
    <RouteActivityProviderBlock active={pathname === '/'}><Home /></RouteActivityProviderBlock>
    <RouteActivityProviderBlock active={pathname === FILES}><Files /></RouteActivityProviderBlock>
  </>
}
/** As useNativePushNavigationBlock does it: true, and the address is the page's own to change. */
const back = async () => { let stays = false; await act(async () => { stays = await invokeNativeBackHandlerBlock() }); return stays }

beforeEach(async () => {
  isDrawing = false
  done.mockClear()
  await act(async () => { render(<MemoryRouter><App /></MemoryRouter>) })
})
afterEach(cleanup)

it('Back leads to Home in one step, a second time too, and past a link followed in it', async () => {
  for (const note of ['Areas/Garden, this year.md', 'thoughts/2026-12-25.md']) {
    await act(async () => { ways.openNote(at(note)) })
    expect(address).toBe(at(note))
    if (note.startsWith('thoughts')) await act(async () => { go(at('b.md')) })
    expect(await back()).toBe(true)
    expect(address).toBe('/')
  }
})

it('a drawing being edited is saved by Back first, and left by the next', async () => {
  isDrawing = true
  await act(async () => { ways.openNote(at('a.excalidraw.md')) })
  await back()
  expect(done).toHaveBeenCalledTimes(1)
  expect(address).toBe(at('a.excalidraw.md'))
  await act(async () => { go(at('b.md')) })
  await back()
  expect(address).toBe('/')
})

it('a note opened in Files goes back to the list there', async () => {
  await act(async () => { go(FILES) })
  await act(async () => { go(at('a.md')) })
  expect(await back()).toBe(false) // the phone then asks for the list
})
