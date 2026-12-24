/**
 * Whether two answers say the same: plain objects, lists, maps, sets and days by what is in them,
 * anything else (a function, a class of its own) only when it is the very same one.
 */
export function sameDataBlock(a: unknown, b: unknown, met: Map<unknown, unknown> = new Map()): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const kind = Object.getPrototypeOf(a)
  if (kind !== Object.getPrototypeOf(b)) return false
  // A thing that leads back to itself, or stands in many places, is looked at once.
  if (met.get(a) === b) return true
  met.set(a, b)
  const same = (x: unknown, y: unknown) => sameDataBlock(x, y, met)
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((item, at) => same(item, (b as unknown[])[at]))
  if (a instanceof Date) return a.getTime() === (b as Date).getTime()
  // In the same order too: a list may be drawn in it.
  if (a instanceof Map || a instanceof Set) return a.size === (b as typeof a).size && same([...a], [...(b as typeof a)])
  if (kind !== Object.prototype && kind !== null) return false
  const keys = Object.keys(a)
  return same(keys, Object.keys(b)) && keys.every(key => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}
