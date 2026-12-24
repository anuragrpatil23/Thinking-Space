import { useEffect, useRef } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { comeBackBlock, leavePlaceBlock, stayedBlock } from '@/services/lego_blocks/units/leftPlaceBlock'

/** On iOS: the app started again soon after it was left opens on the note that was open.
 *  After useVaultSetupGateBlock: the note is read only once access to the folder is restored. */
export function useLeftPlaceBlock({ currentRoute, navigate, needsVaultSetup }: { currentRoute: string; navigate: NavigateFunction; needsVaultSetup: boolean }): void {
  const routeRef = useRef(currentRoute)
  routeRef.current = currentRoute
  const started = useRef(false)
  useEffect(() => {
    if (needsVaultSetup || started.current || !isCapacitorNative()) return
    started.current = true
    const left = comeBackBlock()
    if (left && routeRef.current === '/') navigate(left, { replace: true })
  }, [navigate, needsVaultSetup])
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
