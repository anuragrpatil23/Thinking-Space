// A file the app writes whole again holds more than this version understands: a record from a later
// version, a field added by hand. A save is a change to that file, never a new one made of what was
// understood. docs/contracts/DURABILITY.md.

type RecordBlock = Record<string, unknown>

const isRecord = (value: unknown): value is RecordBlock => value !== null && typeof value === 'object' && !Array.isArray(value)
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const idOf = (value: unknown): string | null => {
  const id = isRecord(value) ? value.uuid ?? value.id : null
  return typeof id === 'string' && id ? id : null
}

/**
 * What to write: `next`, with everything from `raw` that `known` does not show.
 * `raw` is the file as parsed, `known` what the app's reader made of it, `next` that with the change in it.
 * What was not changed stays as it is in the file; what is in `known` and not in `next` was removed.
 * Records in a list are matched by `uuid` or `id`; those not understood come after the others.
 * Throws where a list or a set of names is something else in the file: a change would write over it.
 */
export function keepUnknownBlock(raw: unknown, known: unknown, next: unknown): unknown {
  if (raw === undefined || raw === null) return next
  if (same(known, next)) return raw
  if (Array.isArray(next)) {
    if (!Array.isArray(raw)) throw notUnderstood()
    return keepInList(raw, Array.isArray(known) ? known : [], next)
  }
  if (!isRecord(next)) return next
  if (!isRecord(raw)) throw notUnderstood()
  const before = isRecord(known) ? known : {}
  const kept = Object.entries(raw).filter(([key]) => key in next || !(key in before))
  return { ...Object.fromEntries(kept), ...Object.fromEntries(Object.entries(next).map(([key, value]) => [key, keepUnknownBlock(raw[key], before[key], value)])) }
}

const notUnderstood = () => new Error('The file holds something this version of the app does not understand, so nothing was changed.')

function keepInList(raw: unknown[], known: unknown[], next: unknown[]): unknown[] {
  if (![...raw, ...known, ...next].some(isRecord)) return next
  const byId = (list: unknown[]) => new Map(list.flatMap(item => { const id = idOf(item); return id ? [[id, item] as const] : [] }))
  const inFile = byId(raw), understood = byId(known)
  // Where the reader gives records an id of its own, one without an id was understood too.
  const givesIds = known.some(item => { const id = idOf(item); return !id || !inFile.has(id) })
  const left = raw.filter((item) => { const id = idOf(item); return id ? !understood.has(id) : !givesIds })
  return [...next.map((item) => { const id = idOf(item); return id ? keepUnknownBlock(inFile.get(id), understood.get(id), item) : item }), ...left]
}

/** The lines of a one-record-a-line log that are not JSON: half written, or cut off. A log written whole again keeps them. */
export function unreadLinesBlock(text: string): string[] {
  return text.split('\n').filter((line) => {
    if (!line.trim()) return false
    try { JSON.parse(line); return false } catch { return true }
  })
}
