import { useCallback, useEffect, useState } from 'react'
import { BROWSER_VAULT_ROOT_BLOCK, hasBrowserVaultFSBlock } from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { isCapacitorNative, isElectron, setVaultRoot } from '@/services/lego_blocks/integrations/fsBlock'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { getTabNoticesBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { vaultFoundAtBlock, vaultPlaceToldBlock } from '@/services/lego_blocks/units/vaultPlaceBlock'

/**
 * Whether the app shows the setup screen instead of itself: there is no folder yet, the browser has to
 * be let in again, or the person asked for another one.
 */
export function useVaultSetupGateBlock() {
  // Another folder was asked for while one was open: the page is loaded anew, so nothing of the old one stays.
  const [vaultSwitchHardRefreshPending, setVaultSwitchHardRefreshPending] = useState(false)
  const [needsVaultSetup, setNeedsVaultSetup] = useState(() => {
    const stored = getStoredVaultRoot()
    if (!stored) return true
    // On Capacitor, reject stale absolute paths from older versions
    if (isCapacitorNative() && stored.startsWith('/')) return true
    // A browser-opened folder has to be reconnected on every load before
    // anything may touch the vault; the setup screen does that (silently when
    // permission survived, from a click when it did not).
    if (stored === BROWSER_VAULT_ROOT_BLOCK && !hasBrowserVaultFSBlock()) return true
    return false
  })

  useEffect(() => {
    if (!needsVaultSetup || !isElectron()) return
    if (vaultSwitchHardRefreshPending) return
    const persistedRoot = getStoredVaultRoot()?.trim()
    if (!persistedRoot) return
    setVaultRoot(persistedRoot)
    setNeedsVaultSetup(false)
  }, [needsVaultSetup, vaultSwitchHardRefreshPending])

  // The phone's folder is opened by the bookmark of it. Failing (iCloud signed out, the folder moved), the app
  // stays: a first start in its place looks as if every note were gone. The shell tries the bookmark again at
  // each call, and a banner says that the folder cannot be reached (VaultAwayBannerBlock).
  useEffect(() => {
    if (needsVaultSetup || !isCapacitorNative()) return
    const stored = getStoredVaultRoot()
    if (!stored?.startsWith('cap-picker:')) return

    // Asked again when one comes back: renaming it is done in another app.
    const open = () => {
      if (document.visibilityState !== 'visible') return
      folderPickerPluginBlock.restoreBookmark().then(({ url }) => {
        const said = vaultFoundAtBlock(url)
        if (said && !getTabNoticesBlock().some(notice => notice.text === said)) showTabNoticeBlock({ text: said, onShown: () => vaultPlaceToldBlock(url) })
      }).catch(() => undefined)
    }
    open()
    document.addEventListener('visibilitychange', open)
    return () => document.removeEventListener('visibilitychange', open)
  }, [needsVaultSetup])

  const requestVaultSwitch = useCallback(() => {
    setVaultSwitchHardRefreshPending(true)
    setNeedsVaultSetup(true)
  }, [])

  const finishVaultSetup = (vaultRoot: string) => {
    setVaultRoot(vaultRoot)
    if (vaultSwitchHardRefreshPending) {
      window.location.reload()
      return
    }
    setNeedsVaultSetup(false)
  }

  return { needsVaultSetup, requestVaultSwitch, finishVaultSetup }
}
