import { useCallback, useRef } from 'react'

import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { joinVersionsOrch } from '@/services/orchestrators/joinVersionsOrch'

/** Joins what another device wrote into the open note while the two were apart, and says so (`joinVersionsOrch`).
 *  Asked for once the note is on screen, which never waits for it. `isFree`: nothing typed is waiting to be saved. */
export function useJoinVersionsBlock(path: string, isFree: () => boolean, showWhatIsThere: () => Promise<void>): () => Promise<void> {
  const latest = useRef({ path, isFree, showWhatIsThere })
  latest.current = { path, isFree, showWhatIsThere }
  return useCallback(async () => {
    try {
      const said = await joinVersionsOrch(path, () => latest.current.path === path && latest.current.isFree())
      if (!said) return
      showTabNoticeBlock({ text: said, durationMs: 10_000 })
      if (latest.current.path === path) await latest.current.showWhatIsThere()
    } catch (error) {
      console.warn('[versions] another device’s version could not be joined; the next look tries again', error)
    }
  }, [path])
}
