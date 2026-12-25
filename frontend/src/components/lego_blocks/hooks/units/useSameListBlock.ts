import { useRef } from 'react'

/**
 * The same things in the same order: the list from before is kept, so what
 * hangs on it (a memo, an effect) is not done again when a page only makes its
 * list anew. For keys too: a list of them is never joined into one string,
 * since a key may hold any sign.
 */
export function useSameListBlock<T>(list: T[]): T[] {
  const kept = useRef(list)
  if (kept.current !== list && (kept.current.length !== list.length || list.some((one, at) => one !== kept.current[at]))) kept.current = list
  return kept.current
}
