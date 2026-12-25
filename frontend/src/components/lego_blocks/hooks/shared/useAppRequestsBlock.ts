import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNewNoteTabBlock } from '@/components/lego_blocks/hooks/shared/useNewNoteTabBlock'
import { onAppRequestBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { TODAYS_NOTE_BLOCK } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** Does what a page asks of the app around it (Settings: open AI Runs, the debug console, read the folder again; Home: a new note, today's note). */
export function useAppRequestsBlock({ openAiRuns, openDebugPanel, openNewNote, openPlaceInTab, runSyncAction, useNativeTopChrome }: {
  openAiRuns: () => void
  openDebugPanel: () => void
  openNewNote: () => void
  openPlaceInTab: (route: string) => void
  runSyncAction: (action: 'sync') => Promise<unknown>
  useNativeTopChrome: boolean
}): void {
  const navigate = useNavigate()
  const openTodaysNote = useNewNoteTabBlock(openPlaceInTab, TODAYS_NOTE_BLOCK)
  useEffect(() => onAppRequestBlock((request) => {
    if (request === 'ai-runs') openAiRuns()
    else if (request === 'debug-console') openDebugPanel()
    else if (request === 'new-note') { if (useNativeTopChrome) openNewNote(); else navigate('/new-thought') }
    else if (request === 'todays-note') openTodaysNote()
    else void runSyncAction('sync')
  }), [navigate, openAiRuns, openDebugPanel, openNewNote, openTodaysNote, runSyncAction, useNativeTopChrome])
}
