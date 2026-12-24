// The sites a web card can show. A list that could not be read is not an empty one: nothing may say a
// site is gone because of it, and it is read again when the person or the folder is back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSaveWhenBackBlock } from '@/components/lego_blocks/hooks/shared/useSaveByItselfBlock'
import type { WebSitePreferencesBlock } from '@/services/lego_blocks/units/webSiteBlock'
import { readWebSitesOrThrowOrch } from '@/services/orchestrators/webSiteOrch'

export const WEB_SITES_UNREADABLE_BLOCK = 'The list of sites could not be read. It is tried again when you come back to this window.'

export function useWebSitesBlock() {
  /** Null until it was read. */
  const [prefs, setPrefs] = useState<WebSitePreferencesBlock | null>(null)
  const [isUnreadable, setIsUnreadable] = useState(false)
  const latest = useRef(0)

  const readAgain = useCallback(async () => {
    const mine = ++latest.current
    const next = await readWebSitesOrThrowOrch().catch(() => null)
    if (mine !== latest.current) return
    if (next) setPrefs(next)
    setIsUnreadable(next === null)
  }, [])

  useEffect(() => {
    void readAgain()
    return () => { latest.current += 1 }
  }, [readAgain])
  useSaveWhenBackBlock(isUnreadable, () => void readAgain())

  return { prefs, isUnreadable, readAgain }
}
