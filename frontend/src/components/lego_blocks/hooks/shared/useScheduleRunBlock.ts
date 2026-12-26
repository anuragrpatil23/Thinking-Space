import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fireScheduleNowOrch } from '@/services/orchestrators/schedulesOrch'
import {
  deleteScheduleBlock,
  getLaunchctlStatusBlock,
  saveScheduleBlock,
  type ScheduleRunChunkBlock,
  type ScheduleSpecBlock,
  type ScheduleStatusBlock,
} from '@/services/lego_blocks/integrations/schedulesBlock'
import { useScheduleTranscriptsBlock } from '@/components/lego_blocks/hooks/shared/useScheduleTranscriptsBlock'

interface RunFeedback {
  state: 'idle' | 'running' | 'error' | 'success'
  message?: string
}

const MAX_LIVE_LINES = 2000

const NOT_KNOWN: ScheduleStatusBlock = { loaded: false, pid: null, lastExitCode: null }

/** One schedule: turned on and off, fired now, deleted; what the run says as it goes, and the runs before it. */
export function useScheduleRunBlock(spec: ScheduleSpecBlock, onChanged?: () => void, onSaved?: (spec: ScheduleSpecBlock) => void) {
  const navigate = useNavigate()
  const [enabled, setEnabled] = useState(spec.enabled)
  const [status, setStatus] = useState(NOT_KNOWN)
  const [feedback, setFeedback] = useState<RunFeedback>({ state: 'idle' })
  const [liveLog, setLiveLog] = useState<ScheduleRunChunkBlock[]>([])

  // A run or a save may end when another schedule is on screen: what it says is not that one's.
  const shownKey = useRef(spec.key)
  shownKey.current = spec.key

  const history = useScheduleTranscriptsBlock(spec.key)
  const { refreshTranscripts } = history

  useEffect(() => { setEnabled(spec.enabled) }, [spec.enabled])

  useEffect(() => {
    let cancelled = false
    setStatus(NOT_KNOWN)
    getLaunchctlStatusBlock(spec.label).then((s) => { if (!cancelled) setStatus(s) }).catch(() => undefined)
    return () => { cancelled = true }
  }, [spec.label])

  useEffect(() => {
    setLiveLog([])
    setFeedback({ state: 'idle' })
  }, [spec.key])

  const handleChunk = useCallback((chunk: ScheduleRunChunkBlock) => {
    setLiveLog((prev) => {
      const next = [...prev, chunk]
      return next.length > MAX_LIVE_LINES ? next.slice(-MAX_LIVE_LINES) : next
    })
  }, [])

  const handleFire = useCallback(async () => {
    const isShown = () => shownKey.current === spec.key
    setLiveLog([])
    setFeedback({ state: 'running' })
    try {
      const result = await fireScheduleNowOrch(spec, { onChunk: (chunk) => { if (isShown()) handleChunk(chunk) } })
      if (!isShown()) return
      const ok = result.exitCode === 0
      setFeedback({
        state: ok ? 'success' : 'error',
        message: result.errorMessage ?? (ok ? `Exit 0 · ${result.durationMs}ms` : `Exit ${result.exitCode ?? 'null'} · see transcript`),
      })
      refreshTranscripts()
    } catch (err) {
      if (isShown()) setFeedback({ state: 'error', message: err instanceof Error ? err.message : 'Fire failed' })
    } finally {
      onChanged?.()
    }
  }, [spec, handleChunk, refreshTranscripts, onChanged])

  const handleToggle = useCallback(async (next: boolean) => {
    const isShown = () => shownKey.current === spec.key
    setEnabled(next)
    setFeedback({ state: 'running' })
    try {
      const saved = await saveScheduleBlock({ ...spec, enabled: next, updatedAt: new Date().toISOString() })
      if (!isShown()) return
      onSaved?.(saved)
      const refreshed = await getLaunchctlStatusBlock(spec.label).catch(() => null)
      if (!isShown()) return
      if (refreshed) setStatus(refreshed)
      setFeedback({ state: 'idle' })
    } catch (err) {
      if (!isShown()) return
      setEnabled(!next)
      setFeedback({ state: 'error', message: err instanceof Error ? err.message : 'Toggle failed' })
    } finally {
      onChanged?.()
    }
  }, [spec, onChanged, onSaved])

  const handleDelete = useCallback(async () => {
    if (!confirm(`Delete schedule "${spec.title}"? This removes the launchd plist.`)) return
    setFeedback({ state: 'running' })
    try {
      await deleteScheduleBlock(spec.key)
      if (shownKey.current === spec.key) navigate('/ai/schedules')
      onChanged?.()
    } catch (err) {
      if (shownKey.current === spec.key) setFeedback({ state: 'error', message: err instanceof Error ? err.message : 'Delete failed' })
    }
  }, [spec.key, spec.title, navigate, onChanged])

  return { enabled, status, feedback, liveLog, history, handleFire, handleToggle, handleDelete }
}

export type ScheduleRunBlock = ReturnType<typeof useScheduleRunBlock>
