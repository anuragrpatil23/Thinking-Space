import { useCallback, useEffect, useState } from 'react'
import { BROWSER_VAULT_ROOT_BLOCK, hasBrowserVaultFSBlock } from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'
import { isElectron, setVaultRoot } from '@/services/orchestrators/runtimeOrch'
import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'

/**
 * Whether the app shows the setup screen instead of itself: there is no folder yet, the folder
 * cannot be reached from here, or the person asked for another one.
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

  // On mount, restore security-scoped bookmark for picker-selected Capacitor vaults
  useEffect(() => {
    if (needsVaultSetup || !isCapacitorNative()) return
    const stored = getStoredVaultRoot()
    if (!stored?.startsWith('cap-picker:')) return

    folderPickerPluginBlock.restoreBookmark().catch((err: unknown) => {
      console.warn('[App] Failed to restore bookmark, re-prompting vault setup:', err)
      setNeedsVaultSetup(true)
    })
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
