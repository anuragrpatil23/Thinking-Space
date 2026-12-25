import { useEffect, useRef } from 'react'

import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { onFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'

/** Writers often save in a couple of steps; read once they settle. */
const SETTLES_MS = 300

/** Something else (an agent, Obsidian, iCloud, another window, another page of this one) wrote the file at `path`.
 *  Also called after this page's own save: compare with what is known of the file.
 *  Answers `false` when it cannot look now (a save is running, the file is being renamed): it is asked again until it
 *  can. A change that came just then was never shown.
 *  `onReturn`, for files small enough to read each time: only the desktop hears of changes, so elsewhere it is also
 *  called when the app comes back to the front. */
export function useFileChangedElsewhereBlock(path: string, onChanged: () => unknown, { onReturn = false }: { onReturn?: boolean } = {}): void {
  const latest = useRef(onChanged)
  latest.current = onChanged
  // Not the path's: the file can be renamed while its writer settles, and what was written then never showed
  const timer = useRef<number | undefined>(undefined)
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => { isHere.current = false; window.clearTimeout(timer.current) }
  }, [])
  useEffect(() => {
    const samePath = (candidate: string) => candidate.replace(/\\/g, '/').replace(/^\.?\//, '')
    const target = samePath(path)
    const askSoon = () => {
      window.clearTimeout(timer.current)
      if (isHere.current) timer.current = window.setTimeout(async () => { if (await latest.current() === false) askSoon() }, SETTLES_MS)
    }
    const wasWritten = (written: string) => {
      if (samePath(written) !== target) return
      askSoon()
    }
    const unsubscribe = subscribeExternalVaultChangesBlock(change => {
      if (change.kind !== 'change' && change.kind !== 'add') return
      if (change.relPath !== null) wasWritten(change.relPath)
    })
    const unsubscribeHere = onFileSavedBlock(wasWritten)
    const back = () => { if (path && onReturn && !isElectron() && document.visibilityState === 'visible') wasWritten(path) }
    document.addEventListener('visibilitychange', back)
    return () => {
      unsubscribe()
      unsubscribeHere()
      document.removeEventListener('visibilitychange', back)
    }
  }, [onReturn, path])
}
