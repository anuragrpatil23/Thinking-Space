import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRouteStateBlock } from '@/components/lego_blocks/hooks/shared/useRouteStateBlock'
import { personalTabPlaceRouteBlock, personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { noteTabStartBlock } from '@/services/lego_blocks/units/tabStartBlock'

/**
 * Where a personal tab is: its open view, the thing selected. Used like useState, but kept in the
 * tab's address, so the top bar's Back and Forward (⌘[ ⌘], the mouse, the swipe) step through it.
 * `initial` is also the tab's start, which the menu on Back offers.
 * One value per tab: put everything that says where the tab is in it ({ view, id }).
 * Read it as possibly old: an address from before the tab changed shape gives what it held then.
 */
export function useTabPlaceBlock<T>(tabId: string, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const initialRef = useRef(initial)
  const defaults = useMemo(() => ({ place: JSON.stringify(initialRef.current) }), [])
  const [values, set] = useRouteStateBlock(personalTabRouteBlock(tabId), defaults)
  useEffect(() => noteTabStartBlock(personalTabPlaceRouteBlock(tabId, initialRef.current)), [tabId])
  const value = useMemo(() => {
    try { return values.place ? JSON.parse(values.place) as T : initialRef.current } catch { return initialRef.current }
  }, [values.place])
  const latest = useRef(value)
  latest.current = value
  const setPlace = useCallback((next: T | ((prev: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (prev: T) => T)(latest.current) : next
    latest.current = resolved
    set({ place: JSON.stringify(resolved) })
  }, [set])
  return [value, setPlace]
}

/**
 * Goes to another tab, at the place given: `openTab('plants', { page: 96, side: null })`. Back returns
 * here. The place is what that tab keeps with useTabPlaceBlock; without one it opens as it was left.
 */
export function useOpenTabBlock(): (tabId: string, place?: unknown) => void {
  const navigate = useNavigate()
  return useCallback((tabId, place) => {
    navigate(place === undefined ? personalTabRouteBlock(tabId) : personalTabPlaceRouteBlock(tabId, place))
  }, [navigate])
}
