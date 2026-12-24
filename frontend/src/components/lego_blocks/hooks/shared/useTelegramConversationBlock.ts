import { useCallback, useEffect, useState } from 'react'
import { getTelegramConvStatusBlock, type TelegramConvStatusBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

const EMPTY_CONV_STATUS: TelegramConvStatusBlock = {
  hasConversation: false, conv: null, isActive: false, lastInboundAt: null, inboundCount: 0,
}

// Poll cadence while a telegram conversation is active. Conv state changes
// come from two slow sources — user replies via the bot (seconds to minutes)
// and the wrap-up `close_conversation` capability call (only on session end).
// 3s is fast enough to feel live without thrashing fs reads.
const ACTIVE_POLL_INTERVAL_MS = 3000

/** The Telegram conversation a schedule's run opened. `onActive` is called at each look while it is open. */
export function useTelegramConversationBlock(scheduleKey: string, isTelegramConvSpec: boolean, onActive: () => void) {
  const [convStatus, setConvStatus] = useState<TelegramConvStatusBlock>(EMPTY_CONV_STATUS)

  // Poll the telegram conversation state for this schedule. Cheap (a single
  // directory scan + JSON read) but only run for schedules that actually
  // opt in to the conversation pattern, and only re-poll on the active
  // cadence while the conv is open. Once closed we stop the timer until the
  // next fire.
  useEffect(() => {
    setConvStatus(EMPTY_CONV_STATUS)
    if (!isTelegramConvSpec) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const tick = async () => {
      try {
        const next = await getTelegramConvStatusBlock(scheduleKey)
        if (cancelled) return
        setConvStatus(next)
        // Also refresh transcripts so resume turns written by the poller
        // show up without a manual reload.
        if (next.isActive) onActive()
        const delay = next.isActive ? ACTIVE_POLL_INTERVAL_MS : 15_000
        timer = setTimeout(tick, delay)
      } catch {
        if (cancelled) return
        timer = setTimeout(tick, 15_000)
      }
    }
    tick()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [scheduleKey, isTelegramConvSpec, onActive])

  /** Look now, without waiting for the next turn. */
  const refreshConversation = useCallback(() => {
    getTelegramConvStatusBlock(scheduleKey).then(setConvStatus).catch(() => undefined)
  }, [scheduleKey])

  return { convStatus, refreshConversation }
}
