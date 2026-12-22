import { useCallback, useEffect, useRef, useState } from 'react'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const PAUSE_MS = 600

/**
 * Something being typed or drawn, saved by itself: a moment after the last change, and at once
 * when the page goes away or the app is put aside. Reads like `useState`:
 *
 *   const [text, setText] = useTabDraftBlock(record.body, body => updateTabRecordOrch(notes, record.id, { body }))
 *
 * `save` must throw when it fails (the `update…Orch` functions do; a data hook's `update` does
 * not). What was typed then stays on screen and is tried again with the next change. A change that
 * arrives from another device shows only while nothing here waits to be saved.
 *
 * One draft per thing: give the component `key={record.id}`, so another record starts another draft.
 */
export function useTabDraftBlock<T>(kept: T, save: (value: T) => Promise<unknown>): [T, (next: T) => void] {
  const [value, setValue] = useState(kept)
  const saveRef = useRef(save)
  saveRef.current = save
  const waiting = useRef<{ value: T } | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    // One write at a time, so an older one can never land on top of a newer one.
    running.current ??= (async () => {
      try {
        while (waiting.current) {
          const mine = waiting.current
          await saveRef.current(mine.value)
          if (waiting.current === mine) waiting.current = null
        }
      } catch (error) {
        showTabErrorNoticeBlock('Not saved yet. It is still here; it is tried again with your next change', error)
      } finally {
        running.current = null
      }
    })()
    return running.current
  }, [])

  const change = useCallback((next: T) => {
    setValue(next)
    waiting.current = { value: next }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), PAUSE_MS)
  }, [flush])

  useEffect(() => { if (!waiting.current) setValue(kept) }, [kept])

  useEffect(() => {
    const leave = () => { if (waiting.current) void flush() }
    const hide = () => { if (document.visibilityState === 'hidden') leave() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [flush])

  return [value, change]
}
