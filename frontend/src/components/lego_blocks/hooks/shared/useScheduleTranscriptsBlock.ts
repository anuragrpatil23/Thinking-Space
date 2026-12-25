import { useCallback, useEffect, useRef, useState } from 'react'
import { listTranscriptsBlock, readTranscriptBlock, type TranscriptEntryBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

/** A schedule's past runs, newest first, and the one that is open. */
export function useScheduleTranscriptsBlock(scheduleKey: string) {
  const [transcripts, setTranscripts] = useState<TranscriptEntryBlock[]>([])
  const [openTranscript, setOpenTranscript] = useState<string | null>(null)
  const [openTranscriptBody, setOpenTranscriptBody] = useState<string>('')
  const [transcriptsLoading, setTranscriptsLoading] = useState(false)

  // Only the last list asked for, and the last run opened, are shown: an answer that comes late is another's
  const lists = useRef(0)
  const opened = useRef(0)

  const refreshTranscripts = useCallback(async () => {
    const mine = lists.current += 1
    setTranscriptsLoading(true)
    try {
      const next = await listTranscriptsBlock(scheduleKey)
      if (mine === lists.current) setTranscripts(next)
    } catch {
      // ignore — transcripts dir may simply not exist yet
    } finally {
      if (mine === lists.current) setTranscriptsLoading(false)
    }
  }, [scheduleKey])

  useEffect(() => {
    setTranscripts([])
    void refreshTranscripts()
    opened.current += 1
    setOpenTranscript(null)
    setOpenTranscriptBody('')
  }, [refreshTranscripts])

  const handleOpenTranscript = useCallback(async (filename: string) => {
    const mine = opened.current += 1
    if (openTranscript === filename) {
      setOpenTranscript(null)
      setOpenTranscriptBody('')
      return
    }
    setOpenTranscript(filename)
    setOpenTranscriptBody('Reading the run…')
    try {
      const body = await readTranscriptBlock(scheduleKey, filename)
      if (mine === opened.current) setOpenTranscriptBody(body)
    } catch (err) {
      if (mine === opened.current) setOpenTranscriptBody(err instanceof Error ? `Failed to read: ${err.message}` : 'Failed to read transcript')
    }
  }, [scheduleKey, openTranscript])

  return { transcripts, transcriptsLoading, refreshTranscripts, openTranscript, openTranscriptBody, handleOpenTranscript }
}
