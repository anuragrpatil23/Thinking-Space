// Pages that have moved to a new address. A tab says where it used to be (`formerAddresses` in
// its tab.tsx); links in notes, an open app tab and the side rail's saved order still name the
// old address, and each of them asks here where that is now.

const moved = new Map<string, string>()

export function registerMovedAddressBlock(from: string, to: string): void {
  if (from !== to) moved.set(from, to)
}

/** Where `route` is now: its path swapped when that page moved, the rest (`?…`, `#…`) kept. */
export function currentAddressBlock(route: string): string {
  const end = route.search(/[?#]/)
  const path = end < 0 ? route : route.slice(0, end)
  const to = moved.get(path)
  return to ? `${to}${end < 0 ? '' : route.slice(end)}` : route
}

/** For tests. */
export function resetMovedAddressesBlock(): void {
  moved.clear()
}
