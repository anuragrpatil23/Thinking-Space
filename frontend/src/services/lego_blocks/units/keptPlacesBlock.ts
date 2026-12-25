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
 *  the page past a per-process memory limit. The desktop app has always kept two: more is only for after its memory is measured. */
export const KEPT_PLACES_BUDGET_BLOCK = { browser: 6, mac: 2, ios: 2 } as const

// Places that are a single page at one path. Nested routes (Tools, Schedules) and redirects are
// left out: they render through an outlet that a frozen copy would not follow. So are the places
// that hold a reader, an editor or media, which must stop when you leave, not just hide: Reading
// and Textbooks (the readers' page keys, the pacer, reading time, the keep-awake lease), Feed
// (reels video and audio, the phone's immersion lease) and the Home canvas (live web cards, its
// notes' editors; Home is the canvas in the Mac app unless Settings says otherwise).
const KEEPABLE_PATHS = new Set(['/', '/vault-graph', '/settings', '/ai-activity', '/worked-on', '/board'])

const NONE: ReadonlySet<string> = new Set()

/** The key a pathname is kept under, or null when the place is not kept. */
export function keptPlaceKeyBlock(pathname: string, homeIsCanvas = false): string | null {
  if (pathname === '/' && homeIsCanvas) return null
  if (KEEPABLE_PATHS.has(pathname)) return pathname
  if (/^\/tab\/[^/]+$/.test(pathname)) return pathname
  return null
}

/**
 * The kept list after a visit to `location`: the place visited first, its address updated (the
 * old location object kept when the address is the same), the oldest beyond `budget` dropped.
 * Returns `kept` itself when nothing changed, so a caller can compare by identity.
 */
export function visitKeptPlaceBlock(
  kept: KeptPlaceBlock[],
  location: KeptPlaceBlock['location'],
  budget: number,
  replacedPathname: string | null = null,
  homeIsCanvas = false,
  /** Kept once opened and never let go, not counted in `budget` (a personal tab with `keepMounted`). */
  alwaysKept: ReadonlySet<string> = NONE,
): KeptPlaceBlock[] {
  // Home turned into the canvas while its dashboard was kept: let the dashboard go.
  if (homeIsCanvas && kept.some(place => place.key === '/')) kept = kept.filter(place => place.key !== '/')
  // `replacedPathname`: the address this one replaced, if it arrived by a replace. A kept place
  // whose own address was replaced by another place's handed off at once (a <Navigate replace>). Kept, it would show nothing on return, since a redirect
  // runs only when it mounts; let it go. (A page rewriting its own address, as F9 does on
  // arrival, replaces an address of its own and changes nothing here.)
  const replacedKey = replacedPathname === null ? null : keptPlaceKeyBlock(replacedPathname, homeIsCanvas)
  if (replacedKey !== null && !alwaysKept.has(replacedKey) && replacedKey !== keptPlaceKeyBlock(location.pathname, homeIsCanvas)) kept = kept.filter(place => place.key !== replacedKey)
  const key = keptPlaceKeyBlock(location.pathname, homeIsCanvas)
  if (!key) return kept
  const at = kept.findIndex(place => place.key === key)
  const known = at >= 0 ? kept[at] : null
  // Back at the same address: keep the location it was shown with, so its page sees no change.
  const same = known !== null && known.location.search === location.search && known.location.hash === location.hash && known.location.state === location.state
  if (same && at === 0) return kept
  const next = [same ? known : { key, location }, ...kept.filter(place => place.key !== key)]
  let room = Math.max(1, budget)
  return next.filter(place => alwaysKept.has(place.key) || room-- > 0)
}
