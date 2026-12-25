// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// A link into a tab's page (Home's feed tile to F9's Feed) carries `show=page`.
// On the iPhone the tab then pushes to its page; before, it showed its list and
// the Feed was one more tap away.

const env = vi.hoisted(() => ({ surface: 'capacitor-ios', calls: [] as string[] }))
vi.mock('@/components/lego_blocks/hooks/shared/useUILayoutBlock', () => ({ useUILayoutBlock: () => ({ layout: { surface: env.surface, mode: 'phone', keyboardVisible: false } }) }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: () => env.surface === 'capacitor-ios' }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', () => ({
  setNativeNavigationStackBlock: async (stack: string[]) => { env.calls.push(`stack ${stack.join(',')}`) },
  pushNativeWithForwardBlock: async (path: string, onForward: () => void) => { env.calls.push(`push ${path}`); onForward() },
}))
// The iPad's edge swipe talks to the native web view; not part of this
vi.mock('@/components/lego_blocks/hooks/shared/useIosSidebarSwipeBlock', () => ({ useIosSidebarSwipeBlock: () => {} }))
const { useWorkspaceShellBlock } = await import('@/components/lego_blocks/hooks/useWorkspaceShellBlock')

const chrome = { id: 't', stateEvent: 's', toggleEvent: 'x', toggleHeaderEvent: 'h', dispatchState: () => {}, dispatchToggle: () => {}, dispatchToggleHeader: () => {} }
function shellAt(address: string, pageWhenAddressHas?: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
  return renderHook(() => ({
    shell: useWorkspaceShellBlock({ route: '/sample', chrome, label: 'sample', collapsedStorageKey: 'k', collapsedStorage: 'session', pageWhenAddressHas }),
    search: useLocation().search,
  }), { wrapper })
}
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

beforeEach(() => { env.surface = 'capacitor-ios'; env.calls = [] })

describe('a link that asks for the page', () => {
  it('opens the page on the iPhone, and leaves the address without the ask', async () => {
    const { result } = shellAt('/sample?subtab=feed&show=page')
    await settle()
    expect(result.current.shell.phoneDetailMode).toBe(true)
    expect(env.calls).toEqual(['stack /sample', 'push /sample'])
    expect(result.current.search).toBe('?subtab=feed')
  })

  it('without it, the iPhone shows the list as before', async () => {
    const { result } = shellAt('/sample?subtab=feed')
    await settle()
    expect(result.current.shell.phoneListMode).toBe(true)
    expect(env.calls).toEqual([])
  })

  it('is for the tab it names only', async () => {
    const { result } = shellAt('/reading?show=page')
    await settle()
    expect(result.current.shell.phoneListMode).toBe(true)
  })
})

// A cold start on `/sample?subtab=feed` showed F9's company list while the
// tab's pill said Feed: the address names the page, so the iPhone opens it.
describe('an address that names the page as the tab opens', () => {
  it('opens that page on the iPhone, once', async () => {
    const { result } = shellAt('/sample?subtab=feed', 'subtab')
    await settle()
    expect(result.current.shell.phoneDetailMode).toBe(true)
    expect(env.calls).toEqual(['stack /sample', 'push /sample'])
    expect(result.current.search).toBe('?subtab=feed')
  })

  it('with show=page as well, pushes only once', async () => {
    shellAt('/sample?subtab=feed&show=page', 'subtab')
    await settle()
    expect(env.calls).toEqual(['stack /sample', 'push /sample'])
  })

  it('an address without it shows the list', async () => {
    const { result } = shellAt('/sample', 'subtab')
    await settle()
    expect(result.current.shell.phoneListMode).toBe(true)
    expect(env.calls).toEqual([])
  })
})

describe('a list of one row', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/sample']}>{children}</MemoryRouter>
  const opened = () => renderHook(({ one }: { one: boolean }) => useWorkspaceShellBlock({ route: '/sample', chrome, label: 'sample', collapsedStorageKey: 'k', collapsedStorage: 'session', phoneSkipsList: one }), { wrapper, initialProps: { one: true } })

  it('is not shown on the iPhone; with a second row by something done there the page stays, and Back leads to the list', async () => {
    const { result, rerender } = opened()
    await settle()
    act(() => { window.dispatchEvent(new Event('pointerdown')) })
    expect([result.current.phoneListMode, result.current.phoneDetailMode]).toEqual([false, false])
    rerender({ one: false })
    await settle()
    expect([result.current.phoneListMode, result.current.phoneDetailMode]).toEqual([false, true])
  })

  it('was only one while the files were read: the list is shown', async () => {
    const { result, rerender } = opened()
    await settle()
    rerender({ one: false })
    await settle()
    expect(result.current.phoneListMode).toBe(true)
  })

  it('changes nothing on the Mac', () => {
    env.surface = 'electron'
    expect(opened().result.current.collapsed).toBe(false)
  })
})
