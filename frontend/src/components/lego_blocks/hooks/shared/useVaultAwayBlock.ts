// The folder with the notes is gone from its place: where it was, and the two ways on. It comes
// back by itself (its disk is connected again, it is renamed back), or the person shows where it is now.

import { useCallback, useEffect, useRef } from 'react'

import { getVaultFS, isElectron, resetVaultFSInstance, selectAndSetVaultRoot } from '@/services/lego_blocks/integrations/fsBlock'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { setVaultGoneBlock, useVaultGoneBlock } from '@/services/lego_blocks/units/vaultGoneBlock'

const LOOK_AGAIN_MS = 3_000

/** Asks whether the folder is there, and lets the app know when it is not. */
async function lookForVault(): Promise<boolean> {
  resetVaultFSInstance() // another window may have been shown the new place
  const vault = getVaultFS()
  if (!(vault instanceof ElectronVaultFS)) return true
  return vault.refuseWhenGone().then(() => true, () => false)
}

export function useVaultAwayBlock({ syncError, onBack }: {
  /** The sync could not read the folder: that alone does not say why. */
  syncError: string | undefined
  /** It is there again, or in another place: everything is looked at anew. */
  onBack: () => void
}) {
  const place = useVaultGoneBlock()
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack

  useEffect(() => {
    if (syncError && isElectron()) void lookForVault()
  }, [syncError])

  // Only while it is gone, and only while somebody is there to see it come back.
  useEffect(() => {
    if (place === null) return
    const look = () => { if (document.visibilityState === 'visible') void lookForVault() }
    const timer = window.setInterval(look, LOOK_AGAIN_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [place])

  const wasGone = useRef(false)
  useEffect(() => {
    if (wasGone.current && place === null) onBackRef.current()
    wasGone.current = place !== null
  }, [place])

  const choose = useCallback(async () => {
    if (await selectAndSetVaultRoot()) setVaultGoneBlock(null)
  }, [])

  return { place, choose }
}
