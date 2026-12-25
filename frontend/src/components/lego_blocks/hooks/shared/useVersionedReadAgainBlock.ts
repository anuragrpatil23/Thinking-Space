import { useEffect, useRef } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** Reads an open document (a table, a Google file) again when something else wrote its file, and on Refresh. What
 *  is typed here is never put away for it: `clash` lets the person choose. */
export function useVersionedReadAgainBlock<Read extends { hash: string }>(path: string, page: {
  read: (path: string) => Promise<Read>
  /** What is true at this moment, not when the page was last drawn: a save that is over but not drawn yet looked like
   *  someone else's. `base`: the version on the page. `busy`: it is being read or saved, or the person is choosing already. */
  now: () => { base: { hash: string | null } | null; unsaved: boolean; busy: boolean }
  take: (read: Read) => void
  clash: (read: Read) => void
}): void {
  const latest = useRef(page)
  latest.current = page
  const readAgain = async () => {
    if (latest.current.now().busy) return
    const read = await latest.current.read(path).catch(() => null) // gone, or half written: the next change reads again
    // A read takes a moment: what is true is asked again when it is back.
    const { base, unsaved, busy } = latest.current.now()
    if (!read || busy || read.hash === base?.hash) return
    if (unsaved) latest.current.clash(read)
    else latest.current.take(read)
  }
  const readAgainRef = useRef(readAgain)
  readAgainRef.current = readAgain
  useFileChangedElsewhereBlock(path, () => { void readAgain() }, { onReturn: true })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => { void readAgainRef.current() }), [])
}
