import { useCallback, useEffect, useRef, useState } from 'react'
import { sameDataBlock } from '@/services/lego_blocks/units/sameDataBlock'

/** Where the last answer waits for the next time it is asked for. */
export interface KeptAnswersBlock {
  /** Without waiting, for a first paint. */
  peek: (key: string) => { value: unknown } | null
  /** From a slower place, when `peek` has nothing. */
  read?: (key: string) => Promise<{ value: unknown } | null>
  write: (key: string, value: unknown) => void
}

export interface KeptLoadBlock<T, E> {
  /** `loading` until there is an answer, `error` when the last look failed, also with an older answer still there. */
  status: 'loading' | 'ready' | 'error'
  value: T
  /** Whether `value` is an answer for what is being loaded now: not what it began with, nor another thing's. */
  isAnswered: boolean
  fromCache: boolean
  /** What came beside the last answer and is not kept. */
  extra: E | null
  error: string | null
  reload: () => Promise<void>
  setValue: (next: T | ((current: T) => T)) => void
}

/**
 * The one core under everything a tab loads (useTabLoadBlock, useTabLoadedBlock): the last answer
 * at once, then what `load` says. The look that began last counts, also when an earlier one ends
 * after it; a failed look keeps what was there. When to look again is the caller's: it calls `reload`.
 */
export function useKeptLoadBlock<T, E = null>({ cacheKey, first, load, kept }: {
  /** What is being loaded. When it changes, the load starts again. */
  cacheKey: string
  first: T
  load: () => Promise<{ value: T; extra: E }>
  kept: KeptAnswersBlock
}): KeptLoadBlock<T, E> {
  const [begun] = useState(() => kept.peek(cacheKey) as { value: T } | null)
  const [status, setStatus] = useState<KeptLoadBlock<T, E>['status']>(begun ? 'ready' : 'loading')
  const [value, setValue] = useState<T>(() => (begun ? begun.value : first))
  const [answeredKey, setAnsweredKey] = useState(begun ? cacheKey : null)
  const [fromCache, setFromCache] = useState(Boolean(begun))
  const [extra, setExtra] = useState<E | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load
  const keptRef = useRef(kept)
  keptRef.current = kept
  const latestRun = useRef(0)
  // Whether `load` has answered since what is being loaded last changed.
  const hasAnswered = useRef(false)

  const reload = useCallback(async () => {
    latestRun.current += 1
    const run = latestRun.current
    try {
      const loaded = await loadRef.current()
      if (run !== latestRun.current) return
      // The same object when nothing in it changed: a look that found nothing new draws nothing again.
      setValue(now => (sameDataBlock(now, loaded.value) ? now : loaded.value))
      setAnsweredKey(cacheKey)
      setExtra(() => loaded.extra)
      setError(null)
      setStatus('ready')
      setFromCache(false)
      hasAnswered.current = true
      keptRef.current.write(cacheKey, loaded.value)
    } catch (cause) {
      if (run !== latestRun.current) return
      setError(cause instanceof Error ? cause.message : String(cause))
      setStatus('error')
    }
  }, [cacheKey])

  useEffect(() => {
    hasAnswered.current = false
    let isCurrent = true
    const show = (stored: { value: unknown }) => {
      setValue(() => stored.value as T)
      setAnsweredKey(cacheKey)
      setFromCache(true)
    }
    const held = keptRef.current.peek(cacheKey)
    if (held) {
      show(held)
      setStatus('ready')
    } else {
      setStatus('loading')
      // Shown only if `load` has not answered first.
      void keptRef.current.read?.(cacheKey).then((stored) => {
        if (!stored || !isCurrent || hasAnswered.current) return
        show(stored)
        setStatus(now => (now === 'loading' ? 'ready' : now))
      })
    }
    void reload()
    return () => { isCurrent = false }
  }, [reload, cacheKey])

  return { status, value, isAnswered: answeredKey === cacheKey, fromCache, extra, error, reload, setValue }
}
