import { useEffect, useRef, useSyncExternalStore } from 'react'
import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'

// Why nothing on any page can be read, while a banner over the whole app says so. The error pieces
// (StateBlock.tsx) say nothing then that it says already.

let words: string | null = null
const listeners = new Set<() => void>()

export function setAppBannerBlock(message: string | null): void {
  words = message === null ? null : errorWordsBlock(message)
  listeners.forEach(listener => listener())
}

/** Whether the banner says this already. Once it is gone, what stood behind it is tried again by itself. */
export function useSaidByBannerBlock(message: unknown, retry?: () => void): boolean {
  const banner = useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => words)
  const said = banner !== null && typeof message === 'string' && errorWordsBlock(message) === banner
  const was = useRef(said)
  const again = useRef(retry)
  again.current = retry
  useEffect(() => {
    if (was.current && !said) again.current?.()
    was.current = said
  }, [said])
  return said
}
