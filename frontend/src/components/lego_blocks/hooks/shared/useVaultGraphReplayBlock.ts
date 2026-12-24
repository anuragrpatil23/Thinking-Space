import { useCallback, useEffect, useRef, useState } from 'react'
import type { VaultGraphData } from '@/services/orchestrators/vaultGraphOrch'

/** Full-range replay duration — slow enough to watch clusters form. */
const REPLAY_DURATION_MS = 25_000

/** The graph's place in time: where the playhead stands, and the replay of how the graph grew. */
export function useVaultGraphReplayBlock(data: VaultGraphData | null) {
  const [scrubMs, setScrubMs] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const rafRef = useRef(0)

  useEffect(() => {
    if (!playing || !data) return
    const range = Math.max(1, data.maxBirthMs - data.minBirthMs)
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      setScrubMs(prev => {
        const current = prev ?? data.minBirthMs
        const next = current + (range * dt) / REPLAY_DURATION_MS
        if (next >= data.maxBirthMs) {
          setPlaying(false)
          return data.maxBirthMs
        }
        return next
      })
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, data])

  const handleTogglePlay = useCallback(() => {
    if (!data) return
    setPlaying(prev => {
      if (prev) return false
      // Replay from the beginning when the playhead already sits at the end.
      setScrubMs(current =>
        current === null || current >= data.maxBirthMs ? data.minBirthMs : current,
      )
      return true
    })
  }, [data])

  const handleScrub = useCallback((ms: number) => {
    setPlaying(false)
    setScrubMs(ms)
  }, [])

  const stop = useCallback(() => setPlaying(false), [])

  return { scrubMs: scrubMs ?? data?.maxBirthMs ?? Date.now(), playing, setScrubMs, stop, handleTogglePlay, handleScrub }
}
