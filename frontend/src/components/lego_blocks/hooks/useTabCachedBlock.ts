import { useEffect, useMemo, useRef, useState } from 'react'
import {
  peekTabCacheBlock,
  readTabCacheBlock,
  tabCacheHashBlock,
  tabCacheKeyBlock,
  tabCacheTextBlock,
  writeTabCacheBlock,
} from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

export type TabCachedStatusBlock = 'waiting' | 'working' | 'ready' | 'error'

export interface TabCachedOptionsBlock<I, T> {
  /** The tab's id. */
  tab: string
  /** What is worked out, unique in the tab: 'totals', 'by-month'. */
  name: string
  /**
   * Raise it by one whenever `compute` changes what it gives back. The cache can see that the
   * inputs changed, never that the code did; without this an old answer would keep coming back.
   */
  version: number
  /** Everything the answer is worked out from, and nothing else. `undefined` while it is not loaded yet. */
  inputs: I | undefined
  /** Works the answer out from the inputs. May be async. Gives back plain data (no functions). */
  compute: (inputs: I) => T | Promise<T>
}

export interface TabCachedBlock<T> {
  /** `waiting` for inputs, `working` while computing, `ready`, or `error`. */
  status: TabCachedStatusBlock
  /** The answer; while a new one is worked out, the previous one stays. */
  value: T | undefined
  error: string | null
}

/**
 * Something slow a tab works out from its data (totals over every record, a chart's series),
 * kept on this device so the tab opens with it. It is worked out again only when the inputs or
 * the version change; the inputs come from the vault, so the answer can always be made again
 * and nothing is lost when it is thrown away. Settings → Index & Cache clears every tab's.
 */
export function useTabCachedBlock<I, T>({ tab, name, version, inputs, compute }: TabCachedOptionsBlock<I, T>): TabCachedBlock<T> {
  const key = tabCacheKeyBlock(tab, `derived:${name}`)
  const fingerprint = useMemo(() => {
    if (inputs === undefined) return null
    const text = tabCacheTextBlock(inputs)
    return text === null ? `v${version}:unhashable` : `v${version}:${tabCacheHashBlock(text)}`
  }, [inputs, version])

  const [state, setState] = useState<TabCachedBlock<T>>(() => {
    const kept = peekTabCacheBlock<T>(key)
    if (fingerprint && kept && kept.fingerprint === fingerprint) return { status: 'ready', value: kept.value, error: null }
    return { status: inputs === undefined ? 'waiting' : 'working', value: undefined, error: null }
  })
  const computeRef = useRef(compute)
  computeRef.current = compute
  const inputsRef = useRef(inputs)
  inputsRef.current = inputs

  useEffect(() => {
    if (fingerprint === null) {
      setState(now => (now.value === undefined ? { ...now, status: 'waiting' } : now))
      return
    }
    let current = true
    const cacheable = !fingerprint.endsWith(':unhashable')
    void (async () => {
      const kept = cacheable ? await readTabCacheBlock<T>(key) : null
      if (!current) return
      if (kept && kept.fingerprint === fingerprint) {
        setState({ status: 'ready', value: kept.value, error: null })
        return
      }
      setState(now => ({ ...now, status: 'working' }))
      try {
        const value = await computeRef.current(inputsRef.current as I)
        if (!current) return
        setState({ status: 'ready', value, error: null })
        if (cacheable) void writeTabCacheBlock(key, tab, value, fingerprint)
      } catch (cause) {
        if (!current) return
        setState(now => ({ ...now, status: 'error', error: cause instanceof Error ? cause.message : String(cause) }))
      }
    })()
    return () => { current = false }
  }, [key, tab, fingerprint])

  return state
}
