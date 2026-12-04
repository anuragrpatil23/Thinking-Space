import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  createThoughtFromReadingMarkOrch,
  type ReadingMarkBlock,
  type ReadingMarkSourceBlock,
} from '@/services/orchestrators/readingLibraryOrch'

/* "Make a thought": a highlight becomes a note in `thoughts/`, and the note
   opens so the thinking can start. The one step a highlights app without notes
   cannot offer. */
export function useMakeReadingThoughtBlock() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const makeThought = useCallback(async (source: ReadingMarkSourceBlock, id: string, mark: ReadingMarkBlock) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const path = await createThoughtFromReadingMarkOrch(source, id, mark)
      navigate(`/thinking-space?file=${encodeURIComponent(path)}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }, [busy, navigate])

  return { makeThought, error, busy }
}
