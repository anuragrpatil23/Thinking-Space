import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { onCacheTablesWrittenBlock } from '@/services/lego_blocks/integrations/dbBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'

/**
 * What `read` finds in the index, or null until it is read; `ifFails` when it cannot be read the first time.
 * Read again when a sync wrote something to the index, and when the page is shown again; never while it is
 * hidden, and no timer. `read` keeps its identity while it asks the same: another one is another question,
 * and until it is answered the answer to the last one stands.
 */
export function useIndexReadingBlock<T>(read: () => Promise<T>, ifFails: T): T | null {
  const [found, setFound] = useState<T | null>(null)
  const isOutdatedRef = useRef(false)
  const latestRef = useRef(0)
  const ifFailsRef = useRef(ifFails)
  const readNow = useCallback(() => {
    isOutdatedRef.current = false
    const mine = ++latestRef.current
    const take = (set: (known: T | null) => T) => { if (mine === latestRef.current) setFound(set) }
    read().then(answer => take(() => answer), error => {
      console.warn('[index] It could not be read:', error)
      take(known => known ?? ifFailsRef.current)
    })
  }, [read])
  const activeRef = useRouteActivityListenerBlock(active => { if (active) readNow() })
  useEffect(() => {
    readNow()
    // An answer that comes after the page has gone, or after the question changed, is for nobody.
    return () => { latestRef.current += 1 }
  }, [readNow])
  useEffect(() => {
    const stopWritten = onCacheTablesWrittenBlock(['files', 'nodes', 'assets'], () => { isOutdatedRef.current = true })
    const stopChanged = onVaultIndexChangedBlock(() => { if (isOutdatedRef.current && activeRef.current) readNow() })
    return () => { stopWritten(); stopChanged() }
  }, [activeRef, readNow])
  return found
}
