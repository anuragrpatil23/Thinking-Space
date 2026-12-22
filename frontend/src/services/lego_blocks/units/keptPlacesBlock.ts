// Which rail places stay mounted, hidden, after you leave them, so going back is instant.
//
// Leaving a place used to throw it away: Home rebuilt its charts (~700 ms), Vault graph laid its
// graph out again (a 3-5 s blocking task), Reading and Settings rebuilt from nothing. A kept place
// is hidden instead, its React tree frozen, its address held, its timers paused
// (RouteActivityProviderBlock), and shown again as it was. The most recently visited few are
// kept; the rest are let go, oldest first, so memory stays bounded (docs/contracts/IOS-MEMORY.md).
//
// Explorer, the organizer, New Note and F9 were already kept by the shell (persistentRouteMounts
// in useWorkspaceTabsOrch) and are not counted here.

/** A place that can be kept: its key, and the address it was last shown at. */
export interface KeptPlaceBlock {
  key: string
  location: { pathname: string; search: string; hash: string; state: unknown; key: string }
}

/** Places kept at once, besides the shell's own. The iPhone and iPad keep fewer: WebKit kills
 *  the page past a per-process memory limit. */
export const KEPT_PLACES_BUDGET_BLOCK = { desktop: 8, ios: 2 } as const

// Places that are a single page at one path. Nested routes (Tools, Schedules) and redirects are
// left out: they render through an outlet that a frozen copy would not follow.
const KEEPABLE_PATHS = new Set(['/', '/home-canvas', '/vault-graph', '/reading', '/textbooks', '/si-research', '/settings', '/feed', '/ai-activity', '/worked-on', '/board'])

/** The key a pathname is kept under, or null when the place is not kept. */
export function keptPlaceKeyBlock(pathname: string): string | null {
  if (KEEPABLE_PATHS.has(pathname)) return pathname
  if (/^\/tab\/[^/]+$/.test(pathname)) return pathname
  return null
}

/**
 * The kept list after a visit to `location`: the place visited first, its address updated (the
 * old location object kept when the address is the same), the oldest beyond `budget` dropped.
 * Returns `kept` itself when nothing changed, so a caller can compare by identity.
 */
export function visitKeptPlaceBlock(kept: KeptPlaceBlock[], location: KeptPlaceBlock['location'], budget: number, replacedPathname: string | null = null): KeptPlaceBlock[] {
  // `replacedPathname`: the address this one replaced, if it arrived by a replace. A kept place
  // whose own address was replaced by another place's handed off at once (Reading goes to
  // Textbooks with <Navigate replace>). Kept, it would show nothing on return, since a redirect
  // runs only when it mounts; let it go. (A page rewriting its own address, as F9 does on
  // arrival, replaces an address of its own and changes nothing here.)
  const replacedKey = replacedPathname === null ? null : keptPlaceKeyBlock(replacedPathname)
  if (replacedKey !== null && replacedKey !== keptPlaceKeyBlock(location.pathname)) kept = kept.filter(place => place.key !== replacedKey)
  const key = keptPlaceKeyBlock(location.pathname)
  if (!key) return kept
  const at = kept.findIndex(place => place.key === key)
  const known = at >= 0 ? kept[at] : null
  // Back at the same address: keep the location it was shown with, so its page sees no change.
  const same = known !== null && known.location.search === location.search && known.location.hash === location.hash && known.location.state === location.state
  if (same && at === 0) return kept
  return [same ? known : { key, location }, ...kept.filter(place => place.key !== key)].slice(0, Math.max(1, budget))
}
