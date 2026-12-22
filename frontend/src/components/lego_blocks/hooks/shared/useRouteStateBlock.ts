import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { noteRouteReplaceBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'

/**
 * Where a page is (its open view, the thing it shows), kept in its address, so Back and Forward
 * step through it like any other place (useWorkspaceTabHistoryBlock records each address a tab
 * visits). `route` is the page's path; each key of `defaults` is one query parameter, null when
 * nothing is chosen. Every key is always written, so an old address means exactly what it showed.
 *
 * Arriving at the bare route (the rail, a link without parameters) shows where the page was last,
 * from this visit's memory, and rewrites that address in place rather than adding a step. An address
 * that names any key says the whole place: a key it leaves out is its default, not the last one
 * (a link to the Feed must not open on the company looked at before). Away from
 * `route` (the page kept mounted behind another), the values stay as they were.
 *
 * `set(next)` adds a step; `set(next, { replace: true })` corrects the current one (a choice that
 * no longer exists), which Back should not stop at.
 */
export function useRouteStateBlock<K extends string>(
  route: string,
  defaults: Record<K, string | null>,
): [Record<K, string | null>, (next: Partial<Record<K, string | null>>, options?: { replace?: boolean }) => void] {
  const location = useLocation()
  const navigate = useNavigate()
  const keys = useMemo(() => Object.keys(defaults) as K[], [defaults])
  const memoryKey = `route-state:${route}`
  const onRoute = location.pathname === route
  const params = useMemo(() => new URLSearchParams(location.search), [location.search])

  const memory = useMemo<Partial<Record<K, string | null>>>(() => {
    try { return JSON.parse(sessionStorage.getItem(memoryKey) ?? '{}') as Partial<Record<K, string | null>> } catch { return {} }
    // Read again whenever the address changes: the memory is written below on every arrival
  }, [memoryKey, location.key]) // eslint-disable-line react-hooks/exhaustive-deps

  const named = onRoute && keys.some(key => params.has(key))
  const values = useMemo(() => Object.fromEntries(keys.map(key => {
    if (named) return [key, params.has(key) ? params.get(key) || null : defaults[key]]
    return [key, key in memory ? memory[key] ?? null : defaults[key]]
  })) as Record<K, string | null>, [keys, named, params, memory, defaults])

  const latest = useRef(values)
  latest.current = values

  const addressOf = useCallback((next: Record<K, string | null>) => {
    const query = new URLSearchParams(onRoute ? location.search : '')
    for (const key of keys) query.set(key, next[key] ?? '')
    return `${route}?${query.toString()}`
  }, [keys, location.search, onRoute, route])

  useEffect(() => {
    if (!onRoute) return
    try { sessionStorage.setItem(memoryKey, JSON.stringify(values)) } catch { /* quota */ }
    // The bare route: write where the page is into this address, without a new step
    if (keys.some(key => !params.has(key))) {
      const address = addressOf(values)
      noteRouteReplaceBlock(address)
      navigate(address, { replace: true })
    }
  }, [onRoute, values, keys, params, memoryKey, addressOf, navigate])

  const set = useCallback((next: Partial<Record<K, string | null>>, options?: { replace?: boolean }) => {
    const merged = { ...latest.current, ...next }
    if (keys.every(key => merged[key] === latest.current[key])) return
    latest.current = merged
    if (!onRoute) {
      try { sessionStorage.setItem(memoryKey, JSON.stringify(merged)) } catch { /* quota */ }
      return
    }
    const address = addressOf(merged)
    if (options?.replace) noteRouteReplaceBlock(address)
    navigate(address, { replace: options?.replace })
  }, [keys, onRoute, memoryKey, addressOf, navigate])

  return [values, set]
}
