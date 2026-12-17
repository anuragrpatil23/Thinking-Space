import { useCallback, useEffect, useMemo, useState } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssRemovalPicksBlock } from '@/services/lego_blocks/units/rssRemovalBlock'

interface RemovalStateBlock {
  scope: string
  /** Null until the list, with its read stories shown, has said what is in it */
  picked: Set<string> | null
  byHand: Set<string>
}

/**
 * "Remove read articles": picking, then confirming. `scope` says what the list
 * is narrowed to (source, side, day). Another scope is another list, so a
 * change of it ends the removal, from the same render on, with nothing removed.
 */
export function useRssRemovalBlock(scope: string, onEnd: () => void) {
  const [state, setState] = useState<RemovalStateBlock | null>(null)
  const active = state !== null && state.scope === scope
  const end = useCallback(() => {
    setState(null)
    onEnd()
  }, [onEnd])
  useEffect(() => {
    if (state && state.scope !== scope) end()
  }, [state, scope, end])
  const start = useCallback(() => setState({ scope, picked: null, byHand: new Set() }), [scope])
  return { state: active ? state : null, setState, active, start, end }
}

/** The articles that would go, of those `listed`, and the click that picks or keeps one. */
export function useRssRemovalPicksBlock({ state, setState }: Pick<ReturnType<typeof useRssRemovalBlock>, 'state' | 'setState'>, listed: RssFeedItemBlock[]) {
  const picks = useMemo(() => (state ? rssRemovalPicksBlock(listed, state.picked, state.byHand) : new Set<string>()), [state, listed])
  // Picked once, at the start: a story read while choosing is not added behind the person's back
  useEffect(() => {
    if (state && state.picked === null) setState(prev => (prev && prev.picked === null ? { ...prev, picked: picks } : prev))
  }, [state, picks, setState])
  const toggle = useCallback((itemId: string) => {
    setState((prev) => {
      if (!prev) return prev
      const picked = new Set(prev.picked ?? picks)
      const byHand = new Set(prev.byHand)
      if (picks.has(itemId)) { picked.delete(itemId); byHand.delete(itemId) } else { picked.add(itemId); byHand.add(itemId) }
      return { ...prev, picked, byHand }
    })
  }, [picks, setState])
  return { picks, toggle }
}
