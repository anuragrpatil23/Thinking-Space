// Back/forward history for one workspace tab, as plain data.
//
// A location is the tab's route (`/thinking-space?file=…`, `/web?site=…`,
// `/thinking-organizer?tab=…`): every surface already keeps where it is in the
// URL, so the route is enough to go back to it. The hook that feeds this
// (useWorkspaceTabHistoryBlock) records each route the active tab settles on;
// everything here is pure so the rules are testable without React.

export interface NavigationHistoryBlock {
  entries: string[]
  /** Position of the current location in `entries`; -1 when empty. */
  index: number
}

/** Oldest entries fall off past this many, so a long session stays small. */
export const NAVIGATION_HISTORY_LIMIT_BLOCK = 100

/**
 * Pathnames that only redirect (`<Navigate replace>` in App.tsx). A visit to one
 * is replaced by wherever it lands, so Back never steps onto a page that bounces
 * you forward again.
 */
export const REDIRECT_ONLY_PATHNAMES_BLOCK: ReadonlySet<string> = new Set(['/ai', '/chat', '/ai-settings'])

export function emptyNavigationHistoryBlock(): NavigationHistoryBlock {
  return { entries: [], index: -1 }
}

function pathnameOf(route: string): string {
  const cut = route.search(/[?#]/)
  return cut === -1 ? route : route.slice(0, cut)
}

/**
 * The tab arrived at `route` by ordinary navigation: drop anything forward of
 * the current position and append it. Arriving where you already are is a no-op.
 */
export function recordNavigationVisitBlock(
  history: NavigationHistoryBlock,
  route: string,
  limit: number = NAVIGATION_HISTORY_LIMIT_BLOCK,
): NavigationHistoryBlock {
  const current = history.entries[history.index]
  if (current === route) return history
  if (current !== undefined && REDIRECT_ONLY_PATHNAMES_BLOCK.has(pathnameOf(current))) {
    return replaceNavigationCurrentBlock(history, route)
  }
  const kept = history.entries.slice(0, history.index + 1)
  kept.push(route)
  const overflow = Math.max(0, kept.length - limit)
  const entries = overflow > 0 ? kept.slice(overflow) : kept
  return { entries, index: entries.length - 1 }
}

/**
 * The current location turned out to be somewhere else (a Back target that
 * redirected): rewrite it in place without touching forward entries. An entry
 * left equal to a neighbour is merged into it.
 */
export function replaceNavigationCurrentBlock(history: NavigationHistoryBlock, route: string): NavigationHistoryBlock {
  if (history.index < 0) return { entries: [route], index: 0 }
  const entries = history.entries.slice()
  entries[history.index] = route
  let index = history.index
  if (entries[index + 1] === route) entries.splice(index + 1, 1)
  if (index > 0 && entries[index - 1] === route) {
    entries.splice(index, 1)
    index -= 1
  }
  return { entries, index }
}

export function canStepNavigationBlock(history: NavigationHistoryBlock, delta: number): boolean {
  const target = history.index + delta
  return delta !== 0 && history.index >= 0 && target >= 0 && target < history.entries.length
}

/** Move `delta` steps (negative = back); null when that runs off either end. */
export function stepNavigationBlock(
  history: NavigationHistoryBlock,
  delta: number,
): { history: NavigationHistoryBlock; route: string } | null {
  if (!canStepNavigationBlock(history, delta)) return null
  const index = history.index + delta
  return { history: { entries: history.entries, index }, route: history.entries[index] }
}

/** How many steps back is the page this place was come to from: a book opened in Reading is one step from Reading, however
 *  many links were followed on the way. Null when the place's own first page (its address with nothing after it) came first, or nothing did. */
export function stepsToWhereCameFromBlock({ entries, index }: NavigationHistoryBlock): number | null {
  for (let at = index - 1; at >= 0; at--) {
    if (pathnameOf(entries[at]) !== pathnameOf(entries[index])) return index - at
    if (entries[at] === pathnameOf(entries[at])) return null
  }
  return null
}

/** How many places the menu on Back lists. */
export const BACK_PLACES_LIMIT_BLOCK = 10

/** The places Back steps through, the nearest first, and how many steps back each one is. */
export function listBackPlacesBlock(history: NavigationHistoryBlock, limit: number = BACK_PLACES_LIMIT_BLOCK): Array<{ route: string; steps: number }> {
  return history.entries.slice(0, Math.max(0, history.index)).reverse().slice(0, limit).map((route, at) => ({ route, steps: at + 1 }))
}

/** How many places the cross-tab "recently visited" list keeps (⌘K's Recent). */
export const RECENT_VISITS_LIMIT_BLOCK = 30

/** Most recent first, each place once: arriving somewhere again moves it to the front. */
export function noteRecentVisitBlock(recent: string[], route: string, limit: number = RECENT_VISITS_LIMIT_BLOCK): string[] {
  if (recent[0] === route) return recent
  return [route, ...recent.filter(entry => entry !== route)].slice(0, limit)
}
