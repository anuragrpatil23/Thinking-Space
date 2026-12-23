import { useCallback, useSyncExternalStore } from 'react'

// How the person likes to look at something: the table or the board, a column folded, live or
// replayed. Like useState, and still so the next time the app is opened on this device.
//
// Kept on this device only, on purpose: the phone may show cards where the Mac shows a table. A
// choice that should follow the person is a setting (useTabSettingsBlock, in the vault), and
// anything they would miss is data, which is a file. Where in the tab they are is useTabPlaceBlock.
//
// Stored as plain words under the key as given ("board", "1", "250"), which is what tabs that did
// this by hand have stored already, so a tab that moves here keeps what was chosen.

type ChoiceBlock = string | number | boolean
/** `useTabChoiceBlock('k', 'table')` is a string, not only ever "table". */
type WidenBlock<T> = T extends string ? string : T extends number ? number : boolean

const listeners = new Map<string, Set<() => void>>()
/** What was chosen while the device would not keep it: it holds until the app is closed. */
const unkept = new Map<string, string>()

function storedBlock(key: string): string | null {
  const held = unkept.get(key)
  if (held !== undefined) return held
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function storeBlock(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
    unkept.delete(key)
  } catch {
    unkept.set(key, value)
  }
  for (const listener of [...listeners.get(key) ?? []]) listener()
}

function readChoiceBlock<T extends ChoiceBlock>(stored: string | null, first: T, oneOf?: readonly T[]): T {
  if (stored === null) return first
  let value: ChoiceBlock = stored
  if (typeof first === 'boolean') {
    if (stored !== '1' && stored !== '0' && stored !== 'true' && stored !== 'false') return first
    value = stored === '1' || stored === 'true'
  } else if (typeof first === 'number') {
    value = Number(stored)
    if (stored.trim() === '' || !Number.isFinite(value)) return first
  }
  return oneOf && !oneOf.includes(value as T) ? first : value as T
}

/**
 * `const [view, setView] = useTabChoiceBlock('garden:view', 'table', ['table', 'board'])`.
 * With the list of what may be chosen, anything else found under the key reads as the first value.
 * Two places that use one key show the same.
 */
export function useTabChoiceBlock<const T extends ChoiceBlock>(key: string, first: NoInfer<T>, oneOf: readonly T[]): [T, (next: T) => void]
export function useTabChoiceBlock<T extends ChoiceBlock>(key: string, first: T): [WidenBlock<T>, (next: WidenBlock<T>) => void]
export function useTabChoiceBlock(key: string, first: ChoiceBlock, oneOf?: readonly ChoiceBlock[]): [ChoiceBlock, (next: never) => void] {
  const subscribe = useCallback((listener: () => void) => {
    const those = listeners.get(key) ?? new Set()
    listeners.set(key, those.add(listener))
    return () => {
      those.delete(listener)
      if (those.size === 0) listeners.delete(key)
    }
  }, [key])
  const stored = useSyncExternalStore(subscribe, () => storedBlock(key))
  const choose = useCallback((next: ChoiceBlock) => {
    storeBlock(key, typeof next === 'boolean' ? (next ? '1' : '0') : String(next))
  }, [key])
  return [readChoiceBlock(stored, first, oneOf), choose]
}
