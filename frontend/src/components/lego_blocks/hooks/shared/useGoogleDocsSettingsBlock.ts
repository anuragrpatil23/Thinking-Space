import { useState, type Dispatch, type SetStateAction } from 'react'
import { clearGoogleDriveAuthOrch, connectGoogleDriveAuthOrch, getGoogleOauthClientIdOrch, readGoogleDriveAccountEmailOrch, readGoogleDriveAuthOrch, setGoogleOauthClientIdOrch } from '@/services/orchestrators/googleDriveAuthOrch'

/** Settings ▸ Connections ▸ Google Drive: the OAuth client id and connecting Drive. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useGoogleDocsSettingsBlock({
  setError,
  setMessage,
}: {
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}) {
  const [googleOauthClientIdInput, setGoogleOauthClientIdInput] = useState(() => getGoogleOauthClientIdOrch() ?? '')
  const [googleDriveConnected, setGoogleDriveConnected] = useState(() => Boolean(readGoogleDriveAuthOrch()?.accessToken))
  const [googleDriveAuthBusy, setGoogleDriveAuthBusy] = useState(false)
  const [googleDriveEmail, setGoogleDriveEmail] = useState(() => readGoogleDriveAccountEmailOrch())
  const refreshGoogleDriveAuthState = () => {
    setGoogleDriveConnected(Boolean(readGoogleDriveAuthOrch()?.accessToken))
    setGoogleDriveEmail(readGoogleDriveAccountEmailOrch())
  }

  const onSaveGoogleOauthClientId = () => {
    setError(null)
    setMessage(null)
    const normalized = googleOauthClientIdInput.trim()
    setGoogleOauthClientIdOrch(normalized)
    setMessage(normalized ? 'Google OAuth client ID saved.' : 'Google OAuth client ID cleared.')
  }

  const onConnectGoogleDrive = async () => {
    const typedClientId = googleOauthClientIdInput.trim()
    const resolvedClientId = typedClientId || getGoogleOauthClientIdOrch() || ''
    if (!resolvedClientId) {
      setError('Google OAuth client ID is required. Add it above before connecting.')
      return
    }
    setGoogleDriveAuthBusy(true)
    setError(null)
    setMessage(null)
    try {
      if (typedClientId) {
        setGoogleOauthClientIdOrch(typedClientId)
      }
      await connectGoogleDriveAuthOrch({ clientId: resolvedClientId })
      // Which account it is, for the row; a failure here leaves Drive connected.
      const { rememberGoogleDriveAccountEmailOrch } = await import('@/services/orchestrators/googleDrivePickerOrch')
      await rememberGoogleDriveAccountEmailOrch().catch(() => null)
      refreshGoogleDriveAuthState()
      setMessage('Google Drive connected.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed')
      refreshGoogleDriveAuthState()
    } finally {
      setGoogleDriveAuthBusy(false)
    }
  }

  const onDisconnectGoogleDrive = () => {
    setError(null)
    setMessage(null)
    clearGoogleDriveAuthOrch()
    refreshGoogleDriveAuthState()
    setMessage('Google Drive disconnected.')
  }

  return { googleOauthClientIdInput, setGoogleOauthClientIdInput, googleDriveConnected, googleDriveEmail, googleDriveAuthBusy, onSaveGoogleOauthClientId, onConnectGoogleDrive, onDisconnectGoogleDrive }
}
