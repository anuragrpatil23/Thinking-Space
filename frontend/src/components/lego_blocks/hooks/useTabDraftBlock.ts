import { useCallback, useEffect, useRef, useState } from 'react'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { beforeQuitBlock } from '@/services/lego_blocks/units/beforeQuitBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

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
 * When the save on leaving fails there is no page left to stay on: text is then kept as a draft that
 * New Note offers, and for anything else the notice offers to try again.
 *
 * One draft per thing: give the component `key={record.id}`, so another record starts another draft.
 */
export function useTabDraftBlock<T>(kept: T, save: (value: T) => Promise<unknown>): [T, (next: T) => void] {
  const [value, setValue] = useState(kept)
  const saveRef = useRef(save)
  saveRef.current = save
  const waiting = useRef<{ value: T } | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const left = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flushRef = useRef<() => Promise<void>>(async () => {})
  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    // One write at a time, so an older one can never land on top of a newer one.
    if (running.current) return running.current
    const run = (async () => {
      try {
        while (waiting.current) {
          const mine = waiting.current
          await saveRef.current(mine.value)
          if (waiting.current === mine) waiting.current = null
        }
      } catch (error) {
        const mine = waiting.current?.value
        if (!left.current) showTabErrorNoticeBlock('Not saved yet. It is still here; it is tried again with your next change', error)
        else if (typeof mine === 'string') {
          if (!mine.trim()) return
          keepTextAsDraftBlock(mine)
          showTabNoticeBlock({ text: 'What you typed last could not be saved here. It is kept as a draft: open New Note to get it back.', tone: 'bad', durationMs: 15000 })
        } else {
          showTabNoticeBlock({
            text: 'Your last change could not be saved.', tone: 'bad', durationMs: 60000,
            action: { label: 'Try again', run: async () => { await flushRef.current() } },
          })
        }
      }
    })()
    // Taken off from out here: with nothing left to save the work is over before it is put down as running, and was then
    // held to be running for good, so that nothing typed after it was saved (2026-12-25).
    const mine = run.then(() => { running.current = null })
    running.current = mine
    return mine
  }, [])
  flushRef.current = flush

  const change = useCallback((next: T) => {
    setValue(next)
    waiting.current = { value: next }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), PAUSE_MS)
  }, [flush])

  useEffect(() => { if (!waiting.current) setValue(kept) }, [kept])

  useEffect(() => {
    left.current = false
    const leave = () => { if (waiting.current) void flush() }
    const hide = () => { if (document.visibilityState === 'hidden') leave() }
    // The window may be gone before the save has answered: text is kept first.
    const saveOrKeep = async () => {
      const mine = waiting.current?.value
      const forget = typeof mine === 'string' && mine.trim() ? keepTextAsDraftBlock(mine) : null
      if (waiting.current) await flush()
      if (!waiting.current) forget?.()
    }
    const close = () => { void saveOrKeep() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', close)
    const offQuit = beforeQuitBlock(saveOrKeep)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', close)
      offQuit()
      left.current = true
      leave()
    }
  }, [flush])

  return [value, change]
}
