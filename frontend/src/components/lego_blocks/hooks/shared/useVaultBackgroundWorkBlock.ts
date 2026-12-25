import { useEffect } from 'react'
import { onAutoCommitChangeBlock, readAutoCommitBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { noticeTypingBlock } from '@/services/lego_blocks/units/appAtWorkBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { isGitSyncToolsSupportedOrch } from '@/services/orchestrators/gitSyncToolsOrch'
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

  // In every window: the one that commits asks whether somebody types in any of them
  useEffect(() => (isGitSyncToolsSupportedOrch() ? noticeTypingBlock() : undefined), [])

  // Commits and pushes the folder twice a day, where that is on. Its code is fetched when it is first turned on.
  useEffect(() => {
    const vaultRoot = getStoredVaultRoot()
    if (!isOn || !vaultRoot || !isGitSyncToolsSupportedOrch()) return
    let stop: (() => void) | null = null
    let isGone = false
    let isAsked = false
    const start = () => {
      if (isAsked || !readAutoCommitBlock(vaultRoot).isOn) return
      isAsked = true
      void import('@/services/orchestrators/autoCommitOrch').then(({ startAutoCommitOrch }) => { if (!isGone) stop = startAutoCommitOrch(vaultRoot) })
    }
    const stopListening = onAutoCommitChangeBlock(start)
    start()
    return () => {
      isGone = true
      stopListening()
      stop?.()
    }
  }, [isOn])
}
