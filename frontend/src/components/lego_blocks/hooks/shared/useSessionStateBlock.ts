import { useState, useCallback, useRef } from 'react'

/**
 * useState wrapper backed by sessionStorage.
 * State persists across in-app navigations but clears on app quit (Cmd+Q).
 * Useful for persistent-mounted components that must survive route changes.
 */
export function useSessionStateBlock<T>(
  key: string,
  initialValue: T | (() => T),
): [T, (value: T | ((prev: T) => T)) => void] {
  const keyRef = useRef(key)
  keyRef.current = key

  const [state, setState] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(key)
      if (stored !== null) return JSON.parse(stored) as T
    } catch { /* ignore parse errors */ }
    return typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue
  })

  // Written down here and not inside setState, which React skips once the
  // component is gone: a message that failed to send after its box closed was lost.
  const latest = useRef(state)
  const setAndPersist = useCallback((value: T | ((prev: T) => T)) => {
    const next = typeof value === 'function' ? (value as (prev: T) => T)(latest.current) : value
    latest.current = next
    try { sessionStorage.setItem(keyRef.current, JSON.stringify(next)) } catch { /* quota */ }
    setState(() => next)
  }, [])

  return [state, setAndPersist]
}
