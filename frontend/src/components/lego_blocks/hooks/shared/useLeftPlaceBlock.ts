import { useEffect, useRef } from 'react'
import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { unwrittenDraftBlock } from '@/services/lego_blocks/integrations/unwrittenDraftBlock'
import { comeBackBlock, isNewNoteRouteBlock, leavePlaceBlock, NEW_NOTE_ROUTE_BLOCK, openOnDraftBlock, stayedBlock } from '@/services/lego_blocks/units/leftPlaceBlock'

/** On iOS: the app started again soon after it was left opens on the note that was open, and on one that was being
 *  typed when the app ended before it was a file.
 *  After useVaultSetupGateBlock: the note is read only once access to the folder is restored. */
export function useLeftPlaceBlock({ currentRoute, goBackTo, needsVaultSetup }: {
  currentRoute: string
  /** To the tab that shows it, if there is one. */
  goBackTo: (route: string) => void
  needsVaultSetup: boolean
}): void {
  const routeRef = useRef(currentRoute)
  routeRef.current = currentRoute
  const goRef = useRef(goBackTo)
  goRef.current = goBackTo
  const started = useRef(false)
  useEffect(() => {
    if (needsVaultSetup || started.current || !(isCapacitorNative() || isElectron())) return
    started.current = true
    // The desktop app opens on the tab that was in front (startNavigationBlock); only the unwritten words are looked for
    const left = isElectron() ? null : comeBackBlock()
    if (routeRef.current !== '/') return
    if (left && !isNewNoteRouteBlock(left)) return goRef.current(left)
    // New Note, or Home: words that are in no file yet come first. The person may have gone on meanwhile.
    void unwrittenDraftBlock().catch(() => null).then((draft) => {
      if (routeRef.current !== '/') return
      if (draft) openOnDraftBlock(draft)
      if (draft || left) goRef.current(draft ? NEW_NOTE_ROUTE_BLOCK : left!)
    })
  }, [needsVaultSetup])
  useEffect(() => {
    if (needsVaultSetup || !isCapacitorNative()) return
    // A page that is loaded again (another folder was chosen) hides as well, and is not left: it says `pagehide` first.
    let isUnloading = false
    const onChange = () => { if (document.visibilityState === 'hidden' && !isUnloading) leavePlaceBlock(routeRef.current); else stayedBlock() }
    const onUnload = () => { isUnloading = true; stayedBlock() }
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('pagehide', onUnload)
    return () => {
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('pagehide', onUnload)
    }
  }, [needsVaultSetup])
}
