import { useEffect } from 'react'
import { followSettingsOfOtherWindowsOrch, keepSettingsInStepOrch } from '@/services/orchestrators/pageSettingsOrch'
import { startProjectsMirrorOrch } from '@/services/orchestrators/projectsMirrorOrch'
import { readUserProfileOrch } from '@/services/orchestrators/userProfileOrch'
import { initAiActivityPrefsRoamingOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { rereadVaultSettingsOrch } from '@/services/orchestrators/vaultSettingsRereadOrch'

/** Reads what the vault says about the person and their settings, once its folder can be read, and keeps the settings in step. */
export function useVaultSettingsInStepBlock(needsVaultSetup: boolean) {
  useEffect(() => {
    if (needsVaultSetup) return
    void readUserProfileOrch().catch((error) => {
      console.warn('[App] Failed to warm user profile cache:', error)
    })
  }, [needsVaultSetup])

  // Roaming AI-activity prefs: pull the vault-synced values (ui.json) once
  // the vault is ready, and install the write-through mirror so local
  // changes ride vault sync to other devices.
  useEffect(() => {
    if (needsVaultSetup) return
    void initAiActivityPrefsRoamingOrch()
  }, [needsVaultSetup])
  useEffect(() => keepSettingsInStepOrch(rereadVaultSettingsOrch), [])
  useEffect(() => followSettingsOfOtherWindowsOrch(), [])
}

/** The slow work on the whole vault. `isOn` in one window only, and not before there is a vault. */
export function useVaultBackgroundWorkBlock(isOn: boolean) {
  // Keeps the vault-shared full-text index current (desktop only, one window).
  // Loaded on demand: its first pass waits a minute anyway, so it has no
  // business in the startup bundle.
  useEffect(() => {
    if (!isOn) return
    let stop: (() => void) | null = null
    let cancelled = false
    void import('@/services/orchestrators/fullTextIndexOrch').then(({ startFullTextIndexerOrch }) => {
      if (!cancelled) stop = startFullTextIndexerOrch()
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [isOn])

  useEffect(() => {
    if (!isOn) return
    return startProjectsMirrorOrch()
  }, [isOn])
}
