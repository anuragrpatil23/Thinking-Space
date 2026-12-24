import { useEffect, useRef } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { readTableDocument, TableDocumentConflictError } from '@/services/orchestrators/tableDocumentsOrch'

type TableReadBlock = Awaited<ReturnType<typeof readTableDocument>>

/** Reads an open table again when something else wrote its file, and on Refresh. Cells typed here are never put
 *  away for it: `clash` lets the person choose. */
export function useTableReadAgainBlock(path: string, page: {
  /** The version on the page. */
  base: { hash: string | null } | null
  unsaved: boolean
  /** It is being read or saved, or the person is choosing already. */
  busy: boolean
  take: (read: TableReadBlock) => void
  clash: (other: TableDocumentConflictError) => void
}): void {
  // A read takes a moment: what is true is asked when it is back.
  const latest = useRef(page)
  latest.current = page
  const readAgain = async () => {
    if (latest.current.busy) return
    const read = await readTableDocument(path).catch(() => null) // gone, or half written: the next change reads again
    const now = latest.current
    if (!read || now.busy || read.hash === now.base?.hash) return
    if (!now.unsaved) return now.take(read)
    now.clash(new TableDocumentConflictError('This table changed on disk while you were editing.', {
      currentMtime: read.mtime, currentHash: read.hash, currentDocument: read.document,
    }))
  }
  const readAgainRef = useRef(readAgain)
  readAgainRef.current = readAgain
  useFileChangedElsewhereBlock(path, () => { void readAgain() }, { onReturn: true })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => { void readAgainRef.current() }), [])
}
