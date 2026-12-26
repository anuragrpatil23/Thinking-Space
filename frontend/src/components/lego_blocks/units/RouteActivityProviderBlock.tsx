import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'

export const RouteActivityContextBlock = createContext(true)

/** The same answer as RouteActivityContextBlock, to listen to without being drawn again: a timer
 *  that stops while its page is hidden (useVisibleIntervalBlock) must not redraw the page that
 *  holds it on each switch. Home's clocks did, and its charts animated every bar again. */
export interface RouteActivityStoreBlock {
  active: boolean
  subscribe: (listener: () => void) => () => void
}

const ALWAYS_ACTIVE_STORE: RouteActivityStoreBlock = { active: true, subscribe: () => () => {} }
export const RouteActivityStoreContextBlock = createContext<RouteActivityStoreBlock>(ALWAYS_ACTIVE_STORE)

function createStore(active: boolean): RouteActivityStoreBlock & { set: (next: boolean) => void } {
  const listeners = new Set<() => void>()
  const store = {
    active,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    set: (next: boolean) => {
      if (store.active === next) return
      store.active = next
      for (const listener of [...listeners]) listener()
    },
  }
  return store
}

interface RouteActivityProviderBlockProps {
  active: boolean
  children: ReactNode
}

/** What is inside a hidden place is hidden, whatever it says of itself. */
export default function RouteActivityProviderBlock({
  active: isShown,
  children,
}: RouteActivityProviderBlockProps) {
  const active = useContext(RouteActivityContextBlock) && isShown
  const [store] = useState(() => createStore(active))
  useLayoutEffect(() => { store.set(active) }, [store, active])
  return (
    <RouteActivityStoreContextBlock.Provider value={store}>
      <RouteActivityContextBlock.Provider value={active}>
        {children}
      </RouteActivityContextBlock.Provider>
    </RouteActivityStoreContextBlock.Provider>
  )
}
