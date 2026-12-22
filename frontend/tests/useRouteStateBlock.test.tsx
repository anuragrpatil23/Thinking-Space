// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import { useRouteStateBlock } from '@/components/lego_blocks/hooks/shared/useRouteStateBlock'
import { useTabPlaceBlock } from '@/components/lego_blocks/hooks/useTabPlaceBlock'

// A page's place (its view, the thing it shows) lives in its address, so the top bar's Back steps
// through it. Before 2026-12-18 F9 and personal tabs kept it in memory, and Back skipped past it.
const DEFAULTS = { view: 'feed', company: null } as Record<'view' | 'company', string | null>
let seen: { address: string; values: Record<'view' | 'company', string | null>; set: (next: Partial<Record<'view' | 'company', string | null>>, o?: { replace?: boolean }) => void; navigate: NavigateFunction }

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  const [values, set] = useRouteStateBlock('/tab/sample', DEFAULTS)
  seen = { address: `${location.pathname}${location.search}`, values, set, navigate }
  return null
}

const at = (address: string) => render(<MemoryRouter initialEntries={[address]}><Probe /></MemoryRouter>)

describe('a page place kept in its address', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('writes where the page is into a bare address', () => {
    at('/tab/sample')
    expect(seen.address).toBe('/tab/sample?view=feed&company=')
    expect(seen.values).toEqual({ view: 'feed', company: null })
  })

  it('reads an address, and adds a step for each choice that Back undoes', () => {
    at('/tab/sample?view=study&company=')
    act(() => seen.set({ company: 'AAPL' }))
    expect(seen.address).toBe('/tab/sample?view=study&company=AAPL')
    act(() => seen.set({ view: 'gaps', company: null }))
    expect(seen.values).toEqual({ view: 'gaps', company: null })
    act(() => { void seen.navigate(-1) })
    expect(seen.values).toEqual({ view: 'study', company: 'AAPL' })
    act(() => { void seen.navigate(-1) })
    expect(seen.values).toEqual({ view: 'study', company: null })
  })

  it('comes back to where it was from a bare address, and stays put while another page is open', () => {
    at('/tab/sample?view=gaps&company=MSFT')
    act(() => { void seen.navigate('/reading') })
    expect(seen.values).toEqual({ view: 'gaps', company: 'MSFT' })
    act(() => { void seen.navigate('/tab/sample') })
    expect(seen.address).toBe('/tab/sample?view=gaps&company=MSFT')
  })

  it('shows only what an address names: a link to a view does not bring the last company along', () => {
    at('/tab/sample?view=study&company=MSFT')
    act(() => { void seen.navigate('/reading') })
    act(() => { void seen.navigate('/tab/sample?view=feed') })
    expect(seen.values).toEqual({ view: 'feed', company: null })
  })
})

describe("a personal tab's place", () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('keeps one value, objects included, and Back returns to the one before', () => {
    let place: { kind: string; id?: number } = { kind: '' }
    let setPlace: (next: { kind: string; id?: number }) => void = () => undefined
    let navigate: NavigateFunction = () => undefined
    function TabProbe() {
      navigate = useNavigate();
      [place, setPlace] = useTabPlaceBlock<{ kind: string; id?: number }>('plants', { kind: 'today' })
      return null
    }
    render(<MemoryRouter initialEntries={['/tab/plants']}><TabProbe /></MemoryRouter>)
    expect(place).toEqual({ kind: 'today' })
    act(() => setPlace({ kind: 'plant', id: 3 }))
    expect(place).toEqual({ kind: 'plant', id: 3 })
    act(() => { void navigate(-1) })
    expect(place).toEqual({ kind: 'today' })
  })
})
