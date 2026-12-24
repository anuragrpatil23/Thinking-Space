import { useCallback, useEffect, useState } from 'react'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  canUseTabMailOrch,
  forgetTabMailLoginOrch,
  readTabMailStatusOrch,
  saveTabMailLoginOrch,
  type TabMailStatusBlock,
} from '@/services/orchestrators/tabMailOrch'

export interface UseTabMailLoginBlock extends TabMailStatusBlock {
  /** False on the phone and in a browser: mail is reached by the desktop app only. */
  available: boolean
  busy: boolean
  /** Logs in to prove it, then keeps it. Returns whether it worked (a notice says why not). */
  login: (address: string, password: string, host?: string) => Promise<boolean>
  forget: () => Promise<void>
}

/**
 * A tab's mail login: an address and an (app) password for one IMAP server, kept
 * encrypted by the desktop app. The page sees the address, never the password.
 * Use with fetchTabMailOrch and markTabMailOrch; SecretFieldBlock for the input.
 */
export function useTabMailLoginBlock(tab: string): UseTabMailLoginBlock {
  const [status, setStatus] = useState<TabMailStatusBlock>({ saved: false, address: '', host: '' })
  const [busy, setBusy] = useState(false)
  const available = canUseTabMailOrch()

  useEffect(() => {
    let live = true
    void readTabMailStatusOrch(tab).then(next => { if (live) setStatus(next) })
      .catch((error: unknown) => { if (live) showTabErrorNoticeBlock('Could not look up the mail login', error) })
    return () => { live = false }
  }, [tab])

  const login = useCallback(async (address: string, password: string, host?: string) => {
    setBusy(true)
    try {
      setStatus(await saveTabMailLoginOrch(tab, { address, password, host }))
      showTabNoticeBlock({ text: 'Signed in to mail', tone: 'good' })
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not sign in to mail', error)
      return false
    } finally {
      setBusy(false)
    }
  }, [tab])

  const forget = useCallback(async () => {
    try {
      setStatus(await forgetTabMailLoginOrch(tab))
    } catch (error) {
      showTabErrorNoticeBlock('Could not forget the mail login', error)
    }
  }, [tab])

  return { ...status, available, busy, login, forget }
}
