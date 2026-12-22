import { memo, useContext, useRef, type ContextType, type ReactNode } from 'react'
import { UNSAFE_LocationContext as LocationContext } from 'react-router-dom'

/**
 * Wraps a persistent-mounted route surface and freezes its React subtree
 * when inactive. The last rendered output is preserved in the DOM (hidden
 * via CSS by the parent), but React reconciliation is skipped after the
 * first inactive render so child cleanup hooks can still observe the
 * active -> inactive transition.
 *
 * This prevents hidden routes (e.g. ThinkingSpace while viewing Chat)
 * from re-rendering when App.tsx state changes.
 *
 * The router's location is frozen the same way. A memo does not stop a
 * context, and the kept pages read the address (useLocation,
 * useRouteStateBlock), so before this every switch anywhere redrew every
 * hidden page: 1,000-3,000 components per switch on the made-up vault
 * (scripts/look/switchBench.mjs). A hidden page sees the address of the
 * moment it was hidden, which is not its own, and nothing after.
 */
export function FrozenRouteBlock({
  active,
  children,
}: {
  active: boolean
  children: ReactNode
}) {
  const location = useContext(LocationContext)
  const frozenRef = useRef<ReactNode>(children)
  const frozenLocationRef = useRef<ContextType<typeof LocationContext>>(location)
  const lastActiveRef = useRef(active)

  // Let children observe active/inactive transitions exactly once so route
  // cleanup hooks can run, then freeze subsequent inactive renders.
  if (active || lastActiveRef.current !== active) {
    frozenRef.current = children
    frozenLocationRef.current = location
    lastActiveRef.current = active
  }

  return (
    <LocationContext.Provider value={frozenLocationRef.current}>
      <FrozenInner>{frozenRef.current}</FrozenInner>
    </LocationContext.Provider>
  )
}

const FrozenInner = memo(function FrozenInner({ children }: { children: ReactNode }) {
  return <>{children}</>
})
