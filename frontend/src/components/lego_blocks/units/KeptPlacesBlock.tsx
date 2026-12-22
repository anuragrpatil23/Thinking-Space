import { Suspense, useContext, useMemo, useRef, type ReactNode } from 'react'
import { UNSAFE_LocationContext as LocationContext, UNSAFE_NavigationContext as NavigationContext, useLocation, useNavigationType, type Location } from 'react-router-dom'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { FrozenRouteBlock } from '@/components/lego_blocks/units/FrozenRouteBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { keptPlaceKeyBlock, visitKeptPlaceBlock, type KeptPlaceBlock } from '@/services/lego_blocks/units/keptPlacesBlock'

/**
 * Shows the place at the current address and keeps the last few visited mounted behind it,
 * hidden (keptPlacesBlock.ts says which and how many). `routes` is the shell's route table; each
 * kept place draws its own copy under its own location, the address it was last shown at, so a
 * hidden place keeps matching itself.
 *
 * That location is the same object for as long as the place stays at the same address. The router
 * hands its pages a new one each time the route table draws, and every page that calls
 * `useNavigate` (Home does) redraws on it: Home's charts animated every bar again on each switch
 * to or from it, ~650 ms.
 *
 * A hidden place: `visibility: hidden`, its tree frozen (FrozenRouteBlock), `useRouteActivityBlock()`
 * false (useVisibleIntervalBlock pauses), and it cannot navigate: a late `navigate()` from a page
 * you left would otherwise pull you back to it.
 */
export default function KeptPlacesBlock({
  budget,
  alwaysKept,
  homeIsCanvas,
  routes,
  showRoutes,
}: {
  budget: number
  /** Addresses kept once opened, outside the budget (personal tabs with `keepMounted`, F9). */
  alwaysKept: ReadonlySet<string>
  /** Home is the canvas, which is not kept (keptPlacesBlock.ts). */
  homeIsCanvas: boolean
  /** The route table, memoised by the caller: a new element draws every kept place's page again. */
  routes: ReactNode
  /** Whether the table is shown at all when the address is not a kept place. */
  showRoutes: boolean
}) {
  const location = useLocation()
  const keptRef = useRef<KeptPlaceBlock[]>([])
  // Updated while rendering, so the place arrives in the same frame as the click. Idempotent:
  // the same address gives back the same list.
  const navigationType = useNavigationType()
  const lastLocationRef = useRef(location)
  const replaced = lastLocationRef.current !== location && navigationType === 'REPLACE' ? lastLocationRef.current.pathname : null
  lastLocationRef.current = location
  keptRef.current = visitKeptPlaceBlock(keptRef.current, location, budget, replaced, homeIsCanvas, alwaysKept)
  const activeKey = keptPlaceKeyBlock(location.pathname, homeIsCanvas)

  return (
    <>
      {!activeKey && showRoutes && <Suspense fallback={SPINNER}>{routes}</Suspense>}
      {/* Sorted by key, not by visit: a keyed child that changes position is moved in the DOM,
          which reloads frames and loses scroll. */}
      {[...keptRef.current].sort((a, b) => a.key.localeCompare(b.key)).map(place => (
        <KeptPlaceSurfaceBlock key={place.key} place={place} active={place.key === activeKey} routes={routes} />
      ))}
    </>
  )
}

const SPINNER = <div className="flex items-center justify-center h-full"><APP_ICONS.loading className="w-6 h-6 animate-spin text-muted-foreground" /></div>

function KeptPlaceSurfaceBlock({ place, active, routes }: { place: KeptPlaceBlock; active: boolean; routes: ReactNode }) {
  const { navigationType } = useContext(LocationContext)
  const navigationTypeRef = useRef(navigationType)
  const value = useMemo(() => ({ location: place.location as Location, navigationType: navigationTypeRef.current }), [place.location])
  return (
    <div
      className="absolute inset-0 min-h-0"
      style={active ? undefined : HIDDEN_STYLE}
      aria-hidden={!active}
      data-ltm-kept-place={place.key}
    >
      <LocationContext.Provider value={value}>
        <RouteActivityProviderBlock active={active}>
          <InactiveNavigationGuardBlock active={active}>
            <FrozenRouteBlock active={active}>
              <Suspense fallback={SPINNER}>{routes}</Suspense>
            </FrozenRouteBlock>
          </InactiveNavigationGuardBlock>
        </RouteActivityProviderBlock>
      </LocationContext.Provider>
    </div>
  )
}

const HIDDEN_STYLE = { visibility: 'hidden', pointerEvents: 'none' } as const

/** Navigation from inside a hidden place is dropped. The navigator object is stable and checks
 *  at call time, because a frozen tree keeps the callbacks it made while shown. */
function InactiveNavigationGuardBlock({ active, children }: { active: boolean; children: ReactNode }) {
  const context = useContext(NavigationContext)
  const activeRef = useRef(active)
  activeRef.current = active
  const { navigator } = context
  const guarded = useMemo(() => ({
    ...context,
    navigator: {
      ...navigator,
      createHref: navigator.createHref.bind(navigator),
      encodeLocation: navigator.encodeLocation?.bind(navigator),
      go: (delta: number) => { if (activeRef.current) navigator.go(delta) },
      push: (...args: Parameters<typeof navigator.push>) => { if (activeRef.current) navigator.push(...args) },
      replace: (...args: Parameters<typeof navigator.replace>) => { if (activeRef.current) navigator.replace(...args) },
    },
  }), [context, navigator])
  return <NavigationContext.Provider value={guarded}>{children}</NavigationContext.Provider>
}
