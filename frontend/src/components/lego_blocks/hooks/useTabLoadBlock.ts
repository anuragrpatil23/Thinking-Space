import { useEffect, useRef } from 'react'
import { useKeptLoadBlock, type KeptAnswersBlock } from '@/components/lego_blocks/hooks/shared/useKeptLoadBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import type { TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { peekTabCacheBlock, readTabCacheBlock, tabCacheKeyBlock, writeTabCacheBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'
import { canHearVaultChangesBlock, subscribeVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { onTabDataChangedOrch } from '@/services/orchestrators/tabDataOrch'

export interface TabLoadOptionsBlock<T> {
  /** The tab's id. */
  tab: string
  /** What is loaded, unique in the tab: 'gaps', or `trip:${id}`. When it changes, the load starts again. */
  name: string
  load: () => Promise<T>
  /** The vault folder or file it is read from: a change in it is heard and read. A function when the answer says where that is. */
  watch?: string | null | ((value: T) => string | null)
  /** How long the last answer waits: this visit to the app, or on this device, so the tab opens with it. `device` is for plain data (no Map, Set or function). */
  keep?: 'visit' | 'device'
}

export interface TabLoadBlock<T> {
  /** `loading` until the first answer. Once there is one it stays `ready`, also when a later look fails. */
  status: TabLoadStatusBlock
  value: T | null
  /** Why the last look failed. With a value, that value is the older one still shown. */
  error: string | null
  reload: () => Promise<void>
  /** Change what is shown right away, before it is written. */
  setValue: (next: T) => void
}

/** One read after a burst of changes settles. */
const SETTLE_MS = 800

const visit = new Map<string, { value: unknown }>()
const VISIT: KeptAnswersBlock = { peek: key => visit.get(key) ?? null, write: (key, value) => { visit.set(key, { value }) } }
const deviceFor = (tab: string): KeptAnswersBlock => ({ peek: peekTabCacheBlock, read: readTabCacheBlock, write: (key, value) => { void writeTabCacheBlock(key, tab, value) } })

/**
 * Loads anything a tab shows, with the three moments every view has. The last answer shows at once
 * and what `load` says replaces it; when that fails, the answer from before stays, with the reason.
 *
 * Read again after the app's sync, after this tab's own writes, and when files under `watch`
 * change. Where no change can be heard (the phone, the web, nothing to watch) coming back to it
 * reads it again. Behind another place it reads nothing until it is shown. No timer
 * (docs/contracts/ENERGY.md).
 */
export function useTabLoadBlock<T>({ tab, name, load, watch = null, keep = 'visit' }: TabLoadOptionsBlock<T>): TabLoadBlock<T> {
  const looking = useRef(0)
  const loaded = useKeptLoadBlock<T | null>({
    cacheKey: tabCacheKeyBlock(tab, `load:${name}`),
    first: null,
    load: async () => {
      looking.current += 1
      try { return { value: await load(), extra: null } } finally { looking.current -= 1 }
    },
    kept: keep === 'device' ? deviceFor(tab) : VISIT,
  })
  const { reload, setValue } = loaded
  const value = loaded.isAnswered ? loaded.value : null
  const place = typeof watch === 'function' ? (value === null ? null : watch(value)) : watch
  const isHeard = Boolean(place) && canHearVaultChangesBlock()

  const isStale = useRef(false)
  const again = useRef(() => {})
  const isShown = useRouteActivityListenerBlock((shown) => {
    if (!shown) return
    if (isStale.current || !isHeard) onFront.current()
  })
  again.current = () => {
    isStale.current = !isShown.current
    if (isShown.current) void reload()
  }
  // Coming back is told more than once (the window, the page, the place in the app): one look answers all.
  const onFront = useRef(() => {})
  onFront.current = () => {
    if (looking.current === 0) again.current()
  }

  useEffect(() => {
    const stops = [
      addGlobalSyncRefreshListenerBlock(() => again.current()),
      onTabDataChangedOrch((changed) => { if (changed === tab) again.current() }),
    ]
    return () => { for (const stop of stops) stop() }
  }, [tab])

  useEffect(() => {
    if (isHeard) return
    const front = () => { if (document.visibilityState === 'visible') onFront.current() }
    window.addEventListener('focus', front)
    document.addEventListener('visibilitychange', front)
    return () => {
      window.removeEventListener('focus', front)
      document.removeEventListener('visibilitychange', front)
    }
  }, [isHeard])

  useEffect(() => {
    if (!place) return
    const folder = place.replace(/^\/+|\/+$/g, '')
    let timer: number | null = null
    const stop = subscribeVaultChangesBlock(({ relPath }) => {
      if (relPath === null || (relPath !== '' && relPath !== folder && !relPath.startsWith(`${folder}/`))) return
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => { timer = null; again.current() }, SETTLE_MS)
    })
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      stop()
    }
  }, [place])

  // Before the first look at another thing has begun, what is said is still about the one before.
  const status = loaded.isAnswered ? 'ready' : loaded.status === 'ready' ? 'loading' : loaded.status
  return { status, value, error: loaded.error, reload, setValue }
}
