import { useCallback, useEffect, useState } from 'react'
import { listTranscriptsBlock, readTranscriptBlock, type TranscriptEntryBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

/** A schedule's past runs, newest first, and the one that is open. */
export function useScheduleTranscriptsBlock(scheduleKey: string) {
  const [transcripts, setTranscripts] = useState<TranscriptEntryBlock[]>([])
  const [openTranscript, setOpenTranscript] = useState<string | null>(null)
  const [openTranscriptBody, setOpenTranscriptBody] = useState<string>('')
  const [transcriptsLoading, setTranscriptsLoading] = useState(false)

  const refreshTranscripts = useCallback(async () => {
    setTranscriptsLoading(true)
    try {
      const next = await listTranscriptsBlock(scheduleKey)
      setTranscripts(next)
    } catch {
      // ignore — transcripts dir may simply not exist yet
    } finally {
      setTranscriptsLoading(false)
    }
  }, [scheduleKey])

  useEffect(() => {
    refreshTranscripts()
    setOpenTranscript(null)
    setOpenTranscriptBody('')
  }, [refreshTranscripts])

  const handleOpenTranscript = useCallback(async (filename: string) => {
    if (openTranscript === filename) {
      setOpenTranscript(null)
      setOpenTranscriptBody('')
      return
    }
    setOpenTranscript(filename)
    setOpenTranscriptBody('Reading the run…')
    try {
      const body = await readTranscriptBlock(scheduleKey, filename)
      setOpenTranscriptBody(body)
    } catch (err) {
      setOpenTranscriptBody(err instanceof Error ? `Failed to read: ${err.message}` : 'Failed to read transcript')
    }
  }, [scheduleKey, openTranscript])

  return { transcripts, transcriptsLoading, refreshTranscripts, openTranscript, openTranscriptBody, handleOpenTranscript }
}
