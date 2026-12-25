import { useCallback, useRef, useState } from 'react'

/** State that can also be asked between two draws of the page: the ref holds what was last set, at once.
 *  For work that comes back later (a read, a timer) and must decide on what is true, not on what was last drawn. */
export function useStateNowBlock<T>(initial: T) {
  const [value, putValue] = useState(initial)
  const now = useRef(initial)
  const setValue = useCallback((next: T) => {
    now.current = next
    putValue(() => next)
  }, [])
  return [value, setValue, now] as const
}
