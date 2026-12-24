import { useEffect, useRef } from 'react'

import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { onFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'

/** Writers often save in a couple of steps; read once they settle. */
const SETTLES_MS = 300

/** Something else (an agent, Obsidian, iCloud, another window, another page of this one) wrote the file at `path`.
 *  Also called after this page's own save: compare with what is known of the file.
 *  `onReturn`, for files small enough to read each time: only the desktop hears of changes, so elsewhere it is also
 *  called when the app comes back to the front. */
export function useFileChangedElsewhereBlock(path: string, onChanged: () => void, { onReturn = false }: { onReturn?: boolean } = {}): void {
  const latest = useRef(onChanged)
  latest.current = onChanged
  useEffect(() => {
    let timer: number | undefined
    const samePath = (candidate: string) => candidate.replace(/\\/g, '/').replace(/^\.?\//, '')
    const target = samePath(path)
    const wasWritten = (written: string) => {
      if (samePath(written) !== target) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => latest.current(), SETTLES_MS)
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
      window.clearTimeout(timer)
    }
  }, [onReturn, path])
}
