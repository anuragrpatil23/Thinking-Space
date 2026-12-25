import { useEffect, useRef } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/** Reads an open document (a table, a Google file) again when something else wrote its file, and on Refresh. What
 *  is typed here is never put away for it: `clash` lets the person choose. */
export function useVersionedReadAgainBlock<Read extends { hash: string }>(path: string, page: {
  read: (path: string) => Promise<Read>
  /** What is true at this moment, not when the page was last drawn: a save that is over but not drawn yet looked like
   *  someone else's. `base`: the version on the page. `busy`: it is being read or saved. `choosing`: the person has
   *  two versions before them already. */
  now: () => { base: { hash: string | null } | null; unsaved: boolean; busy: boolean; choosing: boolean }
  take: (read: Read) => void
  clash: (read: Read) => void
}): void {
  const latest = useRef(page)
  latest.current = page
  const newest = useRef(0)
  const readAgain = async () => {
    const before = latest.current.now()
    if (before.choosing) return
    if (before.busy) return false
    const turn = newest.current += 1
    const read = await latest.current.read(path).catch(() => null) // gone, or half written: the next change reads again
    // A read takes a moment: what is true is asked again when it is back.
    const { base, unsaved, busy, choosing } = latest.current.now()
    if (turn !== newest.current) return // another read began meanwhile, and this one may be of an older text
    if (busy) return false
    if (!read || choosing || read.hash === base?.hash) return
    if (unsaved) latest.current.clash(read)
    else latest.current.take(read)
  }
  const readAgainRef = useRef(readAgain)
  readAgainRef.current = readAgain
  useFileChangedElsewhereBlock(path, readAgain, { onReturn: true })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => { void readAgainRef.current() }), [])
}
