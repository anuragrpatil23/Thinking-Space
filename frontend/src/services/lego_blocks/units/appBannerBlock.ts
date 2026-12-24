import { useEffect, useRef, useSyncExternalStore } from 'react'
import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'

// Why nothing on any page can be read, while a banner over the whole app says so. The error pieces
// (StateBlock.tsx) say nothing then that it says already.

let words: readonly string[] = []
const listeners = new Set<() => void>()

/** `messages`: every sentence the banner says, in whatever words a piece of a page would say it. */
export function setAppBannerBlock(...messages: string[]): void {
  words = messages.map(errorWordsBlock)
  listeners.forEach(listener => listener())
}

/** Whether the banner is there: the folder cannot be read now. */
export function useAppBannerIsUpBlock(): boolean {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => words.length > 0)
}

/** Whether the banner says this already. Once it is gone, what stood behind it is tried again by itself. */
export function useSaidByBannerBlock(message: unknown, retry?: () => void): boolean {
  const banner = useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => words)
  const said = typeof message === 'string' && banner.includes(errorWordsBlock(message))
  const was = useRef(said)
  const again = useRef(retry)
  again.current = retry
  useEffect(() => {
    if (was.current && !said) again.current?.()
    was.current = said
  }, [said])
  return said
}
