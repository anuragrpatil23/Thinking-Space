import { useEffect, useRef } from 'react'

import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { beforeQuitBlock } from '@/services/lego_blocks/units/beforeQuitBlock'

/** Saves what is unsaved when the document goes away without being asked first: another page, the window closing.
 *  `save` answers whether it landed; when it did not, `asText` is kept as a draft that New Note offers. */
export function useSaveOnLeaveBlock(unsaved: boolean, save: () => Promise<boolean>, asText: () => string): void {
  const latest = useRef({ unsaved, save, asText })
  latest.current = { unsaved, save, asText }
  useEffect(() => {
    const leave = async () => {
      if (!latest.current.unsaved) return
      // Kept first: the window may be gone before the save has answered.
      const forget = keepTextAsDraftBlock(latest.current.asText())
      if (await latest.current.save()) forget()
    }
    const close = () => { void leave() }
    window.addEventListener('pagehide', close)
    const offQuit = beforeQuitBlock(leave)
    return () => {
      window.removeEventListener('pagehide', close)
      offQuit()
      close()
    }
  }, [])
}
