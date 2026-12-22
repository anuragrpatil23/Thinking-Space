// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useContext, useEffect } from 'react'
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import KeptPlacesBlock from '@/components/lego_blocks/units/KeptPlacesBlock'
import { FrozenRouteBlock } from '@/components/lego_blocks/units/FrozenRouteBlock'
import { useRouteActivityBlock, useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { keptPlaceKeyBlock, visitKeptPlaceBlock, type KeptPlaceBlock } from '@/services/lego_blocks/units/keptPlacesBlock'

// Switching places must cost almost nothing on a return visit (docs/reference/blocks/
// app-shell-and-navigation.md, "Switching places"). Measured 2026-12-22: Home, Vault graph,
// Reading and Settings were thrown away on leave and rebuilt on return (Vault graph 3-8 s), and
// the places kept behind the screen redrew on every switch through the router's location. This
// counts the work of a switch (mounts, draws, navigations), not its time, so a busy machine
// cannot make it pass or fail.

const counts: Record<string, { mounts: number; draws: number }> = {}
let navigateFromPage: Record<string, NavigateFunction> = {}
let shellNavigate: NavigateFunction

function Page({ name }: { name: string }) {
  const navigate = useNavigate() // reads the location, as Home and F9 do
  useLocation()
  const active = useRouteActivityBlock()
  counts[name] ??= { mounts: 0, draws: 0 }
  counts[name].draws++
  navigateFromPage[name] = navigate
  useEffect(() => { counts[name].mounts++ }, [name])
  return <div data-active={active}>{name}</div>
}

let sheetKeys: string[] = []

// A page with an open sheet and a page key of its own, as si-research and the AI activity
// transcript have: the shared pieces and useRouteActivityListenerBlock must keep both deaf while hidden.
function SheetPage() {
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (shownRef.current && e.key === 'ArrowRight') sheetKeys.push('page') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shownRef])
  return (
    <SheetFrameBlock sheetKey="test" ariaLabel="Test sheet" defaultWidth={400} onClose={() => { sheetKeys.push("close") }}>
      <div data-testid="sheet">sheet<input data-testid="typed" /></div>
    </SheetFrameBlock>
  )
}

function Shell() {
  shellNavigate = useNavigate()
  return null
}

// Built once, as AppRoutesBlock memoises it: a new table would draw every kept page again.
const ROUTES = (
  <Routes>
    <Route path="/" element={<Page name="home" />} />
    <Route path="/vault-graph" element={<Page name="graph" />} />
    <Route path="/settings" element={<Page name="settings" />} />
    <Route path="/tab/:id" element={<Page name="tab" />} />
    <Route path="/tools" element={<Page name="tools" />} />
    <Route path="/board" element={<Navigate to="/worked-on" replace />} />
    <Route path="/worked-on" element={<Page name="worked-on" />} />
    <Route path="/reading" element={<Page name="reading" />} />
    <Route path="/feed" element={<Page name="feed" />} />
    <Route path="/si-research" element={<SheetPage />} />
  </Routes>
)

function App({ budget = 6, alwaysKept = new Set<string>() }: { budget?: number; alwaysKept?: ReadonlySet<string> }) {
  return (
    <MemoryRouter initialEntries={['/']}>
      <Shell />
      <KeptPlacesBlock budget={budget} alwaysKept={alwaysKept} homeIsCanvas={false} routes={ROUTES} showRoutes />
    </MemoryRouter>
  )
}

const go = (to: string) => act(() => { void shellNavigate(to) })
const snapshot = () => JSON.parse(JSON.stringify(counts)) as typeof counts
const since = (before: typeof counts, name: string) => ({
  mounts: (counts[name]?.mounts ?? 0) - (before[name]?.mounts ?? 0),
  draws: (counts[name]?.draws ?? 0) - (before[name]?.draws ?? 0),
})

describe('switching between kept places', () => {
  beforeEach(() => { for (const key of Object.keys(counts)) delete counts[key]; navigateFromPage = {}; sheetKeys = [] })
  afterEach(cleanup)

  it('a return visit mounts nothing, and hidden places are not drawn', () => {
    render(<App />)
    go('/vault-graph')
    go('/settings')
    const before = snapshot()
    go('/')
    go('/vault-graph')
    go('/settings')
    expect(since(before, 'home').mounts).toBe(0)
    expect(since(before, 'graph').mounts).toBe(0)
    expect(since(before, 'settings').mounts).toBe(0)
    // Shown again: drawn once each to say so (useRouteActivityBlock), never while hidden.
    expect(since(before, 'home').draws).toBeLessThanOrEqual(2)
    expect(since(before, 'graph').draws).toBeLessThanOrEqual(2)
  })

  it('a switch between two places does not draw a third one kept behind them', () => {
    render(<App />)
    go('/vault-graph')
    go('/settings')
    const before = snapshot()
    go('/vault-graph')
    go('/settings')
    go('/vault-graph')
    expect(since(before, 'home')).toEqual({ mounts: 0, draws: 0 })
  })

  it('a redraw of the shell does not draw the page on screen', () => {
    const { rerender } = render(<App />)
    go('/vault-graph')
    const before = snapshot()
    rerender(<App />)
    rerender(<App />)
    expect(since(before, 'graph')).toEqual({ mounts: 0, draws: 0 })
  })

  it('a place not kept (Tools) still works, and keeps the others', () => {
    render(<App />)
    go('/tools')
    expect(counts.tools.mounts).toBe(1)
    const before = snapshot()
    go('/')
    expect(since(before, 'home').mounts).toBe(0)
  })

  it('a hidden place cannot navigate, a shown one can', () => {
    render(<App />)
    go('/settings')
    act(() => { void navigateFromPage.home('/vault-graph') })
    expect(document.querySelector('[data-ltm-kept-place="/settings"]')?.getAttribute('aria-hidden')).toBe('false')
    act(() => { void navigateFromPage.settings('/vault-graph') })
    expect(document.querySelector('[data-ltm-kept-place="/vault-graph"]')?.getAttribute('aria-hidden')).toBe('false')
  })

  it('a place that redirects is not kept, so it redirects again on return', () => {
    render(<App />)
    go('/board')
    expect(document.querySelector('[data-ltm-kept-place="/board"]')).toBeNull()
    go('/')
    go('/board')
    expect(document.querySelector('[data-ltm-kept-place="/worked-on"]')?.getAttribute('aria-hidden')).toBe('false')
  })

  it('a place with a reader, an editor or media is let go when you leave it', () => {
    // Reading's readers (page keys, the pacer, reading time, the keep-awake lease), Feed's reels
    // (video, audio, the phone's immersion lease) and the Home canvas (web cards, note editors)
    // must stop, not hide: they unmount as before.
    render(<App />)
    go('/reading')
    go('/feed')
    go('/')
    expect(counts.reading.mounts).toBe(1)
    expect(document.body.textContent).not.toContain('reading')
    expect(document.body.textContent).not.toContain('feed')
    go('/reading')
    expect(counts.reading.mounts).toBe(2)
    expect(keptPlaceKeyBlock('/textbooks')).toBeNull()
    expect(keptPlaceKeyBlock('/home-canvas')).toBeNull()
    expect(keptPlaceKeyBlock('/', true)).toBeNull()
    expect(keptPlaceKeyBlock('/')).toBe('/')
  })

  it('a hidden place hears no keys, and its sheet is hidden with what was typed in it', () => {
    render(<App />)
    go('/si-research')
    const typed = () => document.querySelector('[data-testid="typed"]') as HTMLInputElement
    typed().value = 'half a sentence'
    const hidden = () => document.querySelector('[data-testid="sheet"]')?.closest('[aria-hidden="true"]') ?? null
    expect(hidden()).toBeNull()
    go('/settings')
    expect(hidden()).not.toBeNull()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })) })
    expect(sheetKeys).toEqual([])
    go('/si-research')
    expect(hidden()).toBeNull()
    expect(typed().value).toBe('half a sentence')
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(sheetKeys).toEqual(['close'])
  })

  it('a page that rewrites its own address on arrival does not push others out', () => {
    render(<App />)
    go('/vault-graph')
    go('/tools')
    act(() => { void shellNavigate('/tools?view=a', { replace: true }) })
    act(() => { void shellNavigate('/tools?view=b', { replace: true }) })
    expect(document.querySelector('[data-ltm-kept-place="/vault-graph"]')).not.toBeNull()
    expect(document.querySelector('[data-ltm-kept-place="/"]')).not.toBeNull()
  })

  it('a tab that asked to stay loaded (keepMounted) is never let go, and takes no place in the budget', () => {
    render(<App budget={1} alwaysKept={new Set(['/tab/f9'])} />)
    go('/tab/f9')
    go('/vault-graph')
    go('/settings')
    const before = snapshot()
    go('/tab/f9')
    expect(since(before, 'tab').mounts).toBe(0)
    expect(document.querySelectorAll('[data-ltm-kept-place]')).toHaveLength(2) // the tab, and the one place the budget allows
    go('/si-research')
    expect(document.querySelector('[data-ltm-kept-place="/tab/f9"]')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('lets the oldest place go past the budget', () => {
    render(<App budget={2} />)
    go('/vault-graph')
    go('/settings')
    expect(document.querySelectorAll('[data-ltm-kept-place]')).toHaveLength(2)
    const before = snapshot()
    go('/')
    expect(since(before, 'home').mounts).toBe(1)
  })
})

describe('the kept list', () => {
  const at = (pathname: string, search = '', key = Math.random().toString(36)): KeptPlaceBlock['location'] => ({ pathname, search, hash: '', state: null, key })

  it('keeps the same location object for the same address, so a page sees no change', () => {
    const first = visitKeptPlaceBlock([], at('/'), 6)
    const back = visitKeptPlaceBlock(visitKeptPlaceBlock(first, at('/settings'), 6), at('/'), 6)
    expect(back[0].location).toBe(first[0].location)
    expect(visitKeptPlaceBlock(back, at('/'), 6)).toBe(back)
  })

  it('takes the new address when it changed', () => {
    const first = visitKeptPlaceBlock([], at('/settings', '?tab=a'), 6)
    expect(visitKeptPlaceBlock(first, at('/settings', '?tab=b'), 6)[0].location.search).toBe('?tab=b')
  })

  it('ignores places that are not kept', () => {
    const kept = visitKeptPlaceBlock([], at('/'), 6)
    expect(visitKeptPlaceBlock(kept, at('/thinking-space'), 6)).toBe(kept)
    expect(visitKeptPlaceBlock(kept, at('/ai/schedules/x'), 6)).toBe(kept)
  })
})

describe('a page kept mounted by the shell (Explorer, organizer, New Note, F9)', () => {
  afterEach(cleanup)

  it('is not drawn when the address changes while it is hidden', () => {
    let draws = 0
    function Kept() { useLocation(); draws++; return null }
    function Frame() {
      const location = useLocation()
      shellNavigate = useNavigate()
      return <FrozenRouteBlock active={location.pathname === '/webull'}><Kept /></FrozenRouteBlock>
    }
    render(<MemoryRouter initialEntries={['/webull']}><Frame /></MemoryRouter>)
    go('/feed')
    const hidden = draws
    go('/settings')
    go('/reading')
    go('/settings?tab=ai')
    expect(draws).toBe(hidden)
  })
})

// KeptPlacesBlock and FrozenRouteBlock rely on react-router's internal contexts. A router upgrade
// that renames or reshapes them must fail here, loudly, not quietly redraw every hidden page.
describe('the react-router internals the kept places use', () => {
  afterEach(cleanup)

  it('still exports the location and navigation contexts', async () => {
    const router = await import('react-router-dom')
    expect(router.UNSAFE_LocationContext).toBeDefined()
    expect(router.UNSAFE_NavigationContext).toBeDefined()
  })

  it('reads the location from the location context, and navigates through the navigator', async () => {
    const { UNSAFE_LocationContext: LocationContext, UNSAFE_NavigationContext: NavigationContext } = await import('react-router-dom')
    let seen = ''
    let navigator: { push?: unknown; replace?: unknown; go?: unknown; createHref?: unknown } = {}
    function Probe() {
      seen = useLocation().pathname
      navigator = useContext(NavigationContext).navigator as typeof navigator
      return null
    }
    const held = { location: { pathname: '/held', search: '', hash: '', state: null, key: 'k' }, navigationType: 'POP' }
    render(<MemoryRouter initialEntries={['/now']}><LocationContext.Provider value={held as never}><Probe /></LocationContext.Provider></MemoryRouter>)
    expect(seen).toBe('/held')
    for (const method of ['push', 'replace', 'go', 'createHref'] as const) expect(typeof navigator[method]).toBe('function')
  })
})
