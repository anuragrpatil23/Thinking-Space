import { useEffect, useRef } from 'react'

import { useFilePlaceBlock } from '@/components/lego_blocks/hooks/shared/useFilePlaceBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { beforeQuitBlock } from '@/services/lego_blocks/units/beforeQuitBlock'
import { lastWordsOnTheirWayBlock } from '@/services/lego_blocks/units/openFilesBlock'

/** Saves what is unsaved when the document goes away without being asked first: another page, the window closing.
 *  `save` answers whether it landed; when it did not, `asText` is kept as a draft that New Note offers.
 *  `path`: the file it is saved in, so that a page that comes to it at once waits for that.
 *  `unsaved` as a function is asked at that moment, for a form that is taken off the page in the same step as it is saved. */
export function useSaveOnLeaveBlock(unsaved: boolean | (() => boolean), save: () => Promise<boolean>, asText: () => string, path?: string): void {
  const latest = useRef({ unsaved, save, asText })
  latest.current = { unsaved, save, asText }
  const place = useFilePlaceBlock(path ?? '')
  useEffect(() => {
    const leave = async () => {
      const { unsaved: waits } = latest.current
      if (!(typeof waits === 'function' ? waits() : waits)) return
      // Kept first: the window may be gone before the save has answered.
      const forget = keepTextAsDraftBlock(latest.current.asText())
      if (await latest.current.save()) forget()
    }
    const close = () => {
      const saving = leave()
      if (place.current) lastWordsOnTheirWayBlock(place.current, saving)
    }
    window.addEventListener('pagehide', close)
    const offQuit = beforeQuitBlock(leave)
    return () => {
      window.removeEventListener('pagehide', close)
      offQuit()
      close()
    }
  }, [place])
}
