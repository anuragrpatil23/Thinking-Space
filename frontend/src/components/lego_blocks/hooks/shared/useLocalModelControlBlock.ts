// The two switches of the local model, against what its supervisor has really
// taken. A switch is a wish written to a file; the server reads it in its own
// time. So after a change the state is asked for once a second, for half a minute
// at most, and only then: no timer runs otherwise (docs/contracts/ENERGY.md).

import { useCallback, useEffect, useState } from 'react'
import { refreshEngineStateBlock } from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import type { LocalModelControlBlock } from '@/services/lego_blocks/units/localModelControlTypesBlock'
import type { EngineStateBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const ASK_AGAIN_MS = 1000
const WAIT_FOR_IT_MS = 30_000

/** The server has read the wish and does what it says. */
const isDone = (wish: LocalModelControlBlock, { control, pausedBy }: EngineStateBlock): boolean =>
  control?.mode === wish.mode && control.giveWayWhenBusy === wish.giveWayWhenBusy && (wish.mode === 'off') === (pausedBy === 'person')

export interface UseLocalModelControlBlock {
  /** Where the switches stand: what was chosen. */
  wish: LocalModelControlBlock
  /** On its way: `stopping` and `starting`, or `asking` for the other switch. `late`: the server has not taken it, or will not. */
  step: 'stopping' | 'starting' | 'asking' | 'late' | null
  change: (patch: Partial<LocalModelControlBlock>) => void
}

/** Null where there is nothing to switch: not the desktop app, or a server that takes no such wishes. */
export function useLocalModelControlBlock(engine: EngineStateBlock): UseLocalModelControlBlock | null {
  const api = window.electronAPI
  const canSwitch = Boolean(engine.control && api?.localModelControlRead && api.localModelControlSave)
  const [wish, setWish] = useState<LocalModelControlBlock | null>(null)
  /** Until when the server is asked whether it has taken the last change. */
  const [askUntil, setAskUntil] = useState<number | null>(null)

  // Read again whenever the server was heard: it can be changed from outside this page too.
  useEffect(() => {
    if (!canSwitch || askUntil !== null) return
    let isHere = true
    void window.electronAPI?.localModelControlRead?.().then(kept => { if (isHere) setWish(kept) }, () => undefined)
    return () => { isHere = false }
  }, [canSwitch, askUntil, engine.checkedAt])

  const done = wish !== null && isDone(wish, engine)
  // It has answered, and the answer is no: nothing to wait for.
  const isRefused = !done && engine.controlRefused !== undefined
  useEffect(() => {
    if (askUntil === null) return
    if (done || isRefused || Date.now() >= askUntil) { setAskUntil(null); return }
    let isHere = true
    const timer = setTimeout(() => {
      // Each answer has a new time on it, which brings the next question; so does an answer that never came.
      void refreshEngineStateBlock().catch(() => undefined).then(() => { if (isHere) setAskUntil(until => (until === null ? null : until - 1)) })
    }, ASK_AGAIN_MS)
    return () => { isHere = false; clearTimeout(timer) }
  }, [askUntil, done, isRefused, engine.checkedAt])

  const change = useCallback((patch: Partial<LocalModelControlBlock>) => {
    if (!wish) return
    const next = { ...wish, ...patch }
    setWish(next)
    void window.electronAPI?.localModelControlSave?.(next).then(
      () => setAskUntil(Date.now() + WAIT_FOR_IT_MS),
      (error: unknown) => { setWish(wish); showTabErrorNoticeBlock('Could not change the local model', error) },
    )
  }, [wish])

  if (!canSwitch || !wish) return null
  const isOff = engine.pausedBy === 'person'
  const step = done ? null
    : askUntil === null ? 'late'
      : wish.mode === 'off' && !isOff ? 'stopping'
        : wish.mode === 'auto' && isOff ? 'starting' : 'asking'
  return { wish, step, change }
}
