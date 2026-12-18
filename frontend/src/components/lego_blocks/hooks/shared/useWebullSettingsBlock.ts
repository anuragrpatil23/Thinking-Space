import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { isElectron } from '@/services/orchestrators/runtimeOrch'
import { readWebullExecutionSettingsOrch, writeWebullExecutionSettingsOrch } from '@/personal_extension/services/orchestrators/webullExecutionSettingsOrch'
import { clearWebullCredentialsBlock, readWebullCredentialStatusBlock, saveWebullCredentialsBlock } from '@/personal_extension/services/lego_blocks/units/webullConfigBlock'
import { type SettingsTabId, type SettingsTabWithProfileId } from '@/components/orchestrators/SettingsOrch'

/**
 * Settings ▸ Webull's state and actions: the tab's label and icon, the execution folder, and the
 * API credentials (kept in the system's secure storage). Moved out of SettingsOrch.tsx unchanged (2026-12-18).
 */
export function useWebullSettingsBlock({
  activeTab,
  onWebullTabPreferencesChange,
  setBusyAction,
  setError,
  setMessage,
  webullTabIconTextProp,
  webullTabLabelProp,
}: {
  activeTab: SettingsTabWithProfileId
  onWebullTabPreferencesChange: ((label: string, iconText: string) => Promise<void> | void) | undefined
  setBusyAction: Dispatch<SetStateAction<SettingsTabId | null>>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
  webullTabIconTextProp: string
  webullTabLabelProp: string
}) {
  const [webullExecutionFolderPathInput, setWebullExecutionFolderPathInput] = useState<string>('')
  const [webullSavedExecutionFolderPath, setWebullSavedExecutionFolderPath] = useState<string>('')
  const [webullAppKeyInput, setWebullAppKeyInput] = useState('')
  const [webullAppSecretInput, setWebullAppSecretInput] = useState('')
  const [webullCredentialsConfigured, setWebullCredentialsConfigured] = useState(false)
  const [webullAppKeyHint, setWebullAppKeyHint] = useState<string | null>(null)
  const [webullSecureStorageAvailable, setWebullSecureStorageAvailable] = useState(false)
  const [webullTabLabelInput, setWebullTabLabelInput] = useState(webullTabLabelProp)
  const [webullTabIconTextInput, setWebullTabIconTextInput] = useState(webullTabIconTextProp)
  const webullCredentialEditingSupported = isElectron()
  useEffect(() => {
    setWebullTabLabelInput(webullTabLabelProp)
    setWebullTabIconTextInput(webullTabIconTextProp)
  }, [webullTabLabelProp, webullTabIconTextProp])
  useEffect(() => {
    let cancelled = false
    if (activeTab !== 'webull') return
    void readWebullCredentialStatusBlock()
      .then((status) => {
        if (cancelled) return
        setWebullCredentialsConfigured(status.configured)
        setWebullAppKeyHint(status.appKeyHint)
        setWebullSecureStorageAvailable(status.secureStorageAvailable)
      })
      .catch(() => {
        if (cancelled) return
        setWebullCredentialsConfigured(false)
        setWebullAppKeyHint(null)
        setWebullSecureStorageAvailable(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeTab])
  useEffect(() => {
    let cancelled = false
    void readWebullExecutionSettingsOrch()
      .then((settings) => {
        if (cancelled) return
        setWebullExecutionFolderPathInput(settings.executionFolderPath)
        setWebullSavedExecutionFolderPath(settings.executionFolderPath)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load Webull settings')
      })
    return () => {
      cancelled = true
    }
  }, [setError])
  const onSaveWebullTabPreferences = async () => {
    if (!onWebullTabPreferencesChange) return
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      await onWebullTabPreferencesChange(webullTabLabelInput, webullTabIconTextInput)
      setMessage('Tab label and icon saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tab preferences')
    } finally {
      setBusyAction(null)
    }
  }

  const onSaveWebullSettings = async () => {
    const normalized = webullExecutionFolderPathInput.trim()
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const saved = await writeWebullExecutionSettingsOrch({ executionFolderPath: normalized })
      setWebullExecutionFolderPathInput(saved.executionFolderPath)
      setWebullSavedExecutionFolderPath(saved.executionFolderPath)
      setMessage(saved.executionFolderPath
        ? 'Webull execution folder path saved.'
        : 'Webull execution folder path cleared. Execution file sync is disabled until a path is set.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Webull settings')
    } finally {
      setBusyAction(null)
    }
  }

  const onSaveWebullCredentials = async () => {
    if (!webullCredentialEditingSupported) {
      setError('Webull secure credentials are currently supported only in Electron desktop runtime.')
      return
    }
    const appKey = webullAppKeyInput.trim()
    const appSecret = webullAppSecretInput.trim()
    if (!appKey) {
      setError('Webull app key cannot be empty.')
      return
    }
    if (!appSecret) {
      setError('Webull app secret cannot be empty.')
      return
    }
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const status = await saveWebullCredentialsBlock({ appKey, appSecret })
      setWebullCredentialsConfigured(status.configured)
      setWebullAppKeyHint(status.appKeyHint)
      setWebullSecureStorageAvailable(status.secureStorageAvailable)
      setWebullAppSecretInput('')
      setMessage('Webull credentials saved to secure device storage.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Webull credentials')
    } finally {
      setBusyAction(null)
    }
  }
  const onClearWebullCredentials = async () => {
    if (!webullCredentialEditingSupported) {
      setError('Webull secure credentials are currently supported only in Electron desktop runtime.')
      return
    }
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const status = await clearWebullCredentialsBlock()
      setWebullCredentialsConfigured(status.configured)
      setWebullAppKeyHint(status.appKeyHint)
      setWebullSecureStorageAvailable(status.secureStorageAvailable)
      setWebullAppKeyInput('')
      setWebullAppSecretInput('')
      setMessage('Webull credentials cleared from secure device storage.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear Webull credentials')
    } finally {
      setBusyAction(null)
    }
  }

  return { webullExecutionFolderPathInput, setWebullExecutionFolderPathInput, webullSavedExecutionFolderPath, webullAppKeyInput, setWebullAppKeyInput, webullAppSecretInput, setWebullAppSecretInput, webullCredentialsConfigured, webullAppKeyHint, webullSecureStorageAvailable, webullTabLabelInput, setWebullTabLabelInput, webullTabIconTextInput, setWebullTabIconTextInput, webullCredentialEditingSupported, onSaveWebullTabPreferences, onSaveWebullSettings, onSaveWebullCredentials, onClearWebullCredentials }
}
