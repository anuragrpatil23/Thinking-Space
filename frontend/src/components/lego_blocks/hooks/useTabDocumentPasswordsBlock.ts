import { useCallback, useEffect, useState } from 'react'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  addTabDocumentPasswordOrch,
  readTabDocumentPasswordsOrch,
  removeTabDocumentPasswordOrch,
} from '@/services/orchestrators/tabDocumentsOrch'

export interface UseTabDocumentPasswordsBlock {
  /** False on the phone and in a browser: only the desktop app keeps document passwords. */
  available: boolean
  /** The saved passwords' labels, such as "Broker – Rajeev". Never the values. */
  labels: string[]
  /** Save one. With `verifyWith`, only if it opens that protected file. Returns whether it was saved (a notice says why not). */
  add: (label: string, value: string, verifyWith?: { path: string }) => Promise<boolean>
  remove: (label: string) => Promise<void>
  reload: () => Promise<void>
}

/**
 * The passwords that open a tab's protected documents (PDFs, spreadsheets,
 * zips), kept encrypted by the desktop app. The page can add, list by label
 * and remove; it never reads a value back. The readers use them when asked
 * with `{ passwords: 'saved' }`. Pair with SecretFieldBlock for the input.
 */
export function useTabDocumentPasswordsBlock(tab: string): UseTabDocumentPasswordsBlock {
  const [state, setState] = useState<{ available: boolean; labels: string[] }>({ available: false, labels: [] })

  const reload = useCallback(async () => {
    try {
      setState(await readTabDocumentPasswordsOrch(tab))
    } catch (error) {
      showTabErrorNoticeBlock('Could not read the saved passwords', error)
    }
  }, [tab])

  useEffect(() => {
    void reload()
  }, [reload])

  const add = useCallback(async (label: string, value: string, verifyWith?: { path: string }) => {
    try {
      await addTabDocumentPasswordOrch(tab, label, value, verifyWith)
      showTabNoticeBlock({ text: verifyWith ? 'Checked and saved' : 'Saved', tone: 'good' })
      await reload()
      return true
    } catch (error) {
      // The app's main process names the file by its whole path; the person knows it by its name.
      const said = error instanceof Error ? error.message : String(error)
      showTabErrorNoticeBlock('Not saved', verifyWith ? new Error(said.split(verifyWith.path).join(verifyWith.path.split('/').pop() ?? '')) : error)
      return false
    }
  }, [tab, reload])

  const remove = useCallback(async (label: string) => {
    try {
      await removeTabDocumentPasswordOrch(tab, label)
      await reload()
    } catch (error) {
      showTabErrorNoticeBlock('Could not remove', error)
    }
  }, [tab, reload])

  return { ...state, add, remove, reload }
}
