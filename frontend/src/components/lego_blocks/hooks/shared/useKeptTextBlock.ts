import { useCallback, useRef, useState } from 'react'
import { extensionStorageKeyBlock, getStorageItem, removeStorageItemBlock, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

/**
 * Words not handed over yet, such as a reply being typed. Reads like `useState`,
 * and is written down with every change, so they are still there after the app
 * was closed or killed (iOS does that to an app in the background). This is the
 * hot tier of docs/contracts/DURABILITY.md: on this device only, and synchronous,
 * because nothing slower is sure to finish when an app is put away.
 *
 * A change made after the component is gone still counts: a message that failed
 * to send can go back into a box that was closed meanwhile.
 */
export function useKeptTextBlock(key: string): [string, (next: string | ((now: string) => string)) => void] {
  const storageKey = extensionStorageKeyBlock(`ltm-kept-text:${key}`)
  const [text, setText] = useState(() => getStorageItem(storageKey) ?? '')
  const latest = useRef(text)

  const change = useCallback((next: string | ((now: string) => string)) => {
    // From where it is kept: another box for the same words may have written since.
    const value = typeof next === 'function' ? next(getStorageItem(storageKey) ?? latest.current) : next
    latest.current = value
    if (value) setStorageItem(storageKey, value)
    else removeStorageItemBlock(storageKey)
    setText(value)
  }, [storageKey])

  return [text, change]
}
