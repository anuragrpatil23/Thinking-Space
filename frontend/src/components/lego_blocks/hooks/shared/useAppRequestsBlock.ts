import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { onAppRequestBlock } from '@/services/lego_blocks/units/appRequestsBlock'

/** Does what a page asks of the app around it (Settings: open AI Runs, the debug console, read the folder again; Home: a new note, today's note). */
export function useAppRequestsBlock({ openAiRuns, openDebugPanel, openNewNote, openTodaysNote, runSyncAction, useNativeTopChrome }: {
  openAiRuns: () => void
  openDebugPanel: () => void
  openNewNote: () => void
  openTodaysNote: () => void
  runSyncAction: (action: 'sync') => Promise<unknown>
  useNativeTopChrome: boolean
}): void {
  const navigate = useNavigate()
  useEffect(() => onAppRequestBlock((request) => {
    if (request === 'ai-runs') openAiRuns()
    else if (request === 'debug-console') openDebugPanel()
    else if (request === 'new-note') { if (useNativeTopChrome) openNewNote(); else navigate('/new-thought') }
    else if (request === 'todays-note') openTodaysNote()
    else void runSyncAction('sync')
  }), [navigate, openAiRuns, openDebugPanel, openNewNote, openTodaysNote, runSyncAction, useNativeTopChrome])
}
