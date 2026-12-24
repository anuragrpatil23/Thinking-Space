import { useEffect, useRef } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** Reads an open document (a table, a Google file) again when something else wrote its file, and on Refresh. What
 *  is typed here is never put away for it: `clash` lets the person choose. */
export function useVersionedReadAgainBlock<Read extends { hash: string }>(path: string, page: {
  read: (path: string) => Promise<Read>
  /** The version on the page. */
  base: { hash: string | null } | null
  unsaved: boolean
  /** It is being read or saved, or the person is choosing already. */
  busy: boolean
  take: (read: Read) => void
  clash: (read: Read) => void
}): void {
  // A read takes a moment: what is true is asked when it is back.
  const latest = useRef(page)
  latest.current = page
  const readAgain = async () => {
    if (latest.current.busy) return
    const read = await latest.current.read(path).catch(() => null) // gone, or half written: the next change reads again
    const now = latest.current
    if (!read || now.busy || read.hash === now.base?.hash) return
    if (now.unsaved) now.clash(read)
    else now.take(read)
  }
  const readAgainRef = useRef(readAgain)
  readAgainRef.current = readAgain
  useFileChangedElsewhereBlock(path, () => { void readAgain() }, { onReturn: true })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => { void readAgainRef.current() }), [])
}
