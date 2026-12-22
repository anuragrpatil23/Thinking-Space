import { useContext, useEffect, useMemo, useRef } from 'react'
import { RouteActivityContextBlock, RouteActivityStoreContextBlock } from '@/components/lego_blocks/units/RouteActivityProviderBlock'

export function useRouteActivityBlock(): boolean {
  return useContext(RouteActivityContextBlock)
}

/** Calls `onChange(active)` when the page holding it is hidden or shown again, without drawing
 *  that page again (useRouteActivityBlock would). Returns a ref holding the current answer. */
export function useRouteActivityListenerBlock(onChange: (active: boolean) => void): { readonly current: boolean } {
  const store = useContext(RouteActivityStoreContextBlock)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  useEffect(() => store.subscribe(() => onChangeRef.current(store.active)), [store])
  return useMemo(() => ({ get current() { return store.active } }), [store])
}
