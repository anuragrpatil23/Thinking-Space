// Where each personal tab starts, for the top bar's « (useWorkspaceTabHistoryBlock).
//
// Only the tab knows its first place: it is the `initial` it gives useTabPlaceBlock, which notes it
// here as an address. A page that keeps no place never notes one, and has no «.

const starts = new Map<string, string>()
const listeners = new Set<() => void>()

const partsOf = (address: string) => new URL(address, 'http://app')

/** Notes the address a tab starts at (`/tab/plants?place=…`). One for each tab; the last one said counts. */
export function noteTabStartBlock(address: string): void {
  const { pathname } = partsOf(address)
  if (starts.get(pathname) === address) return
  starts.set(pathname, address)
  listeners.forEach(listener => listener())
}

export function subscribeTabStartsBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The address the tab at `route` starts at, or null when the page there keeps no place. */
export function tabStartOfBlock(route: string): string | null {
  return starts.get(partsOf(route).pathname) ?? null
}

/** The same place, whatever order its keys were written in; a key that is null says no more than one left out. */
function isSamePlace(a: unknown, b: unknown): boolean {
  if (a === b || (a == null && b == null)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => isSamePlace(left[key], right[key]))
}

/** Whether `route` shows the tab's start. An address with no place, or one that cannot be read, does: the tab opens there. */
export function isAtTabStartBlock(route: string, start: string): boolean {
  try {
    const [here, first] = [route, start].map(address => JSON.parse(partsOf(address).searchParams.get('place') ?? '') as unknown)
    return isSamePlace(here, first)
  } catch { return true }
}
