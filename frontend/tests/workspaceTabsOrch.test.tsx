// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useWorkspaceTabsOrch } from '@/components/orchestrators/useWorkspaceTabsOrch'
import { readScopedAppShellActiveTabIdBlock, readScopedAppShellTabsBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { announcePathMovedBlock } from '@/services/lego_blocks/units/pathMovedBlock'
import { getWindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async load => ({ ...await load<object>(), isCapacitorNative: vi.fn(() => false) }))

// The tab strip of a window: what opens, closes and follows the address, and what is there after a restart.

const windowContext = getWindowContextBlock()
const LABELS = new Map([['/', 'Home'], ['/settings', 'Settings'], ['/feed', 'Feed']])

function useTabsAtTheAddress() {
  const location = useLocation()
  return { path: location.pathname, tabs: useWorkspaceTabsOrch({ windowContext, location, currentRoute: location.pathname + location.search, routeLabelByPath: LABELS }) }
}
const open = (at = '/') => renderHook(useTabsAtTheAddress, { wrapper: ({ children }) => <MemoryRouter initialEntries={[at]}>{children}</MemoryRouter> }).result
const routes = (result: ReturnType<typeof open>) => result.current.tabs.workspaceTabs.map(tab => tab.route)
const openInNewTab = (route: string) => act(() => { window.dispatchEvent(new CustomEvent('ltm:workspace-open-route-in-new-tab', { detail: route })) })
const saved = () => ({ routes: readScopedAppShellTabsBlock(windowContext).map(tab => tab.route), active: readScopedAppShellActiveTabIdBlock(windowContext) })

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('a route opened in a new tab comes to the front, and each tab goes back to its own place', () => {
  const result = open('/settings')
  openInNewTab('/feed')
  expect([result.current.path, routes(result), result.current.tabs.activeWorkspaceTabLabel]).toEqual(['/feed', ['/settings', '/feed'], 'Feed'])
  act(() => result.current.tabs.handleSelectWorkspaceTab(result.current.tabs.workspaceTabs[0].id))
  expect([result.current.path, routes(result), result.current.tabs.activeWorkspaceTabLabel]).toEqual(['/settings', ['/settings', '/feed'], 'Settings'])
  expect(result.current.tabs.pendingWorkspaceTabNavigationRef.current).toBeNull()
})

it('closing the front tab shows the one before it; closing another leaves you where you are; the last one stays', () => {
  const result = open('/settings')
  openInNewTab('/feed')
  act(() => result.current.tabs.handleCreateWorkspaceTab())
  expect([result.current.path, routes(result)]).toEqual(['/', ['/settings', '/feed', '/']])
  act(() => result.current.tabs.handleCloseWorkspaceTab(result.current.tabs.workspaceTabs[2].id))
  expect([result.current.path, routes(result)]).toEqual(['/feed', ['/settings', '/feed']])
  act(() => result.current.tabs.handleCloseWorkspaceTab(result.current.tabs.workspaceTabs[0].id))
  expect([result.current.path, routes(result)]).toEqual(['/feed', ['/feed']])
  act(() => result.current.tabs.handleCloseWorkspaceTab(result.current.tabs.workspaceTabs[0].id))
  expect(routes(result)).toEqual(['/feed'])
})

it('the tabs and the one in front are saved after a moment', () => {
  const result = open('/settings')
  openInNewTab('/feed')
  expect(saved().routes).not.toContain('/feed')
  act(() => { vi.advanceTimersByTime(500) })
  expect(saved()).toEqual({ routes: ['/settings', '/feed'], active: result.current.tabs.workspaceTabs[1].id })
  cleanup()
  const again = open('/feed')
  expect([routes(again), again.current.tabs.activeWorkspaceTab?.route]).toEqual([['/settings', '/feed'], '/feed'])
})

it('a window that goes away saves at once', () => {
  const result = open('/settings')
  openInNewTab('/feed')
  act(() => { window.dispatchEvent(new Event('pagehide')) })
  expect(saved()).toEqual({ routes: ['/settings', '/feed'], active: result.current.tabs.workspaceTabs[1].id })
})

it('a page may name its tab, while it is the page in front', () => {
  const result = open('/feed')
  act(() => result.current.tabs.syncActiveWorkspaceTabLabel('/settings', 'Not here'))
  expect(result.current.tabs.workspaceTabs[0].label).toBe('Feed')
  act(() => result.current.tabs.syncActiveWorkspaceTabLabel('/feed', 'Moon news'))
  expect(result.current.tabs.workspaceTabs[0].label).toBe('Moon news')
})

it('the one place for a new note opens in its own tab, and is gone back to when a tab has it', () => {
  const result = open('/settings')
  act(() => result.current.tabs.openPlaceInTab('/new-thought'))
  expect([result.current.path, routes(result)]).toEqual(['/new-thought', ['/settings', '/new-thought']])
  act(() => result.current.tabs.openPlaceInTab('/new-thought'))
  act(() => result.current.tabs.handleSelectWorkspaceTab(result.current.tabs.workspaceTabs[0].id))
  expect(result.current.path).toBe('/settings')
  act(() => result.current.tabs.openPlaceInTab('/new-thought'))
  expect([result.current.path, routes(result)]).toEqual(['/new-thought', ['/settings', '/new-thought']])
})

it('the phone, started on Home, brings the Home tab to the front: the note keeps its own tab and name, and is gone back to in it', () => {
  vi.mocked(isCapacitorNative).mockReturnValue(true)
  open('/')
  openInNewTab('/settings')
  act(() => { vi.advanceTimersByTime(500) })
  cleanup()
  const again = open('/')
  expect([again.current.path, routes(again), again.current.tabs.activeWorkspaceTabLabel]).toEqual(['/', ['/', '/settings'], 'Home'])
  act(() => again.current.tabs.goBackTo('/settings'))
  expect([again.current.path, routes(again), again.current.tabs.activeWorkspaceTabLabel]).toEqual(['/settings', ['/', '/settings'], 'Settings'])
  vi.mocked(isCapacitorNative).mockReturnValue(false)
})

it('the Mac starts at no address: the tab that was in front is in front again, on its own page', () => {
  open('/settings')
  openInNewTab('/feed')
  act(() => { vi.advanceTimersByTime(500) })
  cleanup()
  const again = open('/')
  expect([again.current.path, routes(again), again.current.tabs.activeWorkspaceTabLabel]).toEqual(['/feed', ['/settings', '/feed'], 'Feed'])
  act(() => { vi.advanceTimersByTime(500) })
  expect(saved().routes).toEqual(['/settings', '/feed'])
})

it('every tab is there after a restart, however many there are', () => {
  open('/settings')
  for (let n = 0; n < 30; n += 1) openInNewTab(`/feed?n=${n}`)
  act(() => { vi.advanceTimersByTime(500) })
  cleanup()
  const again = open('/')
  expect([again.current.path, routes(again).length, again.current.tabs.activeWorkspaceTab?.route]).toEqual(['/feed', 31, '/feed?n=29'])
})

it('a new window opened at Home stays on Home, whatever the other windows have saved', () => {
  open('/settings')
  act(() => { vi.advanceTimersByTime(500) })
  cleanup()
  const newWindow = { ...windowContext, browserWindowId: 7, sessionId: 'window-new', isMainWindow: false }
  const { result } = renderHook(() => {
    const location = useLocation()
    return { path: location.pathname, tabs: useWorkspaceTabsOrch({ windowContext: newWindow, location, currentRoute: location.pathname, routeLabelByPath: LABELS }) }
  }, { wrapper: ({ children }) => <MemoryRouter initialEntries={['/']}>{children}</MemoryRouter> })
  expect([result.current.path, result.current.tabs.workspaceTabs.map(tab => tab.route)]).toEqual(['/', ['/']])
})

it('a folder renamed in one tab is followed by the tabs that show a note in it, and by another window', async () => {
  const result = open('/settings')
  openInNewTab('/thinking-space?file=plans%2Fmoon%20base.md')
  openInNewTab('/thinking-space?file=plans-old%2Fa.md')
  act(() => announcePathMovedBlock({ from: 'plans', to: 'archive/plans' }))
  const files = () => result.current.tabs.workspaceTabs.map(tab => new URLSearchParams(tab.route.split('?')[1]).get('file'))
  expect(files()).toEqual([null, 'archive/plans/moon base.md', 'plans-old/a.md'])
  act(() => result.current.tabs.handleSelectWorkspaceTab(result.current.tabs.workspaceTabs[1].id))
  expect(result.current.tabs.activeWorkspaceTabLabel).toBe('Space · moon base.md')

  vi.useRealTimers()
  const otherWindow = new BroadcastChannel('thinkspc:path-moved')
  otherWindow.postMessage({ from: 'archive/plans/moon base.md', to: 'moon.md' })
  await waitFor(() => expect(files()[1]).toBe('moon.md'))
  otherWindow.close()
})
