import { useCallback, useEffect, useState } from 'react'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  canKeepTabSecretsOrch,
  clearTabSecretOrch,
  readTabSecretStatusOrch,
  saveTabSecretOrch,
  type TabSecretStatusBlock,
} from '@/services/orchestrators/tabServicesOrch'

export interface UseTabSecretBlock extends TabSecretStatusBlock {
  /** False on the phone and in a browser: secrets are kept by the desktop app only. */
  available: boolean
  /** Save a new value. Returns whether it was saved (a notice says why not). */
  save: (value: string) => Promise<boolean>
  clear: () => Promise<void>
}

/**
 * One key or token a tab needs for one site, kept encrypted by the desktop
 * app. The page can save it, clear it and see its last four characters; it
 * never reads the value. Use it with `requestWithTabSecret`.
 *
 * `host` is the one site the secret may be sent to, such as "api.example.com".
 * Pair with SecretFieldBlock for the input.
 */
export function useTabSecretBlock(tab: string, name: string, host: string): UseTabSecretBlock {
  const [status, setStatus] = useState<TabSecretStatusBlock>({ saved: false, hint: '', host: '' })
  const available = canKeepTabSecretsOrch()

  useEffect(() => {
    let live = true
    void readTabSecretStatusOrch(tab, name).then((next) => {
      if (live) setStatus(next)
    }).catch((error: unknown) => { if (live) showTabErrorNoticeBlock('Could not look up the saved key', error) })
    return () => { live = false }
  }, [tab, name])

  const save = useCallback(async (value: string) => {
    try {
      setStatus(await saveTabSecretOrch(tab, name, value, host))
      showTabNoticeBlock({ text: 'Saved', tone: 'good' })
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
      return false
    }
  }, [tab, name, host])

  const clear = useCallback(async () => {
    try {
      setStatus(await clearTabSecretOrch(tab, name))
    } catch (error) {
      showTabErrorNoticeBlock('Could not clear', error)
    }
  }, [tab, name])

  return { ...status, available, save, clear }
}
